import { elementBounds, measureRoute, RouteGeometryError, type MeasuredRoute, type RouteBox, type RoutePoint } from './routeGeometry.js';
import { createWorkBudget, LayoutResourceError, DRAW_RESOURCE_LIMITS as LIMITS, resourceLimit, assertDerivedBox, assertDerivedPoints, type WorkBudget } from '../limits.js';
import { compileLayoutHints } from './layoutHints.js';
import { estimateEdgeLabel, segmentEntersOpenBox, fitZoomForBounds } from '../graph-layout/index.js';
import type { FitPolicy, Side } from '../graph-layout/types.js';
import type { DrawEdge, DrawingModel, DrawNode, SceneElementView } from '../scene/types.js';
import { defaultInitiators, EDGE_LABEL_TYPOGRAPHY } from './autoLayout/shared.js';

type LayoutModel = Pick<DrawingModel, 'nodes' | 'edges' | 'layout' | 'presentationProfile'>;
type MetricOptions = Readonly<{
  fitPolicy: Readonly<Omit<FitPolicy, 'maxSideDrop'> & { maxSideDrop?: number }>;
  labelBoxes?: ReadonlyMap<string, RouteBox> | null;
  budget?: WorkBudget;
}>;
type MetricNode = { id: string; box: RouteBox; node: DrawNode };
type MetricEdge = { id: string; edge: DrawEdge; points: RoutePoint[]; measured: MeasuredRoute; label: RouteBox };
type Endpoint = { route: MetricEdge; point: RoutePoint; partner: string };
type GridNeighbour = [index: number, length: number];
type GridGroup = { index: number; coordinate: number };

const EPSILON = 1e-6;
const ROW_EPSILON = 2;
const finite = (value: unknown): value is number => Number.isFinite(value);
const overlaps = (left: RouteBox, right: RouteBox) => left.left < right.right - EPSILON && right.left < left.right - EPSILON
  && left.top < right.bottom - EPSILON && right.top < left.bottom - EPSILON;
const center = (box: RouteBox): RoutePoint => [(box.left + box.right) / 2, (box.top + box.bottom) / 2];

function middlePoint(points: readonly RoutePoint[]): RoutePoint {
  const middle = Math.floor(points.length / 2);
  return points.length % 2
    ? points[middle]
    : [(points[middle - 1][0] + points[middle][0]) / 2, (points[middle - 1][1] + points[middle][1]) / 2];
}

function simplify(points: readonly RoutePoint[]) {
  const result: RoutePoint[] = [];
  for (const point of points) {
    const last = result[result.length - 1];
    if (last && Math.hypot(point[0] - last[0], point[1] - last[1]) < 0.5) continue;
    result.push(point);
    while (result.length >= 3) {
      const [a, b, c] = result.slice(-3);
      const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      if (Math.abs(cross) > EPSILON) break;
      result.splice(result.length - 2, 1);
    }
  }
  return result;
}

function sideOf(point: RoutePoint, node: MetricNode, partnerBox: RouteBox): Side {
  if (node.node?.kind === 'decision') {
    const [x, y] = center(node.box), dx = point[0] - x, dy = point[1] - y;
    return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'right' : 'left') : (dy >= 0 ? 'bottom' : 'top');
  }
  const distances: [Side, number][] = [
    ['left', Math.abs(point[0] - node.box.left)], ['right', Math.abs(point[0] - node.box.right)],
    ['top', Math.abs(point[1] - node.box.top)], ['bottom', Math.abs(point[1] - node.box.bottom)],
  ];
  distances.sort((left, right) => left[1] - right[1]);
  const minimum = distances[0][1];
  const candidates = distances.filter(([, value]) => Math.abs(value - minimum) <= 1);
  return candidates.find(([side]) => partnerBox && facesPartner(side, node.box, partnerBox))?.[0] || candidates[0][0];
}

function backSide(side: Side, own: RouteBox, other: RouteBox) {
  return (side === 'bottom' && other.bottom <= own.top) || (side === 'top' && other.top >= own.bottom)
    || (side === 'right' && other.right <= own.left) || (side === 'left' && other.left >= own.right);
}

function facesPartner(side: Side, own: RouteBox, other: RouteBox) {
  const [x, y] = center(own), [otherX, otherY] = center(other);
  const dot = ({ top: y - otherY, right: otherX - x, bottom: otherY - y, left: x - otherX })[side];
  return dot > EPSILON;
}

function requiredTopInitiators(model: LayoutModel, budget: WorkBudget) {
  const compiled = compileLayoutHints(model, budget);
  const explicitTop = new Set([...compiled.placements.values()].filter(item => item.place === 'top')
    .map(item => compiled.rows.find(item.node)));
  const explicitBottom = new Set([...compiled.placements.values()].filter(item => item.place === 'bottom')
    .map(item => compiled.rows.find(item.node)));
  const belowTargets = new Set(compiled.belowEdges.map(edge => edge.to));
  return defaultInitiators(model).filter(id => {
    if (compiled.sidePlacements.has(id)) return false;
    const root = compiled.rows.find(id);
    return explicitTop.has(root) || (!explicitBottom.has(root) && !belowTargets.has(root));
  });
}

function segmentClear(segment: readonly [RoutePoint, RoutePoint], obstacles: readonly RouteBox[], budget: WorkBudget) {
  return obstacles.every(box => {budget.charge('comparisons', 1, '/metrics/detour'); return !segmentEntersOpenBox(segment, box);});
}

function shortestOrthogonalLength(start: RoutePoint, end: RoutePoint, obstacles: readonly RouteBox[], budget: WorkBudget) {
  budget.list(obstacles.length, '/metrics/detour');
  const xs = [...new Set([start[0], end[0], ...obstacles.flatMap(box => [box.left, box.right])])];
  const ys = [...new Set([start[1], end[1], ...obstacles.flatMap(box => [box.top, box.bottom])])];
  if (ys.length && xs.length > LIMITS.metricPoints / ys.length)
    resourceLimit('/metrics/detour', `Detour measurement requires more than ${LIMITS.metricPoints} grid points.`);
  const points: RoutePoint[] = [];
  for (const x of xs) for (const y of ys) {
    if (obstacles.some(box => {budget.charge('comparisons', 1, '/metrics/detour'); return x > box.left + EPSILON && x < box.right - EPSILON
      && y > box.top + EPSILON && y < box.bottom - EPSILON;})) continue;
    points.push([x, y]);
  }
  const key = (point: RoutePoint) => `${point[0]}\u0000${point[1]}`;
  const byKey = new Map(points.map((point, index) => [key(point), index]));
  const startIndex = byKey.get(key(start)), endIndex = byKey.get(key(end));
  if (startIndex === undefined || endIndex === undefined) return Infinity;
  const neighbours = Array.from({ length: points.length }, (): GridNeighbour[] => []);
  const connect = (groups: ReadonlyMap<number, GridGroup[]>) => {
    for (const group of groups.values()) {
      group.sort((left, right) => {budget.charge('comparisons', 1, '/metrics/detour'); return left.coordinate - right.coordinate;});
      for (let index = 1; index < group.length; index += 1) {
        const a = group[index - 1].index, b = group[index].index;
        if (!segmentClear([points[a], points[b]], obstacles, budget)) continue;
        const length = Math.hypot(points[a][0] - points[b][0], points[a][1] - points[b][1]);
        neighbours[a].push([b, length]);
        neighbours[b].push([a, length]);
      }
    }
  };
  const byX = new Map<number, GridGroup[]>(), byY = new Map<number, GridGroup[]>();
  points.forEach((point, index) => {
    const column = byX.get(point[0]) ?? [], row = byY.get(point[1]) ?? [];
    column.push({ index, coordinate: point[1] });
    row.push({ index, coordinate: point[0] });
    byX.set(point[0], column);
    byY.set(point[1], row);
  });
  connect(byX); connect(byY);
  const distances = Array<number>(points.length).fill(Infinity);
  const visited = new Set<number>();
  distances[startIndex] = 0;
  while (visited.size < points.length) {
    let current = -1;
    for (let index = 0; index < points.length; index += 1) {
      budget.charge('comparisons', 1, '/metrics/detour');
      if (!visited.has(index) && (current < 0 || distances[index] < distances[current])) current = index;
    }
    if (current < 0 || !Number.isFinite(distances[current]) || current === endIndex) break;
    visited.add(current);
    for (const [next, length] of neighbours[current]) distances[next] = Math.min(distances[next], distances[current] + length);
  }
  return distances[endIndex];
}

/** Node-level C4 geometry metrics over a deterministic skeleton (guide excluded). */
export function inspectC4Layout(model: LayoutModel, skeleton: readonly SceneElementView[], options: MetricOptions) {
  const budget = options?.budget ?? createWorkBudget("inspection");
  try { return inspectWithinBudget(model, skeleton, options, budget); }
  catch (error) {
    if (!(error instanceof LayoutResourceError)) throw error;
    return {complete: false, limited: true, metrics: {}, diagnostics: error.diagnostics, unsupported: ['resource-budget']};
  }
}
function inspectWithinBudget(
  model: LayoutModel,
  skeleton: readonly SceneElementView[],
  { fitPolicy, labelBoxes = null }: MetricOptions,
  budget: WorkBudget,
) {
  budget.list(skeleton.length, '/metrics/elements');
  budget.list(model.nodes.length, '/metrics/nodes'); budget.list(model.edges.length, '/metrics/edges');
  budget.charge('values', skeleton.length + model.nodes.length + model.edges.length, '/metrics');
  const nodeModel = new Map(model.nodes.map(node => [node.id, node]));
  const edgeModel = new Map(model.edges.map(edge => [edge.id, edge]));
  const nodes = new Map<string, MetricNode>(), nodeCounts = new Map<string, number>();
  const edges: MetricEdge[] = [], edgeCounts = new Map<string, number>();
  const unsupported: string[] = [];
  for (const element of skeleton) {
    const mapping = element?.part;
    if (mapping?.kind === 'node' && mapping.role === 'shape') {
      nodeCounts.set(mapping.subjectId, (nodeCounts.get(mapping.subjectId) || 0) + 1);
      const node = nodeModel.get(mapping.subjectId);
      if (!node || !finite(element.x) || !finite(element.y) || !finite(element.width) || !finite(element.height)) {
        unsupported.push(`node:${mapping.subjectId}:invalid`);
      } else {
        const box = { x: element.x, y: element.y, width: element.width, height: element.height };
        assertDerivedBox(box, `/metrics/nodes/${mapping.subjectId}`);
        nodes.set(mapping.subjectId, { id: mapping.subjectId, box: elementBounds(box), node });
      }
    }
    if (mapping?.kind === 'edge' && mapping.role === 'arrow') {
      edgeCounts.set(mapping.subjectId, (edgeCounts.get(mapping.subjectId) || 0) + 1);
      const edge = edgeModel.get(mapping.subjectId);
      if (!edge || ![element.x, element.y].every(Number.isFinite)
        || !Array.isArray(element.points) || element.points.length < 2 || element.points.length > 256
        || element.points.some(point => !Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite))) {
        unsupported.push(`edge:${mapping.subjectId}:invalid`);
        continue;
      }
      const points = element.points.map((point): RoutePoint => [element.x + point[0], element.y + point[1]]);
      if (points.some(point => !point.every(Number.isFinite))) {
        unsupported.push(`edge:${mapping.subjectId}:invalid`);
        continue;
      }
      assertDerivedPoints(points, `/metrics/edges/${mapping.subjectId}`, budget);
      let measured;
      try { measured = measureRoute(element, {budget,path:`/metrics/edges/${mapping.subjectId}`}); }
      catch (error) { if (!(error instanceof RouteGeometryError)) throw error; unsupported.push(`edge:${mapping.subjectId}:invalid`); continue; }
      const labelCenter = measured.kind === 'native-curve' ? measured.pointAt(0.5) : middlePoint(points);
      budget.text(element.label?.text || '', '/metrics/labels');
      const labelSize = estimateEdgeLabel(element.label?.text || '', EDGE_LABEL_TYPOGRAPHY);
      edges.push({ id: mapping.subjectId, edge, points, measured,
        label: labelBoxes?.get(mapping.subjectId) ?? {
          left: labelCenter[0] - labelSize.width / 2,
          top: labelCenter[1] - labelSize.height / 2,
          right: labelCenter[0] + labelSize.width / 2,
          bottom: labelCenter[1] + labelSize.height / 2,
        } });
    }
  }
  for (const id of nodeModel.keys()) {
    if (!nodeCounts.has(id)) unsupported.push(`node:${id}:missing`);
    else if (nodeCounts.get(id) !== 1) unsupported.push(`node:${id}:duplicate`);
  }
  for (const id of edgeModel.keys()) {
    if (!edgeCounts.has(id)) unsupported.push(`edge:${id}:missing`);
    else if (edgeCounts.get(id) !== 1) unsupported.push(`edge:${id}:duplicate`);
  }
  budget.charge('comparisons', nodes.size * edges.length * 40 + edges.length * edges.length * 40, '/metrics');
  const metrics = {
    sharedEndpointPairs: 0,
    edgeForeignCardIntersections: 0,
    backExits: 0,
    backEntries: 0,
    nonFacingEnds: 0,
    detourMax: 0,
    detourNoCorridor: 0,
    labelCardOverlaps: 0,
    labelLabelOverlaps: 0,
    labelForeignEdgeOverlaps: 0,
    bendsTotal: 0,
    bendsMax: 0,
    edgesOverBendLimit: 0,
    initiatorsOnTop: true,
    fit: fitZoomForBounds(null, fitPolicy),
  };
  const diagnostics: { metric: keyof typeof metrics; ids: string[] }[] = [];
  const note = (metric: keyof typeof metrics, ids: string[]) => {
    if (diagnostics.length >= LIMITS.diagnostics) resourceLimit('/metrics', 'Measurement diagnostic budget exhausted.');
    diagnostics.push({metric, ids});
  };
  const endpoints = new Map<string, Endpoint[]>([...nodes.keys()].map(id => [id, []]));
  for (const route of edges) {
    endpoints.get(route.edge.from)?.push({ route, point: route.points[0], partner: route.edge.to });
    endpoints.get(route.edge.to)?.push({ route, point: route.points[route.points.length - 1], partner: route.edge.from });
  }
  for (const [nodeId, list] of endpoints) for (let left = 0; left < list.length; left += 1) for (let right = left + 1; right < list.length; right += 1) {
    const a = list[left], b = list[right];
    if (a.partner === b.partner) continue;
    if (Math.hypot(a.point[0] - b.point[0], a.point[1] - b.point[1]) < 8) {
      metrics.sharedEndpointPairs += 1;
      note('sharedEndpointPairs', [nodeId, a.route.id, b.route.id]);
    }
  }
  const bendLimit = model.layout?.family === 'decision' ? 3 : 2;
  for (const route of edges) {
    const source = nodes.get(route.edge.from), target = nodes.get(route.edge.to);
    if (!source || !target) continue;
    for (const node of nodes.values()) {
      if (node.id === source.id || node.id === target.id) continue;
      if (route.measured.intersectsBox(node.box)) {
        metrics.edgeForeignCardIntersections += 1;
        note('edgeForeignCardIntersections', [route.id, node.id]);
      }
    }
    const start = route.points[0], end = route.points[route.points.length - 1];
    const sourceSide = sideOf(start, source, target.box), targetSide = sideOf(end, target, source.box);
    if (backSide(sourceSide, source.box, target.box)) { metrics.backExits += 1; note('backExits', [route.id, sourceSide]); }
    if (backSide(targetSide, target.box, source.box)) { metrics.backEntries += 1; note('backEntries', [route.id, targetSide]); }
    if (route.edge.from !== route.edge.to && !facesPartner(sourceSide, source.box, target.box)) {
      metrics.nonFacingEnds += 1; note('nonFacingEnds', [route.id, 'source', sourceSide]);
    }
    if (route.edge.from !== route.edge.to && !facesPartner(targetSide, target.box, source.box)) {
      metrics.nonFacingEnds += 1; note('nonFacingEnds', [route.id, 'target', targetSide]);
    }
    const shortest = shortestOrthogonalLength(start, end, [...nodes.values()]
      .filter(node => node.id !== source.id && node.id !== target.id).map(node => node.box), budget);
    if (!Number.isFinite(shortest) || shortest < EPSILON) {
      metrics.detourNoCorridor += 1;
      note('detourNoCorridor', [route.id]);
    } else {
      const detour = Math.max(1, route.measured.length / shortest);
      metrics.detourMax = Math.max(metrics.detourMax, detour);
      if (detour > 1.6 + EPSILON) note('detourMax', [route.id, detour.toFixed(3)]);
    }
    const bends = route.measured.kind === 'native-curve' ? 0 : Math.max(0, simplify(route.points).length - 2);
    metrics.bendsTotal += bends;
    metrics.bendsMax = Math.max(metrics.bendsMax, bends);
    if (bends > bendLimit) { metrics.edgesOverBendLimit += 1; note('edgesOverBendLimit', [route.id, String(bends)]); }
    for (const node of nodes.values()) if (overlaps(route.label, node.box)) {
      metrics.labelCardOverlaps += 1;
      note('labelCardOverlaps', [route.id, node.id]);
    }
    for (const foreign of edges) if (foreign !== route && foreign.measured.intersectsBox(route.label)) {
      metrics.labelForeignEdgeOverlaps += 1;
      note('labelForeignEdgeOverlaps', [route.id, foreign.id]);
    }
  }
  for (let left = 0; left < edges.length; left += 1) for (let right = left + 1; right < edges.length; right += 1) {
    if (overlaps(edges[left].label, edges[right].label)) {
      metrics.labelLabelOverlaps += 1;
      note('labelLabelOverlaps', [edges[left].id, edges[right].id]);
    }
  }
  const initiators = requiredTopInitiators(model, budget);
  const topCenter = nodes.size ? Math.min(...[...nodes.values()].map(node => center(node.box)[1])) : Infinity;
  const misplaced = initiators.filter(id => {
    const node = nodes.get(id);
    return !node || Math.abs(center(node.box)[1] - topCenter) > ROW_EPSILON;
  });
  metrics.initiatorsOnTop = misplaced.length === 0;
  if (misplaced.length) note('initiatorsOnTop', misplaced);
  const xs = [], ys = [];
  for (const node of nodes.values()) { xs.push(node.box.left, node.box.right); ys.push(node.box.top, node.box.bottom); }
  for (const route of edges) {
    xs.push(route.measured.bounds.left, route.measured.bounds.right); ys.push(route.measured.bounds.top, route.measured.bounds.bottom);
    xs.push(route.label.left, route.label.right); ys.push(route.label.top, route.label.bottom);
  }
  if (xs.length) metrics.fit = Number(fitZoomForBounds({
    minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys),
  }, fitPolicy).toFixed(3));
  metrics.detourMax = Number(metrics.detourMax.toFixed(3));
  return { complete: unsupported.length === 0, metrics, diagnostics, unsupported };
}
