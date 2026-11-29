import { DRAW_RESOURCE_LIMITS as LIMITS, createWorkBudget, requireWorkBudget, resourceLimit, assertDerivedBox, assertDerivedPoints, assertDerivedSize, type WorkBudget } from '../limits.js';
import { measureText } from './text.js';
import type { Point, Size, Bounds, Box, LabelTypography, EdgeRoute, Diagnostic } from './types.js';
const EPSILON = 1e-6;
const pathPart = (id: string) => id.replace(/~/gu, '~0').replace(/\//gu, '~1');
const overlaps = (a: Bounds, b: Bounds) => a.left < b.right - EPSILON && b.left < a.right - EPSILON
  && a.top < b.bottom - EPSILON && b.top < a.bottom - EPSILON;
const boxAt = (center: Point, size: Size, padding = 0) => ({
  left: center[0] - size.width / 2 - padding,
  top: center[1] - size.height / 2 - padding,
  right: center[0] + size.width / 2 + padding,
  bottom: center[1] + size.height / 2 + padding,
});

export function estimateEdgeLabel(text: string, typography: LabelTypography) {
  const lines = text.split('\n');
  return {
    width: Math.ceil(lines.reduce((maximum, line) => Math.max(maximum, measureText(line, typography.fontSize)), 0)) + typography.paddingX,
    height: lines.length * typography.fontSize * typography.lineHeight + typography.paddingY,
  };
}

export function segmentEntersOpenBox([[x, y], [endX, endY]]: readonly [Point, Point], box: Bounds) {
  let low = 0, high = 1;
  for (const [origin, delta, minimum, maximum] of [
    [x, endX - x, box.left + EPSILON, box.right - EPSILON],
    [y, endY - y, box.top + EPSILON, box.bottom - EPSILON],
  ]) {
    if (minimum >= maximum) return false;
    if (Math.abs(delta) < EPSILON) {
      if (origin <= minimum || origin >= maximum) return false;
    } else {
      const first = (minimum - origin) / delta, second = (maximum - origin) / delta;
      low = Math.max(low, Math.min(first, second));
      high = Math.min(high, Math.max(first, second));
      if (low >= high) return false;
    }
  }
  return high - low > EPSILON;
}

/** Preflight exact sample allocation without constructing candidate records.
 * Retain the old accumulated distances even for fractional steps, but cap every
 * counting loop by the remaining route budget rather than float progress. */
export function candidateCenterCount(points: Point[], step: number, path = '/layout/labels') {
  if (!Number.isFinite(step) || step <= 0) resourceLimit(path, 'Label sampling step must be finite and positive.');
  if (points.length > LIMITS.listLength) resourceLimit(path, 'Route input exceeds the traversal budget.');
  assertDerivedPoints(points, path);
  const lengths: number[] = [], samples: number[] = [], appendEndpoints: boolean[] = [];
  let count = 0, total = 0;
  for (let index = 1; index < points.length; index++) {
    const length = Math.hypot(points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]);
    const estimate = Math.floor((length + EPSILON) / step) + 1, remaining = LIMITS.pathCandidates - count;
    if (!Number.isSafeInteger(estimate) || estimate > remaining + 2)
      resourceLimit(path, `A route needs more than ${LIMITS.pathCandidates} label candidates.`);
    let distance = 0, sampled = 0, lastDistance = total;
    for (let sample = 0; sample <= remaining; sample++) {
      if (distance > length + EPSILON) break;
      if (sample === remaining) resourceLimit(path, `A route needs more than ${LIMITS.pathCandidates} label candidates.`);
      sampled++; lastDistance = total + Math.min(distance, length); distance += step;
    }
    const append = Boolean(length && lastDistance < total + length - EPSILON);
    if (sampled + Number(append) > remaining)
      resourceLimit(path, `A route needs more than ${LIMITS.pathCandidates} label candidates.`);
    count += sampled + Number(append); total += length;
    lengths.push(length); samples.push(sampled); appendEndpoints.push(append);
    if (!Number.isFinite(total)) resourceLimit(path, 'Route length must remain finite.');
  }
  return {count, total, lengths, samples, appendEndpoints};
}
function candidateCenters(points: Point[], step: number, budget: WorkBudget, path: string) {
  const {count, total, lengths, samples, appendEndpoints} = candidateCenterCount(points, step, path);
  budget.charge('candidates', count, path);
  const result: { center: Point; distance: number; middleDistance: number; overflow: number }[] = [];
  let travelled = 0;
  for (let index = 0; index < lengths.length; index++) {
    const a = points[index], b = points[index + 1], length = lengths[index];
    for (let sample = 0, distance = 0; sample < samples[index]; sample++, distance += step) {
      const fraction = length ? Math.min(1, distance / length) : 0;
      result.push({overflow: 0, center: [a[0] + fraction * (b[0] - a[0]), a[1] + fraction * (b[1] - a[1])],
        distance: travelled + Math.min(distance, length),
        middleDistance: Math.abs(travelled + Math.min(distance, length) - total / 2)});
    }
    if (appendEndpoints[index])
      result.push({overflow: 0, center: [...b], distance: travelled + length, middleDistance: Math.abs(travelled + length - total / 2)});
    travelled += length;
  }
  return result.sort((a, b) => {budget.charge('comparisons', 1, path); return a.middleDistance - b.middleDistance || a.distance - b.distance;});
}

type LabelPlacementOptions = { step?: number; padding?: number; preferContent?: boolean };

/** Public operations always own a fresh finite budget. */
export function placeRouteLabels(boxes: Map<string, Box>, routes: Map<string, EdgeRoute>, sizes: Map<string, Size>, options: LabelPlacementOptions = {}) {
  return placeRouteLabelsWithBudget(boxes, routes, sizes, options, createWorkBudget());
}

/** Internal forwarding keeps the caller's genuine remaining balance. */
export function placeRouteLabelsWithBudget(boxes: Map<string, Box>, routes: Map<string, EdgeRoute>, sizes: Map<string, Size>,
  { step = 4, padding = 0, preferContent = false }: LabelPlacementOptions = {}, suppliedBudget: WorkBudget) {
  const budget = requireWorkBudget(suppliedBudget);
  if (!Number.isFinite(step) || step <= 0) resourceLimit('/layout/labels', 'Label sampling step must be finite and positive.');
  budget.list(boxes.size, '/layout/labels'); budget.list(routes.size, '/layout/labels');
  budget.charge('comparisons', routes.size * routes.size * 2, '/layout/labels');
  for (const [id, box] of boxes) assertDerivedBox(box, `/layout/labels/${pathPart(id)}`);
  for (const [id, size] of sizes) {assertDerivedSize(size.width, `/layout/labels/${pathPart(id)}`); assertDerivedSize(size.height, `/layout/labels/${pathPart(id)}`);}
  const compare = (path: string) => budget.charge('comparisons', 1, path);
  const cards = [...boxes].map(([id, box]) => ({ id, left: box.x, top: box.y, right: box.x + box.width, bottom: box.y + box.height }));
  const content = {
    left: Math.min(...cards.map(card => card.left)), top: Math.min(...cards.map(card => card.top)),
    right: Math.max(...cards.map(card => card.right)), bottom: Math.max(...cards.map(card => card.bottom)),
  };
  const placed: { edgeId: string; box: Bounds }[] = [];
  const centers = new Map<string, { center: Point; box: Bounds }>();
  const diagnostics: Diagnostic[] = [];
  const availability = new Map([...routes].map(([edgeId, route]) => {
    const path = `/layout/labels/${pathPart(edgeId)}`;
    const size = sizes.get(edgeId)!;
    const foreign = [...routes].filter(([id]) => id !== edgeId);
    let count = 0;
    for (const candidate of candidateCenters(route.points, step, budget, path)) {
      const box = boxAt(candidate.center, size, padding);
      if (!cards.some(card => {compare(path); return overlaps(box, card);})
        && !foreign.some(([, other]) => other.points.some((point, index) => {if (!index) return false; compare(path); return segmentEntersOpenBox([other.points[index - 1], point], box);}))) count++;
    }
    return [edgeId, count];
  }));
  const ordered = [...routes].sort(([leftId], [rightId]) => {
    compare("/layout/labels");
    const left = sizes.get(leftId)!, right = sizes.get(rightId)!;
    return availability.get(leftId)! - availability.get(rightId)!
      || right.width * right.height - left.width * left.height
      || leftId.localeCompare(rightId);
  });
  for (const [edgeId, route] of ordered) {
    const path = `/layout/labels/${pathPart(edgeId)}`;
    const size = sizes.get(edgeId)!;
    const foreign = [...routes].filter(([id]) => id !== edgeId);
    const candidates = candidateCenters(route.points, step, budget, path);
    for (const candidate of candidates) {
      const box = boxAt(candidate.center, size, padding);
      candidate.overflow = Math.max(0, content.left - box.left) + Math.max(0, box.right - content.right)
        + Math.max(0, content.top - box.top) + Math.max(0, box.bottom - content.bottom);
    }
    candidates.sort((left, right) => {compare(path); return (preferContent ? left.overflow - right.overflow : 0)
      || left.middleDistance - right.middleDistance || left.distance - right.distance;});
    const selected = candidates.find(candidate => {
      const box = boxAt(candidate.center, size, padding);
      return !cards.some(card => {compare(path); return overlaps(box, card);})
        && !placed.some(label => {compare(path); return overlaps(box, label.box);})
        && !foreign.some(([, other]) => other.points.some((point, index) => {if (!index) return false; compare(path); return segmentEntersOpenBox([other.points[index - 1], point], box);}));
    });
    if (!selected) {
      diagnostics.push({ code: 'LABEL_NO_SLOT', path: `/layout/labels/${pathPart(edgeId)}`, edgeId,
        message: 'No collision-free slot exists along this edge route; the route and label text were left unchanged.' });
      continue;
    }
    const box = boxAt(selected.center, size);
    placed.push({ edgeId, box: boxAt(selected.center, size, padding) });
    centers.set(edgeId, { center: selected.center, box });
  }
  return { centers, diagnostics };
}

function samePoint(left: Point, right: Point) {
  return Math.hypot(left[0] - right[0], left[1] - right[1]) < EPSILON;
}

function splitLongest(points: Point[]) {
  let longest = -1, index = 0;
  for (let cursor = 0; cursor < points.length - 1; cursor += 1) {
    const length = Math.hypot(points[cursor + 1][0] - points[cursor][0], points[cursor + 1][1] - points[cursor][1]);
    if (length > longest) { longest = length; index = cursor; }
  }
  if (longest <= EPSILON) return false;
  const middle: Point = [(points[index][0] + points[index + 1][0]) / 2, (points[index][1] + points[index + 1][1]) / 2];
  points.splice(index + 1, 0, middle);
  return true;
}

/** Public operations always own a fresh finite budget. */
export function excalidrawLabelPath(points: Point[], center: Point, maximumPoints = 17) {
  return excalidrawLabelPathWithBudget(points, center, maximumPoints, createWorkBudget());
}

/** Internal forwarding keeps the caller's genuine remaining balance. */
export function excalidrawLabelPathWithBudget(points: Point[], center: Point, maximumPoints: number, suppliedBudget: WorkBudget) {
  const budget = requireWorkBudget(suppliedBudget);
  budget.list(points.length, '/layout/routes'); budget.charge('values', points.length, '/layout/routes');
  assertDerivedPoints(points, '/layout/routes');
  if (!Number.isSafeInteger(maximumPoints) || maximumPoints < 1 || maximumPoints > LIMITS.listLength)
    resourceLimit('/layout/routes', 'The output point limit must be a bounded positive integer.');
  let nearest = { distance: Infinity, index: 0, point: points[0] };
  for (let index = 0; index < points.length - 1; index += 1) {
    const a = points[index], b = points[index + 1];
    const dx = b[0] - a[0], dy = b[1] - a[1], square = dx * dx + dy * dy || 1;
    const fraction = Math.max(0, Math.min(1, ((center[0] - a[0]) * dx + (center[1] - a[1]) * dy) / square));
    const point: Point = [a[0] + fraction * dx, a[1] + fraction * dy];
    const distance = Math.hypot(point[0] - center[0], point[1] - center[1]);
    if (distance < nearest.distance) nearest = { distance, index, point };
  }
  const projected = nearest.point;
  const left = points.slice(0, nearest.index + 1);
  const right = points.slice(nearest.index + 1);
  if (samePoint(left.at(-1)!, projected)) left.pop();
  if (right.length && samePoint(right[0], projected)) right.shift();
  if (Math.max(left.length, right.length) > (maximumPoints - 1) / 2)
    return {points: [...left, projected, ...right], labelCenter: projected, offset: nearest.distance, valid: false};
  while (left.length < right.length) {
    budget.charge('comparisons', left.length + 1, '/layout/routes');
    const working = [...left, projected];
    if (!splitLongest(working)) break;
    left.splice(0, left.length, ...working.slice(0, -1));
  }
  while (right.length < left.length) {
    budget.charge("comparisons", right.length + 1, "/layout/routes");
    const working = [projected, ...right];
    if (!splitLongest(working)) break;
    right.splice(0, right.length, ...working.slice(1));
  }
  const result = [...left, projected, ...right];
  return {
    points: result,
    labelCenter: projected,
    offset: nearest.distance,
    valid: result.length <= maximumPoints && left.length === right.length,
  };
}
