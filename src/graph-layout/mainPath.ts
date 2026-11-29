import type { WorkBudget } from '../limits.js';
import type { Box, GraphLayoutRequest, LayoutEdge } from './types.js';

/** A minimum distance between two node centres on one screen axis: centre(to) >= centre(from) + gap. */
export interface MainPathBound { axis: 'x' | 'y'; from: string; to: string; gap: number }

const PATH = '/layout/mainPath';

/** Main-path placement over Graphviz boxes, before screen projection.
 *
 * The path is spaced as projection will space it: card, then the wider of the
 * base gap and each joining label corridor. Every other card that no author
 * hint names stays inside the path's span along the reading axis: at the column
 * of the path cards it joins, else at its Graphviz position. A card sharing an
 * area with path cards stays within their span, so the area need not stretch
 * across the main line. Each card takes the nearest free slot in the band just
 * beside the main line, on its Graphviz side first, then on the other side when
 * no neighbour already sits on the first, then in the next band outwards. Where
 * cards compete for one column, the narrowest joining label takes it.
 *
 * Returns the bounds projection must keep: the span along the reading axis and
 * the band side across it. Cards named by another author hint get none. */
export function gatherAroundMainPath(model: GraphLayoutRequest, boxes: Map<string, Box>, budget: WorkBudget): MainPathBound[] {
  const lr = (model.direction ?? 'TB') === 'LR';
  const alongAxis = lr ? 'x' : 'y', acrossAxis = lr ? 'y' : 'x';
  const along = (box: Box) => lr ? box.x + box.width / 2 : box.y + box.height / 2;
  const across = (box: Box) => lr ? box.y + box.height / 2 : box.x + box.width / 2;
  const length = (box: Box) => lr ? box.width : box.height;
  const depth = (box: Box) => lr ? box.height : box.width;
  const labelAlong = (edge: LayoutEdge) => (lr ? edge.labelSize?.width : edge.labelSize?.height) ?? 0;
  const ids = model.mainPath!, onPath = new Set(ids), path = ids.map(id => boxes.get(id)!);
  const gap = lr ? (model.profile.gapY ?? 80) : (model.profile.gapX ?? 72);
  const spacing = lr ? (model.profile.gapX ?? 72) : (model.profile.gapY ?? 80);

  budget.charge('comparisons', model.nodes.length + model.edges.length * 2 + (model.constraints?.length ?? 0)
    + (model.areas ?? []).reduce((sum, area) => sum + area.nodeIds.length + 1, 0), PATH);
  const incident = new Map(model.nodes.map(node => [node.id, [] as LayoutEdge[]]));
  for (const edge of model.edges) {
    incident.get(edge.from)!.push(edge);
    if (edge.to !== edge.from) incident.get(edge.to)!.push(edge);
  }
  const other = (edge: LayoutEdge, id: string) => edge.from === id ? edge.to : edge.from;

  // Innermost area of each node, and each area's parent.
  const areas = model.areas ?? [], parent = new Map(areas.map(area => [area.id, area.parentId]));
  const owner = new Map<string, string>();
  for (const area of areas) for (const id of area.nodeIds) owner.set(id, area.id);
  const pathByArea = new Map<string, string[]>();
  for (const id of ids) for (let area = owner.get(id); area !== undefined; area = parent.get(area)) {
    budget.charge('comparisons', 1, PATH);
    pathByArea.set(area, [...(pathByArea.get(area) ?? []), id]);
  }

  // Author hints. One that fixes a card's reading-axis position (an alignment
  // with other cards, a side column before or after the path, an order along the
  // reading axis) keeps the ordinary placement. One across the reading axis
  // (`place` top/bottom in LR, left/right in TB, an order across) only forces the
  // card's side: it is still packed into a band between the path ends.
  const fixed = new Set<string>(), forced = new Map<string, number>(), conflicted = new Set<string>();
  const force = (id: string, side: number) => {
    if (onPath.has(id)) return;
    if (forced.has(id) && forced.get(id) !== side) conflicted.add(id); else forced.set(id, side);
  };
  const before = new Map<string, string[]>(), after = new Map<string, string[]>(); // across-axis orders: before → after
  for (const form of model.constraints ?? []) {
    budget.charge('comparisons', 1, PATH);
    if (form.type === 'row' || form.type === 'column') { for (const id of form.ids) fixed.add(id); continue; }
    if (form.type === 'place') {
      if ((lr ? ['top', 'bottom'] : ['left', 'right']).includes(form.place)) force(form.node, ['top', 'left'].includes(form.place) ? -1 : 1);
      else fixed.add(form.node);
      continue;
    }
    const axis = form.type === 'order' ? form.axis : form.type === 'rightOf' ? 'x' : 'y';
    if (axis === alongAxis) { fixed.add(form.node); fixed.add(form.other); continue; }
    after.set(form.other, [...(after.get(form.other) ?? []), form.node]);
    before.set(form.node, [...(before.get(form.node) ?? []), form.other]);
  }
  // Sides follow the across orders monotonically, with the main line between them:
  // a card after a path card (or after a card already past the line) goes after it.
  // Orders chain through cards of ordinary placement, so reachability walks through
  // them; only banded cards receive sides.
  const banded = (id: string) => !onPath.has(id) && !fixed.has(id);
  const reach = (starts: string[], next: Map<string, string[]>) => {
    const seen = new Set<string>(), found = new Set<string>(), queue = [...starts];
    while (queue.length) {
      const id = queue.pop()!;
      for (const target of next.get(id) ?? []) {
        budget.charge('comparisons', 1, PATH);
        if (onPath.has(target) || seen.has(target)) continue;
        seen.add(target); queue.push(target);
        if (banded(target)) found.add(target);
      }
    }
    return found;
  };
  for (const id of reach(ids, after)) force(id, 1);
  for (const id of reach(ids, before)) force(id, -1);
  // An area without path cards keeps its members together on one side of the line;
  // if one member keeps ordinary placement (or members need both sides), they all do.
  const groups = new Map<string, string[]>();
  for (const node of model.nodes) if (!onPath.has(node.id)) {
    let top: string | undefined;
    for (let area = owner.get(node.id); area !== undefined && !pathByArea.has(area); area = parent.get(area)) {
      budget.charge('comparisons', 1, PATH);
      top = area;
    }
    if (top !== undefined) groups.set(top, [...(groups.get(top) ?? []), node.id]);
  }
  const settleGroups = () => {
    for (const members of groups.values()) {
      const sides = new Set(members.flatMap(id => forced.has(id) ? [forced.get(id)!] : []));
      if (members.some(id => fixed.has(id) || conflicted.has(id)) || sides.size > 1) { for (const id of members) fixed.add(id); continue; }
      const side = sides.size ? [...sides][0]
        : members.reduce((sum, id) => sum + (across(boxes.get(id)!) < across(path[0]) ? -1 : 1), 0) < 0 ? -1 : 1;
      for (const id of members) forced.set(id, side);
    }
  };
  settleGroups();
  // Remaining ordered cards: Graphviz side in topological order of the chained
  // orders, never before an earlier card's side, never after a later card held before the line.
  const ordered = [...new Set([...before.keys(), ...after.keys()])].filter(banded);
  const later = new Map(ordered.map(id => [id, reach([id], after)]));
  const earlier = new Map(ordered.map(id => [id, [] as string[]]));
  for (const [id, set] of later) for (const next of set) earlier.get(next)?.push(id);
  const indegree = new Map(ordered.map(id => [id, earlier.get(id)!.length]));
  const queue = ordered.filter(id => indegree.get(id) === 0);
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const id = queue[cursor];
    budget.charge('comparisons', later.get(id)!.size + 1, PATH);
    if (!forced.has(id)) {
      const lowest = Math.max(-1, ...earlier.get(id)!.map(other => forced.get(other) ?? -1));
      const capped = [...later.get(id)!].some(other => forced.get(other) === -1) ? -1 : 1;
      const graphviz = across(boxes.get(id)!) < across(path[0]) ? -1 : 1;
      forced.set(id, Math.min(capped, Math.max(lowest, graphviz)));
    }
    for (const next of later.get(id)!) {
      indegree.set(next, indegree.get(next)! - 1);
      if (indegree.get(next) === 0) queue.push(next);
    }
  }
  // Contradictory hints (two sides, or an order against the forced sides) fall back to ordinary placement.
  for (const [from, targets] of later) for (const to of targets)
    if ((forced.get(from) ?? -1) > (forced.get(to) ?? 1)) { conflicted.add(from); conflicted.add(to); }
  for (const id of conflicted) fixed.add(id);
  settleGroups();

  // Space the path as projection will.
  for (let index = 1; index < path.length; index++) {
    const corridor = Math.max(32, spacing, ...incident.get(ids[index])!
      .filter(edge => other(edge, ids[index]) === ids[index - 1]).map(edge => labelAlong(edge) + 32));
    const centre = along(path[index - 1]) + length(path[index - 1]) / 2 + corridor + length(path[index]) / 2;
    if (lr) path[index].x = centre - path[index].width / 2; else path[index].y = centre - path[index].height / 2;
  }
  const line = across(path[0]), half = Math.max(...path.map(depth)) / 2;

  // Span along the reading axis: the path cards of the nearest area that has any, else the whole path.
  const spanOf = (id: string) => {
    let members = ids;
    for (let area = owner.get(id); area !== undefined; area = parent.get(area)) {
      budget.charge('comparisons', 1, PATH);
      const inside = pathByArea.get(area);
      if (inside) { members = inside; break; }
    }
    const first = members.reduce((best, member) => along(boxes.get(member)!) < along(boxes.get(best)!) ? member : best);
    const last = members.reduce((best, member) => along(boxes.get(member)!) > along(boxes.get(best)!) ? member : best);
    return { first, last };
  };

  const placedIds = model.nodes.map(node => node.id).filter(id => !onPath.has(id) && !fixed.has(id));
  const position = new Map(ids.map((id, index) => [id, index]));
  const plan = new Map(placedIds.map(id => {
    const box = boxes.get(id)!, size = length(box), { first, last } = spanOf(id);
    const firstBox = boxes.get(first)!, lastBox = boxes.get(last)!;
    const start = along(firstBox) - length(firstBox) / 2, end = along(lastBox) + length(lastBox) / 2;
    // Whole card inside the span, and its centre not past the first or last card's centre (the Map endpoint checks).
    const low = Math.min(Math.max(start + size / 2, along(firstBox)), (start + end) / 2);
    const high = Math.max(Math.min(end - size / 2, along(lastBox)), (start + end) / 2);
    const joined = incident.get(id)!.map(edge => other(edge, id)).filter(member => onPath.has(member));
    const preferred = joined.length ? joined.reduce((sum, member) => sum + along(boxes.get(member)!), 0) / joined.length : along(box);
    const label = Math.max(0, ...incident.get(id)!.filter(edge => onPath.has(other(edge, id))).map(labelAlong));
    return [id, { first, last, low, high, target: Math.min(high, Math.max(low, preferred)), label }];
  }));
  const order = [...placedIds].sort((a, b) => plan.get(a)!.target - plan.get(b)!.target
    || plan.get(a)!.label - plan.get(b)!.label || a.localeCompare(b));
  const pitch = Math.max(0, ...order.map(id => depth(boxes.get(id)!))) + gap;

  const bands = new Map<string, { from: number; to: number }[]>();
  const sideOf = new Map<string, number>();
  const free = (side: number, band: number, from: number, to: number) => {
    const taken = bands.get(`${side}:${band}`) ?? [];
    budget.charge('comparisons', taken.length + 1, PATH);
    return taken.every(slot => slot.to + spacing <= from || to + spacing <= slot.from);
  };
  // Nearest free position within one card length of the target, inside the span.
  const slot = (side: number, band: number, centre: number, size: number, low: number, high: number) => {
    for (let step = 0; step <= 4; step++) for (const sign of step ? [1, -1] : [1]) {
      const candidate = Math.min(high, Math.max(low, centre + sign * step * (size + spacing) / 4));
      if (free(side, band, candidate - size / 2, candidate + size / 2)) return candidate;
    }
    return undefined;
  };

  const bounds: MainPathBound[] = [];
  // Along: no earlier than the placed column, no later than the span end (edge
  // and centre). The lower bound comes from an earlier path card and the upper
  // bound goes to a later one, never the same card, so the solver keeps a DAG: a
  // span holding only the result takes its lower bound from the previous path
  // card; a span holding one other card bounds it by the next path card.
  const alongBounds = (id: string, first: string, last: string) => {
    const box = boxes.get(id)!, size = length(box);
    let from = first, to = last;
    if (first === last) { if (position.get(first) === ids.length - 1) from = ids[ids.length - 2]; else to = ids[position.get(first)! + 1]; }
    const fromBox = boxes.get(from)!, toBox = boxes.get(to)!;
    bounds.push({ axis: alongAxis, from, to: id, gap: Math.max(along(box) - along(fromBox), from === first ? Math.max((size - length(fromBox)) / 2, 0) : -Infinity) });
    bounds.push({ axis: alongAxis, from: id, to, gap: to === last ? Math.max((size - length(toBox)) / 2, 0) : along(toBox) - along(box) });
  };
  for (const id of order) {
    const box = boxes.get(id)!, size = length(box), { first, last, low, high, target } = plan.get(id)!;
    const preferred = forced.get(id) ?? (across(box) < line ? -1 : 1);
    // Flip sides only when no hint forces one and no neighbour already sits on the preferred side.
    const neighbours = incident.get(id)!.map(edge => other(edge, id)).filter(member => !onPath.has(member));
    const sides = !forced.has(id) && neighbours.every(member => sideOf.get(member) !== preferred) ? [preferred, -preferred] : [preferred];
    let choice: { side: number; band: number; centre: number } | undefined;
    for (let band = 1; band <= order.length && !choice; band++) for (const side of sides) {
      const centre = slot(side, band, target, size, low, high);
      if (centre !== undefined) { choice = { side, band, centre }; break; }
    }
    const { side, band, centre } = choice ?? { side: preferred, band: order.length + 1, centre: target };
    const key = `${side}:${band}`;
    bands.set(key, [...(bands.get(key) ?? []), { from: centre - size / 2, to: centre + size / 2 }]);
    sideOf.set(id, side);
    const offset = half + gap + depth(box) / 2 + (band - 1) * pitch;
    const b = line + side * offset;
    if (lr) { box.x = Math.round(centre - box.width / 2); box.y = Math.round(b - box.height / 2); }
    else { box.y = Math.round(centre - box.height / 2); box.x = Math.round(b - box.width / 2); }

    alongBounds(id, first, last);
    // Across: stay in the chosen band, never back on the main line.
    bounds.push(side > 0 ? { axis: acrossAxis, from: ids[0], to: id, gap: offset } : { axis: acrossAxis, from: id, to: ids[0], gap: offset });
  }
  return bounds;
}
