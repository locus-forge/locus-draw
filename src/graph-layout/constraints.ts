import { createWorkBudget, requireWorkBudget, resourceLimit, DRAW_RESOURCE_LIMITS as LIMITS, type WorkBudget } from '../limits.js';
import type { Constraint, ConstraintEdge, CompiledConstraints, Diagnostic, PlaceConstraint, RowConstraint, RelativeConstraint } from './types.js';
class DisjointRows {
  parent: Map<string, string>;
  explicitRows: Map<string, Set<number>>;
  #budget?: WorkBudget;
  constructor(ids: string[], budget: WorkBudget) {
    this.#budget = budget;
    this.parent = new Map(ids.map(id => [id, id]));
    this.explicitRows = new Map(ids.map(id => [id, new Set()]));
  }

  find(id: string): string {
    let root = id;
    while (this.parent.get(root)! !== root) {
      this.#budget?.charge('comparisons', 1, '/layout/hints');
      root = this.parent.get(root)!;
    }
    while (id !== root) {
      this.#budget?.charge('comparisons', 1, '/layout/hints');
      const next = this.parent.get(id)!; this.parent.set(id, root); id = next;
    }
    return root;
  }

  releaseBudget() { this.#budget = undefined; }

  union(left: string, right: string, rowIndex?: number) {
    let a = this.find(left), b = this.find(right);
    if (a === b) {
      if (rowIndex !== undefined) this.explicitRows.get(a)!.add(rowIndex);
      return { root: a, mergedRows: this.explicitRows.get(a)!.size > 1 };
    }
    if (a > b) [a, b] = [b, a];
    const rows = new Set([...this.explicitRows.get(a)!, ...this.explicitRows.get(b)!]);
    if (rowIndex !== undefined) rows.add(rowIndex);
    this.parent.set(b, a);
    this.explicitRows.set(a, rows);
    this.explicitRows.delete(b);
    return { root: a, mergedRows: rows.size > 1 };
  }
}

function cycleNodes(nodes: string[], edges: ConstraintEdge[]) {
  const outgoing = new Map<string, string[]>(nodes.map(id => [id, []]));
  const indegree = new Map(nodes.map(id => [id, 0]));
  for (const edge of edges) {
    if (!outgoing.has(edge.from) || !outgoing.has(edge.to)) continue;
    outgoing.get(edge.from)!.push(edge.to);
    indegree.set(edge.to, indegree.get(edge.to)! + 1);
  }
  const ready = [...nodes].filter(id => indegree.get(id) === 0).sort();
  for (let cursor = 0; cursor < ready.length; cursor += 1) {
    for (const next of outgoing.get(ready[cursor])!.sort()) {
      indegree.set(next, indegree.get(next)! - 1);
      if (indegree.get(next)! === 0) ready.push(next);
    }
  }
  return new Set([...indegree].filter(([, degree]) => degree > 0).map(([id]) => id));
}

/** Public operations always own a fresh finite budget. */
export function compileConstraints(nodeIds: string[], input: Constraint[] = []): CompiledConstraints {
  return compileConstraintsWithBudget(nodeIds, input, createWorkBudget());
}

/** Internal forwarding keeps one remaining balance across layout phases. */
export function compileConstraintsWithBudget(nodeIds: string[], input: Constraint[] = [], suppliedBudget: WorkBudget, screen = false): CompiledConstraints {
  const budget = requireWorkBudget(suppliedBudget);
  if (Array.isArray(nodeIds)) budget.list(nodeIds.length, '/layout/nodes');
  if (Array.isArray(input)) budget.list(input.length, '/layout/hints');
  if (!Array.isArray(nodeIds) || nodeIds.some(id => typeof id !== 'string' || !id)
    || new Set(nodeIds).size !== nodeIds.length || !Array.isArray(input)) {
    throw new TypeError('Constraint compilation requires distinct node IDs and a normalized constraint array.');
  }
  budget.charge('values', nodeIds.length + input.length, '/layout/hints');
  // The group/order scans below amplify nodes and forms; reserve their pair work.
  budget.charge('comparisons', nodeIds.length * input.length * 4, '/layout/hints');
  const known = new Set(nodeIds);
  for (const form of input) {
    if ((form?.type === 'row' || form?.type === 'column') && Array.isArray(form.ids)) {
      budget.list(form.ids.length, '/layout/hints'); budget.charge('values', form.ids.length, '/layout/hints');
    }
    if (!form || !Number.isInteger(form.index) || form.index < 0
      || ((form.type === 'row' || form.type === 'column') ? !Array.isArray(form.ids) || form.ids.length < 2
        || new Set(form.ids).size !== form.ids.length || form.ids.some(id => !known.has(id))
        : form.type === 'place' ? !known.has(form.node) || !['top', 'bottom', 'left', 'right'].includes(form.place)
          : !['below', 'rightOf', 'order'].includes(form.type) || form.type === 'order' && !['x', 'y'].includes(form.axis) || !known.has(form.node) || !known.has(form.other))) {
      throw Object.assign(new TypeError('Constraints must use normalized forms, known node IDs and nonnegative integer indices.'), {
        ...(form && Number.isInteger(form.index) && form.index >= 0 ? { constraintIndex: form.index } : {}),
        ...(form && form.type !== 'row' && form.type !== 'column' && typeof form.node === 'string' ? { nodeId: form.node } : {}),
      });
    }
  }
  const ids = [...nodeIds], copied = input.map(form => (form.type === 'row' || form.type === 'column') ? { ...form, ids: [...form.ids] } : { ...form });
  if (screen || copied.some(form => form.type === 'order' || form.type === 'column')) return compileScreenConstraints(ids, copied, budget);
  const forms = copied as (RowConstraint | PlaceConstraint | RelativeConstraint)[];
  let valid = true;
  const diagnostics: Diagnostic[] = [];
  const report = (code: string, constraintIndex: number, message: string, nodeId?: string) => {
    if (diagnostics.length >= LIMITS.diagnostics) resourceLimit('/layout/hints', 'Constraint diagnostics exceeded the operation budget.');
    diagnostics.push({code, path: `/layout/hints/${constraintIndex}`, message, constraintIndex, ...(nodeId === undefined ? {} : { nodeId })});
  };
  const placements = new Map<string, PlaceConstraint>();
  for (const form of forms.filter((item): item is PlaceConstraint => item.type === 'place')) {
    if (placements.has(form.node)) {
      report('HINT_CONFLICT', form.index, `Node ${form.node} already has a place hint.`, form.node);
      valid = false;
    } else placements.set(form.node, form);
  }

  const sidePlacements = new Map([...placements].filter(([, form]) => ['left', 'right'].includes(form.place)));
  for (const form of forms.filter(item => item.type !== 'place')) {
    const members = form.type === 'row' ? form.ids : [form.node, form.other];
    if (members.some(id => sidePlacements.has(id))) {
      report('HINT_CONFLICT', form.index, 'A side-column node cannot also participate in row, rightOf or below hints.');
      valid = false;
    }
  }

  const rows = new DisjointRows(ids, budget);
  for (const form of forms.filter((item): item is RowConstraint | RelativeConstraint => item.type === 'row' || item.type === 'rightOf')) {
    const members = form.type === 'row' ? form.ids : [form.other, form.node];
    for (let index = 1; index < members.length; index += 1) {
      const merged = rows.union(members[index - 1], members[index], form.type === 'row' ? form.index : undefined);
      if (merged.mergedRows) {
        report('HINT_CONFLICT', form.index, 'A node cannot belong to two rows after row and rightOf hints are merged.');
        valid = false;
      }
    }
  }

  const groups = new Map<string, string[]>();
  for (const id of ids) {
    const root = rows.find(id);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root)!.push(id);
  }
  const orderEdges = forms.flatMap(form => {
    if (form.type === 'row') return form.ids.slice(1).map((id, index) => ({ from: form.ids[index], to: id, index: form.index }));
    if (form.type === 'rightOf') return [{ from: form.other, to: form.node, index: form.index }];
    return [];
  });
  for (const members of groups.values()) {
    const cyclic = cycleNodes(members, orderEdges.filter(edge => rows.find(edge.from) === rows.find(members[0])));
    if (cyclic.size) {
      const edge = orderEdges.find(item => cyclic.has(item.from) && cyclic.has(item.to));
      report('HINT_CONFLICT', edge!.index, 'The left-to-right row order contains a cycle.');
      valid = false;
    }
  }

  const belowEdges = forms.filter((item): item is RelativeConstraint => item.type === 'below').map(form => ({
    from: rows.find(form.other), to: rows.find(form.node), index: form.index,
  }));
  const groupIds = [...groups.keys()];
  const cyclicGroups = cycleNodes(groupIds, belowEdges);
  if (cyclicGroups.size) {
    const edge = belowEdges.find(item => cyclicGroups.has(item.from) && cyclicGroups.has(item.to));
    report('HINT_CONFLICT', edge!.index, 'The row-to-below graph contains a cycle.');
    valid = false;
  }
  const topGroups = new Set([...placements.values()].filter(item => item.place === 'top').map(item => rows.find(item.node)));
  const bottomGroups = new Set([...placements.values()].filter(item => item.place === 'bottom').map(item => rows.find(item.node)));
  for (const group of topGroups) if (bottomGroups.has(group)) {
    const form = [...placements.values()].find(item => rows.find(item.node) === group && item.place === 'bottom');
    report('HINT_CONFLICT', form!.index, 'One merged row cannot be both top and bottom.', form!.node);
    valid = false;
  }
  for (const edge of belowEdges) {
    const topDisplaced = topGroups.has(edge.to);
    const bottomDisplaced = bottomGroups.has(edge.from);
    if (!topDisplaced && !bottomDisplaced) continue;
    const message = topDisplaced && bottomDisplaced
      ? 'A below hint cannot place a top row below, or a bottom row above, another row.'
      : topDisplaced
        ? 'A below hint cannot force a top row below another row.'
        : 'A below hint cannot force a bottom row above another row.';
    report('HINT_CONFLICT', edge.index, message);
    valid = false;
  }



  const order = new Map(ids.map((id, index) => [id, index]));
  const orderedGroups = new Map<string, string[]>();
  for (const [root, members] of groups) {
    const edges = orderEdges.filter(edge => rows.find(edge.from) === root);
    const outgoing = new Map<string, string[]>(members.map(id => [id, []]));
    const indegree = new Map(members.map(id => [id, 0]));
    for (const edge of edges) {
      outgoing.get(edge.from)!.push(edge.to);
      indegree.set(edge.to, indegree.get(edge.to)! + 1);
    }
    const ready = members.filter(id => indegree.get(id) === 0).sort((a, b) => order.get(a)! - order.get(b)! || a.localeCompare(b));
    const sorted: string[] = [];
    for (let cursor = 0; cursor < ready.length; cursor += 1) {
      const id = ready[cursor];
      sorted.push(id);
      for (const next of outgoing.get(id)!.sort()) {
        indegree.set(next, indegree.get(next)! - 1);
        if (indegree.get(next)! === 0) ready.push(next);
      }
    }
    orderedGroups.set(root, sorted);
  }
  rows.releaseBudget();
  return { valid, forms, ids, rows, groups, orderEdges, belowEdges, placements, sidePlacements, topGroups, bottomGroups, diagnostics, orderedGroups };
}

/** Independent screen axes: equality never follows from a relative order. */
function compileScreenConstraints(ids: string[], forms: Constraint[], budget: WorkBudget): CompiledConstraints {
  const x = new DisjointRows(ids, budget), y = new DisjointRows(ids, budget);
  const diagnostics: Diagnostic[] = [];
  const report = (index: number, message: string, nodeId?: string) => {
    if (diagnostics.length >= LIMITS.diagnostics) resourceLimit('/layout/hints', 'Constraint diagnostics exceeded the operation budget.');
    diagnostics.push({ code: 'HINT_CONFLICT', path: `/layout/hints/${index}`, constraintIndex: index, message, ...(nodeId ? {nodeId} : {}) });
  };
  const placements = new Map<string, PlaceConstraint>();
  const orders: {axis: 'x' | 'y'; from: string; to: string; index: number}[] = [];
  for (const form of forms) {
    if (form.type === 'place') {
      if (placements.has(form.node)) report(form.index, `Node ${form.node} already has a place hint.`, form.node);
      else placements.set(form.node, form);
    } else if (form.type === 'row' || form.type === 'column') {
      const equality = form.type === 'row' ? y : x;
      for (const id of form.ids.slice(1)) equality.union(form.ids[0], id);
      for (let i = 1; i < form.ids.length; i++) orders.push({axis: form.type === 'row' ? 'x' : 'y', from: form.ids[i-1], to: form.ids[i], index: form.index});
    } else orders.push({axis: form.type === 'order' ? form.axis : form.type === 'below' ? 'y' : 'x', from: form.other, to: form.node, index: form.index});
  }
  const sidePlacements = new Map([...placements].filter(([,form])=>['left','right'].includes(form.place)));
  for (const form of forms) if (form.type !== 'place') {
    const members = form.type === 'row' || form.type === 'column' ? form.ids : [form.node, form.other];
    if (members.some(id=>sidePlacements.has(id))) report(form.index, 'A side-column node cannot also participate in alignment or relative hints.');
  }
  // Place is screen-space too. Top/bottom are extreme centers, matching the
  // public final-box check; left/right reserve the whole exterior column.
  for (const form of placements.values()) for (const other of ids) {
    budget.charge('comparisons', 1, '/layout/hints');
    if (other === form.node || placements.get(other)?.place === form.place
      || ['top','bottom'].includes(form.place) && y.find(other)===y.find(form.node)) continue;
    const forward = form.place === 'top' || form.place === 'left';
    orders.push({axis: form.place === 'left' || form.place === 'right' ? 'x' : 'y', from: forward ? form.node : other, to: forward ? other : form.node, index: form.index});
  }
  const roots = {x: new Map(ids.map(id=>[id,x.find(id)])), y: new Map(ids.map(id=>[id,y.find(id)]))};
  for (const axis of ['x','y'] as const) {
    const edges = orders.filter(order=>order.axis===axis).map(order=>({...order,from:roots[axis].get(order.from)!,to:roots[axis].get(order.to)!}));
    const cyclic = cycleNodes([...new Set(roots[axis].values())], edges);
    if (cyclic.size) {
      const edge = edges.find(edge=>cyclic.has(edge.from)&&cyclic.has(edge.to))!;
      report(edge.index, `The screen-${axis} order conflicts with equality or contains a cycle.`);
    }
  }
  const groups = new Map<string,string[]>();
  for (const id of ids) {
    const root = roots.y.get(id)!;
    if (!groups.has(root)) groups.set(root,[]);
    groups.get(root)!.push(id);
  }
  x.releaseBudget(); y.releaseBudget();
  return {valid:!diagnostics.length, forms, ids, rows:y, groups, orderEdges:[], belowEdges:[], placements, sidePlacements,
    topGroups:new Set(),bottomGroups:new Set(),orderedGroups:groups,diagnostics,screen:{...roots,orders}};
}
