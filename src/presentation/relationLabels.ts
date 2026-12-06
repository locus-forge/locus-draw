import { isModernProfile } from './profiles.js';
import { matchesPresentationFont } from "../scene/handwritten.js";
import type { Box, EdgeRoute, Position } from '../graph-layout/types.js';
import type { DrawEdge, DrawLayoutInput, DrawingModel, LabelAnchor, SceneElementView } from '../scene/types.js';
import type { RelationShape, SourceDiagnostic, SourcePort, SourceSide } from '../source/types.js';
import { effectiveRelationShape } from '../source/relationShapes.js';
import { createWorkBudget, requireWorkBudget, pairSearchBudget, PairComparisonLimit, LayoutResourceError, resourceLimit, assertDerivedBox, assertDerivedPoints, type WorkBudget } from '../limits.js';
import { C4_REFERENCE_PROFILE, EDITORIAL_V5_PROFILE, hasEditorialCardOptions, diagramRouting, routePaint, isDiagramPresentationProfile, relationPresentation } from './profiles.js';
import { nativeTextWidth, renderedTextWidth } from './cards/text.js';
import { paintedTextObstacle } from './layoutDiagnostics.js';
import { absoluteRoutePoints as routeEndpoints, measureRoute, terminalHead, terminalApproach, strokeRadius, headTouchesBox, paintedRouteTouchesBox, type RoutePaint, routeSegments, matchesRouteShape, segmentEntersBox, segmentTouchesBox,
  curveQuality, curvePairQuality, type MeasuredRoute, type RouteBox, type RoutePoint } from './routeGeometry.js';
import { DrawSceneError, relationRouteRepair, curveReadabilityRepair, curveLabelSlotRepair } from './errors.js';
import { recallRoutes, type RouteHistory } from './routeHistory.js';
export {distanceBoxToPolyline} from './routeGeometry.js';

const resourcePath = (budget: WorkBudget, id = '') => `${budget.purpose === 'inspection' ? '/inspection' : '/layout'}/labels/${String(id).replace(/~/g, '~0').replace(/\//g, '~1')}`;
const update = (element: SceneElementView, changes: Partial<SceneElementView>): SceneElementView => ({...element,...changes});
type LabelModel = Pick<DrawingModel, 'presentationProfile' | 'handwritten' | 'savedLegacyBullets'>;
type RouteModel = LabelModel & {layout: Pick<DrawLayoutInput, 'routes' | 'presentation' | 'grid'>};
type LabelEdge = {id: string; displayText: DrawEdge['displayText'] | undefined};
type RouteEdge = Pick<DrawEdge, 'from' | 'to'> & LabelEdge;
type EdgeEndpoints = Pick<RouteEdge, 'id' | 'from' | 'to'>;
type RouteSides = Pick<EdgeRoute, 'sourceSide' | 'targetSide'>;
type Points = number[][];
type PointInput = readonly number[];
type Boxes = ReadonlyMap<string, Box>;
type Routes = ReadonlyMap<string, Points>;
type Ports = {from?: SourcePort; to?: SourcePort};
type SizedElement = SceneElementView & Box;
type RoutedElement = SceneElementView & {points: RoutePoint[]};
type BoundEndpoint = SceneElementView['startBinding'];
type BridgeObstacles = {boxes: readonly Box[]; text: readonly Box[]};
type EndpointCorridors = {
  sourceBox: Box;
  targetBox: Box;
  sourcePort: number[];
  targetPort: number[];
  sourceSide: SourceSide;
  targetSide: SourceSide;
  bridgeObstacles?: BridgeObstacles | (() => BridgeObstacles) | null;
};

export type AreaBoundary = readonly [PointInput, PointInput];
export interface RelationLabelMetrics {
  text: string;
  fontSize: number;
  fontFamily: number;
  width: number;
  legacyWidth: number;
  typography?: true;
  legacyBullets?: true;
  height: number;
}
export interface RelationLabelGeometry {
  text: string;
  fontSize: number;
  fontFamily: number;
  anchor: LabelAnchor;
  box: Box;
  noSlot?: boolean;
}
type RelationPair = {points: Points; label: RelationLabelGeometry | null};
type PairOptions = {previous?: Points; diagnostics?: SourceDiagnostic[]; remainingRelations?: number; deferLabel?: boolean};

const LABEL_SIDES: readonly LabelAnchor['side'][] = ['above', 'below', 'right', 'left'];
const ROUNDED_RADIUS = 16;

const edgeShape = (model: RouteModel, id: string) => effectiveRelationShape(relationPresentation(model, id), diagramRouting(model));
// Shape each candidate before any obstacle or label decision.
const candidatePoints = (points: Points, shape: RelationShape, budget: WorkBudget, path: string) => shape === 'rounded' ? rounded(points, budget, path) : points;
const metricCaches = new WeakMap<WorkBudget, WeakMap<Points, Map<string, MeasuredRoute>>>();
function measuredPoints(points: Points, shape: RelationShape, budget: WorkBudget, path: string, paint?: RoutePaint): MeasuredRoute {
  let cache = metricCaches.get(budget);
  if (!cache) metricCaches.set(budget, cache = new WeakMap());
  let shapes = cache.get(points);
  if (!shapes) cache.set(points, shapes = new Map());
  const key = paint ? [shape, paint.endArrowhead, paint.strokeWidth, paint.strokeStyle].join('/') : shape;
  if (!shapes.has(key)) shapes.set(key, measureRoute({x:0,y:0,points,angle:0,roughness:0,
    roundness:shape === 'curved' ? {type:2} : null}, {budget,path,lazy:true,paint}));
  return shapes.get(key)!;
}
function boundaryToward(box: Box, target: PointInput): RoutePoint {
  const center: RoutePoint = [box.x + box.width / 2, box.y + box.height / 2];
  const dx = target[0] - center[0], dy = target[1] - center[1];
  const factor = Math.min(dx ? box.width / 2 / Math.abs(dx) : Infinity, dy ? box.height / 2 / Math.abs(dy) : Infinity);
  return Number.isFinite(factor) ? [center[0] + dx * factor, center[1] + dy * factor] : center;
}
function directEndpoints(source: Box, target: Box, ports: Ports | undefined, gridNeighbour = false): [RoutePoint, RoutePoint] {
  const sourceCenter = [source.x + source.width / 2, source.y + source.height / 2];
  const targetCenter = [target.x + target.width / 2, target.y + target.height / 2];
  if (!ports?.from && !ports?.to) {
    const top = Math.max(source.y, target.y), bottom = Math.min(source.y + source.height, target.y + target.height);
    const left = Math.max(source.x, target.x), right = Math.min(source.x + source.width, target.x + target.width);
    if (top < bottom && (source.x + source.width <= target.x || target.x + target.width <= source.x)) {
      const bandTop = Math.max(source.y + source.height * 0.1, target.y + target.height * 0.1), bandBottom = Math.min(source.y + source.height * 0.9, target.y + target.height * 0.9);
      const midpoint = (top + bottom) / 2;
      const y = gridNeighbour ? Math.max(bandTop, Math.min(bandBottom, midpoint)) : midpoint;
      if (y >= bandTop && y <= bandBottom) {
        return sourceCenter[0] < targetCenter[0] ? [[source.x + source.width, y], [target.x, y]]
          : [[source.x, y], [target.x + target.width, y]];
      }
    }
    if (left < right && (source.y + source.height <= target.y || target.y + target.height <= source.y)) {
      const x = (left + right) / 2;
      if (x >= Math.max(source.x + source.width * 0.1, target.x + target.width * 0.1)
        && x <= Math.min(source.x + source.width * 0.9, target.x + target.width * 0.9)) {
        return sourceCenter[1] < targetCenter[1] ? [[x, source.y + source.height], [x, target.y]]
          : [[x, source.y], [x, target.y + target.height]];
      }
    }
  }
  const start = ports?.from ? portPoint(source, ports.from) : boundaryToward(source, ports?.to ? portPoint(target, ports.to) : targetCenter);
  const end = ports?.to ? portPoint(target, ports.to) : boundaryToward(target, ports?.from ? start : sourceCenter);
  return [start, end];
}

export const edgeGroupId = (edge: Pick<DrawEdge, 'id'>) => `lm:edge-group:${encodeURIComponent(edge.id)}`;
function finiteRoute<T extends SceneElementView>(arrow: T | undefined): arrow is T & RoutedElement {
  const points = arrow?.points;
  if (!Array.isArray(points) || points.length < 2 || points.length > 256) return false;
  for (let index = 0; index < points.length; index++) {
    const point = points[index];
    if (!Object.hasOwn(points, index) || !Array.isArray(point) || point.length !== 2
      || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) return false;
  }
  return true;
}
const validAnchor = (anchor: LabelAnchor | undefined): anchor is LabelAnchor => !! anchor && Number.isFinite(anchor.at) && anchor.at >= 0.1 && anchor.at <= 0.9
  && ['above', 'below', 'left', 'right'].includes(anchor.side) && Number.isFinite(anchor.gap) && anchor.gap >= 8 && anchor.gap <= 24;

export function relationLabelText(input: LabelModel, edge: LabelEdge): string | null | undefined {
  return isDiagramPresentationProfile(input.presentationProfile) ? edge.displayText : null;
}

function portPoint(box: Box, port: SourcePort): RoutePoint {
  const at = port?.at ?? 0.5;
  if (port?.side === 'top') return [box.x + box.width * at, box.y];
  if (port?.side === 'right') return [box.x + box.width, box.y + box.height * at];
  if (port?.side === 'bottom') return [box.x + box.width * at, box.y + box.height];
  return [box.x, box.y + box.height * at];
}

const same = (left: PointInput, right: PointInput) => Math.abs(left[0] - right[0]) < 1e-6 && Math.abs(left[1] - right[1]) < 1e-6;
function compactPoints(points: Points) {
  return points.filter((point, index) => index === 0 || !same(point, points[index - 1])).filter((point, index, all) => {
    if (index === 0 || index === all.length - 1) return true;
    const previous = all[index - 1], next = all[index + 1];
    return Math.abs((point[0] - previous[0]) * (next[1] - point[1]) - (point[1] - previous[1]) * (next[0] - point[0])) > 1e-6;
  });
}

function directOrthogonal(start: number[], end: number[], sourceSide: SourceSide, targetSide: SourceSide): Points {
  const sourceHorizontal = ['left', 'right'].includes(sourceSide);
  const targetHorizontal = ['left', 'right'].includes(targetSide);
  if (sourceSide === targetSide) {
    if (sourceHorizontal) {
      const x = sourceSide === 'right' ? Math.max(start[0], end[0]) + 40 : Math.min(start[0], end[0]) - 40;
      return [start, [x, start[1]], [x, end[1]], end];
    }
    const y = sourceSide === 'bottom' ? Math.max(start[1], end[1]) + 40 : Math.min(start[1], end[1]) - 40;
    return [start, [start[0], y], [end[0], y], end];
  }
  if (sourceHorizontal && targetHorizontal) {
    const x = (start[0] + end[0]) / 2;
    return [start, [x, start[1]], [x, end[1]], end];
  }
  if (!sourceHorizontal && !targetHorizontal) {
    const y = (start[1] + end[1]) / 2;
    return [start, [start[0], y], [end[0], y], end];
  }
  return sourceHorizontal ? [start, [end[0], start[1]], end] : [start, [start[0], end[1]], end];
}

function followsPortDirections(points: Points, sourceSide: SourceSide, targetSide: SourceSide) {
  if (points.length < 2) return false;
  const [start, next] = points, previous = points.at(-2)!, end = points.at(-1)!;
  const leaves = sourceSide === 'left' ? next[0] < start[0] && next[1] === start[1]
    : sourceSide === 'right' ? next[0] > start[0] && next[1] === start[1]
      : sourceSide === 'top' ? next[1] < start[1] && next[0] === start[0]
        : next[1] > start[1] && next[0] === start[0];
  const enters = targetSide === 'left' ? previous[0] < end[0] && previous[1] === end[1]
    : targetSide === 'right' ? previous[0] > end[0] && previous[1] === end[1]
      : targetSide === 'top' ? previous[1] < end[1] && previous[0] === end[0]
        : previous[1] > end[1] && previous[0] === end[0];
  return leaves && enters;
}

function simpleOrthogonalCandidates(start: number[], end: number[], sourceSide: SourceSide, targetSide: SourceSide, budget: WorkBudget, path: string, withStubs = false): Points[] {
  budget.list(6, path); budget.charge('candidates', 6, path); budget.charge('values', 24, path);
  const candidates = [];
  if (start[0] === end[0] || start[1] === end[1]) candidates.push([start, end]);
  candidates.push([start, [end[0], start[1]], end], [start, [start[0], end[1]], end]);
  candidates.push([start, [(start[0] + end[0]) / 2, start[1]], [(start[0] + end[0]) / 2, end[1]], end]);
  candidates.push([start, [start[0], (start[1] + end[1]) / 2], [end[0], (start[1] + end[1]) / 2], end]);
  candidates.push(directOrthogonal(start, end, sourceSide, targetSide));
  if (withStubs) {
    budget.charge('candidates', 2, path); budget.charge('values', 12, path);
    const a = outwardStub(start, sourceSide), b = outwardStub(end, targetSide);
    candidates.push([start, a, [a[0], b[1]], b, end], [start, a, [b[0], a[1]], b, end]);
  }
  const seen = new Set();
  return candidates.map(compactPoints).filter(points => {
    budget.charge('comparisons', 1, path);
    const key = JSON.stringify(points);
    if (seen.has(key) || !followsPortDirections(points, sourceSide, targetSide)) return false;
    seen.add(key); return true;
  });
}

function simpleRouteClear(points: Points, edge: EdgeEndpoints, boxes: Boxes, textObstacles: readonly Box[], budget: WorkBudget, shape: RelationShape = 'orthogonal', paint?: RoutePaint) {
  const path = resourcePath(budget, edge.id);
  budget.list(points.length, path); budget.charge('values', points.length, path);
  const route = measuredPoints(candidatePoints(points, shape, budget, path), shape, budget, path, paint);
  for (const [id, box] of boxes) {
    budget.charge('comparisons', 1, path);
    const endpoint = id === edge.from || id === edge.to;
    if (paint ? paintedRouteTouchesBox(route, box, endpoint) : endpoint ? route.intersectsBox(box) : route.touchesBox(box, 4)) return false;
  }
  return !textObstacles.some(box => { budget.charge('comparisons', 1, path); return route.touchesBox(box, 4 + strokeRadius(route)) || Boolean(paint && headTouchesBox(route, bounds(box), 4)); });
}

function authoredOrthogonal(start: number[], end: number[], sourceSide: SourceSide, targetSide: SourceSide, waypoints: readonly Position[] | undefined, preserveWaypoints = false) {
  if (!waypoints?.length) return directOrthogonal(start, end, sourceSide, targetSide);
  const points = [start];
  const first = [waypoints[0].x, waypoints[0].y];
  if (start[0] !== first[0] && start[1] !== first[1]) points.push(['left', 'right'].includes(sourceSide) ? [first[0], start[1]] : [start[0], first[1]]);
  points.push(first);
  for (const waypoint of waypoints.slice(1)) points.push([waypoint.x, waypoint.y]);
  const last = points.at(-1)!;
  if (last[0] !== end[0] && last[1] !== end[1]) points.push(['left', 'right'].includes(targetSide) ? [last[0], end[1]] : [end[0], last[1]]);
  points.push(end);
  return preserveWaypoints ? points : compactPoints(points);
}

function rounded(points: Points, budget: WorkBudget, path: string) {
  budget.list(points.length, path);
  points = compactPoints(points);
  let expanded = Math.min(2, points.length);
  for (let index = 1; index < points.length - 1; index++) {
    budget.charge('comparisons', 1, path);
    const before = points[index - 1], corner = points[index], after = points[index + 1];
    const radius = Math.min(ROUNDED_RADIUS, Math.hypot(corner[0] - before[0], corner[1] - before[1]) / 4,
      Math.hypot(after[0] - corner[0], after[1] - corner[1]) / 4);
    expanded += radius ? 5 : 1;
    if (expanded > 256) resourceLimit(path, 'Rounded route expansion exceeds the existing 256-point representation.');
  }
  budget.charge('values', expanded, path);
  if (points.length < 3) return points;
  const result = [points[0]];
  for (let index = 1; index < points.length - 1; index += 1) {
    const before = points[index - 1], corner = points[index], after = points[index + 1];
    const beforeLength = Math.hypot(corner[0] - before[0], corner[1] - before[1]);
    const afterLength = Math.hypot(after[0] - corner[0], after[1] - corner[1]);
    const radius = Math.min(ROUNDED_RADIUS, beforeLength / 4, afterLength / 4);
    if (!radius) { result.push(corner); continue; }
    const enter = [corner[0] + (before[0] - corner[0]) * radius / beforeLength, corner[1] + (before[1] - corner[1]) * radius / beforeLength];
    const leave = [corner[0] + (after[0] - corner[0]) * radius / afterLength, corner[1] + (after[1] - corner[1]) * radius / afterLength];
    result.push(enter);
    for (let step = 1; step < 4; step += 1) {
      const t = step / 4, inverse = 1 - t;
      result.push([
        inverse * inverse * enter[0] + 2 * inverse * t * corner[0] + t * t * leave[0],
        inverse * inverse * enter[1] + 2 * inverse * t * corner[1] + t * t * leave[1],
      ]);
    }
    result.push(leave);
  }
  result.push(points.at(-1)!);
  return result;
}

const bounds = (box: Box) => ({ left: box.x, top: box.y, right: box.x + box.width, bottom: box.y + box.height });
const routeLength = (points: Points) => points.slice(1).reduce((sum, point, index) => sum + Math.hypot(point[0] - points[index][0], point[1] - points[index][1]), 0);
const declaredRouteObstructedDiagnostic = (edgeId: string, reason = ''): SourceDiagnostic => ({
  code: 'DECLARED_ROUTE_OBSTRUCTED', path: `/relations/${edgeId}`,
  message: reason || relationRouteRepair(edgeId),
});
const declaredRouteObstructed = (edgeId: string, reason = '') => new DrawSceneError(
  'No bounded declared-port route clears its endpoint cards and protected page text.',
  [declaredRouteObstructedDiagnostic(edgeId, reason)],
);
const outwardStub = (port: PointInput, side: SourceSide): RoutePoint => side === 'left' ? [port[0] - 12, port[1]] : side === 'right' ? [port[0] + 12, port[1]]
  : side === 'top' ? [port[0], port[1] - 12] : [port[0], port[1] + 12];
function corridorStub(port: PointInput, side: SourceSide, otherBox: Box | undefined): RoutePoint {
  if (!otherBox) return outwardStub(port, side);
  const horizontalOverlap = port[0] >= otherBox.x && port[0] <= otherBox.x + otherBox.width;
  const verticalOverlap = port[1] >= otherBox.y && port[1] <= otherBox.y + otherBox.height;
  const gap = side === 'left' && verticalOverlap && otherBox.x + otherBox.width <= port[0]
    ? port[0] - otherBox.x - otherBox.width
    : side === 'right' && verticalOverlap && otherBox.x >= port[0] ? otherBox.x - port[0]
      : side === 'top' && horizontalOverlap && otherBox.y + otherBox.height <= port[1]
        ? port[1] - otherBox.y - otherBox.height
        : side === 'bottom' && horizontalOverlap && otherBox.y >= port[1] ? otherBox.y - port[1] : Infinity;
  if (gap <= 1e-6 || gap >= 12) return outwardStub(port, side);
  const length = gap / 2;
  return side === 'left' ? [port[0] - length, port[1]] : side === 'right' ? [port[0] + length, port[1]]
    : side === 'top' ? [port[0], port[1] - length] : [port[0], port[1] + length];
}
function approachesPort(neighbor: PointInput, port: PointInput, side: SourceSide) {
  if (pointDistance(neighbor, port) <= 1e-6) return false;
  return side === 'left' ? neighbor[0] < port[0] && Math.abs(neighbor[1] - port[1]) < 1e-6
    : side === 'right' ? neighbor[0] > port[0] && Math.abs(neighbor[1] - port[1]) < 1e-6
      : side === 'top' ? neighbor[1] < port[1] && Math.abs(neighbor[0] - port[0]) < 1e-6
        : neighbor[1] > port[1] && Math.abs(neighbor[0] - port[0]) < 1e-6;
}
function usableTerminalApproach(points: Points, port: PointInput, side: SourceSide) {
  return points.length >= 2 && same(points.at(-1)!, port) && approachesPort(points.at(-2)!, port, side);
}

const TEXT_CLUSTER_GAP = 18;
/** Maximum congestion penalty (in scene-length units) that can tip a detour choice.
 * A detour strictly longer than the shortest clear candidate by more than this
 * threshold cannot win, preventing gratuitous long detours. */
export const DETOUR_CLOSE_LENGTH_TOLERANCE = 120;
const DETOUR_PORT_SIDE_PENALTY = 40;
const DETOUR_PORT_EXTRA_PENALTY = 16;
const DETOUR_PORT_POINT_PENALTY = 24;
const DETOUR_PORT_POINT_EXTRA_PENALTY = 12;
const DETOUR_PORT_POINT_RADIUS = 8;
const DETOUR_SEGMENT_CONFLICT_PENALTY = 56;
const DETOUR_SEGMENT_PARALLEL_PENALTY = 32;
const DETOUR_CORRIDOR_PROXIMITY = 28;
const DETOUR_LABEL_CONGESTION_PENALTY = 56;
const DETOUR_LABEL_CLEARANCE = 8;

type DetourPortEntry = {
  edgeId: string;
  point: RoutePoint;
};

type DetourSibling = {
  edgeId: string;
  from: string;
  to: string;
  points: Points;
  bounds: RouteBox;
  sourceSide: SourceSide;
  targetSide: SourceSide;
  labelBox: Box | null;
};

export interface DetourContext {
  readonly siblings: Map<string, DetourSibling>;
  readonly nodeSidePorts: Map<string, Map<SourceSide, DetourPortEntry[]>>;
  readonly textDetoured: Set<string>;
}

type DetourContextInput = DetourContext | (() => DetourContext);

function polylineBounds(points: Points): RouteBox {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const [x, y] of points) {
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  return { left, top, right, bottom };
}

const boxesOverlap = (a: RouteBox, b: RouteBox, margin = 0) =>
  a.left <= b.right + margin && a.right + margin >= b.left
  && a.top <= b.bottom + margin && a.bottom + margin >= b.top;

function polylinePointAndDirection(points: Points, fraction: number): { point: RoutePoint; dx: number; dy: number } | null {
  if (points.length < 2) return null;
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  }
  if (total <= 1e-6) return { point: [points[0][0], points[0][1]], dx: 1, dy: 0 };
  const target = total * fraction;
  let covered = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1], b = points[i];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (covered + len >= target - 1e-6 || i === points.length - 1) {
      const t = len > 1e-6 ? Math.max(0, Math.min(1, (target - covered) / len)) : 0;
      return { point: [a[0] + dx * t, a[1] + dy * t], dx, dy };
    }
    covered += len;
  }
  const last = points.at(-1)!;
  return { point: [last[0], last[1]], dx: 1, dy: 0 };
}

function estimatedLabelBox(model: RouteModel, edge: RouteEdge, points: Points, budget: WorkBudget): Box | null {
  const metrics = relationRouteLabelMetrics(model, edge, points, budget);
  if (!metrics) return null;
  const choice = relationPresentation(model, edge.id);
  const authored = choice.labelPosition && choice.labelPosition !== 'auto' ? choice.labelPosition : null;
  const sample = polylinePointAndDirection(points, authored ? authored.at : 0.5);
  if (!sample) return null;
  const { point, dx, dy } = sample;
  if (authored) {
    const gap = authored.gap;
    let x = point[0] - metrics.width / 2, y = point[1] - metrics.height / 2;
    if (authored.side === 'above') y -= metrics.height / 2 + gap;
    if (authored.side === 'below') y += metrics.height / 2 + gap;
    if (authored.side === 'left') x -= metrics.width / 2 + gap;
    if (authored.side === 'right') x += metrics.width / 2 + gap;
    return { x, y, width: metrics.width, height: metrics.height };
  }
  if (Math.abs(dy) <= Math.abs(dx) * 0.25) {
    const padY = metrics.height + 16;
    return { x: point[0] - metrics.width / 2, y: point[1] - padY, width: metrics.width, height: 2 * padY };
  }
  if (Math.abs(dx) <= Math.abs(dy) * 0.25) {
    const padX = metrics.width + 16;
    return { x: point[0] - padX, y: point[1] - metrics.height / 2, width: 2 * padX, height: metrics.height };
  }
  return {
    x: point[0] - metrics.width / 2 - 12,
    y: point[1] - metrics.height / 2 - 12,
    width: metrics.width + 24,
    height: metrics.height + 24,
  };
}

function registerDetourPort(
  nodeSidePorts: Map<string, Map<SourceSide, DetourPortEntry[]>>,
  edgeId: string,
  nodeId: string,
  side: SourceSide,
  point: RoutePoint,
) {
  let sides = nodeSidePorts.get(nodeId);
  if (!sides) nodeSidePorts.set(nodeId, sides = new Map());
  let entries = sides.get(side);
  if (!entries) sides.set(side, entries = []);
  entries.push({ edgeId, point });
}

function unregisterDetourPort(
  nodeSidePorts: Map<string, Map<SourceSide, DetourPortEntry[]>>,
  edgeId: string,
  nodeId: string,
  side: SourceSide,
  budget: WorkBudget,
  path: string,
) {
  const entries = nodeSidePorts.get(nodeId)?.get(side);
  if (!entries) return;
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    budget.charge('comparisons', 1, path);
    if (entries[i].edgeId === edgeId) entries.splice(i, 1);
  }
}

function buildDetourSibling(
  model: RouteModel,
  edge: RouteEdge,
  points: Points,
  boxes: Boxes,
  budget: WorkBudget,
  path: string,
): DetourSibling | null {
  const sourceBox = boxes.get(edge.from), targetBox = boxes.get(edge.to);
  if (!sourceBox || !targetBox || points.length < 2) return null;
  budget.charge('comparisons', points.length * 2, path);
  const choice = relationPresentation(model, edge.id);
  const sourceSide = choice.ports?.from?.side ?? sideForPoint(sourceBox, points[0]);
  const targetSide = choice.ports?.to?.side ?? sideForPoint(targetBox, points.at(-1)!);
  return {
    edgeId: edge.id,
    from: edge.from,
    to: edge.to,
    points,
    bounds: polylineBounds(points),
    sourceSide,
    targetSide,
    labelBox: estimatedLabelBox(model, edge, points, budget),
  };
}

export function createDetourContext(
  model: RouteModel,
  orderedEdges: readonly RouteEdge[],
  initialRoutes: ReadonlyMap<string, RouteSides & { points: Points }> | undefined,
  resolvedRoutes: ReadonlyMap<string, Points>,
  boxes: Boxes,
  budget: WorkBudget,
): DetourContext {
  const path = '/layout/routes/detour-context';
  budget.list(orderedEdges.length, path);
  budget.charge('values', orderedEdges.length * 4, path);
  const siblings = new Map<string, DetourSibling>();
  const nodeSidePorts = new Map<string, Map<SourceSide, DetourPortEntry[]>>();
  for (const edge of orderedEdges) {
    budget.charge('comparisons', 1, path);
    const sourceBox = boxes.get(edge.from), targetBox = boxes.get(edge.to);
    if (!sourceBox || !targetBox) continue;
    const resolved = resolvedRoutes.get(edge.id);
    const initial = initialRoutes?.get(edge.id);
    const rawPoints = resolved ?? initial?.points;
    if (!rawPoints || rawPoints.length < 2) continue;
    const choice = relationPresentation(model, edge.id);
    let points = rawPoints;
    if (!resolved && (choice.ports?.from || choice.ports?.to)) {
      const start = choice.ports.from ? portPoint(sourceBox, choice.ports.from) : rawPoints[0];
      const end = choice.ports.to ? portPoint(targetBox, choice.ports.to) : rawPoints.at(-1)!;
      if (edgeShape(model, edge.id) === 'straight') {
        points = [start, end];
      } else {
        const sourceSide = choice.ports.from?.side ?? initial?.sourceSide ?? sideForPoint(sourceBox, start);
        const targetSide = choice.ports.to?.side ?? initial?.targetSide ?? sideForPoint(targetBox, end);
        const waypoints = model.layout.routes?.[edge.id]?.waypoints;
        points = waypoints?.length
          ? authoredOrthogonal(start, end, sourceSide, targetSide, waypoints)
          : compactPoints(directOrthogonal(start, end, sourceSide, targetSide));
      }
    }
    const sibling = buildDetourSibling(model, edge, points, boxes, budget, path);
    if (!sibling) continue;
    siblings.set(edge.id, sibling);
    registerDetourPort(nodeSidePorts, edge.id, edge.from, sibling.sourceSide, [points[0][0], points[0][1]]);
    registerDetourPort(nodeSidePorts, edge.id, edge.to, sibling.targetSide, [points.at(-1)![0], points.at(-1)![1]]);
  }
  return { siblings, nodeSidePorts, textDetoured: new Set() };
}

export function updateDetourContext(
  context: DetourContext,
  model: RouteModel,
  edge: RouteEdge,
  points: Points,
  boxes: Boxes,
  budget: WorkBudget,
): void {
  if (points.length < 2) return;
  const path = resourcePath(budget, edge.id);
  const prev = context.siblings.get(edge.id);
  if (prev) {
    if (prev.points === points) return;
    if (prev.points.length === points.length) {
      budget.charge('comparisons', points.length, path);
      if (prev.points.every((pt, i) => same(pt, points[i]))) return;
    }
    unregisterDetourPort(context.nodeSidePorts, edge.id, prev.from, prev.sourceSide, budget, path);
    unregisterDetourPort(context.nodeSidePorts, edge.id, prev.to, prev.targetSide, budget, path);
  }
  const sibling = buildDetourSibling(model, edge, points, boxes, budget, path);
  if (!sibling) {
    context.siblings.delete(edge.id);
    return;
  }
  context.siblings.set(edge.id, sibling);
  registerDetourPort(context.nodeSidePorts, edge.id, edge.from, sibling.sourceSide, [points[0][0], points[0][1]]);
  registerDetourPort(context.nodeSidePorts, edge.id, edge.to, sibling.targetSide, [points.at(-1)![0], points.at(-1)![1]]);
}

function segmentsCrossGeneral(a: PointInput, b: PointInput, c: PointInput, d: PointInput): boolean {
  const cross = (o: PointInput, p: PointInput, q: PointInput) =>
    (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const onSegment = (o: PointInput, p: PointInput, q: PointInput) =>
    Math.min(o[0], p[0]) - 1e-6 <= q[0] && q[0] <= Math.max(o[0], p[0]) + 1e-6
    && Math.min(o[1], p[1]) - 1e-6 <= q[1] && q[1] <= Math.max(o[1], p[1]) + 1e-6;
  const d1 = cross(a, b, c), d2 = cross(a, b, d), d3 = cross(c, d, a), d4 = cross(c, d, b);
  if (((d1 > 1e-6 && d2 < -1e-6) || (d1 < -1e-6 && d2 > 1e-6))
    && ((d3 > 1e-6 && d4 < -1e-6) || (d3 < -1e-6 && d4 > 1e-6))) return true;
  if (Math.abs(d1) <= 1e-6 && onSegment(a, b, c)) return true;
  if (Math.abs(d2) <= 1e-6 && onSegment(a, b, d)) return true;
  if (Math.abs(d3) <= 1e-6 && onSegment(c, d, a)) return true;
  if (Math.abs(d4) <= 1e-6 && onSegment(c, d, b)) return true;
  return false;
}

function segmentsConflict(a: PointInput, b: PointInput, c: PointInput, d: PointInput): 'conflict' | 'parallel' | 'none' {
  const abDx = b[0] - a[0], abDy = b[1] - a[1];
  const cdDx = d[0] - c[0], cdDy = d[1] - c[1];
  if (Math.hypot(abDx, abDy) < 1e-6 || Math.hypot(cdDx, cdDy) < 1e-6) return 'none';
  const aMinX = Math.min(a[0], b[0]), aMaxX = Math.max(a[0], b[0]);
  const aMinY = Math.min(a[1], b[1]), aMaxY = Math.max(a[1], b[1]);
  const cMinX = Math.min(c[0], d[0]), cMaxX = Math.max(c[0], d[0]);
  const cMinY = Math.min(c[1], d[1]), cMaxY = Math.max(c[1], d[1]);
  if (aMaxX + DETOUR_CORRIDOR_PROXIMITY < cMinX || cMaxX + DETOUR_CORRIDOR_PROXIMITY < aMinX
    || aMaxY + DETOUR_CORRIDOR_PROXIMITY < cMinY || cMaxY + DETOUR_CORRIDOR_PROXIMITY < aMinY) {
    return 'none';
  }
  const abH = Math.abs(abDy) < 1e-6, abV = Math.abs(abDx) < 1e-6;
  const cdH = Math.abs(cdDy) < 1e-6, cdV = Math.abs(cdDx) < 1e-6;
  if (abH && cdH) {
    const dy = Math.abs(a[1] - c[1]);
    const overlapX = Math.min(aMaxX, cMaxX) - Math.max(aMinX, cMinX);
    if (dy <= 6 && overlapX >= 4) return 'conflict';
    if (dy <= DETOUR_CORRIDOR_PROXIMITY && overlapX >= 16) return 'parallel';
    return 'none';
  }
  if (abV && cdV) {
    const dx = Math.abs(a[0] - c[0]);
    const overlapY = Math.min(aMaxY, cMaxY) - Math.max(aMinY, cMinY);
    if (dx <= 6 && overlapY >= 4) return 'conflict';
    if (dx <= DETOUR_CORRIDOR_PROXIMITY && overlapY >= 16) return 'parallel';
    return 'none';
  }
  const sharesEndpoint = same(a, c) || same(a, d) || same(b, c) || same(b, d);
  if (abH && cdV) {
    if (!sharesEndpoint && c[0] >= aMinX - 4 && c[0] <= aMaxX + 4 && a[1] >= cMinY - 4 && a[1] <= cMaxY + 4) {
      return 'conflict';
    }
    return 'none';
  }
  if (abV && cdH) {
    if (!sharesEndpoint && a[0] >= cMinX - 4 && a[0] <= cMaxX + 4 && c[1] >= aMinY - 4 && c[1] <= aMaxY + 4) {
      return 'conflict';
    }
    return 'none';
  }
  return !sharesEndpoint && segmentsCrossGeneral(a, b, c, d) ? 'conflict' : 'none';
}

function segmentsParallelCrowded(a: PointInput, b: PointInput, c: PointInput, d: PointInput): boolean {
  const abH = Math.abs(b[1] - a[1]) < 1e-6, abV = Math.abs(b[0] - a[0]) < 1e-6;
  const cdH = Math.abs(d[1] - c[1]) < 1e-6, cdV = Math.abs(d[0] - c[0]) < 1e-6;
  if (abH && cdH) {
    const dy = Math.abs(a[1] - c[1]);
    if (dy <= 4 || dy > DETOUR_CORRIDOR_PROXIMITY) return false;
    const overlapX = Math.min(Math.max(a[0], b[0]), Math.max(c[0], d[0])) - Math.max(Math.min(a[0], b[0]), Math.min(c[0], d[0]));
    return overlapX >= 16;
  }
  if (abV && cdV) {
    const dx = Math.abs(a[0] - c[0]);
    if (dx <= 4 || dx > DETOUR_CORRIDOR_PROXIMITY) return false;
    const overlapY = Math.min(Math.max(a[1], b[1]), Math.max(c[1], d[1])) - Math.max(Math.min(a[1], b[1]), Math.min(c[1], d[1]));
    return overlapY >= 16;
  }
  return false;
}

function detourCongestionPenalty(
  candidate: Points,
  edge: EdgeEndpoints,
  source: Box,
  target: Box,
  context: DetourContext,
  budget: WorkBudget,
  path: string,
  options: {
    scoreSourcePort: boolean;
    scoreTargetPort: boolean;
    scoreSegments: 'all' | 'parallel' | 'none';
    placedLabelEdgeIds?: ReadonlySet<string>;
  },
): number {
  if (candidate.length < 2) return 0;
  let penalty = 0;
  const portPenalty = (nodeId: string, box: Box, point: PointInput) => {
    const side = sideForPoint(box, point);
    const entries = context.nodeSidePorts.get(nodeId)?.get(side);
    if (!entries?.length) return 0;
    let sideCount = 0, pointCount = 0;
    for (const entry of entries) {
      budget.charge('comparisons', 1, path);
      if (entry.edgeId === edge.id) continue;
      sideCount += 1;
      if (pointDistance(entry.point, point) <= DETOUR_PORT_POINT_RADIUS) pointCount += 1;
    }
    if (!sideCount) return 0;
    let total = DETOUR_PORT_SIDE_PENALTY + Math.min(3, sideCount - 1) * DETOUR_PORT_EXTRA_PENALTY;
    if (pointCount > 0) {
      total += DETOUR_PORT_POINT_PENALTY + Math.min(2, pointCount - 1) * DETOUR_PORT_POINT_EXTRA_PENALTY;
    }
    return total;
  };
  if (options.scoreSourcePort) penalty += portPenalty(edge.from, source, candidate[0]);
  if (options.scoreTargetPort) penalty += portPenalty(edge.to, target, candidate.at(-1)!);
  if (penalty >= DETOUR_CLOSE_LENGTH_TOLERANCE) return DETOUR_CLOSE_LENGTH_TOLERANCE;
  budget.charge('comparisons', candidate.length, path);
  const candBounds = polylineBounds(candidate);
  for (const sibling of context.siblings.values()) {
    if (sibling.edgeId === edge.id) continue;
    budget.charge('comparisons', 1, path);
    if (options.scoreSegments === 'all' && boxesOverlap(candBounds, sibling.bounds, DETOUR_CORRIDOR_PROXIMITY)) {
      let worst: 'none' | 'parallel' | 'conflict' = 'none';
      for (let i = 1; i < candidate.length && worst !== 'conflict'; i += 1) {
        const a = candidate[i - 1], b = candidate[i];
        for (let j = 1; j < sibling.points.length; j += 1) {
          budget.charge('comparisons', 1, path);
          const relation = segmentsConflict(a, b, sibling.points[j - 1], sibling.points[j]);
          if (relation === 'conflict') {
            worst = 'conflict';
            break;
          }
          if (relation === 'parallel') worst = 'parallel';
        }
      }
      if (worst === 'conflict') penalty += DETOUR_SEGMENT_CONFLICT_PENALTY;
      else if (worst === 'parallel') penalty += DETOUR_SEGMENT_PARALLEL_PENALTY;
      if (penalty >= DETOUR_CLOSE_LENGTH_TOLERANCE) return DETOUR_CLOSE_LENGTH_TOLERANCE;
    } else if (options.scoreSegments === 'parallel' && boxesOverlap(candBounds, sibling.bounds, DETOUR_CORRIDOR_PROXIMITY)) {
      let parallel = false;
      for (let i = 1; i < candidate.length && !parallel; i += 1) {
        const a = candidate[i - 1], b = candidate[i];
        const abH = Math.abs(b[1] - a[1]) < 1e-6, abV = Math.abs(b[0] - a[0]) < 1e-6;
        if (!abH && !abV) {
          budget.charge('comparisons', 1, path);
          continue;
        }
        for (let j = 1; j < sibling.points.length; j += 1) {
          budget.charge('comparisons', 1, path);
          if (segmentsParallelCrowded(a, b, sibling.points[j - 1], sibling.points[j])) {
            parallel = true;
            break;
          }
        }
      }
      if (parallel) {
        penalty += DETOUR_SEGMENT_PARALLEL_PENALTY;
        if (penalty >= DETOUR_CLOSE_LENGTH_TOLERANCE) return DETOUR_CLOSE_LENGTH_TOLERANCE;
      }
    }
    if (sibling.labelBox && !options.placedLabelEdgeIds?.has(sibling.edgeId)) {
      const labelBounds = bounds(sibling.labelBox);
      if (boxesOverlap(candBounds, labelBounds, DETOUR_LABEL_CLEARANCE)) {
        let touches = false;
        for (let i = 1; i < candidate.length; i += 1) {
          budget.charge('comparisons', 1, path);
          if (segmentTouchesBox([candidate[i - 1], candidate[i]], labelBounds, DETOUR_LABEL_CLEARANCE)) {
            touches = true;
            break;
          }
        }
        if (touches) {
          penalty += DETOUR_LABEL_CONGESTION_PENALTY;
          if (penalty >= DETOUR_CLOSE_LENGTH_TOLERANCE) return DETOUR_CLOSE_LENGTH_TOLERANCE;
        }
      }
    }
  }
  return Math.min(DETOUR_CLOSE_LENGTH_TOLERANCE, penalty);
}

function pickBestDetourCandidate(
  candidates: readonly Points[],
  edge: EdgeEndpoints,
  source: Box,
  target: Box,
  context: DetourContext | undefined,
  budget: WorkBudget,
  path: string,
  ports?: Ports,
): Points | null {
  if (!candidates.length) return null;
  budget.list(candidates.length, path);
  budget.charge('values', candidates.length, path);
  const measured = candidates.map((points, index) => {
    budget.charge('comparisons', points.length, path);
    return { points, length: routeLength(points), index };
  });
  let minLength = Infinity;
  for (const entry of measured) if (entry.length < minLength) minLength = entry.length;
  if (!context) {
    measured.sort((left, right) => {
      budget.charge('comparisons', 1, path);
      return left.length - right.length || left.index - right.index;
    });
    return measured[0].points;
  }
  const close = measured.filter(entry => entry.length <= minLength + DETOUR_CLOSE_LENGTH_TOLERANCE + 1e-6);
  if (close.length === 1) return close[0].points;
  const first = close[0].points;
  const scoreSourcePort = !ports?.from && close.some(entry => !same(entry.points[0], first[0]));
  const scoreTargetPort = !ports?.to && close.some(entry => !same(entry.points.at(-1)!, first.at(-1)!));
  const scored = close.map(entry => {
    const congestion = detourCongestionPenalty(entry.points, edge, source, target, context, budget, path, {
      scoreSourcePort,
      scoreTargetPort,
      scoreSegments: 'all',
    });
    return { ...entry, congestion, score: entry.length + congestion };
  });
  scored.sort((left, right) => {
    budget.charge('comparisons', 1, path);
    const scoreDiff = left.score - right.score;
    if (Math.abs(scoreDiff) > 1e-6) return scoreDiff;
    const lengthDiff = left.length - right.length;
    if (Math.abs(lengthDiff) > 1e-6) return lengthDiff;
    const bendsDiff = left.points.length - right.points.length;
    if (bendsDiff !== 0) return bendsDiff;
    return left.index - right.index;
  });
  return scored[0].points;
}

function pageTextObstacleEntries(
  text: readonly SizedElement[],
  budget: WorkBudget,
  options?: { typography?: boolean },
): [string, Box][] {
  return text.flatMap((element): [string, Box][] => {
    if (element.part?.kind === 'edge') return [];
    const box = paintedTextObstacle(element, budget, options);
    return box ? [[element.id, box]] : [];
  });
}

function clusterTextObstacles(textObstacles: readonly Box[], budget: WorkBudget, path: string): Box[] {
  if (textObstacles.length <= 1) return textObstacles.map(box => ({ ...box }));
  const clusters = textObstacles.map(box => ({ ...box }));
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < clusters.length && !merged; i += 1) {
      const a = clusters[i];
      for (let j = i + 1; j < clusters.length; j += 1) {
        const b = clusters[j];
        budget.charge('comparisons', 1, path);
        if (a.x - TEXT_CLUSTER_GAP <= b.x + b.width && b.x - TEXT_CLUSTER_GAP <= a.x + a.width
          && a.y - TEXT_CLUSTER_GAP <= b.y + b.height && b.y - TEXT_CLUSTER_GAP <= a.y + a.height) {
          const left = Math.min(a.x, b.x), top = Math.min(a.y, b.y);
          const right = Math.max(a.x + a.width, b.x + b.width);
          const bottom = Math.max(a.y + a.height, b.y + b.height);
          clusters[i] = { x: left, y: top, width: right - left, height: bottom - top };
          clusters.splice(j, 1);
          merged = true;
          break;
        }
      }
    }
  }
  return clusters;
}

function obstacleDetourCandidates(start: number[], end: number[], sourceSide: SourceSide, targetSide: SourceSide, boxes: Boxes, textObstacles: readonly Box[], budget: WorkBudget, path: string): Points[] {
  const obstacleCount = boxes.size + textObstacles.length;
  budget.list(obstacleCount, path);
  const clusters = clusterTextObstacles(textObstacles, budget, path);
  const candidateCount = clusters.length * 8 + 4;
  budget.list(candidateCount, path);
  budget.charge('values', obstacleCount * 5 + candidateCount * 8, path);
  budget.charge('candidates', candidateCount, path);
  budget.charge('comparisons', obstacleCount * 4 + candidateCount * 8, path);
  const obstacles = [...boxes.values(), ...clusters];
  if (!obstacles.length) return [];
  const sourceStub = outwardStub(start, sourceSide), targetStub = outwardStub(end, targetSide);
  const left = Math.min(...obstacles.map(item => item.x)) - 24;
  const right = Math.max(...obstacles.map(item => item.x + item.width)) + 24;
  const top = Math.min(...obstacles.map(item => item.y)) - 24;
  const bottom = Math.max(...obstacles.map(item => item.y + item.height)) + 24;
  const local = clusters.flatMap(obstacle => {
    const leftEdge = obstacle.x - 12, rightEdge = obstacle.x + obstacle.width + 12;
    const topEdge = obstacle.y - 12, bottomEdge = obstacle.y + obstacle.height + 12;
    return [
      [start, sourceStub, [sourceStub[0], topEdge], [leftEdge, topEdge], [leftEdge, bottomEdge], [targetStub[0], bottomEdge], targetStub, end],
      [start, sourceStub, [sourceStub[0], topEdge], [rightEdge, topEdge], [rightEdge, bottomEdge], [targetStub[0], bottomEdge], targetStub, end],
      [start, sourceStub, [sourceStub[0], bottomEdge], [leftEdge, bottomEdge], [leftEdge, topEdge], [targetStub[0], topEdge], targetStub, end],
      [start, sourceStub, [sourceStub[0], bottomEdge], [rightEdge, bottomEdge], [rightEdge, topEdge], [targetStub[0], topEdge], targetStub, end],
      [start, sourceStub, [leftEdge, sourceStub[1]], [leftEdge, topEdge], [rightEdge, topEdge], [rightEdge, targetStub[1]], targetStub, end],
      [start, sourceStub, [leftEdge, sourceStub[1]], [leftEdge, bottomEdge], [rightEdge, bottomEdge], [rightEdge, targetStub[1]], targetStub, end],
      [start, sourceStub, [rightEdge, sourceStub[1]], [rightEdge, topEdge], [leftEdge, topEdge], [leftEdge, targetStub[1]], targetStub, end],
      [start, sourceStub, [rightEdge, sourceStub[1]], [rightEdge, bottomEdge], [leftEdge, bottomEdge], [leftEdge, targetStub[1]], targetStub, end],
    ];
  });
  const seen = new Set<string>();
  return [...local,
    [start, sourceStub, [left, sourceStub[1]], [left, targetStub[1]], targetStub, end],
    [start, sourceStub, [right, sourceStub[1]], [right, targetStub[1]], targetStub, end],
    [start, sourceStub, [sourceStub[0], top], [targetStub[0], top], targetStub, end],
    [start, sourceStub, [sourceStub[0], bottom], [targetStub[0], bottom], targetStub, end],
  ].map(compactPoints).filter(candidate => {
    budget.charge('comparisons', 1, path);
    const key = JSON.stringify(candidate);
    if (seen.has(key) || !followsPortDirections(candidate, sourceSide, targetSide)) return false;
    seen.add(key);
    return true;
  }).sort((leftRoute, rightRoute) => {
    budget.charge('comparisons', leftRoute.length + rightRoute.length, path);
    return routeLength(leftRoute) - routeLength(rightRoute);
  });
}

function defaultTextClearRoute(
  edge: EdgeEndpoints,
  route: RouteSides,
  boxes: Boxes,
  textObstacles: readonly Box[],
  budget: WorkBudget,
  path: string,
  shape: RelationShape = 'orthogonal',
  paint?: RoutePaint,
  detourContext?: DetourContext,
) {
  const source = boxes.get(edge.from), target = boxes.get(edge.to);
  if (!source || !target) return null;
  const pairs: [SourceSide, SourceSide][] = [[route.sourceSide, route.targetSide],
    ['left', 'left'], ['right', 'right'], ['top', 'top'], ['bottom', 'bottom'],
    ['left', 'right'], ['right', 'left'], ['top', 'bottom'], ['bottom', 'top']];
  const seen = new Set(), candidates: Points[] = [];
  budget.list(pairs.length, path);
  const maximumCandidates = pairs.length * (10 + textObstacles.length * 8);
  budget.list(maximumCandidates, path);
  budget.charge('values', maximumCandidates, path);
  for (const [sourceSide, targetSide] of pairs) {
    budget.charge('comparisons', 1, path);
    if (!['left', 'right', 'top', 'bottom'].includes(sourceSide)
      || !['left', 'right', 'top', 'bottom'].includes(targetSide)) continue;
    const key = `${sourceSide}:${targetSide}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const start = portPoint(source, { side: sourceSide, at: 0.5 });
    const end = portPoint(target, { side: targetSide, at: 0.5 });
    const simple = simpleOrthogonalCandidates(start, end, sourceSide, targetSide, budget, path);
    const detours = obstacleDetourCandidates(start, end, sourceSide, targetSide, boxes, textObstacles, budget, path);
    budget.list(simple.length + detours.length, path);
    budget.charge('values', simple.length + detours.length, path);
    for (const candidate of [...simple, ...detours]) {
      if (simpleRouteClear(candidate, edge, boxes, textObstacles, budget, shape, paint)) candidates.push(candidate);
    }
  }
  return pickBestDetourCandidate(candidates, edge, source, target, detourContext, budget, path);
}

function connectionsToPort(point: number[], port: number[], box: Box, side: SourceSide, otherBox: Box | undefined, budget: WorkBudget, path: string) {
  const stub = corridorStub(port, side, otherBox);
  const boxes = [box, otherBox].filter(item => item !== undefined);
  budget.list(boxes.length, path); budget.list(6, path);
  budget.charge('candidates', 6, path); budget.charge('values', 24, path);
  const left = Math.min(...boxes.map(candidate => candidate.x)) - 24;
  const right = Math.max(...boxes.map(candidate => candidate.x + candidate.width)) + 24;
  const top = Math.min(...boxes.map(candidate => candidate.y)) - 24;
  const bottom = Math.max(...boxes.map(candidate => candidate.y + candidate.height)) + 24;
  return [
    [point, [stub[0], point[1]], stub, port],
    [point, [point[0], stub[1]], stub, port],
    [point, [left, point[1]], [left, stub[1]], stub, port],
    [point, [right, point[1]], [right, stub[1]], stub, port],
    [point, [point[0], top], [stub[0], top], stub, port],
    [point, [point[0], bottom], [stub[0], bottom], stub, port],
  ].map(compactPoints)
    .filter(candidate => {
      budget.charge('comparisons', 1, path);
      return usableTerminalApproach(candidate, port, side)
        && !candidate.slice(1).some((next, index) => boxes.some(candidateBox => {budget.charge("comparisons", 1, path); return segmentEntersBox([candidate[index], next], bounds(candidateBox));}));
    })
    .sort((leftRoute, rightRoute) => {budget.charge("comparisons", leftRoute.length + rightRoute.length, path); return routeLength(leftRoute) - routeLength(rightRoute);});
}

const sourceApproach = (points: Points, port: PointInput, side: SourceSide) => points.length >= 2 && same(points[0], port)
  && approachesPort(points[1], port, side);
const approachLength = (points: Points, atSource: boolean) => pointDistance(
  atSource ? points[0] : points.at(-2)!, atSource ? points[1] : points.at(-1)!,
);
function usableMovedApproaches(points: Points, options: EndpointCorridors, sourceRequired: boolean, targetRequired: boolean) {
  return (!sourceRequired || sourceApproach(points, options.sourcePort, options.sourceSide))
    && (!targetRequired || usableTerminalApproach(points, options.targetPort, options.targetSide));
}
function readableMovedApproaches(points: Points, sourceRequired: boolean, targetRequired: boolean) {
  return (!sourceRequired || approachLength(points, true) >= 12 - 1e-6)
    && (!targetRequired || approachLength(points, false) >= 12 - 1e-6);
}
function betterShortApproach(candidate: Points, current: Points | null, sourceRequired: boolean, targetRequired: boolean) {
  if (!current) return true;
  const lengths = (points: Points) => [sourceRequired && approachLength(points, true),
    targetRequired && approachLength(points, false)].filter(length => length !== false);
  const readable = (points: Points) => lengths(points).filter(length => length >= 12 - 1e-6).length;
  const readableDifference = readable(candidate) - readable(current);
  if (readableDifference) return readableDifference > 0;
  const minimum = (points: Points) => Math.min(...lengths(points));
  const difference = minimum(candidate) - minimum(current);
  return Math.abs(difference) > 1e-6 ? difference > 0 : routeLength(candidate) < routeLength(current);
}
function needsTargetApproachRepair(points: Points, options: EndpointCorridors) {
  return !usableTerminalApproach(points, options.targetPort, options.targetSide)
    || !readableMovedApproaches(points, false, true);
}

function endpointRepair(points: Points, options: EndpointCorridors, atSource: boolean, sourceRequired: boolean, targetRequired: boolean, targetMoves: boolean, budget: WorkBudget, path: string) {
  let shortFallback = null;
  const first = atSource ? 1 : points.length - 2, limit = atSource ? points.length : -1, step = atSource ? 1 : -1;
  for (let index = first; index !== limit; index += step) {
    budget.charge('comparisons', 1, path);
    const connections = connectionsToPort(points[index], atSource ? options.sourcePort : options.targetPort,
      atSource ? options.sourceBox : options.targetBox, atSource ? options.sourceSide : options.targetSide,
      atSource ? options.targetBox : options.sourceBox, budget, path);
    for (const connection of connections) {
      budget.charge('comparisons', 1, path);
      const assembled = compactPoints(atSource
        ? [[...connection].reverse(), points.slice(index + 1)].flat()
        : [points.slice(0, index), connection].flat());
      if (!usableMovedApproaches(assembled, options, sourceRequired, targetRequired)) continue;
      // The opposite end may still need repair. Check completed routes before
      // choosing one so a blocked retained segment cannot stop the search.
      const targetPending = atSource && targetMoves && needsTargetApproachRepair(assembled, options);
      if (!targetPending && !routeAvoidsEndpointBoxes(assembled, options, budget, path)) continue;
      if (readableMovedApproaches(assembled, sourceRequired, targetRequired)) return assembled;
      if (betterShortApproach(assembled, shortFallback, sourceRequired, targetRequired)) shortFallback = assembled;
    }
  }
  return shortFallback;
}
function routeAvoidsEndpointBoxes(points: Points, options: EndpointCorridors, budget: WorkBudget, path: string) {
  const boxes = [options.sourceBox, options.targetBox].filter(Boolean);
  return !points.slice(1).some((next, index) => boxes.some(box => {
    budget.charge('comparisons', 1, path);
    return segmentEntersBox([points[index], next], bounds(box));
  }));
}
function validMovedEndpointRoute(points: Points, options: EndpointCorridors, sourceRequired: boolean, targetRequired: boolean, budget: WorkBudget, path: string) {
  return usableMovedApproaches(points, options, sourceRequired, targetRequired)
    && routeAvoidsEndpointBoxes(points, options, budget, path);
}
function clearBridgeRoute(points: Points, options: EndpointCorridors & {bridgeObstacles?: BridgeObstacles | null}, budget: WorkBudget, path: string) {
  if (!validMovedEndpointRoute(points, options, true, true, budget, path)) return false;
  const obstacles = options.bridgeObstacles;
  if (!obstacles) return true;
  return !points.slice(1).some((next, index) => {
    const segment: AreaBoundary = [points[index], next];
    return obstacles.boxes.some(box => {
      budget.charge('comparisons', 1, path);
      return segmentEntersBox(segment, bounds(box));
    }) || obstacles.text.some(text => {
      budget.charge('comparisons', 1, path);
      return segmentTouchesBox(segment, bounds(text), 4);
    });
  });
}
function bridgeEndpointPorts(options: EndpointCorridors, budget: WorkBudget, path: string) {
  const boxes = new Map([['source', options.sourceBox], ['target', options.targetBox]]);
  const bridgeOptions = { ...options,
    bridgeObstacles: typeof options.bridgeObstacles === 'function' ? options.bridgeObstacles() : options.bridgeObstacles };
  const candidates = obstacleDetourCandidates(
    options.sourcePort, options.targetPort, options.sourceSide, options.targetSide, boxes, [], budget, path,
  ).filter(candidate => clearBridgeRoute(candidate, bridgeOptions, budget, path));
  budget.list(candidates.length, path);
  return candidates.sort((left, right) => {
    budget.charge('comparisons', left.length + right.length, path);
    return routeLength(left) - routeLength(right);
  })[0] ?? null;
}

function repairMovedEndpointCorridors(points: Points, {
  sourceBox, targetBox, sourcePort, targetPort, sourceSide, targetSide,
  sourceMoved, targetMoved, bridgePorts = false, bridgeObstacles = null,
}: EndpointCorridors & {sourceMoved: boolean; targetMoved: boolean; bridgePorts?: boolean}, budget: WorkBudget, path: string) {
  budget.list(points.length, path);
  const options = { sourceBox, targetBox, sourcePort, targetPort, sourceSide, targetSide, bridgeObstacles };
  const exact = validMovedEndpointRoute(points, options, sourceMoved, targetMoved, budget, path);
  if (exact && readableMovedApproaches(points, sourceMoved, targetMoved)) return points;
  const snapped = compactPoints(points.map((point, index) => sourceMoved && index === 0 ? sourcePort
    : targetMoved && index === points.length - 1 ? targetPort : point));
  const fallback = validMovedEndpointRoute(snapped, options, sourceMoved, targetMoved, budget, path) ? snapped : null;
  let bridge: Points | null | undefined;
  const lastResort = () => {
    if (fallback) return fallback;
    if (bridge === undefined) bridge = bridgePorts && points.length === 2
      ? bridgeEndpointPorts(options, budget, path) : null;
    return bridge;
  };
  let repaired: Points | null = points;
  if (sourceMoved && (!sourceApproach(repaired, sourcePort, sourceSide)
    || approachLength(repaired, true) < 12 - 1e-6)) {
    repaired = endpointRepair(repaired, options, true, true, false, targetMoved, budget, path);
    if (!repaired) return lastResort();
  }
  if (targetMoved && needsTargetApproachRepair(repaired, options)) {
    repaired = endpointRepair(repaired, options, false, sourceMoved, true, targetMoved, budget, path);
    if (!repaired) return lastResort();
  }
  if (!validMovedEndpointRoute(repaired, options, sourceMoved, targetMoved, budget, path)) return lastResort();
  if (readableMovedApproaches(repaired, sourceMoved, targetMoved)) return repaired;
  return fallback && betterShortApproach(fallback, repaired, sourceMoved, targetMoved) ? fallback : repaired;
}

// Compare at reroute time: editor paths need not clear a flag on every edit.
function engineRouteMatches(arrow: Pick<SceneElementView, 'points' | 'autoRoute'>) {
  const autoRoute = arrow.autoRoute;
  if (!Array.isArray(autoRoute)) return null;
  const origin = arrow.points![0], interior = arrow.points!.slice(1, -1);
  return interior.length === autoRoute.length && interior.every((point, index) =>
    point.every((value, axis) => Math.abs(value - origin[axis] - autoRoute[index][axis]) <= 0.25));
}
const interiorRoute = (points: Points) => points.slice(1, -1).map((point): RoutePoint => [point[0] - points[0][0], point[1] - points[0][1]]);

const pointDistance = (left: PointInput, right: PointInput) => Math.hypot(left[0] - right[0], left[1] - right[1]);
const sideForPoint = (box: Box, point: PointInput): SourceSide => ([
  ['top', Math.abs(point[1] - box.y)], ['right', Math.abs(point[0] - box.x - box.width)],
  ['bottom', Math.abs(point[1] - box.y - box.height)], ['left', Math.abs(point[0] - box.x)],
] satisfies [SourceSide, number][]).sort((left, right) => left[1] - right[1])[0][0];
function routeDirectionPreserved(current: SceneElementView, sourcePoint: PointInput, targetPoint: PointInput) {
  if (!finiteRoute(current)) return false;
  const incoming = routeEndpoints(current);
  const direct = pointDistance(incoming[0], sourcePoint) + pointDistance(incoming.at(-1)!, targetPoint);
  const reversed = pointDistance(incoming[0], targetPoint) + pointDistance(incoming.at(-1)!, sourcePoint);
  return direct + 1 < reversed;
}

function verifiedCardMoves(model: DrawingModel, previousElements: SceneElementView[], elements: SceneElementView[], budget: WorkBudget) {
  const path = '/inspection/repair/cards';
  budget.list(previousElements.length, path); budget.list(elements.length, path); budget.list(model.nodes.length, path);
  budget.charge('values', previousElements.length + elements.length + model.nodes.length, path);
  const previous = new Map(previousElements.map(element => [element.id, element]));
  const byNode = new Map<string, SceneElementView[]>(model.nodes.map(node => [node.id, []]));
  for (const element of elements) {
    budget.charge('comparisons', 1, path);
    const members = !element.isDeleted && element.part?.kind === 'node' && byNode.get(element.part.subjectId);
    if (members) members.push(element);
  }
  const moved = new Set<string>();
  for (const node of model.nodes) {
    const members = byNode.get(node.id)!;
    budget.list(members.length, path);
    const shape = members.find(element => element.part!.role === 'shape'), beforeShape = shape && previous.get(shape.id);
    if (!shape || !beforeShape) continue;
    const dx = shape.x - beforeShape.x, dy = shape.y - beforeShape.y;
    if ((Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) && members.every(element => {
      budget.charge('comparisons', 1, path);
      const before = previous.get(element.id);
      return before && !before.isDeleted && Math.abs(element.x - before.x - dx) <= 0.25
        && Math.abs(element.y - before.y - dy) <= 0.25 && Math.abs(element.width! - before.width!) <= 0.25
        && Math.abs(element.height! - before.height!) <= 0.25;
    })) moved.add(node.id);
  }
  return moved;
}

/** Save shares the repair decision, including its automatic-neighbor bounds.
 * Cold inspection never calls this baseline-aware path. */
export function inspectDeclaredEndpointCorridors(model: DrawingModel, previousElements: SceneElementView[], elements: SceneElementView[], budget = createWorkBudget("inspection")): SourceDiagnostic[] {
  try {
    const diagnostics: SourceDiagnostic[] = [];
    reconcileDiagramEndpoints(model, previousElements, elements, budget, diagnostics, true);
    return diagnostics;
  } catch (error) {
    if (!(error instanceof DrawSceneError) || !error.diagnostics?.every(d => d.code === 'DECLARED_ROUTE_OBSTRUCTED')) throw error;
    return error.diagnostics;
  }
}

/** Moving either card can make native binding shift either endpoint while interior
 * world points stay fixed. Carry proven automatic provenance even on refusal. */
export function retainDiagramRouteProvenance(model: DrawingModel, previousElements: SceneElementView[], elements: SceneElementView[], budget: WorkBudget) {
  if (!isDiagramPresentationProfile(model?.presentationProfile)) return elements;
  const moved = verifiedCardMoves(model, previousElements, elements, budget);
  if (!moved.size) return elements;
  const previous = new Map(previousElements.map(element => [element.id, element]));
  const edges = new Map(model.edges.map(edge => [edge.id, edge]));
  return elements.map(arrow => {
    budget.charge('comparisons', 1, '/inspection/repair/provenance');
    const edge = arrow.part?.kind === 'edge' && arrow.part.role === 'arrow' && edges.get(arrow.part.subjectId);
    const before = previous.get(arrow.id);
    if (!edge || !(moved.has(edge.from) || moved.has(edge.to)) || model.layout.routes?.[edge.id]?.waypoints?.length
      || !finiteRoute(arrow) || !finiteRoute(before) || engineRouteMatches(before) !== true
      || arrow.points.length !== before.points.length) return arrow;
    const points = routeEndpoints(arrow), oldPoints = routeEndpoints(before);
    if (!points.slice(1, -1).every((point, i) => {
      budget.charge('comparisons', 1, '/inspection/repair/provenance');
      return pointDistance(point, oldPoints[i + 1]) <= 0.01;
    })) return arrow;
    budget.charge('values', points.length * 2, '/inspection/repair/provenance');
    return update(arrow, {autoRoute: interiorRoute(points)});
  });
}

/** Presentation post-processing adds port fractions and rounded point geometry. */
/** Public calls own a fresh budget; the sixth argument is internal forwarding only. */
export function diagramRoute(
  model: RouteModel,
  edge: EdgeEndpoints,
  route: RouteSides & {points: Points},
  boxes: Boxes,
  textObstacles: readonly Box[] = [],
  _internalBudget?: WorkBudget,
  _internalContext?: DetourContextInput,
): Points {
  const budget = _internalBudget === undefined
    ? createWorkBudget() : requireWorkBudget(_internalBudget);
  const detourContextInput = _internalContext === undefined
    ? undefined : (requireWorkBudget(_internalBudget), _internalContext);
  const resolveDetourContext = () => typeof detourContextInput === 'function' ? detourContextInput() : detourContextInput;
  const path = resourcePath(budget, edge.id);
  budget.list(boxes.size, path); budget.list(textObstacles.length, path);
  assertDerivedPoints(route.points, path, budget);
  if (!isDiagramPresentationProfile(model.presentationProfile)) return route.points;
  const choice = relationPresentation(model, edge.id), ports = choice.ports;
  let points: Points | null | undefined = route.points;
  const shape = edgeShape(model, edge.id), paint = routePaint(model, edge.id);
  const routeTouchesText = (candidate: Points) => {
    if (!textObstacles.length) return false;
    const measured = measuredPoints(candidatePoints(candidate, shape, budget, path), shape, budget, path, paint);
    return textObstacles.some(box => {
      budget.charge('comparisons', 1, path);
      return measured.touchesBox(box, 4 + strokeRadius(measured)) || Boolean(paint && headTouchesBox(measured, bounds(box), 4));
    });
  };
  if (shape === 'straight' || shape === 'curved') {
    const source = boxes.get(edge.from)!, target = boxes.get(edge.to)!;
    const waypoints = model.layout.routes?.[edge.id]?.waypoints;
    if (shape === 'straight' && waypoints !== undefined) throw new DrawSceneError('Straight relations cannot declare waypoints.', [{code:'SHAPE_ROUTE_CONFLICT',path:`/relations/${edge.id}/route`,message:'Straight relations cannot declare waypoints.'}]);
    budget.charge('candidates', 1, path);
    const [start, end] = shape === 'straight' ? directEndpoints(source, target, ports)
      : [ports?.from ? portPoint(source, ports.from) : route.points[0],
        ports?.to ? portPoint(target, ports.to) : route.points.at(-1)!];
    if (waypoints) { budget.list(waypoints.length, path); budget.charge('values', waypoints.length, path); }
    points = shape === 'straight' ? [start, end] : waypoints?.length
      ? [start, ...waypoints.map(point => [point.x, point.y]), end]
      : ports?.from || ports?.to
        ? directOrthogonal(start, end, ports?.from?.side ?? route.sourceSide, ports?.to?.side ?? route.targetSide)
        : compactPoints(route.points);
    points = waypoints?.length ? points : compactPoints(points);
    assertDerivedPoints(points, path, budget);
    if (!simpleRouteClear(points, edge, boxes, textObstacles, budget, shape, paint)) {
      const sourceSide = ports?.from?.side ?? route.sourceSide, targetSide = ports?.to?.side ?? route.targetSide;
      if (shape === 'straight') throw declaredRouteObstructed(edge.id);
      if (waypoints?.length) {
        for (const [index, waypoint] of waypoints.entries()) for (const text of textObstacles) {
          budget.charge('comparisons', 1, path);
          const point = [waypoint.x, waypoint.y];
          if (segmentTouchesBox([point, point], bounds(text), 4)) throw declaredRouteObstructed(edge.id,
            `Relation ${JSON.stringify(edge.id)} has authored waypoint ${index + 1} [${point.join(', ')}] within the required 4-unit clearance of protected page text [${text.x}, ${text.y}, ${text.width}, ${text.height}]. Move this waypoint away from the text or move the page text.`);
        }
        const supported = boundedCurveSupports(authoredOrthogonal(start, end, sourceSide, targetSide, waypoints, true), budget, path);
        if (supported && simpleRouteClear(supported, edge, boxes, textObstacles, budget, shape, paint)) return supported;
        throw declaredRouteObstructed(edge.id);
      }
      const textBlocked = routeTouchesText(points);
      const detourContext = textBlocked ? resolveDetourContext() : undefined;
      const simpleCandidates = simpleOrthogonalCandidates(start, end, sourceSide, targetSide, budget, path, true);
      const detourCandidates = obstacleDetourCandidates(start, end, sourceSide, targetSide, boxes, textObstacles, budget, path);
      if (!ports?.from || !ports?.to) {
        const boundaryStart = ports?.from ? start : portPoint(source, { side: sourceSide });
        const boundaryEnd = ports?.to ? end : portPoint(target, { side: targetSide });
        if (!same(boundaryStart, start) || !same(boundaryEnd, end)) {
          simpleCandidates.push(...simpleOrthogonalCandidates(boundaryStart, boundaryEnd, sourceSide, targetSide, budget, path, true));
          detourCandidates.push(...obstacleDetourCandidates(boundaryStart, boundaryEnd, sourceSide, targetSide, boxes, textObstacles, budget, path));
        }
      }
      if (detourContext) {
        const clearSimple = simpleCandidates.filter(candidate => simpleRouteClear(candidate, edge, boxes, textObstacles, budget, shape, paint));
        points = pickBestDetourCandidate(clearSimple, edge, source, target, detourContext, budget, path, ports);
        if (!points) {
          const clearDetours = detourCandidates.filter(candidate => simpleRouteClear(candidate, edge, boxes, textObstacles, budget, shape, paint));
          points = pickBestDetourCandidate(clearDetours, edge, source, target, detourContext, budget, path, ports);
        }
        if (!points) {
          const supported = [...simpleCandidates, ...detourCandidates]
            .map(candidate => boundedCurveSupports(candidate, budget, path))
            .filter((candidate): candidate is Points => candidate !== null);
          const clearSupported = supported.filter(candidate => simpleRouteClear(candidate, edge, boxes, textObstacles, budget, shape, paint));
          points = pickBestDetourCandidate(clearSupported, edge, source, target, detourContext, budget, path, ports);
        }
      } else {
        const candidates = [...simpleCandidates, ...detourCandidates];
        candidates.push(...candidates.map(candidate => boundedCurveSupports(candidate, budget, path)).filter((candidate): candidate is Points => candidate !== null));
        points = candidates.find(candidate => simpleRouteClear(candidate, edge, boxes, textObstacles, budget, shape, paint));
      }
      if (!points) throw declaredRouteObstructed(edge.id);
      if (textBlocked) detourContext?.textDetoured.add(edge.id);
    }
    return points;
  }

  if (ports?.from || ports?.to) {
    const start = ports.from ? portPoint(boxes.get(edge.from)!, ports.from) : route.points[0];
    const end = ports.to ? portPoint(boxes.get(edge.to)!, ports.to) : route.points.at(-1)!;
    const sourceSide = ports.from?.side ?? route.sourceSide, targetSide = ports.to?.side ?? route.targetSide;
    const waypoints = model.layout.routes?.[edge.id]?.waypoints;
    if (waypoints?.length) {
      points = authoredOrthogonal(start, end, sourceSide, targetSide, waypoints);
      if (paint && !simpleRouteClear(points, edge, boxes, textObstacles, budget, shape, paint)) throw declaredRouteObstructed(edge.id);
    } else {
      const simpleCandidates = simpleOrthogonalCandidates(start, end, sourceSide, targetSide, budget, path);
      points = simpleCandidates.find(candidate => simpleRouteClear(candidate, edge, boxes, textObstacles, budget, shape, paint));
      const existing = compactPoints(route.points);
      if (!points && same(existing[0], start) && same(existing.at(-1)!, end)
        && followsPortDirections(existing, sourceSide, targetSide)
        && simpleRouteClear(existing, edge, boxes, textObstacles, budget, shape, paint)) points = existing;
      if (!points) {
        const repaired = repairMovedEndpointCorridors(route.points, {
          sourceBox: boxes.get(edge.from)!, targetBox: boxes.get(edge.to)!, sourcePort: start, targetPort: end,
          sourceSide, targetSide, sourceMoved: true, targetMoved: true,
        }, budget, path);
        if (repaired && simpleRouteClear(repaired, edge, boxes, textObstacles, budget, shape, paint)) points = repaired;
      }
      if (!points) {
        const textBlocked = simpleCandidates.some(candidate => routeTouchesText(candidate)) || routeTouchesText(existing);
        const detourContext = textBlocked ? resolveDetourContext() : undefined;
        const clearDetours = obstacleDetourCandidates(start, end, sourceSide, targetSide, boxes, textObstacles, budget, path)
          .filter(candidate => simpleRouteClear(candidate, edge, boxes, textObstacles, budget, shape, paint));
        points = pickBestDetourCandidate(clearDetours, edge, boxes.get(edge.from)!, boxes.get(edge.to)!, detourContext, budget, path, ports);
        if (points && textBlocked) detourContext?.textDetoured.add(edge.id);
      }
      if (!points) throw declaredRouteObstructed(edge.id);
    }
  } else if (!simpleRouteClear(points, edge, boxes, textObstacles, budget, shape, paint)) {
    const textBlocked = routeTouchesText(points);
    const detourContext = textBlocked ? resolveDetourContext() : undefined;
    points = defaultTextClearRoute(edge, route, boxes, textObstacles, budget, path, shape, paint, detourContext);
    if (!points) throw new DrawSceneError('No bounded default-port route clears the protected page text.', [{
      code: 'DEFAULT_ROUTE_TEXT_OBSTRUCTED', path: `/relations/${edge.id}`,
      message: 'Move the cards or declare an explicit route whose painted path clears protected page and area text.',
    }]);
    if (textBlocked) detourContext?.textDetoured.add(edge.id);
  }
  return candidatePoints(points, shape, budget, path);
}

/** Admit only route orientation that existed before a grouped-card move. */
export function admitDiagramRepairGeometry(model: DrawingModel, previousElements: SceneElementView[], elements: SceneElementView[], _internalBudget?: WorkBudget) {
  const budget = _internalBudget === undefined
    ? createWorkBudget('inspection') : requireWorkBudget(_internalBudget);
  if (!isDiagramPresentationProfile(model?.presentationProfile)) return true;
  const path = '/inspection/repair';
  budget.list(previousElements.length, path); budget.list(elements.length, path);
  budget.list(model.nodes.length, path); budget.list(model.edges.length, path);
  budget.charge('values', previousElements.length + elements.length + model.nodes.length + model.edges.length, path);
  const previous = new Map(previousElements.map(element => [element.id, element])), arrows = new Map<string, SceneElementView>(), shapes = new Map<string, SizedElement>();
  const current = new Map(elements.map(element => [element.id, element]));
  const movedNodes = verifiedCardMoves(model, previousElements, elements, budget);
  const movedShapes = new Set<string>();
  const bindingNode = (binding: BoundEndpoint | undefined, byId: ReadonlyMap<string, SceneElementView>) => {
    const endpoint = byId.get(binding?.elementId!), part = endpoint?.part;
    return part?.kind === 'node' && !endpoint!.isDeleted ? part.subjectId : null;
  };
  for (const element of elements) {
    budget.charge('comparisons', 1, path);
    const mapping = element.part;
    if (!mapping || element.isDeleted) continue;
    if (mapping.kind === 'edge' && mapping.role === 'arrow') arrows.set(mapping.subjectId, element);
    if (mapping.kind === 'node' && mapping.role === 'shape') {
      shapes.set(mapping.subjectId, element as SizedElement);
      const before = previous.get(element.id);
      if (before && (Math.abs(before.x - element.x) > 0.01 || Math.abs(before.y - element.y) > 0.01)) movedShapes.add(mapping.subjectId);
    }
  }
  if ([...movedShapes].some(nodeId => {budget.charge('comparisons', 1, path); return !movedNodes.has(nodeId);})) return false;
  return model.edges.every(edge => {
    budget.charge('comparisons', 1, path);
    const arrow = arrows.get(edge.id), before = arrow && previous.get(arrow.id), source = shapes.get(edge.from), target = shapes.get(edge.to);
    if (!finiteRoute(before) || !finiteRoute(arrow) || !source || !target
      || !matchesRouteShape(before, edgeShape(model, edge.id)) || !matchesRouteShape(arrow, edgeShape(model, edge.id))
      || before.startArrowhead !== arrow.startArrowhead || before.endArrowhead !== arrow.endArrowhead) return false;
    if ((before.startBinding || arrow.startBinding) && (bindingNode(before.startBinding, previous) !== edge.from
      || bindingNode(arrow.startBinding, current) !== edge.from)) return false;
    if ((before.endBinding || arrow.endBinding) && (bindingNode(before.endBinding, previous) !== edge.to
      || bindingNode(arrow.endBinding, current) !== edge.to)) return false;
    const oldPoints = routeEndpoints(before), ports = relationPresentation(model, edge.id).ports;
    const currentPoints = routeEndpoints(arrow), movedEndpoint = movedNodes.has(edge.from) || movedNodes.has(edge.to);
    if (ports?.from && pointDistance(currentPoints[0], portPoint(source, ports.from)) > 1 && !movedEndpoint) return false;
    if (ports?.to && pointDistance(currentPoints.at(-1)!, portPoint(target, ports.to)) > 1 && !movedEndpoint) return false;
    const expected = (shape: SizedElement, port: SourcePort | undefined, oldPoint: RoutePoint): RoutePoint => port ? portPoint(shape, port) : (() => {
      const oldShape = previous.get(shape.id);
      return oldShape ? [oldPoint[0] + shape.x - oldShape.x, oldPoint[1] + shape.y - oldShape.y] : oldPoint;
    })();
    return routeDirectionPreserved(arrow,
      expected(source, ports?.from, oldPoints[0]), expected(target, ports?.to, oldPoints.at(-1)!));
  });
}

/** Excalidraw may update bound ends again on pointer release. The viewer must
 * explicitly confirm that no arrow is selected/edited; callers without that
 * evidence retain native endpoint gestures. Interior world points stay fixed. */
export function restoreDiagramBoundEndpoints(model: DrawingModel, previousElements: SceneElementView[], elements: SceneElementView[], budget: WorkBudget) {
  if (!isDiagramPresentationProfile(model?.presentationProfile)) return elements;
  const path = '/inspection/repair/release';
  budget.charge('values', previousElements.length + elements.length, path);
  const previous = new Map(previousElements.map(element => [element.id, element]));
  const fields = ['x', 'y', 'width', 'height', 'angle'];
  // A card move/resize belongs to the normal endpoint repair, including Undo.
  if (elements.some(element => element.part?.kind === 'node' && fields.some(key => {
    budget.charge('comparisons', 1, path);
    return element[key] !== previous.get(element.id)?.[key];
  }))) return elements;
  const authored = new Set(model.edges.filter(edge => model.layout.routes?.[edge.id]?.waypoints?.length).map(edge => edge.id));
  return elements.map(arrow => {
    budget.charge('comparisons', 1, path);
    const before = previous.get(arrow.id), part = arrow.part;
    if (part?.kind !== 'edge' || part.role !== 'arrow' || arrow.isDeleted || before?.isDeleted
      || authored.has(part.subjectId) || !finiteRoute(before) || !finiteRoute(arrow)
      || engineRouteMatches(before) !== true || before.points.length !== arrow.points.length
      || !before.startBinding || !before.endBinding
      || ['startBinding', 'endBinding', 'autoRoute', 'labelAnchor', 'angle', 'roundness', 'roughness', 'startArrowhead', 'endArrowhead']
        .some(key => JSON.stringify(before[key]) !== JSON.stringify(arrow[key]))) return arrow;
    const oldPoints = routeEndpoints(before), points = routeEndpoints(arrow);
    if (!routeDirectionPreserved(arrow, oldPoints[0], oldPoints.at(-1)!)
      || !points.slice(1, -1).every((point, i) => {
      budget.charge('comparisons', 1, path);
      return pointDistance(point, oldPoints[i + 1]) <= 0.01;
    }) || pointDistance(points[0], oldPoints[0]) <= 0.01 && pointDistance(points.at(-1)!, oldPoints.at(-1)!) <= 0.01) return arrow;
    return update(arrow, Object.fromEntries([...fields, 'points'].map(key => [key, before[key]])));
  });
}

/** Keep moved endpoint ports authoritative without rebuilding the opposite
 * endpoint or the admitted interior route. */
export function reconcileDiagramEndpoints(
  model: DrawingModel, previousElements: SceneElementView[], elements: SceneElementView[],
  budget = createWorkBudget("inspection"), diagnostics: SourceDiagnostic[] = [], inspectionOnly = false,
  routeHistory?: RouteHistory, gestureActive = false,
): SceneElementView[] {
  if (!isDiagramPresentationProfile(model?.presentationProfile)) return elements;
  if (!admitDiagramRepairGeometry(model, previousElements, elements, budget)) return elements;
  budget.charge('values', elements.length + model.nodes.length, '/inspection/repair');
  const previous = new Map(previousElements.map(element => [element.id, element]));
  const currentByRole = new Map<string, SceneElementView>(), movedNodes = verifiedCardMoves(model, previousElements, elements, budget);
  for (const element of elements) {
    budget.charge('comparisons', 1, '/inspection/repair');
    const mapping = element.part;
    if (!mapping || element.isDeleted) continue;
    currentByRole.set(`${mapping.kind}\u0000${mapping.subjectId}\u0000${mapping.role}`, element);
  }
  if (!movedNodes.size && !routeHistory) return elements;
  const boxes = new Map(model.nodes.flatMap(node => {
    const shape = currentByRole.get(`node\u0000${node.id}\u0000shape`);
    return shape ? [[node.id, { x: shape.x, y: shape.y, width: shape.width!, height: shape.height! }]] : [];
  }));
  let restoredIds = new Set<string>();
  if (routeHistory && !inspectionOnly) {
    // Native Undo and Redo restore a route and then re-bind its ends, which shifts the
    // local origin away from autoRoute. Only a card-move frame may do that; the recalled
    // interior must then prove it is the same route, since a hand bend keeps the tag too.
    const reboundIds = new Set<string>();
    const automaticIds = new Set(elements.filter(arrow => {
      const before = previous.get(arrow.id);
      if (arrow.part?.kind !== 'edge' || arrow.part.role !== 'arrow' || arrow.isDeleted
        || model.layout.routes?.[arrow.part.subjectId]?.waypoints?.length
        || !finiteRoute(before) || !finiteRoute(arrow) || engineRouteMatches(before) !== true) return false;
      const matches = engineRouteMatches(arrow);
      if (matches === false && movedNodes.size) reboundIds.add(arrow.id);
      return matches === true || reboundIds.has(arrow.id);
    }).map(arrow => arrow.id));
    const recalled = recallRoutes(routeHistory, previousElements, elements, automaticIds, gestureActive);
    if (!movedNodes.size) return elements;
    if (recalled) {
      const candidate = reanchorDiagramLabels(recalled, budget, model);
      const routes = new Map(candidate.filter(e => e.type === 'arrow' && !e.isDeleted && e.part?.kind === 'edge')
        .map(e => [e.part!.subjectId, routeEndpoints(e as RoutedElement)]));
      const accepted = candidate.filter(e => automaticIds.has(e.id)).every(arrow => {
        const edge = model.edges.find(edge => edge.id === arrow.part!.subjectId)!, points = routes.get(edge.id)!;
        const ports = relationPresentation(model, edge.id).ports;
        if (reboundIds.has(arrow.id)) {
          const incoming = routeEndpoints(elements.find(e => e.id === arrow.id) as RoutedElement);
          budget.charge('comparisons', points.length, '/inspection/repair/history');
          if (incoming.length !== points.length
            || !points.slice(1, -1).every((point, i) => pointDistance(point, incoming[i + 1]) <= 0.01)) return false;
        }
        if (!same(points[0], ports?.from ? portPoint(boxes.get(edge.from)!, ports.from) : boundaryToward(boxes.get(edge.from)!, points[0]))
          || !same(points.at(-1)!, ports?.to ? portPoint(boxes.get(edge.to)!, ports.to) : boundaryToward(boxes.get(edge.to)!, points.at(-1)!))) return false;
        const text = candidate.filter((e): e is SizedElement => e.type === 'text' && !e.isDeleted && e.part?.kind !== 'node'
          && !(e.part?.kind === 'edge' && e.part.subjectId === edge.id));
        const occupied = text.filter(e => e.part?.kind === 'edge');
        const obstacles = new Map<string, Box>([...boxes, ...pageTextObstacleEntries(text, budget, { typography: model.presentationProfile === EDITORIAL_V5_PROFILE })]);
        const saved = recalled.find(e => e.id === arrow.id)!;
        if (JSON.stringify(saved.labelAnchor) !== JSON.stringify(arrow.labelAnchor)
          || !simpleRouteClear(points, edge, obstacles, occupied, budget, edgeShape(model, edge.id), routePaint(model, edge.id))) return false;
        const label = candidate.find(e => e.part?.kind === 'edge' && e.part.subjectId === edge.id && e.part.role === 'label');
        const checked = relationLabelGeometry(model, label ? {...edge, displayText: label.text} : edge,
          points, obstacles, occupied, routes, [], budget, arrow.labelAnchor);
        return !checked?.noSlot && JSON.stringify(checked?.anchor) === JSON.stringify(arrow.labelAnchor);
      });
      if (accepted) {
        elements = candidate;
        restoredIds = automaticIds;
        for (const element of candidate) if (element.part && !element.isDeleted) {
          const part = element.part;
          currentByRole.set(`${part.kind}\u0000${part.subjectId}\u0000${part.role}`, element);
        }
      }
    }
  }
  const replacements = new Map<string, SceneElementView>(), blockedNeighbors = new Set<string>();
  // Safety precedes optional improvement, irrespective of model edge order.
  for (const edge of model.edges) {
    budget.charge('comparisons', 1, '/inspection/repair/neighbors');
    if (movedNodes.has(edge.from) || movedNodes.has(edge.to) || model.layout.routes?.[edge.id]?.waypoints?.length) continue;
    const arrow = currentByRole.get(`edge\u0000${edge.id}\u0000arrow`), before = arrow && previous.get(arrow.id);
    if (!finiteRoute(arrow) || engineRouteMatches(before ?? {}) === false) continue;
    const path = resourcePath(budget, edge.id);
    budget.charge('values', arrow.points.length * 3, path);
    const points = routeEndpoints(arrow), shape = edgeShape(model, edge.id);
    const route = measuredPoints(points, shape, budget, path, routePaint(model, edge.id));
    const pair = {route, checkHead: true,
      label: currentByRole.get(`edge\u0000${edge.id}\u0000label`) as SizedElement | undefined,
      mask: currentByRole.get(`edge\u0000${edge.id}\u0000label-mask`) as SizedElement | undefined};
    for (const id of movedNodes) {
      budget.charge('comparisons', 1, path);
      const box = boxes.get(id);
      if (!box) continue;
      const blocked = drawnPairTouchesBox(pair, box, budget, path);
      if (blocked) {
        // Inspection cannot publish the repair it computes. Refuse an overlap
        // still present in the saved scene; the viewer must apply repair first.
        if (inspectionOnly) throw declaredRouteObstructed(edge.id);
        budget.charge('values', 1, path);
        blockedNeighbors.add(edge.id);
        break;
      }
    }
  }
  const required = (edge: EdgeEndpoints) => movedNodes.has(edge.from) || movedNodes.has(edge.to) || blockedNeighbors.has(edge.id);
  const textOptions = { typography: model.presentationProfile === EDITORIAL_V5_PROFILE };
  let cachedPageTextObstacles: [string, Box][] | undefined;
  const pageTextObstacles = () => cachedPageTextObstacles ??= pageTextObstacleEntries(
    elements.filter((element): element is SizedElement => !element.isDeleted && element.type === 'text'
      && element.part?.kind !== 'node' && element.part?.kind !== 'edge'),
    budget,
    textOptions,
  );
  let nearbyChecked = 0;
  let remainingRelations = model.edges.length;
  for (const requiredPass of [true, false]) for (const edge of model.edges) {
    budget.charge('comparisons', 1, '/inspection/repair/neighbors');
    if (required(edge) !== requiredPass) continue;
    const remaining = remainingRelations--;
    const sourceMoved = movedNodes.has(edge.from), targetMoved = movedNodes.has(edge.to);
    const arrow = currentByRole.get(`edge\u0000${edge.id}\u0000arrow`), choice = relationPresentation(model, edge.id);
    if (restoredIds.has(arrow?.id!)) continue;
    if (!finiteRoute(arrow) || !boxes.has(edge.from) || !boxes.has(edge.to)) continue;
    const sourceBox = boxes.get(edge.from)!, targetBox = boxes.get(edge.to)!;
    const beforeArrow = previous.get(arrow.id), beforeSource = previous.get(currentByRole.get(`node\u0000${edge.from}\u0000shape`)?.id!);
    const beforeTarget = previous.get(currentByRole.get(`node\u0000${edge.to}\u0000shape`)?.id!);
    if (!finiteRoute(beforeArrow) || !beforeSource || !beforeTarget) continue;
    const beforePoints = routeEndpoints(beforeArrow);
    const translatedPort = (current: Position, prior: Position, point: PointInput): RoutePoint => [point[0] + current.x - prior.x, point[1] + current.y - prior.y];
    const sourcePort = choice.ports?.from ? portPoint(sourceBox, choice.ports.from)
      : translatedPort(sourceBox, beforeSource, beforePoints[0]);
    const targetPort = choice.ports?.to ? portPoint(targetBox, choice.ports.to)
      : translatedPort(targetBox, beforeTarget, beforePoints.at(-1)!);
    const anyEndpointMoved = sourceMoved || targetMoved;
    const path = resourcePath(budget, edge.id);
    const bridgePorts = Boolean(choice.ports?.from && choice.ports?.to)
      && beforePoints.length === 2 && !model.layout.routes?.[edge.id]?.waypoints?.length
      && !beforeArrow.roundness && !arrow.roundness;
    const bridgeObstacles = bridgePorts ? () => {
      const edgeLabels = elements.filter((element): element is SizedElement => !element.isDeleted && element.type === 'text'
        && element.part?.kind === 'edge' && !(element.part.subjectId === edge.id && element.part.role === 'label'));
      const obstacles = {
        boxes: [...boxes].filter(([id]) => id !== edge.from && id !== edge.to).map(([, box]) => box),
        text: [...edgeLabels, ...pageTextObstacles().map(([, box]) => box)],
      };
      budget.list(obstacles.boxes.length, path); budget.list(obstacles.text.length, path);
      budget.charge('values', (obstacles.boxes.length + obstacles.text.length) * 4, path);
      return obstacles;
    } : null;
    const options = {
      sourceBox, targetBox,
      sourcePort, targetPort,
      sourceSide: choice.ports?.from?.side ?? sideForPoint(beforeSource as SizedElement, beforePoints[0]),
      targetSide: choice.ports?.to?.side ?? sideForPoint(beforeTarget as SizedElement, beforePoints.at(-1)!),
      sourceMoved: sourceMoved || anyEndpointMoved && Boolean(choice.ports?.from),
      targetMoved: targetMoved || anyEndpointMoved && Boolean(choice.ports?.to),
      bridgePorts,
      bridgeObstacles,
    };
    const incomingPoints = routeEndpoints(arrow);
    const shape = edgeShape(model, edge.id);
    // Native binding has already moved an end in this frame; classify the admitted prior route.
    const provenance = engineRouteMatches(beforeArrow);
    const legacyGenerated = provenance === null && shape === 'orthogonal' && simpleOrthogonalCandidates(
      beforePoints[0], beforePoints.at(-1)!, options.sourceSide, options.targetSide, budget, path,
    ).some(candidate => candidate.length === beforePoints.length && candidate.every((point, index) => same(point, beforePoints[index])));
    const automatic = !model.layout.routes?.[edge.id]?.waypoints?.length && (provenance === true || legacyGenerated);
    if (!anyEndpointMoved) {
      if (!automatic) {
        const paint = routePaint(model, edge.id);
        if (paint) {
          const measured = measuredPoints(incomingPoints, shape, budget, path, paint);
          for (const id of movedNodes) {
            const box = boxes.get(id);
            if (box && drawnPairTouchesBox({route: measured, checkHead: true}, box, budget, path))
              throw declaredRouteObstructed(edge.id);
          }
        }
        continue;
      }
      if (!blockedNeighbors.has(edge.id)) {
        const xs = incomingPoints.map(point => point[0]), ys = incomingPoints.map(point => point[1]);
        const region = {x:Math.min(...xs) - 128, y:Math.min(...ys) - 128,
          width:Math.max(...xs) - Math.min(...xs) + 256, height:Math.max(...ys) - Math.min(...ys) + 256};
        if (![...movedNodes].some(id => {
          const current = boxes.get(id), prior = previous.get(currentByRole.get(`node\u0000${id}\u0000shape`)?.id!);
          return current && intersects(region, current) || prior && intersects(region, prior as SizedElement);
        })) continue;
        if (nearbyChecked >= 64) {
          warnPairComparison(diagnostics, path, true);
          continue;
        }
        nearbyChecked++;
      }
    }
    const improving = !required(edge), work = improving ? pairSearchBudget(budget, undefined, remaining) : budget;
    try {
      let points: Points | null, selected: RelationPair | undefined;
      if (automatic) {
        const occupied = elements.filter((element): element is SizedElement => !element.isDeleted && element.type === 'text'
          && element.part?.kind === 'edge' && element.part.subjectId !== edge.id);
        const obstacles = new Map<string, Box>([...boxes, ...pageTextObstacles()]);
        const foreignRoutes = new Map(elements.filter(element => element.type === 'arrow' && !element.isDeleted
          && element.part?.kind === 'edge' && finiteRoute(element)).map(element =>
            [element.part!.subjectId, routeEndpoints((replacements.get(element.id) ?? element) as RoutedElement)]));
        const direct = directEndpoints(sourceBox, targetBox, choice.ports);
        const ends = [choice.ports?.from ? sourcePort : direct[0], choice.ports?.to ? targetPort : direct[1]];
        const moved = incomingPoints.map((point, index) => index === 0 ? ends[0] : index === incomingPoints.length - 1 ? ends[1] : point);
        // Moving cards retains the admitted display wrapping; only a fresh build reflows it.
        const priorLabel = previous.get(currentByRole.get(`edge\u0000${edge.id}\u0000label`)?.id!);
        const retainedEdge = priorLabel ? {...edge, displayText: priorLabel.text} : edge;
        selected = selectRelationPair(model, retainedEdge,
          {sourceSide: choice.ports?.from?.side ?? sideForPoint(sourceBox, ends[0]),
            targetSide: choice.ports?.to?.side ?? sideForPoint(targetBox, ends[1])},
          moved, obstacles, occupied, foreignRoutes, [], work, {previous: beforePoints, diagnostics, remainingRelations: remaining});
        points = selected.points;
        if (!simpleRouteClear(points, edge, boxes, [], work, shape, routePaint(model, edge.id))
          || shape !== 'curved' && shape !== 'straight' && !validMovedEndpointRoute(points, options, Boolean(choice.ports?.from), Boolean(choice.ports?.to), work, path)) throw declaredRouteObstructed(edge.id);
      } else {
        if (!anyEndpointMoved) continue;
        if (shape === 'straight' || shape === 'curved') {
          points = shape === 'straight' ? [sourcePort, targetPort]
            : incomingPoints.map((point, index) => index === 0 ? sourcePort : index === incomingPoints.length - 1 ? targetPort : point);
          if (!simpleRouteClear(points, edge, boxes, [], work, shape, routePaint(model, edge.id))) throw declaredRouteObstructed(edge.id);
        } else points = repairMovedEndpointCorridors(incomingPoints, options, work, path);
      }
      if (!Array.isArray(points) || points.length < 2 || points.length > 256) {
        if (choice.ports?.from || choice.ports?.to) throw declaredRouteObstructed(edge.id);
        continue;
      }
      const paint = routePaint(model, edge.id);
      if (paint && !automatic) {
        const measured = measuredPoints(points, shape, work, path, paint);
        for (const [id, box] of boxes) {
          if (drawnPairTouchesBox({route: measured, checkHead: true}, box, work, path, id === edge.from || id === edge.to))
            throw declaredRouteObstructed(edge.id);
        }
      }
      work.list(points.length, path); work.charge('values', points.length * 3, path);
      const [x, y] = points[0], local = points.map(point => [point[0] - x, point[1] - y]);
      replacements.set(arrow.id, update(arrow, {
        x, y, points: local,
        ...(automatic ? {autoRoute: interiorRoute(points)} : {}),
        ...(selected?.label ? {labelAnchor: selected.label.anchor} : {}),
        width: Math.max(...points.map(point => point[0])) - Math.min(...points.map(point => point[0])),
        height: Math.max(...points.map(point => point[1])) - Math.min(...points.map(point => point[1])),
      }));
    } catch (error) {
      if (!improving || !(error instanceof PairComparisonLimit || error instanceof LayoutResourceError || error instanceof DrawSceneError
        && error.diagnostics?.every(d => d.code === 'DECLARED_ROUTE_OBSTRUCTED'))) throw error;
      if (!(error instanceof DrawSceneError)) warnPairComparison(diagnostics, path,
        !(error instanceof PairComparisonLimit) || error.searchReduced);
    }
  }
  return replacements.size ? elements.map(element => replacements.get(element.id) ?? element) : elements;
}

/** Native segment editing may spuriously bind an unchanged endpoint to a card
 * text tier. Restore shapes only when both painted ends remain at their exact
 * declared ports; a real reconnection therefore remains semantic drift. */
export function reconcileDiagramBindings(model: DrawingModel, previousElements: SceneElementView[], elements: SceneElementView[], budget = createWorkBudget("inspection")) {
  if (!isDiagramPresentationProfile(model?.presentationProfile)) return elements;
  const previous = new Map(previousElements.map(element => [element.id, element]));
  const byId = new Map(elements.map(element => [element.id, element]));
  const byRole = new Map<string, SizedElement>();
  for (const element of elements) {
    const mapping = element.part;
    if (mapping && !element.isDeleted) byRole.set(`${mapping.kind}\u0000${mapping.subjectId}\u0000${mapping.role}`, element as SizedElement);
  }
  const replacements = new Map<string, SceneElementView>(), near = (left: PointInput, right: PointInput) => Math.abs(left[0] - right[0]) <= 1 && Math.abs(left[1] - right[1]) <= 1;
  const tierRoles = new Set(['type', 'tag', 'name', 'technology', 'responsibility', 'outcome', 'claim', 'external']);
  const repairableTier = (binding: BoundEndpoint | undefined, nodeId: string, shapeId: string) => {
    if (binding?.elementId === shapeId) return true;
    const target = byId.get(binding?.elementId!), mapping = target?.part;
    return target?.type === 'text' && !target.isDeleted && mapping?.kind === 'node'
      && mapping.subjectId === nodeId && tierRoles.has(mapping.role);
  };
  for (const edge of model.edges) {
    const arrow = byRole.get(`edge\u0000${edge.id}\u0000arrow`), before = arrow && previous.get(arrow.id);
    const source = byRole.get(`node\u0000${edge.from}\u0000shape`), target = byRole.get(`node\u0000${edge.to}\u0000shape`);
    const ports = relationPresentation(model, edge.id).ports;
    if (!finiteRoute(arrow) || !finiteRoute(before) || !source || !target || !ports?.from || !ports?.to
      || before.startBinding?.elementId !== source.id || before.endBinding?.elementId !== target.id) continue;
    const points = arrow.points.map(([x, y]) => [arrow.x + x, arrow.y + y]);
    if (!near(points[0], portPoint({ x: source.x, y: source.y, width: source.width, height: source.height }, ports.from))
      || !near(points.at(-1)!, portPoint({ x: target.x, y: target.y, width: target.width, height: target.height }, ports.to))) continue;
    if (!repairableTier(arrow.startBinding, edge.from, source.id) || !repairableTier(arrow.endBinding, edge.to, target.id)) continue;
    const wrongIds = new Set([arrow.startBinding?.elementId !== source.id && arrow.startBinding?.elementId,
      arrow.endBinding?.elementId !== target.id && arrow.endBinding?.elementId].filter((id): id is string => Boolean(id)));
    if (!wrongIds.size) continue;
    const startBinding = { ...before.startBinding, elementId: source.id }, endBinding = { ...before.endBinding, elementId: target.id };
    replacements.set(arrow.id, update(arrow, { startBinding, endBinding }));
    for (const endpoint of new Map([[source.id, source], [target.id, target]]).values()) {
      const current = replacements.get(endpoint.id) ?? endpoint, bound = Array.isArray(current.boundElements) ? current.boundElements : [];
      if (!bound.some(item => {budget.charge('comparisons', 1, resourcePath(budget, edge.id)); return item.id === arrow.id && item.type === 'arrow';})) replacements.set(endpoint.id, update(current, {
        boundElements: [...bound, { id: arrow.id, type: 'arrow' }],
      }));
    }
    for (const id of wrongIds) {
      const element = replacements.get(id) ?? byId.get(id), bound = element?.boundElements;
      if (!Array.isArray(bound) || !bound.some(item => {budget.charge('comparisons', 1, resourcePath(budget, edge.id)); return item.id === arrow.id && item.type === 'arrow';})) continue;
      const kept = bound.filter(item => {budget.charge('comparisons', 1, resourcePath(budget, edge.id)); return item.id !== arrow.id || item.type !== 'arrow';});
      replacements.set(id, update(element!, { boundElements: kept.length ? kept : null }));
    }
  }
  return replacements.size ? elements.map(element => replacements.get(element.id) ?? element) : elements;
}

/** Public calls own a fresh budget; the fifth argument is internal forwarding only. */
export function anchoredLabelBox(
  points: Points | Parameters<typeof measureRoute>[0], width: number, height: number,
  anchor: LabelAnchor, _internalOptions?: {budget?: WorkBudget; path?: string; route?: MeasuredRoute},
): Box {
  const internal = _internalOptions ?? {};
  const budget = internal.budget === undefined
    ? createWorkBudget('inspection') : requireWorkBudget(internal.budget);
  const path = internal.path ?? '/geometry/label';
  const route = internal.route && requireWorkBudget(internal.budget) ? internal.route
    : measureRoute(Array.isArray(points) ? {x:0,y:0,points} : points, {budget,path});
  return boxAtAnchor(route, width, height, anchor, path);
}
function boxAtAnchor(route: Pick<MeasuredRoute, 'pointAt'>, width: number, height: number, anchor: LabelAnchor, path: string) {
  const point = route.pointAt(anchor.at), gap = anchor.gap;
  let x = point[0] - width / 2, y = point[1] - height / 2;
  if (anchor.side === 'above') y -= height / 2 + gap;
  if (anchor.side === 'below') y += height / 2 + gap;
  if (anchor.side === 'left') x -= width / 2 + gap;
  if (anchor.side === 'right') x += width / 2 + gap;
  const box = {x, y, width, height}; assertDerivedBox(box, path); return box;
}

const intersects = (left: Box, right: Box, clearance = 4) => left.x < right.x + right.width + clearance
  && left.x + left.width + clearance > right.x && left.y < right.y + right.height + clearance
  && left.y + left.height + clearance > right.y;

/** The parts actually drawn, shared by candidate admission and uncapped move safety. */
function drawnPairTouchesBox(
  {route, checkHead, label, mask}: {route?: MeasuredRoute; checkHead?: boolean; label?: Box; mask?: Box},
  box: Box, budget: WorkBudget, path: string, endpoint = false,
) {
  budget.charge('comparisons', 1, path);
  if (route?.paint && paintedRouteTouchesBox(route, box, endpoint)) return true;
  if (route && !route.paint && (endpoint ? route.intersectsBox(box) : route.touchesBox(box, 4))
    || label && intersects(label, box) || mask && intersects(mask, box, 0)) return true;
  return Boolean(route && !route.paint && checkHead && headTouchesBox(route, bounds(box), 0, endpoint));
}

export function relationLabelTypography(model: LabelModel) {
  const profile = model.presentationProfile;
  const fontSize = profile === EDITORIAL_V5_PROFILE ? 15 : hasEditorialCardOptions(profile) ? 13
    : profile === C4_REFERENCE_PROFILE || isModernProfile(profile) || profile === 'task-card-v1' ? 14 : 15;
  const fontFamily = profile === C4_REFERENCE_PROFILE || isModernProfile(profile) || hasEditorialCardOptions(profile) || profile === 'task-card-v1' ? 2 : 3;
  return {fontSize, fontFamily: model.handwritten ? 5 : fontFamily};
}

export function relationLabelMetrics(model: LabelModel, edge: LabelEdge, budget?: WorkBudget, text = relationLabelText(model, edge)): RelationLabelMetrics | null {
  if (!text) return null;
  const {fontSize, fontFamily} = relationLabelTypography(model);
  if (budget) {
    const path = resourcePath(budget, edge.id);
    budget.text(text, path);
    budget.charge('comparisons', text.length, path);
    let lineCount = 1;
    for (const character of text) if (character === '\n') lineCount++;
    budget.list(lineCount, path); budget.charge('values', lineCount, path);
  }
  const lines = text.split('\n');
  const typography = model.presentationProfile === EDITORIAL_V5_PROFILE;
  const legacyBullets = Boolean(model.savedLegacyBullets);
  const legacyWidth = Math.max(...lines.map(line => nativeTextWidth(line, fontSize))) + 2;
  return {
    text, fontSize, fontFamily,
    width: Math.max(...lines.map(line => renderedTextWidth(line, fontSize, fontFamily, { typography, legacyBullets }))) + 2,
    legacyWidth,
    ...(typography && { typography: true as const }),
    ...(legacyBullets && { legacyBullets: true as const }),
    height: lines.length * fontSize * 1.25,
  };
}

/** Replace only inter-word spaces; authored line breaks and whole words are authoritative. */
export function wrapRelationLabel(metrics: RelationLabelMetrics | null, width: number, budget?: WorkBudget, path = '/layout/grid') {
  if (!metrics || metrics.text.includes('\n') || metrics.width <= width || !/^[^\s]+(?: [^\s]+)+$/u.test(metrics.text)) return null;
  budget?.charge('comparisons', metrics.text.length, path);
  const {fontSize, fontFamily} = metrics;
  const empty = renderedTextWidth('', fontSize, fontFamily, metrics);
  const space = renderedTextWidth(' ', fontSize, fontFamily, metrics) - empty;
  const lines = []; let line = '', used = empty + 2;
  for (const word of metrics.text.split(' ')) {
    const size = renderedTextWidth(word, fontSize, fontFamily, metrics) - empty;
    if (size + empty + 2 > width) return null;
    if (line && used + space + size > width) {
      lines.push(line); if (lines.length === 3) return null;
      line = ''; used = empty + 2;
    }
    if (line) { line += ' '; used += space; }
    line += word; used += size;
  }
  return [...lines, line].join('\n');
}

/** Route-dependent display metrics, shared by the reservation and final placement. */
export function relationRouteLabelMetrics(model: LabelModel, edge: LabelEdge, points: Points, budget: WorkBudget, metrics = relationLabelMetrics(model, edge, budget)) {
  if (!metrics || !points.every(point => Math.abs(point[1] - points[0][1]) < 1e-6)) return metrics;
  const wrapped = wrapRelationLabel(metrics, Math.abs(points.at(-1)![0] - points[0][0]) - 8, budget, resourcePath(budget, edge.id));
  return wrapped ? relationLabelMetrics(model, edge, budget, wrapped) : metrics;
}

function matchesLabelCopy(visible: unknown, canonical: string): visible is string {
  return visible === canonical || !canonical.includes('\n') && typeof visible === 'string'
    && visible.split('\n').length <= 3 && visible.replaceAll('\n', ' ') === canonical;
}

export function matchesRelationLabelMetrics(
  model: LabelModel, edge: LabelEdge, label: SceneElementView | undefined,
  options: {budget?: WorkBudget; baselineLabel?: SceneElementView | null} = {},
) {
  const text = relationLabelText(model, edge);
  if (!text || !label || !matchesLabelCopy(label.text, text)
    || label.originalText !== label.text && label.originalText !== text) return false;
  const metrics = relationLabelMetrics({...model, handwritten: label.fontFamily === 5}, edge, options.budget, label.text)!;
  if (label.fontSize !== metrics.fontSize || !matchesPresentationFont(label.fontFamily, metrics.fontFamily)
    || label.lineHeight !== 1.25 || Math.abs(label.height! - metrics.height) > 0.25) return false;
  const canonical = metrics.fontFamily === 5 ? [metrics.width] : [metrics.width, metrics.legacyWidth];
  const currentCanonical = canonical.some(width => Math.abs(width - label.width!) <= 0.25);
  if (!Object.hasOwn(options, 'baselineLabel')) return currentCanonical;
  const baseline = options.baselineLabel;
  return currentCanonical && !!baseline && label.text === baseline.text && canonical.some(width => Math.abs(width - baseline.width!) <= 0.25)
    && Math.abs(label.width! - baseline.width!) <= 0.25;
}

function labelBox(ownRoute: Pick<MeasuredRoute, 'pointAt'>, metrics: RelationLabelMetrics, anchor: LabelAnchor, _budget: WorkBudget, path: string) {
  return boxAtAnchor(ownRoute, metrics.width, metrics.height, anchor, path);
}

function collisionSafeAnchor(anchor: LabelAnchor, label: SizedElement, ownPoints: MeasuredRoute, foreignRoutes: MeasuredRoute[], budget: WorkBudget, path: string, obstacles: readonly Box[] = []) {
  const fractions = [anchor.at, ...[0.1, -0.1, 0.2, -0.2, 0.3, -0.3, 0.4, -0.4]
    .map(offset => Number((anchor.at + offset).toFixed(4))).filter(at => at >= 0.1 && at <= 0.9)];
  const sides = [anchor.side, ...LABEL_SIDES.filter(side => side !== anchor.side)];
  const gaps = [...new Set([anchor.gap, 8, 16, 24])];
  for (const at of [...new Set(fractions)]) for (const side of sides) for (const gap of gaps) {
    const candidate = { at, side, gap }, box = boxAtAnchor(ownPoints, label.width, label.height, candidate, path);
    if (obstacles.some(other => { budget.charge('comparisons', 1, path); return intersects(box, other); })) continue;
    if (ownPoints.paint && (ownPoints.touchesBox(box, 4 + strokeRadius(ownPoints)) || headTouchesBox(ownPoints, bounds(box), 4))) continue;
    if (foreignRoutes.some(route => route.paint && headTouchesBox(route, bounds(box), 4))) continue;
    const ownDistance = ownPoints.distanceToBox(box) - strokeRadius(ownPoints);
    const foreignDistance = Math.min(Infinity, ...foreignRoutes.map(points => points.distanceToBox(box) - strokeRadius(points)));
    if (ownDistance <= Math.max(24, 2 * label.fontSize!) && foreignDistance > ownDistance + 4) return candidate;
  }
  if (ownPoints.paint) throw declaredRouteObstructed(label.part!.subjectId, 'The label needs a clear position along its relation.');
  return anchor;
}

/** Reanchor only mapped presentation parts after native arrow geometry changes. */
export function reanchorDiagramLabels(elements: SceneElementView[], budget = createWorkBudget("inspection"), model?: RouteModel) {
  const modern = model ? isModernProfile(model.presentationProfile)
    : elements.some(e => e.part?.kind === 'node' && e.part.role === 'shape' && isModernProfile(e.part.presentation));
  function labelRoute(element: SceneElementView) {
    const paint = model ? routePaint(model, element.part!.subjectId) : modern &&
      (element.endArrowhead === 'arrow' || element.endArrowhead === 'triangle') && element.strokeWidth && element.strokeStyle
      ? { endArrowhead: element.endArrowhead, strokeWidth: element.strokeWidth, strokeStyle: element.strokeStyle } : undefined;
    return measureRoute(element, {budget, path:'/inspection/labels', paint});
  }
  budget.list(elements.length, "/inspection/labels");
  const byEdgeRole = new Map<string, SizedElement>();
  for (const element of elements) {
    const mapping = element.part;
    if (mapping?.kind === 'edge') byEdgeRole.set(`${mapping.subjectId}\u0000${mapping.role}`, element as SizedElement);
  }
  const routes = new Map(elements.filter(element => {
    const mapping = element.part;
    return mapping?.kind === 'edge' && mapping.role === 'arrow' && !element.isDeleted && finiteRoute(element);
  }).map(element => [element.part!.subjectId,
    labelRoute(element)]));
  const replacements = new Map<string, SceneElementView>();
  const typography = model ? model.presentationProfile === EDITORIAL_V5_PROFILE
    : elements.some(e => e.part?.kind === 'node' && e.part.role === 'shape' && e.part.presentation === EDITORIAL_V5_PROFILE);
  const fixed: Box[] = modern ? elements.flatMap((e): Box[] => {
    if (e.isDeleted) return [];
    if (e.part?.kind === 'node' && e.part.role === 'shape') return [e as SizedElement];
    if (e.part?.kind === 'page' && e.type === 'text') {
      const box = paintedTextObstacle(e, budget, { typography });
      return box ? [box] : [];
    }
    return [];
  }) : [];
  const occupied = new Map<string, Box>();
  if (modern) for (const element of byEdgeRole.values())
    if (element.part?.role === 'label' && !element.isDeleted) occupied.set(element.id, element);
  for (const arrow of elements) {
    const mapping = arrow.part, anchor = arrow.labelAnchor;
    if (mapping?.kind !== 'edge' || mapping.role !== 'arrow' || !validAnchor(anchor) || arrow.isDeleted || !finiteRoute(arrow)) continue;
    const label = byEdgeRole.get(`${mapping.subjectId}\u0000label`), mask = byEdgeRole.get(`${mapping.subjectId}\u0000label-mask`);
    if (!label || !mask || label.isDeleted || mask.isDeleted) continue;
    const points = routes.get(mapping.subjectId)!;
    occupied.delete(label.id);
    const nextAnchor = collisionSafeAnchor(anchor, label, points,
      [...routes.entries()].filter(([edgeId]) => edgeId !== mapping.subjectId).map(([, route]) => route), budget, resourcePath(budget, mapping.subjectId), modern ? [...fixed, ...occupied.values()] : []);
    if (JSON.stringify(nextAnchor) !== JSON.stringify(anchor)) replacements.set(arrow.id, update(arrow, {
      labelAnchor: nextAnchor,
    }));
    const box = boxAtAnchor(points, label.width, label.height, nextAnchor, resourcePath(budget, mapping.subjectId));
    if (modern) occupied.set(label.id, box);
    if (Math.abs(label.x - box.x) > 0.01 || Math.abs(label.y - box.y) > 0.01) replacements.set(label.id, update(label, { x: box.x, y: box.y }));
    const maskBox = { x: box.x - 4, y: box.y - 4, width: box.width + 8, height: box.height + 8 };
    if (Math.abs(mask.x - maskBox.x) > 0.01 || Math.abs(mask.y - maskBox.y) > 0.01
      || Math.abs(mask.width - maskBox.width) > 0.01 || Math.abs(mask.height - maskBox.height) > 0.01) replacements.set(mask.id, update(mask, maskBox));
  }
  return replacements.size ? elements.map(element => replacements.get(element.id) ?? element) : elements;
}

function anchorFromLabel(points: MeasuredRoute, label: SizedElement): LabelAnchor | null {
  const center: RoutePoint = [label.x + label.width / 2, label.y + label.height / 2], closest = points.project(center);
  if (closest.fraction < 0.1 || closest.fraction > 0.9) return null;
  const dx = center[0] - closest.point[0], dy = center[1] - closest.point[1];
  const side = Math.abs(dx) > Math.abs(dy) ? dx < 0 ? 'left' : 'right' : dy < 0 ? 'above' : 'below';
  const gap = side === 'above' ? closest.point[1] - label.y - label.height
    : side === 'below' ? label.y - closest.point[1]
      : side === 'left' ? closest.point[0] - label.x - label.width : label.x - closest.point[0];
  if (!Number.isFinite(gap) || gap < 8 || gap > 24) return null;
  return { at: closest.fraction, side, gap };
}

const arrowGeometry = (arrow: SceneElementView | undefined) => JSON.stringify([arrow?.x, arrow?.y, arrow?.points, arrow?.roundness, arrow?.roughness]);

/** Distinguish direct label movement from arrow geometry edits in the viewer. */
export function reconcileDiagramLabels(previousElements: SceneElementView[], elements: SceneElementView[], budget = createWorkBudget("inspection"), model?: RouteModel) {
  budget.list(previousElements.length, "/inspection/labels"); budget.list(elements.length, "/inspection/labels");
  const previous = new Map(previousElements.map(element => [element.id, element]));
  const byEdgeRole = new Map<string, SizedElement>();
  for (const element of elements) {
    const mapping = element.part;
    if (mapping?.kind === 'edge') byEdgeRole.set(`${mapping.subjectId}\u0000${mapping.role}`, element as SizedElement);
  }
  const replacements = new Map<string, SceneElementView>();
  for (const arrow of elements) {
    const mapping = arrow.part, anchor = arrow.labelAnchor;
    if (mapping?.kind !== 'edge' || mapping.role !== 'arrow' || !validAnchor(anchor) || arrow.isDeleted || !finiteRoute(arrow)) continue;
    const label = byEdgeRole.get(`${mapping.subjectId}\u0000label`), mask = byEdgeRole.get(`${mapping.subjectId}\u0000label-mask`);
    const oldArrow = previous.get(arrow.id), oldLabel = label && previous.get(label.id);
    if (!label || !mask || !oldArrow || !oldLabel) continue;
    const arrowChanged = arrowGeometry(oldArrow) !== arrowGeometry(arrow);
    const labelMoved = Math.abs(oldLabel.x - label.x) > 0.01 || Math.abs(oldLabel.y - label.y) > 0.01;
    if (!arrowChanged && labelMoved) {
      const points = measureRoute(arrow, {budget,path:resourcePath(budget, mapping.subjectId)}), nextAnchor = anchorFromLabel(points, label);
      if (nextAnchor) {
        replacements.set(arrow.id, update(arrow, { labelAnchor: nextAnchor }));
        replacements.set(mask.id, update(mask, { x: label.x - 4, y: label.y - 4, width: label.width + 8, height: label.height + 8 }));
        continue;
      }
    }
  }
  const reconciled = replacements.size ? elements.map(element => replacements.get(element.id) ?? element) : elements;
  return reanchorDiagramLabels(reconciled, budget, model);
}

/** Public calls own a fresh budget; the eighth argument is internal forwarding only. */
export function relationLabelGeometry(
  model: RouteModel, edge: RouteEdge, points: Points, boxes: Boxes, occupied: readonly Box[] = [],
  routes: Routes = new Map(), areaBoundaries: readonly AreaBoundary[] = [], _internalBudget?: WorkBudget, preferredAnchor?: LabelAnchor,
): RelationLabelGeometry | null {
  const budget = _internalBudget === undefined
    ? createWorkBudget() : requireWorkBudget(_internalBudget);
  const path = resourcePath(budget, edge.id);
  budget.list(points.length, path); budget.list(boxes.size, path); budget.list(routes.size, path);
  budget.list(occupied.length, path); budget.list(areaBoundaries.length, path);
  const originalMetrics = relationLabelMetrics(model, edge, budget);
  const metrics = relationRouteLabelMetrics(model, edge, points, budget, originalMetrics);
  if (!metrics || !originalMetrics) return null;
  const ownRoute = measuredPoints(points, edgeShape(model, edge.id), budget, path, routePaint(model, edge.id));
  budget.charge('values', boxes.size + routes.size, path);
  budget.charge('comparisons', routes.size, path);
  const obstacles = [...boxes.values()];
  const foreignRoutes: MeasuredRoute[] = [];
  for (const [id, route] of routes) {
    if (id !== edge.id) foreignRoutes.push(measuredPoints(route, edgeShape(model, id), budget, path, routePaint(model, id)));
  }
  const { fontSize, fontFamily } = metrics;
  const choice = relationPresentation(model, edge.id);
  const authored = choice.labelPosition === 'auto' || !choice.labelPosition ? null : choice.labelPosition;
  const authoredFractions = authored
    ? [authored.at, authored.at - 0.1, authored.at + 0.1, authored.at - 0.2, authored.at + 0.2].filter(at => at >= 0.1 && at <= 0.9) : [];
  const candidateCount = authored ? authoredFractions.length * (choice.ports ? 4 : 1) : 204;
  budget.list(candidateCount, path);
  let candidates = authored
    ? [...authoredFractions.map(at => ({ ...authored, at })),
      ...(choice.ports ? authoredFractions.flatMap(at => LABEL_SIDES
        .filter(side => side !== authored.side).map(side => ({ ...authored, at, side }))) : [])]
    : [0.5, 0.4, 0.6, 0.3, 0.7, 0.25, 0.75, 0.35, 0.65, 0.45, 0.55, 0.2, 0.8, 0.15, 0.85, 0.1, 0.9].flatMap(at => [8, 16, 24]
      .flatMap(gap => LABEL_SIDES.map(side => ({ at, side, gap }))));
  if (authored && choice.ports) candidates = candidates.flatMap(anchor => [anchor,
    ...[8, 16, 24].filter(gap => gap !== anchor.gap).map(gap => ({...anchor, gap}))]);
  if (validAnchor(preferredAnchor)) candidates.unshift(preferredAnchor);

  const locations = new Map<number, RoutePoint>();
  const cachedRoute = {pointAt(at: number) {
    if (!locations.has(at)) locations.set(at, ownRoute.pointAt(at));
    return locations.get(at)!;
  }};
  const tryAnchor = (fitted: RelationLabelMetrics, anchor: LabelAnchor) => {
    budget.charge('candidates', 1, path);
    const box = labelBox(cachedRoute, fitted, anchor, budget, path);
    if (obstacles.some(node => drawnPairTouchesBox({label:box}, node, budget, path))
      || occupied.some(other => {budget.charge('comparisons',1,path); return intersects(box,other);})
      || !authored && areaBoundaries.some(segment => {budget.charge('comparisons',1,path); return segmentTouchesBox(segment, bounds(box),8);})) return null;
    if (headTouchesBox(ownRoute, bounds(box), 4)) return null;
    if (foreignRoutes.some(route => route.touchesBox(box, 4 + strokeRadius(route)) || route.paint && headTouchesBox(route, bounds(box), 4))) return null;
    if (ownRoute.paint && ownRoute.touchesBox(box, 4 + strokeRadius(ownRoute))) return null;
    const ownDistance = ownRoute.distanceToBox(box) - strokeRadius(ownRoute);
    if (ownDistance > Math.max(24, 2 * fontSize)) return null;
    if (foreignRoutes.some(route => route.distanceToBox(box) - strokeRadius(route) <= ownDistance + 4)) return null;
    return { text: fitted.text, fontSize, fontFamily, anchor, box };
  };
  for (const fitted of metrics === originalMetrics ? [metrics] : [metrics, originalMetrics]) {
    for (const anchor of candidates) {
      const placed = tryAnchor(fitted, anchor);
      if (placed) return placed;
    }
  }
  // When foreign transit routes split a straight horizontal corridor during fresh build,
  // try wrapping to the widest free sub-corridor(s) before giving up and triggering a detour.
  if (budget.purpose === 'build' && foreignRoutes.length && !originalMetrics.text.includes('\n')
    && originalMetrics.text.includes(' ') && points.length >= 2
    && points.every(point => Math.abs(point[1] - points[0][1]) < 1e-6)) {
    const startX = points[0][0], endX = points.at(-1)![0], y = points[0][1];
    const minX = Math.min(startX, endX), maxX = Math.max(startX, endX), span = maxX - minX;
    if (span > 16) {
      const bandTop = y - 56, bandBottom = y + 56;
      const crossings: number[] = [];
      for (const route of foreignRoutes) {
        for (const [a, b] of routeSegments(route)) {
          budget.charge('comparisons', 1, path);
          const segTop = Math.min(a[1], b[1]), segBottom = Math.max(a[1], b[1]);
          if (segBottom < bandTop || segTop > bandBottom) continue;
          const dy = b[1] - a[1];
          const crossX = Math.abs(dy) > 1e-6
            ? a[0] + (b[0] - a[0]) * Math.max(0, Math.min(1, (y - a[1]) / dy))
            : (a[0] + b[0]) / 2;
          if (crossX > minX + 4 && crossX < maxX - 4) crossings.push(crossX);
        }
      }
      if (crossings.length) {
        crossings.sort((left, right) => left - right);
        const unique: number[] = [];
        for (const x of crossings) if (!unique.length || x - unique.at(-1)! > 1) unique.push(x);
        const cuts = [minX, ...unique, maxX];
        const subSpans: { usable: number; midAt: number }[] = [];
        for (let index = 0; index < cuts.length - 1; index += 1) {
          const left = cuts[index], right = cuts[index + 1];
          const leftPad = index > 0 ? 12 : 4, rightPad = index < cuts.length - 2 ? 12 : 4;
          const usable = right - left - leftPad - rightPad - 2;
          const rawAt = ((left + right) / 2 - startX) / (endX - startX);
          const midAt = Number(Math.max(0.1, Math.min(0.9, rawAt)).toFixed(4));
          if (usable > 8) subSpans.push({ usable, midAt });
        }
        subSpans.sort((left, right) => right.usable - left.usable);
        const seenTexts = new Set([originalMetrics.text, metrics.text]);
        for (const sub of subSpans.slice(0, 2)) {
          const wrapped = wrapRelationLabel(originalMetrics, sub.usable, budget, path);
          if (!wrapped || seenTexts.has(wrapped)) continue;
          seenTexts.add(wrapped);
          const fitted = relationLabelMetrics(model, edge, budget, wrapped);
          if (!fitted) continue;
          const localAnchors: LabelAnchor[] = authored ? candidates : [
            ...([8, 16].flatMap(gap => (['above', 'below', 'right', 'left'] as const).map(side => ({ at: sub.midAt, side, gap })))),
            ...candidates,
          ];
          for (const anchor of localAnchors) {
            const placed = tryAnchor(fitted, anchor);
            if (placed) return placed;
          }
        }
      }
    }
  }
  return { text: originalMetrics.text, fontSize, fontFamily,
    anchor: candidates[0], box: labelBox(ownRoute, originalMetrics, candidates[0], budget, path), noSlot: true };
}

/** One bounded presentation detour retry when the shared route has no safe label bay. */
/** Public calls own a fresh budget; the ninth argument is internal forwarding only. */
function* labelDetourCandidates(
  model: RouteModel, edge: RouteEdge, route: RouteSides, points: Points, boxes: Boxes,
  occupied: readonly Box[], routes: Routes, _areaBoundaries: readonly AreaBoundary[] = [], _internalBudget?: WorkBudget,
): Generator<Points[], Points[] | void> {
  const budget = _internalBudget === undefined
    ? createWorkBudget() : requireWorkBudget(_internalBudget);
  const path = resourcePath(budget, edge.id);
  if (edgeShape(model, edge.id) === 'straight' || !Array.isArray(points) || points.length < 2) return [];
  assertDerivedPoints(points, path, budget);
  budget.list(boxes.size, path); budget.list(occupied.length, path); budget.list(routes.size, path);
  const choice = relationPresentation(model, edge.id);
  let aligned = 0;
  for (let index = 1; index < points.length; index++) {
    budget.charge('comparisons', 1, path);
    if (points[index - 1][0] === points[index][0] || points[index - 1][1] === points[index][1]) aligned++;
  }
  const extraPorts = !choice.ports?.from && !choice.ports?.to ? 4 : 0;
  // Evaluate simple detours before allocating the large shifted-bay set.
  budget.charge('candidates', 16 + extraPorts, path);
  budget.charge('values', (16 * 6 + extraPorts * 6) * 3, path);
  const sourceSide = choice.ports?.from?.side ?? route.sourceSide, targetSide = choice.ports?.to?.side ?? route.targetSide;
  const start = points[0], end = points.at(-1)!, sourceStub = outwardStub(start, sourceSide), targetStub = outwardStub(end, targetSide);
  const all = [...boxes.values()], limits = {
    left: Math.min(...all.map(item => item.x)) - 64,
    right: Math.max(...all.map(item => item.x + item.width)) + 64,
    top: Math.min(...all.map(item => item.y)) - 64,
    bottom: Math.max(...all.map(item => item.y + item.height)) + 64,
  };
  const localBays = [];
  if (['left', 'right'].includes(sourceSide) && ['left', 'right'].includes(targetSide)) {
    for (const offset of [-48, 48, -56, 56, -60, 60, -64, 64, -68, 68, -72, 72]) {
      const y = (start[1] + end[1]) / 2 + offset;
      localBays.push([start, sourceStub, [sourceStub[0], y], [targetStub[0], y], targetStub, end]);
    }
  } else if (['top', 'bottom'].includes(sourceSide) && ['top', 'bottom'].includes(targetSide)) {
    for (const offset of [-48, 48, -56, 56, -60, 60, -64, 64, -68, 68, -72, 72]) {
      const x = (start[0] + end[0]) / 2 + offset;
      localBays.push([start, sourceStub, [x, sourceStub[1]], [x, targetStub[1]], targetStub, end]);
    }
  }
  budget.charge('candidates', localBays.length, path);
  budget.charge('values', localBays.length * 18, path);
  const candidates = [64, 128, 192, 256].flatMap(extra => [
    [start, sourceStub, [sourceStub[0], limits.top - extra + 64], [targetStub[0], limits.top - extra + 64], targetStub, end],
    [start, sourceStub, [sourceStub[0], limits.bottom + extra - 64], [targetStub[0], limits.bottom + extra - 64], targetStub, end],
    [start, sourceStub, [limits.left - extra + 64, sourceStub[1]], [limits.left - extra + 64, targetStub[1]], targetStub, end],
    [start, sourceStub, [limits.right + extra - 64, sourceStub[1]], [limits.right + extra - 64, targetStub[1]], targetStub, end],
  ]);
  if (!choice.ports?.from && !choice.ports?.to) {
    const sourceBox = boxes.get(edge.from)!, targetBox = boxes.get(edge.to)!;
    for (const side of ['left', 'right', 'top', 'bottom'] as const) {
      const candidateStart = portPoint(sourceBox, { side, at: 0.5 }), candidateEnd = portPoint(targetBox, { side, at: 0.5 });
      const candidateSourceStub = outwardStub(candidateStart, side), candidateTargetStub = outwardStub(candidateEnd, side);
      if (side === 'left' || side === 'right') {
        const outerX = side === 'left' ? limits.left : limits.right;
        candidates.unshift([candidateStart, candidateSourceStub, [outerX, candidateSourceStub[1]], [outerX, candidateTargetStub[1]], candidateTargetStub, candidateEnd]);
      } else {
        const outerY = side === 'top' ? limits.top : limits.bottom;
        candidates.unshift([candidateStart, candidateSourceStub, [candidateSourceStub[0], outerY], [candidateTargetStub[0], outerY], candidateTargetStub, candidateEnd]);
      }
    }
  }
  const curveBays = [];
  if (edgeShape(model, edge.id) === 'curved') for (const bay of localBays) {
    if (budget.purpose === 'inspection') {
      const support = bay.map(point => [...point]);
      const a = outwardStub(start,sourceSide), b = outwardStub(end,targetSide);
      a[0] = start[0]+(a[0]-start[0])*2/3; a[1] = start[1]+(a[1]-start[1])*2/3;
      b[0] = end[0]+(b[0]-end[0])*4/3; b[1] = end[1]+(b[1]-end[1])*4/3;
      support[1]=a; support[4]=b;
      if (['left','right'].includes(sourceSide)) {support[2][0]=a[0];support[3][0]=b[0];}
      else {support[2][1]=a[1];support[3][1]=b[1];}
      const dense = boundedCurveSupports(support,budget,path);
      if (dense) curveBays.push(dense);
      continue;
    }
    // A 12-unit orthogonal stub can reverse a native cubic beside a long leg.
    // Give the curve two full head lengths to turn, without moving its ports.
    for (const length of [30, 60]) {
      const support = bay.map(point => [...point]);
      const a = outwardStub(start, sourceSide), b = outwardStub(end, targetSide);
      a[0] = start[0] + (a[0]-start[0])*length/12; a[1] = start[1] + (a[1]-start[1])*length/12;
      b[0] = end[0] + (b[0]-end[0])*length/12; b[1] = end[1] + (b[1]-end[1])*length/12;
      support[1] = a; support[4] = b;
      if (['left','right'].includes(sourceSide)) {support[2][0]=a[0];support[3][0]=b[0];}
      else {support[2][1]=a[1];support[3][1]=b[1];}
      curveBays.push(sparseCurveSupports(support, budget, path));
    }
  }
  yield budget.purpose === 'build' ? curveBays.concat([...localBays, ...candidates].map(compactPoints))
    : [...localBays, ...candidates].map(compactPoints).concat(curveBays);
  budget.charge('candidates', 256 + aligned * 12, path);
  budget.charge('values', (256 * 8 + aligned * 12 * (points.length + 4)) * 3, path);
  const shifted = [];
  const shifts = [-72, -48, 48, 72], sourceHorizontal = ['left', 'right'].includes(sourceSide), targetHorizontal = ['left', 'right'].includes(targetSide);
  const outerXs = [0, 64, 128, 192].flatMap(extra => [limits.left - extra, limits.right + extra]);
  for (const outerX of outerXs) for (const sourceShift of shifts) for (const targetShift of shifts) {
    const sourceY = sourceHorizontal ? sourceStub[1] + sourceShift
      : sourceStub[1] + (sourceSide === 'top' ? -Math.abs(sourceShift) : Math.abs(sourceShift));
    const targetY = targetHorizontal ? targetStub[1] + targetShift
      : targetStub[1] + (targetSide === 'top' ? -Math.abs(targetShift) : Math.abs(targetShift));
    shifted.push([start, sourceStub, [sourceStub[0], sourceY], [outerX, sourceY], [outerX, targetY], [targetStub[0], targetY], targetStub, end]);
  }
  const outerYs = [0, 64, 128, 192].flatMap(extra => [limits.top - extra, limits.bottom + extra]);
  for (const outerY of outerYs) for (const sourceShift of shifts) for (const targetShift of shifts) {
    const sourceX = sourceHorizontal ? sourceStub[0] + (sourceSide === 'left' ? -Math.abs(sourceShift) : Math.abs(sourceShift)) : sourceStub[0] + sourceShift;
    const targetX = targetHorizontal ? targetStub[0] + (targetSide === 'left' ? -Math.abs(targetShift) : Math.abs(targetShift)) : targetStub[0] + targetShift;
    shifted.push([start, sourceStub, [sourceX, sourceStub[1]], [sourceX, outerY], [targetX, outerY], [targetX, targetStub[1]], targetStub, end]);
  }
  const bays = [];
  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1], b = points[index];
    if (a[0] !== b[0] && a[1] !== b[1]) continue;
    for (const offset of [-256, -192, -128, -72, -68, -64, 64, 68, 72, 128, 192, 256]) {
      const offsetA = a[0] === b[0] ? [a[0] + offset, a[1]] : [a[0], a[1] + offset];
      const offsetB = a[0] === b[0] ? [b[0] + offset, b[1]] : [b[0], b[1] + offset];
      bays.push([...points.slice(0, index), a, offsetA, offsetB, b, ...points.slice(index + 1)]);
    }
  }
  yield [...bays, ...shifted].map(compactPoints);
}

function boundedCurveSupports(points: Points, budget: WorkBudget, path: string) {
  if (points.length > 64) return null;
  const spacing = Math.max(24, routeLength(points) / (64 - points.length));
  const count = 1 + points.slice(1).reduce((sum, point, i) => sum + Math.max(1, Math.ceil(pointDistance(points[i], point) / spacing)), 0);
  if (count > 64) return null;
  budget.charge('candidates', 1, path); budget.charge('values', count * 3, path);
  const dense = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], steps = Math.max(1, Math.ceil(pointDistance(a,b) / spacing));
    for (let step = 1; step <= steps; step++) dense.push([a[0] + (b[0]-a[0])*step/steps, a[1] + (b[1]-a[1])*step/steps]);
  }
  return dense;
}

// Cut a corner with two supports instead of resampling every straight leg.
// Only automatic candidates use this: authored waypoints remain authoritative.
function sparseCurveSupports(points: Points, budget: WorkBudget, path: string) {
  budget.charge('comparisons', points.length, path);
  points = compactPoints(points);
  if (points.length < 3) return points;
  const result = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1], b = points[i], c = points[i + 1];
    const before = pointDistance(a,b), after = pointDistance(b,c), radius = Math.min(40, before / 3, after / 3);
    if (!radius) continue;
    result.push([b[0] + (a[0]-b[0])*radius/before, b[1] + (a[1]-b[1])*radius/before],
      [b[0] + (c[0]-b[0])*radius/after, b[1] + (c[1]-b[1])*radius/after]);
  }
  const end = points.at(-1)!, before = result.at(-1)!, length = pointDistance(before,end);
  if (length > 60) result.push([end[0]+(before[0]-end[0])*60/length,end[1]+(before[1]-end[1])*60/length],
    [end[0]+(before[0]-end[0])*30/length,end[1]+(before[1]-end[1])*30/length]);
  result.push(end);
  // Catmull–Rom handles use both neighbours. Bound the ratio of adjacent
  // chords so a long straight leg cannot pull a short corner into a reversal.
  // Bisect only the offending legs, keeping sparse supports on long runs.
  for (let changed = true; changed && result.length < 64;) {
    changed = false;
    budget.charge('comparisons', result.length, path);
    for (let i = 1; i < result.length; i++) {
      const length = pointDistance(result[i-1],result[i]);
      const neighbor = Math.min(i > 1 ? pointDistance(result[i-2],result[i-1]) : Infinity,
        i+1 < result.length ? pointDistance(result[i],result[i+1]) : Infinity);
      if (neighbor > 1e-6 && length > 3 * neighbor) {
        budget.charge('candidates',1,path); budget.charge('values',2,path);
        result.splice(i,0,[(result[i-1][0]+result[i][0])/2,(result[i-1][1]+result[i][1])/2]);
        changed = true; break;
      }
    }
  }
  budget.charge('candidates', 1, path); budget.charge('values', result.length * 3, path);
  return result;
}

function curveDefect(own: MeasuredRoute, foreign: [string, MeasuredRoute][] = []) {
  const quality = curveQuality(own);
  if (quality.loop) return 'Rendered curve returns to within 0.2 units of itself after more than 30 arc units.';
  if (quality.reversal) return `Rendered curve turns ${quality.turnDegrees.toFixed(1)} degrees within 30 scene units near arc distance ${quality.at.toFixed(1)} (limit 120).`;
  for (const [id, other] of foreign) {
    const pair = curvePairQuality(own, other);
    if (pair.overlap) return `Rendered curve runs within 4 units of relation ${JSON.stringify(id)} for ${pair.overlapLength.toFixed(1)} units outside the shared 30-unit port approach (limit 30).`;
    if (pair.headCollision) return `Rendered arrowhead meets relation ${JSON.stringify(id)} within 4 units with ${pair.headDegrees.toFixed(1)} degrees between native head directions (limit 10).`;
  }
  return null;
}

const unreadableCurve = (id: string, reason: string, repair = curveReadabilityRepair()) => new DrawSceneError('No readable native curve was found.', [{
  code:'CURVE_UNREADABLE', path:`/relations/${id}`,
  message:`Relation ${JSON.stringify(id)}: ${reason} ${repair}`,
}]);

/** Deferral ends here: a fresh curve never leaves with an unplaced label. Other shapes keep LABEL_NO_SLOT. */
export function assertPlacedCurveLabels(model: RouteModel, labels: ReadonlyMap<string, RelationLabelGeometry>, budget: WorkBudget) {
  if (budget.purpose !== 'build') return;
  for (const [id, label] of labels) {
    if (!label.noSlot) continue;
    if (isModernProfile(model.presentationProfile))
      throw declaredRouteObstructed(id, 'No label position clears the painted routes. Move the cards or change the label position.');
    if (edgeShape(model, id) !== 'curved') continue;
    throw unreadableCurve(id, 'No collision-free label slot remains on the final route set.',
      curveLabelSlotRepair(Boolean(model.layout.routes?.[id]?.waypoints?.length)));
  }
}

/** A final check is necessary: later pair selection can change a foreign route. */
export function assertReadableCurves(model: RouteModel, routes: Routes, budget: WorkBudget) {
  if (![...routes.keys()].some(id => edgeShape(model, id) === 'curved')) return;
  const measured = [...routes].map(([id, points]): [string, MeasuredRoute] => [id, measuredPoints(points, edgeShape(model, id), budget, resourcePath(budget,id), routePaint(model, id))]);
  for (const [id, own] of measured) {
    if (edgeShape(model, id) !== 'curved') continue;
    const reason = curveDefect(own, measured.filter(([other]) => other !== id));
    if (reason) throw unreadableCurve(id, reason);
  }
}

function adjacentFacingInfo(edge: EdgeEndpoints, boxes: Boxes): {
  facingFrom: SourceSide;
  facingTo: SourceSide;
  cardGap: number;
} | null {
  if (edge.from === edge.to) return null;
  const source = boxes.get(edge.from), target = boxes.get(edge.to);
  if (!source || !target) return null;
  const overlapY = Math.min(source.y + source.height, target.y + target.height) - Math.max(source.y, target.y);
  const overlapX = Math.min(source.x + source.width, target.x + target.width) - Math.max(source.x, target.x);
  const dx = Math.max(0, target.x - (source.x + source.width), source.x - (target.x + target.width));
  const dy = Math.max(0, target.y - (source.y + source.height), source.y - (target.y + target.height));
  if (overlapY > 0 && dx > 0 && dy === 0) {
    const left = Math.min(source.x + source.width, target.x + target.width);
    const right = Math.max(source.x, target.x);
    const top = Math.max(source.y, target.y);
    const bottom = Math.min(source.y + source.height, target.y + target.height);
    for (const [id, box] of boxes) {
      if (id === edge.from || id === edge.to) continue;
      if (box.x < right - 1 && box.x + box.width > left + 1 && box.y < bottom - 1 && box.y + box.height > top + 1) return null;
    }
    return source.x + source.width <= target.x
      ? { facingFrom: 'right', facingTo: 'left', cardGap: dx }
      : { facingFrom: 'left', facingTo: 'right', cardGap: dx };
  }
  if (overlapX > 0 && dy > 0 && dx === 0) {
    const top = Math.min(source.y + source.height, target.y + target.height);
    const bottom = Math.max(source.y, target.y);
    const left = Math.max(source.x, target.x);
    const right = Math.min(source.x + source.width, target.x + target.width);
    for (const [id, box] of boxes) {
      if (id === edge.from || id === edge.to) continue;
      if (box.x < right - 1 && box.x + box.width > left + 1 && box.y < bottom - 1 && box.y + box.height > top + 1) return null;
    }
    return source.y + source.height <= target.y
      ? { facingFrom: 'bottom', facingTo: 'top', cardGap: dy }
      : { facingFrom: 'top', facingTo: 'bottom', cardGap: dy };
  }
  return null;
}

// Scores use scene units. Shared runs are costlier than isolated crossings.
function pairScore(points: Points, own: MeasuredRoute, foreign: MeasuredRoute[], previous: Points | undefined, budget: WorkBudget, path: string, extraPenalty = 0) {
  let crossings = 0, contacts = 0, shared = 0;
  for (const route of foreign) {
    if (own.intersectsPath(route)) crossings++;
    else if (own.intersectsPath(route, {clearance: 4})) contacts++;
    if (own.kind === 'native-curve' && budget.purpose === 'build') {shared += curvePairQuality(own, route).overlapLength; continue;}
    const ownSegments = routeSegments(own), foreignSegments = routeSegments(route);
    for (const [a, b] of ownSegments) for (const [c, d] of foreignSegments) {
      budget.charge('comparisons', 1, path);
      const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
      if (length < 1e-6 || Math.abs(dx * (c[1] - a[1]) - dy * (c[0] - a[0])) > length * 0.25
        || Math.abs(dx * (d[1] - a[1]) - dy * (d[0] - a[0])) > length * 0.25) continue;
      const at = (point: PointInput) => ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / length;
      shared += Math.max(0, Math.min(length, Math.max(at(c), at(d))) - Math.max(0, Math.min(at(c), at(d))));
    }
  }
  const stability = previous && previous.length === points.length
    ? points.reduce((sum, point, index) => sum + pointDistance(point, previous[index]), 0) : 0;
  return pairBaseCost(points, own.length, own.paint) + extraPenalty + (own.kind === 'native-curve' && budget.purpose === 'build' ? 2 * points.length : 0)
    + 120 * crossings + 40 * contacts + 4 * shared + Math.min(1, 0.005 * stability);
}

function pairBaseCost(points: Points, length: number, paint?: RoutePaint) {
  const turns = points.slice(1, -1).reduce((sum, point, i) => {
    const a = points[i], b = points[i + 2], dx = point[0] - a[0], dy = point[1] - a[1];
    return sum + Math.abs(Math.atan2(dx * (b[1] - point[1]) - dy * (b[0] - point[0]), dx * (b[0] - point[0]) + dy * (b[1] - point[1]))) / (Math.PI / 2);
  }, 0);
  // Both native heads shrink to half of a short final segment.
  const shortHead = Math.max(0, terminalApproach(paint) - pointDistance(points.at(-2)!, points.at(-1)!));
  const shortSource = Math.max(0, 12 - pointDistance(points[0], points[1]));
  return length + 8 * turns + 4 * (shortHead + shortSource);
}

function fullHeadCandidate(points: Points, shape: RelationShape, budget: WorkBudget, path: string, shorten: boolean, paint?: RoutePaint) {
  // Reserve the radius consumed by rounding before the full native head.
  const length = terminalApproach(paint) + (shape === 'rounded' ? ROUNDED_RADIUS : shape === 'curved' && budget.purpose === 'build' ? 15 : 0);
  if (points.length < 4 || !shorten && pointDistance(points.at(-2)!, points.at(-1)!) >= length) return null;
  budget.charge('values', points.length * 2, path); budget.charge('comparisons', points.length * 2, path);
  points = compactPoints(points);
  if (points.length < 4) return null;
  const end = points.at(-1)!, corner = points.at(-2)!, before = points.at(-3)!;
  const axis = corner[1] === end[1] ? 0 : corner[0] === end[0] ? 1 : -1;
  if (axis < 0 || before[axis] !== corner[axis]) return null;
  const terminalLength = pointDistance(corner, end);
  if (!shorten && terminalLength >= length || shorten && Math.abs(terminalLength - length) < 1e-6) return null;
  budget.charge('candidates', 1, path); budget.charge('values', points.length * 3, path);
  const result = points.map(point => [...point]);
  result.at(-2)![axis] = result.at(-3)![axis] = end[axis] + Math.sign(corner[axis] - end[axis]) * length;
  if (shape === 'curved') {
    if (budget.purpose === 'build') return sparseCurveSupports(result, budget, path);
    const prefix = boundedCurveSupports(result.slice(0,-1),budget,path);
    return prefix ? [...prefix,end] : null;
  }
  budget.charge('values', result.length * 2, path); budget.charge('comparisons', result.length * 2, path);
  return compactPoints(result);
}

type InternalDetourState = {
  context: DetourContext;
  placedLabelEdgeIds?: ReadonlySet<string>;
};

/** One bounded route/label selector for fresh builds and automatic move repair.
 */
export function selectRelationPair(
  model: RouteModel & {edges: readonly EdgeEndpoints[]}, edge: RouteEdge, route: RouteSides, points: Points, boxes: Boxes,
  occupied: readonly Box[], routes: Routes, areaBoundaries: readonly AreaBoundary[] = [], _internalBudget?: WorkBudget,
  {previous, diagnostics = [], remainingRelations = 1, deferLabel = false}: PairOptions = {},
  _internalDetour?: InternalDetourState,
): RelationPair {
  const budget = _internalBudget === undefined ? createWorkBudget() : requireWorkBudget(_internalBudget);
  const detourState = _internalDetour === undefined
    ? undefined : (requireWorkBudget(_internalBudget), _internalDetour);
  const shape = edgeShape(model, edge.id), path = resourcePath(budget, edge.id);
  // Fresh generation is a readability admission boundary. Retained scenes and
  // native history keep their existing repair contract; never regenerate Undo.
  const checkQuality = shape === 'curved' && budget.purpose === 'build';
  const manual = Boolean(model.layout.routes?.[edge.id]?.waypoints?.length);
  const choice = relationPresentation(model, edge.id), paint = routePaint(model, edge.id);
  const source = boxes.get(edge.from)!, target = boxes.get(edge.to)!;
  const sourceSide = choice.ports?.from?.side ?? route.sourceSide;
  const targetSide = choice.ports?.to?.side ?? route.targetSide;
  const freePort = (id: string, box: Box, side: SourceSide) => {
    if (!checkQuality) return portPoint(box, {side});
    work.charge('comparisons', model.edges.length, path);
    const incident = model.edges.filter(e => e.from === id || e.to === id).map(e => e.id).sort();
    return portPoint(box, {side, at: Math.max(0.1, Math.min(0.9, (incident.indexOf(edge.id) + 1) / (incident.length + 1)))});
  };
  // Fixed same-side ports can shorten the outside rail to a full native head.
  const shortenHead = shape === 'curved' && Boolean(choice.ports?.from && choice.ports?.to) && sourceSide === targetSide;
  const start = choice.ports?.from ? portPoint(source, choice.ports.from) : points[0];
  const end = choice.ports?.to ? portPoint(target, choice.ports.to) : points.at(-1)!;
  const labelFor = (candidate: Points, work: WorkBudget) => relationLabelGeometry(model, edge, candidate, boxes, occupied, routes, areaBoundaries, work);
  let clearanceFailure = null, labelFailure = false;
  const clear = (candidate: Points, work: WorkBudget) => {
    if (shape === 'orthogonal' && candidate.some((point, i) => i && Math.abs(point[0] - candidate[i-1][0]) > 1e-6 && Math.abs(point[1] - candidate[i-1][1]) > 1e-6)) return false;
    if ((shape === 'orthogonal' || shape === 'rounded') && (choice.ports?.from || choice.ports?.to)
      && !followsPortDirections(candidate, choice.ports?.from?.side ?? sideForPoint(source, candidate[0]),
        choice.ports?.to?.side ?? sideForPoint(target, candidate.at(-1)!))) return false;
    const measured = measuredPoints(candidate, shape, work, path, paint);
    const head = terminalHead(measured);
    if (head.length !== 3) {clearanceFailure ??= 'The native arrowhead is degenerate.'; return false;}
    for (const [id, box] of boxes) {
      if (!drawnPairTouchesBox({route: measured, checkHead: true}, box, work, path, id === edge.from || id === edge.to)) continue;
      clearanceFailure ??= `The rendered route or head intersects obstacle ${JSON.stringify(id)} at [${box.x}, ${box.y}, ${box.width}, ${box.height}].`;
      return false;
    }
    for (const box of occupied) if (measured.touchesBox(box, 4 + strokeRadius(measured)) || paint && headTouchesBox(measured, bounds(box), 4)) {
      clearanceFailure ??= `The rendered route violates the 4-unit clearance of a placed label at [${box.x}, ${box.y}, ${box.width}, ${box.height}].`;
      return false;
    }
    return true;
  };
  if (manual || shape === 'straight') {
    if (paint && !clear(points, budget)) throw declaredRouteObstructed(edge.id, clearanceFailure ?? undefined);
    if (checkQuality) {
      const reason = curveDefect(measuredPoints(points, shape, budget, path, paint));
      if (reason) throw unreadableCurve(edge.id, reason);
    }
    return {points, label: labelFor(points, budget)};
  }
  const cells = model.layout.grid?.cells, a = cells?.[edge.from], b = cells?.[edge.to];
  const gridNeighbour = a && b && a[0] === b[0] && Math.abs(a[1] - b[1]) === 1;
  const aligned = !choice.ports?.from && !choice.ports?.to ? directEndpoints(source, target, choice.ports, gridNeighbour) : [start, end];
  const direct = aligned[0][0] === aligned[1][0] || aligned[0][1] === aligned[1][1] ? aligned : null;
  let shortHead: Points | null = null;
  if (direct && pointDistance(direct[0], direct[1]) > 24) {
    const [a,b] = direct, length = pointDistance(a,b), tip = [b[0] + (a[0] - b[0]) * 12 / length, b[1] + (a[1] - b[1]) * 12 / length];
    const approach = shape === 'curved' ? boundedCurveSupports([a, tip], budget, path) : [a, tip];
    if (approach) shortHead = [...approach, b];
  }
  const initial = [direct, shortHead, points].filter(candidate => candidate !== null);
  // Reuse the runtime's parallel lanes without a tiny dogleg between unequal-height cards.
  if (direct && direct[0][1] === direct[1][1] && !choice.ports?.from && !choice.ports?.to) {
    const top = Math.max(source.y + source.height * 0.1, target.y + target.height * 0.1);
    const bottom = Math.min(source.y + source.height * 0.9, target.y + target.height * 0.9);
    for (const y of [points[0][1], points.at(-1)![1]]) if (y >= top && y <= bottom)
      initial.push([[direct[0][0], y], [direct[1][0], y]]);
  }
  const adjacentFacing = !previous && !choice.ports?.from && !choice.ports?.to ? adjacentFacingInfo(edge, boxes) : null;
  const adjacentSidePenalty = (candidate: Points) => {
    if (!adjacentFacing) return 0;
    const fromSide = sideForPoint(source, candidate[0]), toSide = sideForPoint(target, candidate.at(-1)!);
    // Flat penalty for abandoning the facing-side corridor: strongly favors compact
    // facing routes over bottom/bottom loops without distorting non-facing fallbacks
    // (such as top->top vs right->top) when a huge label genuinely cannot fit in the gap.
    return fromSide !== adjacentFacing.facingFrom || toSide !== adjacentFacing.facingTo ? 240 : 0;
  };
  const adjacentPenalty = (candidate: Points) => adjacentSidePenalty(candidate);
  const detourPenalty = (candidate: Points, workBudget: WorkBudget) => {
    if (previous || budget.purpose !== 'build' || !detourState?.context.textDetoured.has(edge.id)) return 0;
    return detourCongestionPenalty(candidate, edge, source, target, detourState.context, workBudget, path, {
      scoreSourcePort: !choice.ports?.from,
      scoreTargetPort: !choice.ports?.to,
      scoreSegments: shape === 'curved' ? 'none' : 'parallel',
      placedLabelEdgeIds: detourState.placedLabelEdgeIds,
    });
  };
  const selection: {best: RelationPair | null; pending: RelationPair | null} = {best: null, pending: null};
  let score = Infinity, qualityFailure: string | null = null;
  const foreignFor = (work: WorkBudget) => [...routes].filter(([id]) => id !== edge.id)
    .map(([id, values]) => measuredPoints(values, edgeShape(model, id), work, path, routePaint(model, id)));
  // Every edge owns its short search; only expansion consumes the shared allowance.
  let stage: string = 'first', foreign: MeasuredRoute[] | null = null;
  const work = pairSearchBudget(budget, () => stage, remainingRelations);
  const seen = new Set();
  const evaluate = (candidate: Points) => {
    if (previous && shape === 'orthogonal') {
      let count;
      do {
        count = candidate.length;
        work.list(count, path); work.charge('comparisons', count, path);
        candidate = compactPoints(candidate);
      } while (candidate.length < count);
    }
    if (candidate.length < 2) return false;
    const key = JSON.stringify(candidate);
    if (seen.has(key)) return true;
    seen.add(key);
    const approxLength = routeLength(candidate);
    if (selection.best && pairBaseCost(candidate, approxLength, paint) + adjacentPenalty(candidate) >= score - 1e-6) return true;
    if (!clear(candidate, work)) return false;
    if (checkQuality) {
      const reason = curveDefect(measuredPoints(candidate, shape, work, path, paint), [...routes]
        .filter(([id]) => id !== edge.id).map(([id, values]) => [id, measuredPoints(values, edgeShape(model,id), work,path, routePaint(model, id))]));
      if (reason) {qualityFailure ??= reason; return false;}
    }
    const label = labelFor(candidate, work);
    if (label?.noSlot) {
      labelFailure = true;
      if (deferLabel && shape === 'curved' && !selection.pending) selection.pending = {points: candidate, label};
      return false;
    }
    if (!selection.best) {selection.best = {points: candidate, label}; stage = 'required';}
    if (!foreign) foreign = foreignFor(work);
    const measured = measuredPoints(candidate, shape, work, path, paint);
    const value = pairScore(candidate, measured, foreign, previous, work, path, adjacentPenalty(candidate) + detourPenalty(candidate, work));
    if (value < score - 1e-6) { selection.best = {points: candidate, label}; score = value; }
    return true;
  };
  const visit = (candidate: Points) => {
    evaluate(candidate);
    if (checkQuality && candidate.length > 3) {
      evaluate(sparseCurveSupports(candidate, work, path));
    }
    if (!previous && shape === 'curved' && selection.best
      && pairBaseCost(candidate, routeLength(candidate), paint) + adjacentPenalty(candidate) >= score - 1e-6) return;
    if (!previous && shape === 'curved' && candidate.length > 2
      && candidate.some((point, index) => index && pointDistance(candidate[index - 1], point) > 30)) {
      const support = boundedCurveSupports(candidate, work, path);
      if (support) evaluate(support);
    }
  };
  try {
    for (const candidate of initial) {
      if (checkQuality) visit(candidate);
      const fullHead = fullHeadCandidate(candidate, shape, work, path, shortenHead, paint);
      if (fullHead) visit(candidatePoints(fullHead, shape, work, path));
      if (!checkQuality) visit(candidate);
    }
    // A clear direct pair cannot be shortened; compare alternatives only for conflicts.
    if (selection.best && selection.best.points.length === 2 && score <= routeLength(selection.best.points) + 1 + 1e-6) return selection.best;
    const simple = simpleOrthogonalCandidates(start, end, sourceSide, targetSide, work, path);
    for (const candidate of simple) {
      visit(candidatePoints(candidate, shape, work, path));
    }
    // Free ends may change sides. Compare all sixteen bounded center-port pairs
    // before the outer bays; declared sides and fractions stay authoritative.
    if (!choice.ports?.from || !choice.ports?.to) {
      const sides = ['top', 'right', 'bottom', 'left'] as const;
      const alternatives = [];
      for (const from of choice.ports?.from ? [choice.ports.from.side] : sides)
        for (const to of choice.ports?.to ? [choice.ports.to.side] : sides) {
          const a = portPoint(source, choice.ports?.from ?? {side: from});
          const b = portPoint(target, choice.ports?.to ?? {side: to});
          if (checkQuality) {
            const ranked = simpleOrthogonalCandidates(choice.ports?.from ? a : freePort(edge.from,source,from),
              choice.ports?.to ? b : freePort(edge.to,target,to),from,to,work,path,true);
            ranked.sort((a,b) => {work.charge('comparisons',1,path); return routeLength(a)-routeLength(b);});
            alternatives.push(...ranked.slice(0,1));
          }
          const candidates = simpleOrthogonalCandidates(a, b, from, to, work, path);
          candidates.sort((a, b) => {work.charge('comparisons', 1, path); return routeLength(a) - routeLength(b);});
          alternatives.push(...(shape === 'curved' ? candidates.slice(0, 1) : candidates));
        }
      alternatives.sort((a, b) => { work.charge('comparisons', 1, path); return routeLength(a) - routeLength(b); });
      for (const candidate of alternatives) {
        if (checkQuality) visit(candidatePoints(candidate, shape, work, path));
        const fullHead = fullHeadCandidate(candidate, shape, work, path, shortenHead, paint);
        if (fullHead) visit(candidatePoints(fullHead, shape, work, path));
        if (!checkQuality) visit(candidatePoints(candidate, shape, work, path));
      }
    }
    // Recheck provisional labels after the bounded short search and the other relations.
    if (!selection.best && selection.pending) return selection.pending;
    if (selection.best && shape === 'curved') stage = 'expansion';
    for (const alternatives of labelDetourCandidates(model, edge, route, points, boxes, occupied, routes, areaBoundaries, work)) {
      alternatives.sort((a, b) => { work.charge('comparisons', 1, path); return routeLength(a) - routeLength(b); });
      for (const candidate of alternatives) {
        if (checkQuality) visit(candidatePoints(candidate, shape, work, path));
        const fullHead = fullHeadCandidate(candidate, shape, work, path, shortenHead, paint);
        if (fullHead) visit(candidatePoints(fullHead, shape, work, path));
        if (!checkQuality) visit(candidatePoints(candidate, shape, work, path));
      }
      stage = selection.best ? 'expansion' : 'first';
    }
  } catch (error) {
    if (!(error instanceof PairComparisonLimit || selection.best && error instanceof LayoutResourceError)) throw error;
    if (!selection.best && !selection.pending && shape === 'curved') {
      if (checkQuality) throw unreadableCurve(edge.id, `The bounded route/label search reached its existing ceiling. Rejected candidate: ${qualityFailure ?? (labelFailure ? 'No collision-free label slot on a geometrically readable curve.' : clearanceFailure)}`);
      throw declaredRouteObstructed(edge.id);
    }
    warnPairComparison(diagnostics, path, stage !== 'expansion'
      || !(error instanceof PairComparisonLimit) || error.searchReduced);
  }
  if (!selection.best && !selection.pending && shape === 'curved') {
    if (checkQuality) throw unreadableCurve(edge.id, `No readable route/label pair in the bounded candidates. Rejected candidate: ${qualityFailure ?? (labelFailure ? 'No collision-free label slot on a geometrically readable curve.' : clearanceFailure)}`);
    throw declaredRouteObstructed(edge.id);
  }
  return selection.best ?? selection.pending ?? {points, label: labelFor(points, budget)};
}

function warnPairComparison(diagnostics: SourceDiagnostic[], path: string, searchReduced: boolean) {
  const existing = diagnostics.find(diagnostic => diagnostic.code === 'ROUTE_COMPARISON_LIMIT');
  if (existing) {
    if (searchReduced && !existing.searchReduced) Object.assign(existing, {searchReduced, path});
    return;
  }
  diagnostics.push({
    code:'ROUTE_COMPARISON_LIMIT', severity:'warning', path, searchReduced,
    message:'Pair comparison reached its internal ceiling; retaining the best feasible pair found.',
  });
}
