import type { CompiledConstraints, Constraint, Side } from '../graph-layout/types.js';
import type { WorkBudget } from '../limits.js';
import type { DrawingModel, DrawLayoutInput } from '../scene/types.js';
import type { SourceDiagnostic, SourceReporter } from '../source/types.js';
import { createWorkBudget, requireWorkBudget, DRAW_RESOURCE_LIMITS as LIMITS, resourceLimit } from '../limits.js';
import { isDiagramPresentationProfile } from './profiles.js';
import { compileConstraintsWithBudget } from '../graph-layout/constraints.js';

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const pathPart = (value: unknown) => String(value).replace(/~/gu, '~0').replace(/\//gu, '~1');
const at = (path: string, value: unknown) => `${path}/${pathPart(value)}`;

/** Ineffective legacy settings stay readable, but must be visible to authors. */
export function ineffectiveLayoutDiagnostics(layout: Partial<Pick<DrawLayoutInput, 'nodeHints' | 'family' | 'direction'>> = {}, path = '/layout') {
  const diagnostics = [];
  for (const [id, hint] of Object.entries(layout.nodeHints ?? {})) {
    if (Object.hasOwn(hint, 'rank')) diagnostics.push({
      code: 'NODE_RANK_IGNORED', path: at(at(at(path, 'nodeHints'), id), 'rank'),
      message: 'nodeHints.rank has no effect. Remove rank; use lane/order for component or sequence, or layout.hints for semantic or decision placement.',
    });
  }
  if (layout.family === 'sequence' && Object.hasOwn(layout, 'direction')) diagnostics.push({
    code: 'SEQUENCE_DIRECTION_IGNORED', path: at(path, 'direction'),
    message: 'Sequence direction has no effect. Remove direction; participants use lane/order and messages use semantic edge.order.',
  });
  return diagnostics;
}

type HintValidation = {
  hints?: unknown;
  nodeIds: Iterable<unknown>;
  family?: string;
  direction?: string;
  presentationProfile?: string;
  path?: string;
  report: SourceReporter;
  budget?: WorkBudget;
};
export type Alignment = { axis: 'row' | 'column'; ids: string[]; index: number };
type HintConstraints = CompiledConstraints & {
  alignments: (Alignment & { sourceIndices: number[] })[];
  mainPath?: string[];
};

function inspect({ hints, nodeIds, family, direction = 'TB', presentationProfile, path, report: emit, budget }:
  HintValidation & { path: string; budget: WorkBudget }): HintConstraints {
  let diagnosticCount = 0;
  const report = (code: string, location: string, message: string) => {
    if (++diagnosticCount > LIMITS.diagnostics) resourceLimit(location, 'Hint diagnostics exceed the operation budget.');
    emit(code, location, message);
  };
  // Admission can inspect an already-invalid model or view. The node-list
  // owner reports invalid identities; the geometry compiler accepts a clean set.
  const suppliedIds: unknown[] = [];
  for (const id of nodeIds) {
    budget.list(suppliedIds.length + 1, path);
    budget.charge('values', 1, path);
    suppliedIds.push(id);
  }
  const ids = [...new Set(suppliedIds.filter((id): id is string => typeof id === 'string' && id.length > 0))];
  const known = new Set(ids);
  const forms: Constraint[] = [], alignments: Alignment[] = [];
  let mainPath: string[] | undefined;
  const screen = isDiagramPresentationProfile(presentationProfile);
  const supplied = hints !== undefined;
  if (!supplied) hints = [];
  if (!Array.isArray(hints)) {
    report('INVALID_HINT', path, 'Layout hints must be an array.');
    return { ...compileConstraintsWithBudget(ids, forms, budget, screen), alignments: [], valid: false };
  }
  budget.list(hints.length, path);
  budget.charge("values", hints.length, path);
  let valid = true;
  if (supplied && !['semantic', 'decision'].includes(family!)) {
    report('HINT_UNSUPPORTED_FOR_FAMILY', path, 'Layout hints are supported only for semantic and decision views.');
    valid = false;
  }
  if (hints.length > 4 * suppliedIds.length) {
    report('HINT_LIMIT', path, `At most ${4 * suppliedIds.length} hints are allowed for ${suppliedIds.length} nodes.`);
    valid = false;
  }
  const supported = new Set(['node', 'place', 'row', 'column', 'lane', 'mainPath', 'below', 'rightOf']);
  const visitId = (value: unknown, itemPath: string): value is string => {
    if (typeof value !== 'string' || !known.has(value)) {
      report('UNKNOWN_HINT_NODE', itemPath, `Hint node ${String(value)} is outside this view.`);
      valid = false;
      return false;
    }
    return true;
  };
  for (const [index, hint] of hints.slice(0, 4 * suppliedIds.length).entries()) {
    const itemPath = at(path, index);
    if (!isRecord(hint)) {
      report('INVALID_HINT', itemPath, 'Each layout hint must be an object.');
      valid = false;
      continue;
    }
    for (const key of Object.keys(hint)) if (!supported.has(key)) {
      report('HINT_UNKNOWN_FIELD', at(itemPath, key), 'The hint field is not supported by layout hints version 2.');
      valid = false;
    }
    const keys = Object.keys(hint).filter(key => supported.has(key));
    let form;
    if (keys.length === 1 && ['row', 'column', 'lane', 'mainPath'].some(key => Object.hasOwn(hint, key))) form = keys[0];
    else if (keys.length === 2 && Object.hasOwn(hint, 'node')) {
      const detail = keys.find(key => key !== 'node');
      if (['place', 'below', 'rightOf'].includes(detail!)) form = detail;
    }
    if (!form) {
      report('HINT_CONFLICT', itemPath, 'Use exactly one hint form: {row}, {column}, {lane}, {mainPath}, {node, place}, {node, below}, or {node, rightOf}.');
      valid = false;
      continue;
    }
    if (form === 'row' || form === 'column' || form === 'lane' || form === 'mainPath') {
      const members = hint[form], axis = (form === 'lane' || form === 'mainPath') ? (direction === 'LR' ? 'row' : 'column') : form;
      if (!Array.isArray(members) || members.length < 2 || members.length > ids.length) {
        report('INVALID_HINT', at(itemPath, form), `A ${form} must contain 2–${ids.length} node IDs in screen order.`);
        valid = false;
        continue;
      }
      budget.list(members.length, at(itemPath, form));
      budget.charge("values", members.length, at(itemPath, form));
      const seen = new Set();
      let alignmentValid = true;
      for (const [memberIndex, id] of members.entries()) {
        const knownMember = visitId(id, at(at(itemPath, form), memberIndex));
        alignmentValid = alignmentValid && knownMember;
        if (seen.has(id)) {
          report('HINT_CONFLICT', at(at(itemPath, form), memberIndex), `Node ${String(id)} is repeated in one ${form}.`);
          valid = false;
          alignmentValid = false;
        }
        seen.add(id);
      }
      if (alignmentValid) {
        alignments.push({ axis, ids: [...members] as string[], index });
        if (form === 'mainPath') {
          if (mainPath) { report('HINT_CONFLICT', itemPath, 'Declare at most one main path.'); valid = false; }
          else mainPath = [...members] as string[];
        }
      }
      continue;
    }
    if (!visitId(hint.node, at(itemPath, 'node'))) continue;
    if (form === 'place') {
      if (!['top', 'bottom', 'left', 'right'].includes(hint.place as string)) {
        report('INVALID_HINT', at(itemPath, 'place'), 'place must be top, bottom, left or right.');
        valid = false;
        continue;
      }
      forms.push({ type: 'place', node: hint.node, place: hint.place as Side, index });
      continue;
    }
    if (!visitId(hint[form], at(itemPath, form))) continue;
    const relative = { node: hint.node, other: hint[form] as string, index };
    forms.push(screen
      ? { type: 'order', axis: form === 'rightOf' ? 'x' : 'y', ...relative }
      : { type: form as 'below' | 'rightOf', ...relative });
  }

  const mergedAlignments = (['row', 'column'] as const).flatMap(axis => {
    const source = alignments.filter(item => item.axis === axis), parent = new Map<string, string>();
    const find = (id: string): string => {
      if (!parent.has(id)) parent.set(id, id);
      if (parent.get(id) !== id) parent.set(id, find(parent.get(id)!));
      return parent.get(id)!;
    };
    const union = (left: string, right: string) => { const a = find(left), b = find(right); if (a !== b) parent.set(b, a); };
    for (const item of source) for (const id of item.ids.slice(1)) union(item.ids[0], id);
    const components = new Map<string, Set<string>>();
    for (const id of parent.keys()) {
      const root = find(id);
      if (!components.has(root)) components.set(root, new Set());
      components.get(root)!.add(id);
    }
    return [...components.values()].map(component => {
      const adjacency = new Map([...component].map(id => [id, new Set<string>()]));
      const indegree = new Map([...component].map(id => [id, 0]));
      const members = source.filter(item => item.ids.some(id => component.has(id)));
      for (const item of members) for (let index = 1; index < item.ids.length; index += 1) {
        const left = item.ids[index - 1], right = item.ids[index];
        if (adjacency.get(left)!.has(right)) continue;
        adjacency.get(left)!.add(right); indegree.set(right, indegree.get(right)! + 1);
      }
      const ready = [...component].filter(id => indegree.get(id) === 0).sort((left, right) => ids.indexOf(left) - ids.indexOf(right));
      const ordered = [];
      for (let cursor = 0; cursor < ready.length; cursor += 1) {
        const current = ready[cursor]; ordered.push(current);
        for (const next of adjacency.get(current)!) {
          indegree.set(next, indegree.get(next)! - 1);
          if (indegree.get(next) === 0) ready.push(next);
        }
      }
      const index = Math.min(...members.map(item => item.index));
      if (ordered.length !== component.size) {
        report('HINT_CONFLICT', at(path, index), `${axis} ordering constraints must be acyclic.`);
        valid = false;
        for (const id of component) if (!ordered.includes(id)) ordered.push(id);
      }
      return { axis, ids: ordered, index, sourceIndices: members.map(item => item.index) };
    });
  });
  for (const alignment of mergedAlignments) {
    if (screen || alignment.axis === 'row') forms.push({ type: screen ? alignment.axis : 'row', ids: [...alignment.ids], index: alignment.index });
    else for (let memberIndex = 1; memberIndex < alignment.ids.length; memberIndex += 1) {
      forms.push({ type: 'below', node: alignment.ids[memberIndex], other: alignment.ids[memberIndex - 1], index: alignment.index });
    }
  }

  const pairKey = (left: string, right: string) => left < right ? `${left}\u0000${right}` : `${right}\u0000${left}`;
  // Each unordered pair creates a string and a Set reference. Reserve all
  // alignment allocations/work before materializing either Set. The list bound
  // makes the pair product safe; charge() also rejects unsafe text arithmetic.
  for (const alignment of mergedAlignments) {
    const count = alignment.ids.length, location = at(path, alignment.index);
    budget.list(count, location);
    const pairs = count % 2 ? count * ((count - 1) / 2) : (count / 2) * (count - 1);
    const textUnits = (count - 1) * alignment.ids.reduce((sum, id) => sum + id.length, 0) + pairs;
    budget.charge('values', pairs * 2, location);
    budget.charge('textUnits', textUnits, location);
    budget.charge('comparisons', pairs * (alignment.axis === 'row' ? 2 : 1), location);
  }
  const rowPairs = new Set<string>(), columnPairs = new Set<string>();
  for (const alignment of mergedAlignments) for (let left = 0; left < alignment.ids.length; left += 1) {
    for (let right = left + 1; right < alignment.ids.length; right += 1) {
      (alignment.axis === 'row' ? rowPairs : columnPairs).add(pairKey(alignment.ids[left], alignment.ids[right]));
    }
  }
  for (const key of rowPairs) if (columnPairs.has(key)) {
    const alignment = mergedAlignments.find(item => item.ids.some(id => key.includes(id)) && item.axis === 'column');
    report('HINT_CONFLICT', at(path, alignment?.index ?? 0), 'The same nodes cannot share both a hard row and a hard column.');
    valid = false;
  }

  const compiled = compileConstraintsWithBudget(ids, forms, budget, screen);
  const limits = [];
  for (const side of ['left', 'right']) {
    const members = [...compiled.sidePlacements.values()].filter(form => form.place === side);
    if (members.length > 4) {
      limits.push({ code: 'HINT_LIMIT', index: members[4].index, message: `At most four nodes may occupy the ${side} column.` });
      valid = false;
    }
  }
  // Map admission limits historically follow duplicate-place findings and
  // precede the remaining geometric conflicts. Preserve that diagnostic order.
  const placed = new Set(), duplicateIndices = new Set();
  for (const form of forms.filter(item => item.type === 'place')) {
    if (placed.has(form.node)) duplicateIndices.add(form.index);
    placed.add(form.node);
  }
  const diagnostics = compiled.diagnostics.map(({ code, path: location, message }) => ({
    code, index: Number(location.split('/').at(-1)), message,
  }));
  let afterDuplicates = diagnostics.findIndex(item => !duplicateIndices.has(item.index));
  if (afterDuplicates === -1) afterDuplicates = diagnostics.length;
  diagnostics.splice(afterDuplicates, 0, ...limits);
  for (const item of diagnostics) report(item.code, at(path, item.index), item.message);
  return { ...compiled, alignments: mergedAlignments, ...(mainPath ? { mainPath } : {}), valid: valid && compiled.valid };
}

/** Fail-closed version-2 hint validation shared by model and chain admission. */
export function validateLayoutHints(options: HintValidation) {
  const {hints, nodeIds, family, direction, presentationProfile, path = '/layout/hints', report} = options;
  const suppliedBudget = options.budget;
  const budget = suppliedBudget === undefined ? createWorkBudget('inspection') : requireWorkBudget(suppliedBudget);
  return inspect({ hints, nodeIds, family, direction, presentationProfile, path, report, budget });
}

/** Compile already-admitted hints to row/order/rank constraints for placement. */
export function compileLayoutHints(model: Pick<DrawingModel, 'presentationProfile'> & {
  nodes: readonly { id: string }[];
  layout?: Partial<DrawLayoutInput>;
}, _internalBudget?: WorkBudget) {
  const suppliedBudget = _internalBudget;
  const budget = suppliedBudget === undefined ? createWorkBudget() : requireWorkBudget(suppliedBudget);
  budget.list(model.nodes.length, "/nodes");
  const diagnostics: SourceDiagnostic[] = [];
  const result = inspect({
    hints: model.layout?.hints,
    nodeIds: model.nodes.map(node => node.id),
    family: model.layout?.family,
    direction: model.layout?.direction,
    presentationProfile: model.presentationProfile,
    path: '/layout/hints',
    budget,
    report: (code, path, message) => diagnostics.push({ code, path, message }),
  });
  return { ...result, diagnostics };
}
