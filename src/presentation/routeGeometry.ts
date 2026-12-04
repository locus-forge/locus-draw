import rough from 'roughjs';
import type { RoughGenerator } from 'roughjs/bin/generator.js';
import type { Bounds, Box, Point } from '../graph-layout/types.js';
import type { RelationShape, SourceDiagnostic, SourcePort } from '../source/types.js';
import {
  assertDerivedPoints,
  createWorkBudget,
  DRAW_RESOURCE_LIMITS,
  requireWorkBudget,
  resourceLimit,
  type WorkBudget,
} from '../limits.js';

const CURVE_TRANSVERSE_ERROR = 0.1;
const CURVE_LENGTH_ERROR = 0.05;
const PARTIAL_LENGTH_ERROR = 0.001;
const PROJECTION_ERROR = 0.01;
const CONTACT_EPSILON = 1e-9;
const MAX_CURVE_DEPTH = 24;
// Node's ESM default is the CommonJS module object.
const generator = (rough as typeof rough & { generator(): RoughGenerator }).generator();
export type RoutePoint = Point;
export type RouteBox = Bounds;
export type RouteBoxLike = RouteBox | Box;
export interface RouteProjection {
  point: RoutePoint;
  distance: number;
  fraction: number;
  error: number;
}
export interface RouteArrow {
  x: number;
  y: number;
  points: RoutePoint[];
  roundness?: {type: number} | null;
  roughness?: number;
  angle?: number;
  elbowed?: boolean;
}
export type RoutePaint = { endArrowhead: 'arrow' | 'triangle'; strokeWidth: number; strokeStyle: 'solid' | 'dashed' | 'dotted' };
export interface MeasuredRoute {
  paint?: RoutePaint;
  kind: 'polyline' | 'native-curve';
  complete: true;
  /** Canonical editable points, never adaptive samples. */
  points: RoutePoint[];
  start: RoutePoint;
  end: RoutePoint;
  bounds: RouteBox;
  length: number;
  lengthError: number;
  accuracy: {transverse: number; length: number; projection: number};
  pointAt: (fraction: number) => RoutePoint;
  project: (point: RoutePoint) => RouteProjection;
  distanceToPoint: (point: RoutePoint) => number;
  closestToBox: (box: RouteBoxLike) => RouteProjection;
  distanceToBox: (box: RouteBoxLike) => number;
  /** Open-interior intersection. */
  intersectsBox: (box: RouteBoxLike) => boolean;
  /** Closed-clearance intersection. */
  touchesBox: (box: RouteBoxLike, clearance?: number) => boolean;
  intersectsPath: (other: MeasuredRoute, options?: {clearance?: number}) => boolean;
}

type Coordinates = readonly number[];
type ArrowPoints = {x: number; y: number; points: readonly Coordinates[]};
type ArrowGeometry = Omit<RouteArrow, 'points'> & ArrowPoints;
type ArrowGeometryInput = Omit<ArrowGeometry, 'points'> & Partial<Pick<ArrowGeometry, 'points'>>;
type Segment = [RoutePoint, RoutePoint];
type Cubic = [RoutePoint, RoutePoint, RoutePoint, RoutePoint];
type Axis = 0 | 1;
type Polynomial = {a: number; b: number; c: number; d: number};
type LengthEstimate = {lower: number; upper: number; estimate: number; error: number};
type CubicMetrics = LengthEstimate & {flatness: number};
type CubicNode = {cubic: Cubic; sourceIndex: number; t0: number; t1: number; depth: number};
type CurveLeaf = CubicNode & CubicMetrics & {startLength: number};
type BudgetContext = {budget: WorkBudget; path: string};
type CurveMetrics = {
  leaves: CurveLeaf[];
  sourceLengths: number[];
  sourceStarts: number[];
  length: number;
  lengthError: number;
  bounds: RouteBox;
};
type CurveState = BudgetContext & Pick<CurveMetrics, 'leaves' | 'sourceLengths' | 'sourceStarts' | 'length'>
  & {kind: 'native-curve'; points: RoutePoint[]; cubics: Cubic[]};
type PolylineState = BudgetContext & {kind: 'polyline'; points: RoutePoint[]};
type RouteState = PolylineState | CurveState;
type MeasurementOptions = {budget?: WorkBudget; path?: string; lazy?: boolean; paint?: RoutePaint};

const internals = new WeakMap<MeasuredRoute, RouteState>();

export class RouteGeometryError extends TypeError {
  code = 'UNSUPPORTED_ROUTE_GEOMETRY';

  declare diagnostics: SourceDiagnostic[];

  constructor(path: string, message: string) {
    super(message);
    this.name = 'RouteGeometryError';
    this.diagnostics = [{ code: this.code, path, message }];
  }
}

function unsupported(path: string, message: string): never {
  throw new RouteGeometryError(path, message);
}

export const elementBounds = (element: Box): RouteBox => ({
  left: element.x,
  top: element.y,
  right: element.x + element.width,
  bottom: element.y + element.height,
});

export const absoluteRoutePoints = (arrow: ArrowPoints): RoutePoint[] =>
  arrow.points.map(([x, y]) => [arrow.x + x, arrow.y + y]);

const boxEdges = (box: RouteBoxLike): RouteBox =>
  'left' in box
    ? box
    : {
        left: box.x,
        top: box.y,
        right: box.x + box.width,
        bottom: box.y + box.height,
      };

const expandedBox = (box: RouteBoxLike, clearance = 0) => {
  const value = boxEdges(box);
  return {
    left: value.left - clearance,
    top: value.top - clearance,
    right: value.right + clearance,
    bottom: value.bottom + clearance,
  };
};

const distance = (left: Coordinates, right: Coordinates) =>
  Math.hypot(left[0] - right[0], left[1] - right[1]);

const lerp = (left: Coordinates, right: Coordinates, at: number): RoutePoint => [
  left[0] + (right[0] - left[0]) * at,
  left[1] + (right[1] - left[1]) * at,
];

// Liang–Barsky clipping against the open interior. Boundary-only contact is safe.
export function segmentEntersBox([[x, y], [endX, endY]]: readonly [Coordinates, Coordinates], box: RouteBox) {
  const epsilon = 1e-7;
  const minX = box.left + epsilon,
    maxX = box.right - epsilon;
  const minY = box.top + epsilon,
    maxY = box.bottom - epsilon;
  if (minX >= maxX || minY >= maxY) return false;
  let low = 0,
    high = 1;
  for (const [origin, delta, minimum, maximum] of [
    [x, endX - x, minX, maxX],
    [y, endY - y, minY, maxY],
  ]) {
    if (delta === 0) {
      if (origin < minimum || origin > maximum) return false;
    } else {
      const first = (minimum - origin) / delta,
        second = (maximum - origin) / delta;
      low = Math.max(low, Math.min(first, second));
      high = Math.min(high, Math.max(first, second));
      if (low > high) return false;
    }
  }
  return true;
}

/** Closed painted-clearance test. Unlike segmentEntersBox, boundary contact
 * and a caller-supplied corridor count as an intersection. */
export function segmentTouchesBox(
  [[x, y], [endX, endY]]: readonly [Coordinates, Coordinates],
  box: RouteBox,
  clearance = 0,
) {
  let low = 0,
    high = 1;
  for (const [origin, delta, minimum, maximum] of [
    [x, endX - x, box.left - clearance, box.right + clearance],
    [y, endY - y, box.top - clearance, box.bottom + clearance],
  ]) {
    if (delta === 0) {
      if (origin < minimum || origin > maximum) return false;
    } else {
      const first = (minimum - origin) / delta,
        second = (maximum - origin) / delta;
      low = Math.max(low, Math.min(first, second));
      high = Math.min(high, Math.max(first, second));
      if (low > high) return false;
    }
  }
  return true;
}

export function routeEntersBox(points: readonly Coordinates[], box: RouteBox) {
  return points
    .slice(1)
    .some((point, index) => segmentEntersBox([points[index], point], box));
}

export function pointOnBoxBoundary([x, y]: Coordinates, box: RouteBox, tolerance = 1) {
  const withinX = x >= box.left - tolerance && x <= box.right + tolerance;
  const withinY = y >= box.top - tolerance && y <= box.bottom + tolerance;
  return (
    withinX &&
    withinY &&
    (Math.abs(x - box.left) <= tolerance ||
      Math.abs(x - box.right) <= tolerance ||
      Math.abs(y - box.top) <= tolerance ||
      Math.abs(y - box.bottom) <= tolerance)
  );
}

export function portPointForBox(box: RouteBox, port: SourcePort): RoutePoint {
  const at = port?.at ?? 0.5;
  if (port.side === 'top')
    return [box.left + (box.right - box.left) * at, box.top];
  if (port.side === 'right')
    return [box.right, box.top + (box.bottom - box.top) * at];
  if (port.side === 'bottom')
    return [box.left + (box.right - box.left) * at, box.bottom];
  return [box.left, box.top + (box.bottom - box.top) * at];
}

export function pointsNear(left: Coordinates, right: Coordinates, tolerance = 1) {
  return (
    Math.abs(left[0] - right[0]) <= tolerance &&
    Math.abs(left[1] - right[1]) <= tolerance
  );
}

/** Public calls own a fresh budget; the third argument is internal forwarding only. */
export function pointAt(points: RoutePoint[], fraction: number, _internalOptions?: MeasurementOptions): RoutePoint | undefined;
export function pointAt(points: number[][], fraction: number, _internalOptions?: MeasurementOptions): number[] | undefined;
export function pointAt(points: number[][], fraction: number, _internalOptions?: MeasurementOptions) {
  const internal = _internalOptions ?? {};
  const budget = internal.budget === undefined
    ? createWorkBudget('inspection') : requireWorkBudget(internal.budget);
  const path = internal.path ?? '/geometry/route';
  budget.list(points.length, path);
  budget.charge('comparisons', Math.max(0, points.length - 1), path);
  const lengths = points
    .slice(1)
    .map((point, index) => distance(point, points[index]));
  const total = lengths.reduce((sum, length) => sum + length, 0),
    target = total * fraction;
  if (!Number.isFinite(total) || !Number.isFinite(target))
    resourceLimit(path, 'Route interpolation must remain finite.');
  let covered = 0;
  for (let index = 0; index < lengths.length; index += 1) {
    budget.charge('comparisons', 1, path);
    if (covered + lengths[index] >= target) {
      const ratio = lengths[index]
        ? (target - covered) / lengths[index]
        : 0;
      return lerp(points[index], points[index + 1], ratio);
    }
    covered += lengths[index];
  }
  return points.at(-1);
}

const segmentProjection = (point: Coordinates, start: Coordinates, end: Coordinates) => {
  const dx = end[0] - start[0],
    dy = end[1] - start[1],
    square = dx * dx + dy * dy;
  const at = square
    ? Math.max(
        0,
        Math.min(
          1,
          ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) /
            square,
        ),
      )
    : 0;
  const projected: RoutePoint = [start[0] + at * dx, start[1] + at * dy];
  return { at, point: projected, distance: distance(point, projected) };
};

const pointSegmentDistance = (point: Coordinates, start: Coordinates, end: Coordinates) =>
  segmentProjection(point, start, end).distance;

const pointBoxDistance = (point: Coordinates, box: RouteBoxLike) => {
  const value = boxEdges(box);
  const dx = Math.max(value.left - point[0], 0, point[0] - value.right);
  const dy = Math.max(value.top - point[1], 0, point[1] - value.bottom);
  return Math.hypot(dx, dy);
};

const boundsDistance = (left: RouteBox, right: RouteBox) => {
  const dx = Math.max(left.left - right.right, right.left - left.right, 0);
  const dy = Math.max(left.top - right.bottom, right.top - left.bottom, 0);
  return Math.hypot(dx, dy);
};

/** Public calls own a fresh budget; the third argument is internal forwarding only. */
export function distanceBoxToPolyline(box: Box, points: number[][], _internalOptions?: MeasurementOptions) {
  const internal = _internalOptions ?? {};
  const budget = internal.budget === undefined
    ? createWorkBudget('inspection') : requireWorkBudget(internal.budget);
  const path = internal.path ?? '/geometry/route';
  budget.list(points.length, path);
  const corners = [
    [box.x, box.y],
    [box.x + box.width, box.y],
    [box.x, box.y + box.height],
    [box.x + box.width, box.y + box.height],
  ];
  let result = Infinity;
  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1],
      end = points[index];
    budget.charge('comparisons', 1, path);
    if (segmentTouchesBox([start, end], elementBounds(box))) return 0;
    result = Math.min(
      result,
      ...corners.map((corner) => {
        budget.charge('comparisons', 1, path);
        return pointSegmentDistance(corner, start, end);
      }),
    );
    for (const point of [start, end]) {
      budget.charge('comparisons', 1, path);
      result = Math.min(result, pointBoxDistance(point, box));
    }
  }
  return result;
}

const polynomial = (cubic: Cubic, axis: Axis): Polynomial => {
  const p0 = cubic[0][axis],
    p1 = cubic[1][axis],
    p2 = cubic[2][axis],
    p3 = cubic[3][axis];
  return {
    a: -p0 + 3 * p1 - 3 * p2 + p3,
    b: 3 * p0 - 6 * p1 + 3 * p2,
    c: -3 * p0 + 3 * p1,
    d: p0,
  };
};

const polynomialAt = ({ a, b, c, d }: Polynomial, at: number) =>
  ((a * at + b) * at + c) * at + d;

const derivativeRoots = ({ a, b, c }: Pick<Polynomial, 'a' | 'b' | 'c'>) => {
  const qa = 3 * a,
    qb = 2 * b,
    qc = c,
    scale = Math.max(Math.abs(qa), Math.abs(qb), Math.abs(qc));
  if (scale === 0) return [];
  const normalizedA = qa / scale,
    normalizedB = qb / scale,
    normalizedC = qc / scale,
    coefficientTolerance = Number.EPSILON * 32;
  if (Math.abs(normalizedA) <= coefficientTolerance) {
    if (Math.abs(normalizedB) <= coefficientTolerance) return [];
    const value = -normalizedC / normalizedB;
    return value > 0 && value < 1 ? [value] : [];
  }
  let discriminant =
    normalizedB * normalizedB - 4 * normalizedA * normalizedC;
  const discriminantTolerance =
    Number.EPSILON * 32 *
    (normalizedB * normalizedB + Math.abs(4 * normalizedA * normalizedC));
  if (discriminant < -discriminantTolerance) return [];
  if (discriminant < 0) discriminant = 0;
  const squareRoot = Math.sqrt(discriminant),
    q = -0.5 *
      (normalizedB + (normalizedB >= 0 ? squareRoot : -squareRoot)),
    roots = q === 0
      ? [-normalizedB / (2 * normalizedA)]
      : [q / normalizedA, normalizedC / q];
  return roots.filter(
    (value, index, values) =>
      Number.isFinite(value) &&
      value > 0 &&
      value < 1 &&
      values.findIndex(
        (candidate) =>
          Math.abs(candidate - value) <= Number.EPSILON * 64,
      ) === index,
  ).sort((left, right) => left - right);
};

const cubicAt = (cubic: Cubic, at: number): RoutePoint => {
  const rest = 1 - at,
    a = rest * rest * rest,
    b = 3 * rest * rest * at,
    c = 3 * rest * at * at,
    d = at * at * at;
  return [
    a * cubic[0][0] +
      b * cubic[1][0] +
      c * cubic[2][0] +
      d * cubic[3][0],
    a * cubic[0][1] +
      b * cubic[1][1] +
      c * cubic[2][1] +
      d * cubic[3][1],
  ];
};

const cubicDerivativeAt = (cubic: Cubic, at: number): RoutePoint => {
  const rest = 1 - at;
  return [
    3 * rest * rest * (cubic[1][0] - cubic[0][0]) +
      6 * rest * at * (cubic[2][0] - cubic[1][0]) +
      3 * at * at * (cubic[3][0] - cubic[2][0]),
    3 * rest * rest * (cubic[1][1] - cubic[0][1]) +
      6 * rest * at * (cubic[2][1] - cubic[1][1]) +
      3 * at * at * (cubic[3][1] - cubic[2][1]),
  ];
};

const controlBounds = (cubic: Cubic) => {
  const xs = cubic.map((point) => point[0]),
    ys = cubic.map((point) => point[1]);
  return {
    left: Math.min(...xs),
    top: Math.min(...ys),
    right: Math.max(...xs),
    bottom: Math.max(...ys),
  };
};

const numericalGuard = (cubic: Cubic, box?: RouteBox) => {
  const values = cubic.flat();
  if (box)
    values.push(box.left, box.top, box.right, box.bottom);
  return Math.max(
    CONTACT_EPSILON,
    Math.max(1, ...values.map(Math.abs)) * Number.EPSILON * 256,
  );
};

const guardedControlBounds = (cubic: Cubic) => {
  const bounds = controlBounds(cubic),
    guard = numericalGuard(cubic);
  return {
    left: bounds.left - guard,
    top: bounds.top - guard,
    right: bounds.right + guard,
    bottom: bounds.bottom + guard,
  };
};

const combineBounds = (items: RouteBox[]) => ({
  left: Math.min(...items.map((item) => item.left)),
  top: Math.min(...items.map((item) => item.top)),
  right: Math.max(...items.map((item) => item.right)),
  bottom: Math.max(...items.map((item) => item.bottom)),
});

const splitCubic = (cubic: Cubic): [Cubic, Cubic] => {
  const a = lerp(cubic[0], cubic[1], 0.5),
    b = lerp(cubic[1], cubic[2], 0.5),
    c = lerp(cubic[2], cubic[3], 0.5),
    d = lerp(a, b, 0.5),
    e = lerp(b, c, 0.5),
    middle = lerp(d, e, 0.5);
  return [
    [cubic[0], a, d, middle],
    [middle, e, c, cubic[3]],
  ];
};

const splitCubicAt = (cubic: Cubic, at: number): [Cubic, Cubic] => {
  const a = lerp(cubic[0], cubic[1], at),
    b = lerp(cubic[1], cubic[2], at),
    c = lerp(cubic[2], cubic[3], at),
    d = lerp(a, b, at),
    e = lerp(b, c, at),
    middle = lerp(d, e, at);
  return [
    [cubic[0], a, d, middle],
    [middle, e, c, cubic[3]],
  ];
};

const cubicMetrics = (cubic: Cubic): CubicMetrics => {
  const lower = distance(cubic[0], cubic[3]),
    upper =
      distance(cubic[0], cubic[1]) +
      distance(cubic[1], cubic[2]) +
      distance(cubic[2], cubic[3]);
  return {
    lower,
    upper,
    estimate: (lower + upper) / 2,
    error: (upper - lower) / 2,
    flatness: Math.max(
      pointSegmentDistance(cubic[1], cubic[0], cubic[3]),
      pointSegmentDistance(cubic[2], cubic[0], cubic[3]),
    ),
  };
};

const roughCubics = (points: RoutePoint[], path: string) => {
  const drawable = generator.curve(points, {
    curveTightness: 0,
    disableMultiStroke: true,
    roughness: 0,
    seed: 0,
  });
  const operations = drawable.sets[0]?.ops ?? [];
  const cubics: Cubic[] = [];
  let current: RoutePoint | undefined;
  for (const operation of operations) {
    if (operation.op === 'move') current = operation.data.slice(0, 2) as RoutePoint;
    else if (operation.op === 'bcurveTo' && current) {
      const cubic: Cubic = [
        current,
        operation.data.slice(0, 2) as RoutePoint,
        operation.data.slice(2, 4) as RoutePoint,
        operation.data.slice(4, 6) as RoutePoint,
      ];
      cubics.push(cubic);
      current = cubic[3];
    } else if (operation.op === 'lineTo' && current) {
      const end = operation.data.slice(0, 2) as RoutePoint;
      cubics.push([
        current,
        lerp(current, end, 1 / 3),
        lerp(current, end, 2 / 3),
        end,
      ]);
      current = end;
    }
  }
  if (!cubics.length)
    unsupported(path, 'The native curve did not produce a measurable centerline.');
  return cubics;
};

const subdivideForLength = (cubics: Cubic[], budget: WorkBudget, path: string) => {
  const leaves: CurveLeaf[] = [],
    rootMetrics = cubics.map(cubicMetrics);
  const visit = (cubic: Cubic, sourceIndex: number, t0: number, t1: number, depth: number, allowedGap: number, metrics: CubicMetrics) => {
    budget.charge('comparisons', 3, path);
    if (
      metrics.flatness <= CURVE_TRANSVERSE_ERROR &&
      metrics.upper - metrics.lower <= allowedGap + numericalGuard(cubic)
    ) {
      if (leaves.length >= DRAW_RESOURCE_LIMITS.metricPoints)
        resourceLimit(
          path,
          `Curve measurement is limited to ${DRAW_RESOURCE_LIMITS.metricPoints} adaptive segments.`,
        );
      leaves.push({ cubic, sourceIndex, t0, t1, depth, ...metrics, startLength: 0 });
      return;
    }
    if (depth >= MAX_CURVE_DEPTH)
      resourceLimit(
        path,
        'Curve measurement remained uncertain at the maximum adaptive depth.',
      );
    budget.charge('candidates', 2, path);
    const [left, right] = splitCubic(cubic),
      middle = (t0 + t1) / 2,
      leftMetrics = cubicMetrics(left),
      rightMetrics = cubicMetrics(right),
      leftGap = leftMetrics.upper - leftMetrics.lower,
      rightGap = rightMetrics.upper - rightMetrics.lower,
      childGap = leftGap + rightGap,
      leftAllowance = childGap ? allowedGap * leftGap / childGap : allowedGap / 2;
    visit(left, sourceIndex, t0, middle, depth + 1, leftAllowance, leftMetrics);
    visit(right, sourceIndex, middle, t1, depth + 1, allowedGap - leftAllowance, rightMetrics);
  };
  cubics.forEach((cubic, index) => {
    // A zero root gap can acquire rounding noise after subdivision. Give every
    // cubic a positive share while retaining the same total error bound.
    const allowedGap = 2 * CURVE_LENGTH_ERROR / cubics.length;
    visit(cubic, index, 0, 1, 0, allowedGap, rootMetrics[index]);
  });
  let covered = 0;
  for (const leaf of leaves) {
    leaf.startLength = covered;
    covered += leaf.estimate;
  }
  return { leaves, length: covered };
};

const boundedCubicLength = (
  cubic: Cubic,
  tolerance: number,
  budget: WorkBudget,
  path: string,
  depth = 0,
): LengthEstimate => {
  budget.charge('comparisons', 3, path);
  const metrics = cubicMetrics(cubic);
  if (metrics.error <= tolerance) return metrics;
  if (depth >= MAX_CURVE_DEPTH)
    resourceLimit(
      path,
      'Partial curve length remained uncertain at the maximum adaptive depth.',
    );
  budget.charge('candidates', 2, path);
  const [left, right] = splitCubic(cubic),
    leftLength = boundedCubicLength(
      left,
      tolerance / 2,
      budget,
      path,
      depth + 1,
    ),
    rightLength = boundedCubicLength(
      right,
      tolerance / 2,
      budget,
      path,
      depth + 1,
    );
  return {
    lower: leftLength.lower + rightLength.lower,
    upper: leftLength.upper + rightLength.upper,
    estimate: leftLength.estimate + rightLength.estimate,
    error: leftLength.error + rightLength.error,
  };
};

const parameterAtLength = (cubic: Cubic, target: number, total: number, budget: WorkBudget, path: string) => {
  if (target <= 0 || total === 0) return 0;
  if (target >= total) return 1;
  let low = 0,
    high = 1;
  for (let iteration = 0; iteration < 48; iteration += 1) {
    budget.charge('comparisons', 1, path);
    const middle = (low + high) / 2,
      [partial] = splitCubicAt(cubic, middle),
      partialLength = boundedCubicLength(
        partial,
        PARTIAL_LENGTH_ERROR,
        budget,
        path,
      );
    if (
      target >= partialLength.estimate - partialLength.error &&
      target <= partialLength.estimate + partialLength.error
    )
      return middle;
    if (target < partialLength.estimate) high = middle;
    else low = middle;
  }
  return (low + high) / 2;
};

const pointAtCurve = (state: CurveState, fraction: number) => {
  if (fraction <= 0) return state.points[0];
  if (fraction >= 1) return state.points.at(-1)!;
  const target = state.length * fraction;
  for (const leaf of state.leaves) {
    state.budget.charge('comparisons', 1, state.path);
    if (leaf.startLength + leaf.estimate >= target) {
      const at = parameterAtLength(
        leaf.cubic,
        target - leaf.startLength,
        leaf.estimate,
        state.budget,
        state.path,
      );
      return cubicAt(leaf.cubic, at);
    }
  }
  return state.points.at(-1)!;
};

const fractionAt = (state: CurveState, sourceIndex: number, sourceAt: number) => {
  if (!state.length) return 0;
  if (sourceAt <= 0) return state.sourceStarts[sourceIndex] / state.length;
  if (sourceAt >= 1)
    return (
      state.sourceStarts[sourceIndex] + state.sourceLengths[sourceIndex]
    ) / state.length;
  const [partial] = splitCubicAt(state.cubics[sourceIndex], sourceAt),
    partialLength = boundedCubicLength(
      partial,
      PARTIAL_LENGTH_ERROR,
      state.budget,
      state.path,
    );
  return Math.max(
    0,
    Math.min(
      1,
      (state.sourceStarts[sourceIndex] + partialLength.estimate) / state.length,
    ),
  );
};

const splitNode = (node: CubicNode) => {
  const [left, right] = splitCubic(node.cubic),
    middle = (node.t0 + node.t1) / 2;
  return [
    { ...node, cubic: left, t1: middle, depth: node.depth + 1 },
    { ...node, cubic: right, t0: middle, depth: node.depth + 1 },
  ];
};

const nearestPoint = (state: CurveState, point: RoutePoint) => {
  let best = {
      distance: Infinity,
      point: state.points[0],
      sourceIndex: 0,
      sourceAt: 0,
    },
    visited = 0;
  const visit = (node: CubicNode) => {
    state.budget.charge('comparisons', 2, state.path);
    visited += 1;
    if (visited > DRAW_RESOURCE_LIMITS.metricPoints)
      resourceLimit(
        state.path,
        `Curve projection is limited to ${DRAW_RESOURCE_LIMITS.metricPoints} adaptive segments.`,
      );
    const chord = segmentProjection(point, node.cubic[0], node.cubic[3]),
      candidate = cubicAt(node.cubic, chord.at),
      candidateDistance = distance(point, candidate);
    if (candidateDistance < best.distance)
      best = {
        distance: candidateDistance,
        point: candidate,
        sourceIndex: node.sourceIndex,
        sourceAt: node.t0 + (node.t1 - node.t0) * chord.at,
      };
    const lower = pointBoxDistance(point, controlBounds(node.cubic));
    if (lower >= best.distance - PROJECTION_ERROR) return;
    if (node.depth >= MAX_CURVE_DEPTH)
      resourceLimit(
        state.path,
        'Closest-point projection remained numerically uncertain.',
      );
    state.budget.charge('candidates', 2, state.path);
    for (const child of splitNode(node)) visit(child);
  };
  state.cubics.forEach((cubic, sourceIndex) =>
    visit({ cubic, sourceIndex, t0: 0, t1: 1, depth: 0 }),
  );
  return {
    point: best.point,
    distance: best.distance,
    fraction: fractionAt(state, best.sourceIndex, best.sourceAt),
    error: PROJECTION_ERROR,
  };
};

const pointInside = (point: RoutePoint, box: RouteBox, closed: boolean) =>
  closed
    ? point[0] >= box.left &&
      point[0] <= box.right &&
      point[1] >= box.top &&
      point[1] <= box.bottom
    : point[0] > box.left &&
      point[0] < box.right &&
      point[1] > box.top &&
      point[1] < box.bottom;

const rootsForValue = (cubic: Cubic, axis: Axis, value: number, budget: WorkBudget, path: string) => {
  const coefficients = polynomial(cubic, axis),
    breaks = [0, ...derivativeRoots(coefficients), 1].sort((a, b) => a - b),
    roots = [];
  const functionAt = (at: number) => polynomialAt(coefficients, at) - value;
  for (let index = 1; index < breaks.length; index += 1) {
    let low = breaks[index - 1],
      high = breaks[index],
      lowValue = functionAt(low),
      highValue = functionAt(high);
    budget.charge('comparisons', 2, path);
    if (lowValue * highValue >= 0) continue;
    for (let iteration = 0; iteration < 60; iteration += 1) {
      budget.charge('comparisons', 1, path);
      const middle = (low + high) / 2;
      if (middle === low || middle === high) break;
      const middleValue = functionAt(middle);
      if (middleValue === 0) {
        low = high = middle;
        break;
      }
      if (lowValue * middleValue < 0) {
        high = middle;
        highValue = middleValue;
      } else {
        low = middle;
        lowValue = middleValue;
      }
    }
    roots.push((low + high) / 2);
  }
  return roots;
};

const cubicIntersectsBox = (cubic: Cubic, box: RouteBox, closed: boolean, budget: WorkBudget, path: string) => {
  budget.charge('comparisons', 1, path);
  if (cubicMetrics(cubic).flatness === 0)
    return closed
      ? segmentTouchesBox([cubic[0], cubic[3]], box)
      : segmentEntersBox([cubic[0], cubic[3]], box);
  const bounds = guardedControlBounds(cubic),
    guard = numericalGuard(cubic, box);
  if (
    bounds.right < box.left ||
    bounds.left > box.right ||
    bounds.bottom < box.top ||
    bounds.top > box.bottom
  )
    return false;
  const breakpoints = [0, 1],
    boundaryRoots = [];
  for (const [axis, values] of [
    [0, [box.left, box.right]],
    [1, [box.top, box.bottom]],
  ] as const)
    for (const value of values) {
      const coefficients = polynomial(cubic, axis);
      for (const critical of derivativeRoots(coefficients)) {
        const delta = polynomialAt(coefficients, critical) - value,
          point = cubicAt(cubic, critical),
          other = point[1 - axis],
          otherLow = axis ? box.left : box.top,
          otherHigh = axis ? box.right : box.bottom;
        if (
          (delta !== 0 || closed) &&
          Math.abs(delta) <= guard &&
          other >= otherLow - guard &&
          other <= otherHigh + guard
        )
          resourceLimit(
            path,
            'Curve/box contact is too close to certify within the numerical boundary.',
          );
      }
      const roots = rootsForValue(cubic, axis, value, budget, path);
      breakpoints.push(...roots);
      boundaryRoots.push(...roots.map((at) => ({ at, axis })));
    }
  const ordered = [...new Set(breakpoints)].sort((a, b) => a - b);
  if (closed) {
    if (pointInside(cubic[0], box, true) || pointInside(cubic[3], box, true))
      return true;
    for (const { at, axis } of boundaryRoots) {
      const point = cubicAt(cubic, at),
        other = point[1 - axis],
        otherLow = axis ? box.left : box.top,
        otherHigh = axis ? box.right : box.bottom;
      if (other >= otherLow && other <= otherHigh) return true;
      if (other >= otherLow - guard && other <= otherHigh + guard)
        resourceLimit(
          path,
          'Closed curve/box contact is numerically unresolved.',
        );
    }
  }
  for (let index = 1; index < ordered.length; index += 1) {
    budget.charge('comparisons', 1, path);
    if (
      pointInside(
        cubicAt(cubic, (ordered[index - 1] + ordered[index]) / 2),
        box,
        closed,
      )
    )
      return true;
  }
  return false;
};

const closestSegmentToBox = (start: RoutePoint, end: RoutePoint, box: RouteBox) => {
  if (segmentTouchesBox([start, end], box)) {
    let low = 0,
      high = 1;
    for (const [origin, delta, minimum, maximum] of [
      [start[0], end[0] - start[0], box.left, box.right],
      [start[1], end[1] - start[1], box.top, box.bottom],
    ]) {
      if (delta !== 0) {
        const first = (minimum - origin) / delta,
          second = (maximum - origin) / delta;
        low = Math.max(low, Math.min(first, second));
        high = Math.min(high, Math.max(first, second));
      }
    }
    const at = Math.max(0, Math.min(1, low));
    return { at, point: lerp(start, end, at), distance: 0 };
  }
  let best = { at: 0, point: start, distance: pointBoxDistance(start, box) };
  const endDistance = pointBoxDistance(end, box);
  if (endDistance < best.distance)
    best = { at: 1, point: end, distance: endDistance };
  const corners = [
    [box.left, box.top],
    [box.right, box.top],
    [box.left, box.bottom],
    [box.right, box.bottom],
  ];
  for (const corner of corners) {
    const projection = segmentProjection(corner, start, end);
    if (projection.distance < best.distance) best = projection;
  }
  return best;
};

const nearestBox = (state: CurveState, input: RouteBoxLike, withFraction = true) => {
  const box = boxEdges(input);
  let best = {
      distance: Infinity,
      point: state.points[0],
      sourceIndex: 0,
      sourceAt: 0,
    },
    visited = 0;
  const visit = (node: CubicNode) => {
    state.budget.charge('comparisons', 2, state.path);
    visited += 1;
    if (visited > DRAW_RESOURCE_LIMITS.metricPoints)
      resourceLimit(
        state.path,
        `Curve/box distance is limited to ${DRAW_RESOURCE_LIMITS.metricPoints} adaptive segments.`,
      );
    const chord = closestSegmentToBox(node.cubic[0], node.cubic[3], box),
      candidate = cubicAt(node.cubic, chord.at),
      candidateDistance = pointBoxDistance(candidate, box);
    if (candidateDistance < best.distance)
      best = {
        distance: candidateDistance,
        point: candidate,
        sourceIndex: node.sourceIndex,
        sourceAt: node.t0 + (node.t1 - node.t0) * chord.at,
      };
    const lower = boundsDistance(controlBounds(node.cubic), box);
    if (lower >= best.distance - PROJECTION_ERROR) return;
    if (node.depth >= MAX_CURVE_DEPTH)
      resourceLimit(state.path, 'Curve/box distance remained numerically uncertain.');
    state.budget.charge('candidates', 2, state.path);
    for (const child of splitNode(node)) visit(child);
  };
  state.cubics.forEach((cubic, sourceIndex) =>
    visit({ cubic, sourceIndex, t0: 0, t1: 1, depth: 0 }),
  );
  return {
    point: best.point,
    distance: best.distance,
    fraction: withFraction ? fractionAt(state, best.sourceIndex, best.sourceAt) : 0,
    error: PROJECTION_ERROR,
  };
};

const lineCubic = (start: RoutePoint, end: RoutePoint): Cubic => [
  start,
  lerp(start, end, 1 / 3),
  lerp(start, end, 2 / 3),
  end,
];

const segmentSegmentDistance = (a: RoutePoint, b: RoutePoint, c: RoutePoint, d: RoutePoint) => {
  const cross = (left: RoutePoint, middle: RoutePoint, right: RoutePoint) =>
    (middle[0] - left[0]) * (right[1] - left[1]) -
    (middle[1] - left[1]) * (right[0] - left[0]);
  const abC = cross(a, b, c),
    abD = cross(a, b, d),
    cdA = cross(c, d, a),
    cdB = cross(c, d, b),
    boxesOverlap =
      Math.max(Math.min(a[0], b[0]), Math.min(c[0], d[0])) <=
        Math.min(Math.max(a[0], b[0]), Math.max(c[0], d[0])) &&
      Math.max(Math.min(a[1], b[1]), Math.min(c[1], d[1])) <=
        Math.min(Math.max(a[1], b[1]), Math.max(c[1], d[1]));
  if (
    boxesOverlap &&
    ((abC <= 0 && abD >= 0) || (abC >= 0 && abD <= 0)) &&
    ((cdA <= 0 && cdB >= 0) || (cdA >= 0 && cdB <= 0))
  )
    return 0;
  return Math.min(
    pointSegmentDistance(a, c, d),
    pointSegmentDistance(b, c, d),
    pointSegmentDistance(c, a, b),
    pointSegmentDistance(d, a, b),
  );
};

const newtonIntersection = (left: Cubic, right: Cubic, state: BudgetContext) => {
  let u = 0.5,
    v = 0.5;
  for (let iteration = 0; iteration < 24; iteration += 1) {
    state.budget.charge('comparisons', 1, state.path);
    const a = cubicAt(left, u),
      b = cubicAt(right, v),
      delta = [a[0] - b[0], a[1] - b[1]],
      da = cubicDerivativeAt(left, u),
      db = cubicDerivativeAt(right, v),
      determinant = da[1] * db[0] - da[0] * db[1];
    if (Math.hypot(delta[0], delta[1]) <= CONTACT_EPSILON) return true;
    if (Math.abs(determinant) <= Number.EPSILON) return false;
    const du = (delta[0] * db[1] - delta[1] * db[0]) / determinant,
      dv = (da[1] * delta[0] - da[0] * delta[1]) / determinant;
    u = Math.max(0, Math.min(1, u + du));
    v = Math.max(0, Math.min(1, v + dv));
  }
  return distance(cubicAt(left, u), cubicAt(right, v)) <= CONTACT_EPSILON;
};

const cubicPairTouches = (left: Cubic, right: Cubic, clearance: number, state: BudgetContext, depths: [number, number] = [0, 0]): boolean => {
  state.budget.charge('comparisons', 2, state.path);
  const leftBounds = controlBounds(left),
    rightBounds = controlBounds(right),
    lower = boundsDistance(leftBounds, rightBounds);
  if (lower > clearance) return false;
  const samples = [0, 0.5, 1];
  for (const leftAt of samples)
    for (const rightAt of samples) {
      state.budget.charge('comparisons', 1, state.path);
      if (
        distance(cubicAt(left, leftAt), cubicAt(right, rightAt)) <= clearance
      )
        return true;
    }
  if (clearance === 0 && newtonIntersection(left, right, state)) return true;
  if (depths[0] >= MAX_CURVE_DEPTH && depths[1] >= MAX_CURVE_DEPTH)
    resourceLimit(state.path, 'Route contact remained numerically uncertain.');
  state.budget.charge('candidates', 2, state.path);
  const leftSize = Math.hypot(
      leftBounds.right - leftBounds.left,
      leftBounds.bottom - leftBounds.top,
    ),
    rightSize = Math.hypot(
      rightBounds.right - rightBounds.left,
      rightBounds.bottom - rightBounds.top,
    );
  if (leftSize >= rightSize && depths[0] < MAX_CURVE_DEPTH) {
    const [first, second] = splitCubic(left);
    return (
      cubicPairTouches(first, right, clearance, state, [
        depths[0] + 1,
        depths[1],
      ]) ||
      cubicPairTouches(second, right, clearance, state, [
        depths[0] + 1,
        depths[1],
      ])
    );
  }
  const [first, second] = splitCubic(right);
  return (
    cubicPairTouches(left, first, clearance, state, [
      depths[0],
      depths[1] + 1,
    ]) ||
    cubicPairTouches(left, second, clearance, state, [
      depths[0],
      depths[1] + 1,
    ])
  );
};

const routeCubics = (state: RouteState) =>
  state.kind === 'native-curve'
    ? state.cubics
    : state.points
        .slice(1)
        .map((point, index) => lineCubic(state.points[index], point));

const routeTouchesRoute = (route: MeasuredRoute, other: MeasuredRoute, clearance: number) => {
  const state = internals.get(route),
    otherState = internals.get(other);
  if (!state || !otherState)
    unsupported('/geometry/route', 'Path intersections require two measured routes.');
  if (!Number.isFinite(clearance) || clearance < 0)
    unsupported(state.path, 'Route clearance must be a finite non-negative number.');
  if (state.kind === 'polyline' && otherState.kind === 'polyline') {
    for (let left = 1; left < state.points.length; left += 1)
      for (let right = 1; right < otherState.points.length; right += 1) {
        state.budget.charge('comparisons', 1, state.path);
        if (
          segmentSegmentDistance(
            state.points[left - 1],
            state.points[left],
            otherState.points[right - 1],
            otherState.points[right],
          ) <= clearance
        )
          return true;
      }
    return false;
  }
  const leftCubics = routeCubics(state),
    rightCubics = routeCubics(otherState);
  state.budget.charge('candidates', leftCubics.length + rightCubics.length, state.path);
  for (const left of leftCubics)
    for (const right of rightCubics)
      if (cubicPairTouches(left, right, clearance, state)) return true;
  return false;
};

const projectPolyline = (points: RoutePoint[], value: RoutePoint, budget: WorkBudget, path: string) => {
  let best = { point: points[0], distance: Infinity, fraction: 0 },
    total = 0;
  const lengths = points.slice(1).map((point, index) => {
    budget.charge('comparisons', 1, path);
    return distance(points[index], point);
  });
  const routeLength = lengths.reduce((sum, item) => sum + item, 0);
  for (let index = 1; index < points.length; index += 1) {
    budget.charge('comparisons', 1, path);
    const result = segmentProjection(value, points[index - 1], points[index]);
    if (result.distance < best.distance)
      best = {
        point: result.point,
        distance: result.distance,
        fraction: routeLength
          ? (total + lengths[index - 1] * result.at) / routeLength
          : 0,
      };
    total += lengths[index - 1];
  }
  return { ...best, error: 0 };
};

const nearestBoxPolyline = (points: RoutePoint[], box: RouteBoxLike, budget: WorkBudget, path: string) => {
  const target = boxEdges(box),
    lengths = points.slice(1).map((point, index) =>
      distance(points[index], point),
    ),
    totalLength = lengths.reduce((sum, item) => sum + item, 0);
  let best = { point: points[0], distance: pointBoxDistance(points[0], target), fraction: 0 },
    covered = 0;
  for (let index = 1; index < points.length; index += 1) {
    budget.charge('comparisons', 1, path);
    const candidate = closestSegmentToBox(points[index - 1], points[index], target);
    if (candidate.distance < best.distance)
      best = {
        point: candidate.point,
        distance: candidate.distance,
        fraction: totalLength
          ? (covered + lengths[index - 1] * candidate.at) / totalLength
          : 0,
      };
    covered += lengths[index - 1];
  }
  return { ...best, error: 0 };
};

const polylineRoute = (points: RoutePoint[], budget: WorkBudget, path: string) => {
  budget.charge('comparisons', Math.max(0, points.length - 1), path);
  const xs = points.map((point) => point[0]),
    ys = points.map((point) => point[1]),
    length = points
      .slice(1)
      .reduce((total, point, index) => total + distance(point, points[index]), 0);
  const route: MeasuredRoute = {
    kind: 'polyline',
    complete: true,
    points,
    start: points[0],
    end: points.at(-1)!,
    bounds: {
      left: Math.min(...xs),
      top: Math.min(...ys),
      right: Math.max(...xs),
      bottom: Math.max(...ys),
    },
    length,
    lengthError: 0,
    accuracy: { transverse: 0, length: 0, projection: 0 },
    pointAt: (fraction) => pointAt(points, fraction, { budget, path })!,
    project: (value) => projectPolyline(points, value, budget, path),
    distanceToPoint: (value) =>
      projectPolyline(points, value, budget, path).distance,
    closestToBox: (box) => nearestBoxPolyline(points, box, budget, path),
    distanceToBox: (box) => nearestBoxPolyline(points, box, budget, path).distance,
    intersectsBox: (box) => {
      const target = boxEdges(box);
      for (let index = 1; index < points.length; index += 1) {
        budget.charge('comparisons', 1, path);
        if (segmentEntersBox([points[index - 1], points[index]], target))
          return true;
      }
      return false;
    },
    touchesBox: (box, clearance = 0) => {
      if (!Number.isFinite(clearance) || clearance < 0)
        unsupported(path, 'Box clearance must be a finite non-negative number.');
      const target = boxEdges(box);
      for (let index = 1; index < points.length; index += 1) {
        budget.charge('comparisons', 1, path);
        if (segmentTouchesBox([points[index - 1], points[index]], target, clearance))
          return true;
      }
      return false;
    },
    intersectsPath: (other, { clearance = 0 } = {}) =>
      routeTouchesRoute(route, other, clearance),
  };
  internals.set(route, { kind: 'polyline', points, budget, path });
  return route;
};

const curveRoute = (points: RoutePoint[], budget: WorkBudget, path: string) => {
  budget.charge('candidates', points.length, path);
  const cubics = roughCubics(points, path);
  if (cubics.length > DRAW_RESOURCE_LIMITS.metricPoints)
    resourceLimit(
      path,
      `A native curve is limited to ${DRAW_RESOURCE_LIMITS.metricPoints} cubic segments.`,
    );
  let measured: CurveMetrics | undefined;
  // Admission needs cubics and the native head, not an adaptive length of a rejected path.
  const metrics = () => {
    if (!measured) {
      const result = subdivideForLength(cubics, budget, path);
      const sourceLengths = new Array<number>(cubics.length).fill(0), sourceStarts = new Array<number>(cubics.length).fill(0);
      for (const leaf of result.leaves) sourceLengths[leaf.sourceIndex] += leaf.estimate;
      for (let index = 1; index < sourceStarts.length; index++)
        sourceStarts[index] = sourceStarts[index - 1] + sourceLengths[index - 1];
      measured = {...result, sourceLengths, sourceStarts,
        lengthError: result.leaves.reduce((sum, leaf) => sum + leaf.error, 0),
        bounds: combineBounds(result.leaves.map(leaf => guardedControlBounds(leaf.cubic)))};
    }
    return measured;
  };
  const state: CurveState = {
    kind: 'native-curve',
    points,
    cubics,
    get leaves() { return metrics().leaves; },
    get sourceLengths() { return metrics().sourceLengths; },
    get sourceStarts() { return metrics().sourceStarts; },
    get length() { return metrics().length; },
    budget,
    path,
  };
  budget.charge('comparisons', cubics.length * 4, path);
  const route: MeasuredRoute = {
    kind: 'native-curve',
    complete: true,
    points,
    start: points[0],
    end: points.at(-1)!,
    get bounds() { return metrics().bounds; },
    get length() { return metrics().length; },
    get lengthError() { return metrics().lengthError; },
    accuracy: {
      transverse: CURVE_TRANSVERSE_ERROR,
      get length() { return metrics().lengthError; },
      projection: PROJECTION_ERROR,
    },
    pointAt: (fraction) => pointAtCurve(state, fraction),
    project: (value) => nearestPoint(state, value),
    distanceToPoint: (value) => nearestPoint(state, value).distance,
    closestToBox: (box) => nearestBox(state, box),
    distanceToBox: (box) => nearestBox(state, box, false).distance,
    intersectsBox: (box) =>
      cubics.some((cubic) =>
        cubicIntersectsBox(cubic, boxEdges(box), false, budget, path),
      ),
    touchesBox: (box, clearance = 0) => {
      if (!Number.isFinite(clearance) || clearance < 0)
        unsupported(path, 'Box clearance must be a finite non-negative number.');
      const target = expandedBox(box, clearance);
      return cubics.some((cubic) =>
        cubicIntersectsBox(cubic, target, true, budget, path),
      );
    },
    intersectsPath: (other, { clearance = 0 } = {}) =>
      routeTouchesRoute(route, other, clearance),
  };
  internals.set(route, state);
  return route;
};

/** Geometry of the actual editable point path used by every route consumer.
 * Adaptive points are private calculation state; `points` always remains the
 * canonical editable Excalidraw representation.
 */
export function measureRoute(arrow: ArrowGeometryInput, _internalOptions?: MeasurementOptions): MeasuredRoute {
  const internal = _internalOptions ?? {};
  const budget = internal.budget === undefined
    ? createWorkBudget('inspection') : requireWorkBudget(internal.budget);
  const path = internal.path ?? '/geometry/route';
  if (!arrow || !Array.isArray(arrow.points) || arrow.points.length < 2)
    unsupported(path, 'A measurable route requires at least two editable points.');
  budget.list(arrow.points.length, path);
  if (
    arrow.roundness != null &&
    arrow.points.length > DRAW_RESOURCE_LIMITS.metricPoints + 1
  )
    resourceLimit(
      path,
      `A native curve is limited to ${DRAW_RESOURCE_LIMITS.metricPoints + 1} editable points.`,
    );
  budget.charge('values', arrow.points.length, path);
  const points = absoluteRoutePoints(arrow as ArrowGeometry);
  assertDerivedPoints(points, path);
  if (arrow.roundness == null) {
    const route = polylineRoute(points, budget, path);
    if (internal.paint) route.paint = internal.paint;
    return route;
  }
  if (
    arrow.roundness?.type !== 2 ||
    (arrow.roughness ?? 0) !== 0 ||
    (arrow.angle ?? 0) !== 0 ||
    arrow.elbowed === true
  )
    unsupported(
      path,
      'Native curve measurement requires roundness type 2, roughness 0, angle 0, and no elbow.',
    );
  const route = curveRoute(points, budget, path);
  if (internal.paint) route.paint = internal.paint;
  if (!internal.lazy) route.length;
  return route;
}

export const distanceToPath = (center: Coordinates, points: readonly Coordinates[]) =>
  Math.min(
    ...points.slice(1).map((end, index) =>
      pointSegmentDistance(center, points[index], end),
    ),
  );

/** Expected native representation; legacy orthogonal/rounded retain editable polylines. */
export function matchesRouteShape<T extends Partial<ArrowGeometry>>(arrow: T | undefined, shape: RelationShape):
  arrow is T & Pick<ArrowGeometry, 'points'> {
  if (!arrow || arrow.elbowed || arrow.angle !== 0 || !Array.isArray(arrow.points)
    || arrow.points.length < 2 || arrow.points.length > 256) return false;
  if (shape === 'curved') return arrow.roundness?.type === 2 && arrow.roughness === 0;
  if (arrow.roundness != null) return false;
  return shape !== 'straight' || arrow.points.length === 2
    && Math.hypot(arrow.points[1][0] - arrow.points[0][0], arrow.points[1][1] - arrow.points[0][1]) > 1e-7;
}

/** Bounded chords for legacy crossing/run diagnostics only, never editable points.
 * Native curves retain the measured transverse error (at most 0.1 scene units).
 * Contact/clearance decisions use the certified measured-path methods. */
export function routeSegments(route: MeasuredRoute): Segment[] {
  const state = internals.get(route);
  if (!state) unsupported('/geometry/route', 'Diagnostic segments require a measured route.');
  const count = state.kind === 'native-curve' ? state.leaves.length : state.points.length - 1;
  state.budget.list(count, state.path);
  state.budget.charge('values', count * 2, state.path);
  return state.kind === 'native-curve'
    ? state.leaves.map(leaf => [leaf.cubic[0].slice() as RoutePoint, leaf.cubic[3].slice() as RoutePoint])
    : state.points.slice(1).map((point, index) => [state.points[index].slice() as RoutePoint, point.slice() as RoutePoint]);
}

/** Excalidraw 0.18.1's filled triangle, using its final cubic's 0.7 tangent sample. */
export function terminalTriangle(route: MeasuredRoute) {
  return terminalHead(route, 'triangle');
}

export function terminalApproach(paint?: RoutePaint) {
  return paint?.endArrowhead === 'arrow' ? 50 : 30;
}

/** RoughJS widens dashed and dotted lines by half a unit in Excalidraw 0.18.1. */
export function strokeRadius(route: MeasuredRoute) {
  return route.paint ? (route.paint.strokeWidth + (route.paint.strokeStyle === 'solid' ? 0 : 0.5)) / 2 : 0;
}

export function terminalHead(route: MeasuredRoute, kind = route.paint?.endArrowhead ?? 'triangle'): [RoutePoint, RoutePoint, RoutePoint] | [] {
  const state = internals.get(route)!, end = route.end;
  const cubic = state.kind === 'native-curve' ? state.cubics.at(-1) : null;
  const sample = cubic ? cubicAt(cubic, 0.7) : route.points.at(-2)!;
  const distanceToSample = distance(end, sample);
  if (distanceToSample <= CONTACT_EPSILON) return [];
  const length = Math.min(kind === 'arrow' ? 25 : 15, distance(route.points.at(-2)!, end) / 2);
  if (route.paint && length <= CONTACT_EPSILON) return [];
  const dx = (sample[0] - end[0]) * length / distanceToSample;
  const dy = (sample[1] - end[1]) * length / distanceToSample;
  const angle = (kind === 'arrow' ? 20 : 25) * Math.PI / 180;
  return [end, [end[0] + dx * Math.cos(angle) - dy * Math.sin(angle), end[1] + dx * Math.sin(angle) + dy * Math.cos(angle)],
    [end[0] + dx * Math.cos(angle) + dy * Math.sin(angle), end[1] - dx * Math.sin(angle) + dy * Math.cos(angle)]];
}

/** The open head has two wings. Only a filled head has a base and an interior. */
export function headTouchesBox(route: MeasuredRoute, box: RouteBox, clearance: number, endpoint = false) {
  const head = terminalHead(route);
  if (!head.length) return false;
  const [tip, left, right] = head;
  const filled = route.paint?.endArrowhead !== 'arrow';
  const hits = (a: RoutePoint, b: RoutePoint) => endpoint || (!route.paint && clearance === 0)
    ? segmentEntersBox([a, b], box) : segmentTouchesBox([a, b], box, clearance + strokeRadius(route));
  if (hits(tip, left) || hits(tip, right) || filled && hits(left, right)) return true;
  // A tiny obstacle can be entirely inside the fill without crossing a side.
  if (!route.paint || !filled) return false;
  const x = (box.left + box.right) / 2, y = (box.top + box.bottom) / 2;
  const cross = (a: RoutePoint, b: RoutePoint) => (b[0]-a[0])*(y-a[1]) - (b[1]-a[1])*(x-a[0]);
  const signs = [cross(tip, left), cross(left, right), cross(right, tip)];
  return signs.every(v => v > 0) || signs.every(v => v < 0);
}

/** Remove the small contact cap where a bound stroke meets the card border. */
function outsidePort(box: RouteBox, [x, y]: RoutePoint, radius: number): RouteBox[] {
  const left = Math.max(box.left, x-radius), right = Math.min(box.right, x+radius);
  const top = Math.max(box.top, y-radius), bottom = Math.min(box.bottom, y+radius);
  if (left >= right || top >= bottom) return [box];
  return [{...box, bottom:top}, {...box, top:bottom}, {...box, top, bottom, right:left},
    {...box, top, bottom, left:right}].filter(b => b.right > b.left && b.bottom > b.top);
}

/** Check the painted shaft and head. Only the binding cap can touch its own card. */
export function paintedRouteTouchesBox(route: MeasuredRoute, box: Box, endpoint = false) {
  const bounds = elementBounds(box), radius = strokeRadius(route);
  if (!endpoint) return route.touchesBox(box, 4 + radius) || headTouchesBox(route, bounds, 4);
  if (route.intersectsBox(box) || headTouchesBox(route, bounds, 0, true)) return true;
  let strips = [{left:bounds.left-radius, right:bounds.right+radius, top:bounds.top-radius, bottom:bounds.bottom+radius}];
  for (const tip of [route.start, route.end]) {
    if (pointOnBoxBoundary(tip, bounds)) strips = strips.flatMap(b => outsidePort(b, tip, 2*radius));
  }
  return strips.some(strip => route.intersectsBox(strip) || headTouchesBox(route, strip, 0, true));
}

// Scene-unit readability policy: two full heads (30) bound a local bend or
// shared port approach; four units are the existing painted-route clearance.
export const CURVE_QUALITY_LIMITS = Object.freeze({
  window: 30, turnDegrees: 120, clearance: 4, overlapLength: 30, headDegrees: 10,
});

const angleBetween = (a: RoutePoint, b: RoutePoint) => Math.abs(Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]));
type CurveQuality = {turnDegrees: number; at: number; loop: boolean; reversal: boolean};
type CurvePairQuality = {overlapLength: number; tipDistance: number; headDegrees: number; overlap: boolean; headCollision: boolean};
type QualitySamples = {segments: Segment[]; samples: {at: number; tangent: RoutePoint}[]; state: RouteState; quality?: CurveQuality};
const qualityCaches = new WeakMap<MeasuredRoute, QualitySamples>();
const pairQualityCaches = new WeakMap<MeasuredRoute, WeakMap<MeasuredRoute, CurvePairQuality>>();
function qualitySamples(route: MeasuredRoute): QualitySamples {
  const cached = qualityCaches.get(route);
  if (cached) return cached;
  const state = internals.get(route);
  if (!state) unsupported('/geometry/route', 'Curve quality requires a measured route.');
  const segments = routeSegments(route), samples: QualitySamples['samples'] = [];
  let covered = 0;
  for (const [index, [a, b]] of segments.entries()) {
    state.budget.charge('comparisons', 3, state.path);
    const length = state.kind === 'native-curve' ? state.leaves[index].estimate : distance(a, b);
    const cubic = state.kind === 'native-curve' ? state.leaves[index].cubic : null;
    for (const at of [0, 0.5, 1]) {
      let tangent: RoutePoint = cubic ? cubicDerivativeAt(cubic, at) : [b[0] - a[0], b[1] - a[1]];
      // A stationary endpoint still has a one-sided direction (including a cusp).
      if (cubic && Math.hypot(...tangent) <= CONTACT_EPSILON && (at === 0 || at === 1)) {
        const first = at === 0 ? cubic[0] : cubic[1], last = at === 0 ? cubic[2] : cubic[3];
        tangent = [last[0] - first[0], last[1] - first[1]];
      }
      if (Math.hypot(...tangent) > CONTACT_EPSILON) samples.push({at: covered + length * at, tangent});
    }
    covered += length;
  }
  state.budget.charge('values', samples.length * 3, state.path);
  const result = {segments, samples, state};
  qualityCaches.set(route, result);
  return result;
}

/** Total tangent variation within a 30-unit arc window, on native cubics.
 * A broad U-bend is allowed; a short reversal or oscillation is not. */
export function curveQuality(route: MeasuredRoute): CurveQuality {
  const cached = qualitySamples(route);
  if (cached.quality) return cached.quality;
  const {samples, segments, state} = cached;
  let left = 0, variation = 0, maximum = 0, at = 0;
  const turns = [];
  for (let index = 1; index < samples.length; index++) {
    state.budget.charge('comparisons', 1, state.path);
    turns[index] = angleBetween(samples[index - 1].tangent, samples[index].tangent);
    variation += turns[index];
    while (samples[index].at - samples[left].at > CURVE_QUALITY_LIMITS.window) {
      state.budget.charge('comparisons', 1, state.path);
      variation -= turns[++left] ?? 0;
    }
    if (variation > maximum) {maximum = variation; at = samples[index].at;}
  }
  let loop = false;
  for (let i = 0; i < segments.length && !loop; i++) {
    let apart = 0;
    for (let j = i + 1; j < segments.length; j++) {
      state.budget.charge('comparisons', 1, state.path);
      if (apart > CURVE_QUALITY_LIMITS.window && segmentSegmentDistance(...segments[i], ...segments[j]) <= 2 * CURVE_TRANSVERSE_ERROR) {loop = true; break;}
      apart += distance(...segments[j]);
    }
  }
  cached.quality = {turnDegrees: maximum * 180 / Math.PI, at, loop,
    reversal: maximum * 180 / Math.PI > CURVE_QUALITY_LIMITS.turnDegrees};
  return cached.quality;
}

/** Painted parallel runs and native head direction, never control chords.
 * Port exemptions are arc-length limited at matching endpoints, not entire edges. */
export function curvePairQuality(own: MeasuredRoute, other: MeasuredRoute): CurvePairQuality {
  let cache = pairQualityCaches.get(own);
  if (!cache) pairQualityCaches.set(own, cache = new WeakMap());
  const cached = cache.get(other);
  if (cached) return cached;
  const {segments, state} = qualitySamples(own), foreign = qualitySamples(other).segments;
  const {window} = CURVE_QUALITY_LIMITS;
  const clearance = CURVE_QUALITY_LIMITS.clearance + strokeRadius(own) + strokeRadius(other);
  const sharedStart = [other.start, other.end].some(p => distance(own.start, p) <= clearance);
  const sharedEnd = [other.start, other.end].some(p => distance(own.end, p) <= clearance);
  let covered = 0, overlapLength = 0;
  for (const [a, b] of segments) {
    const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy), intervals = [];
    if (length <= CONTACT_EPSILON) continue;
    for (const [c, d] of foreign) {
      state.budget.charge('comparisons', 1, state.path);
      if (Math.max(a[0], b[0]) + clearance < Math.min(c[0], d[0])
        || Math.max(c[0], d[0]) + clearance < Math.min(a[0], b[0])
        || Math.max(a[1], b[1]) + clearance < Math.min(c[1], d[1])
        || Math.max(c[1], d[1]) + clearance < Math.min(a[1], b[1])) continue;
      const ex = d[0] - c[0], ey = d[1] - c[1], foreignLength = Math.hypot(ex, ey);
      if (foreignLength <= CONTACT_EPSILON || Math.abs(dx * ey - dy * ex) > length * foreignLength * Math.sin(Math.PI / 12)) continue;
      const projection = (p: RoutePoint) => ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length;
      const p = projection(c), q = projection(d);
      let low = Math.max(0, Math.min(p, q)), high = Math.min(length, Math.max(p, q));
      // Clip the parallel interval by its perpendicular distance to the other chord.
      const normalAt = (t: number) => ((a[0] + t * dx / length - c[0]) * ey - (a[1] + t * dy / length - c[1]) * ex) / foreignLength;
      const origin = normalAt(0), slope = normalAt(1) - origin;
      if (Math.abs(slope) < 1e-9) {if (Math.abs(origin) > clearance) continue;}
      else {const first = (-clearance - origin) / slope, second = (clearance - origin) / slope;
        low = Math.max(low, Math.min(first, second)); high = Math.min(high, Math.max(first, second));}
      if (sharedStart) low = Math.max(low, window - covered);
      if (sharedEnd) high = Math.min(high, own.length - window - covered);
      if (high > low) intervals.push([low, high]);
    }
    state.budget.charge('values', intervals.length * 2, state.path);
    intervals.sort((a, b) => {state.budget.charge('comparisons', 1, state.path); return a[0] - b[0];});
    let end = 0;
    for (const [low, high] of intervals) {overlapLength += Math.max(0, high - Math.max(end, low)); end = Math.max(end, high);}
    covered += length;
  }
  const a = terminalHead(own), b = terminalHead(other);
  const direction = (head: [RoutePoint, RoutePoint, RoutePoint]): RoutePoint => [(head[1][0] + head[2][0]) / 2 - head[0][0], (head[1][1] + head[2][1]) / 2 - head[0][1]];
  const tipDistance = distance(own.end, other.end);
  const headDegrees = a.length && b.length ? angleBetween(direction(a), direction(b)) * 180 / Math.PI : 0;
  const result = {overlapLength, tipDistance, headDegrees,
    overlap: overlapLength > CURVE_QUALITY_LIMITS.overlapLength,
    headCollision: tipDistance <= clearance && headDegrees > CURVE_QUALITY_LIMITS.headDegrees};
  cache.set(other, result);
  return result;
}
