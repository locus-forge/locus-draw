import type { ElementLike, PlacedBlock, PointTuple } from "../bounds.js";
import { resolveColor } from "../colors.js";
import { commitBindingPlan, prepareBindingPlan } from "../native-connection.js";
import { roundedPolyline, samePoint } from "../polyline.js";
import type { Scene } from "../scene.js";
import { occupiedEdgeIds } from "./metadata.js";
import type {
  BranchCurveEndpoint,
  BranchCurveOptions,
  BranchCurveResult,
  DotNodeResult,
  TimelinePort,
} from "./types.js";

const DEFAULT_CURVE_COLOR = "#2563eb";
const CURVE_STROKE_WIDTH = 1.5;
const KILLED_OPACITY = 45;
const DEFAULT_OPACITY = 100;
const S_CURVE_STEPS = 14;
const S_CURVE_TENSION = 0.58;
const ROUTED_JOG_HALF_SPAN = 13;
const CORRIDOR_OUTER_HALF_SPAN = 11;
const CORRIDOR_INNER_HALF_SPAN = 14;
const UNROUTED_MAX_SPAN = 58;
const UNROUTED_CORRIDOR_MAX_LEAD = 36;
const DEFAULT_CORRIDOR_OFFSET = 24;
const ELBOW_CORNER_RADIUS = 8;
const EPS = 1e-6;

const VALID_KINDS = new Set(["fork", "merge", "straight", "corridor"]);

interface ResolvedEndpoint {
  point: PointTuple;
  anchor?: PlacedBlock;
  via: PointTuple[];
  id?: string;
}

/**
 * Draw a thin git-style connector between two timeline endpoints.
 * Uses native headless bound arrows when both endpoints supply anchors,
 * plain lines for bare points, and registers semantic edge endpoints when
 * both ports carry node IDs.
 */
export function branchCurve(
  scene: Scene,
  from: BranchCurveEndpoint,
  to: BranchCurveEndpoint,
  opts: BranchCurveOptions = {},
): BranchCurveResult {
  return drawBranchCurve(scene, from, to, opts);
}

/** Internal entry point allowing a single batch operation (timelineTree/forkList) to reuse one scan. */
export function drawBranchCurve(
  scene: Scene,
  from: BranchCurveEndpoint,
  to: BranchCurveEndpoint,
  opts: BranchCurveOptions = {},
  occupiedEdges?: Set<string>,
): BranchCurveResult {
  validateOptions(opts);
  const source = resolveEndpoint(from, "from");
  const target = resolveEndpoint(to, "to");

  const sourceVia = source.via;
  const targetViaReversed = [...target.via].reverse();
  const outerStart = sourceVia.at(-1) ?? source.point;
  const outerEnd = targetViaReversed[0] ?? target.point;

  const sourceStem = buildPortStem([source.point, ...sourceVia], "source");
  const outerCurve = buildOuterCurve(outerStart, outerEnd, opts);
  const targetStem = buildPortStem([...targetViaReversed, target.point], "target");

  const points = assemblePolyline(source.point, target.point, sourceStem, outerCurve, targetStem);

  const color = resolveColor(opts.color, DEFAULT_CURVE_COLOR);
  const dashed = opts.status === "planned";
  const opacity = opts.status === "killed" ? KILLED_OPACITY : DEFAULT_OPACITY;
  const strokeOptions = {
    color,
    strokeWidth: CURVE_STROKE_WIDTH,
    dashed,
    opacity,
    roughness: 0,
    roundness: null,
  };

  let arrow: ElementLike;
  if (source.anchor && target.anchor) {
    const plan = prepareBindingPlan(scene, source.anchor, target.anchor, points);
    arrow = scene.arrow(points, {
      ...strokeOptions,
      startArrowhead: null,
      endArrowhead: null,
    });
    commitBindingPlan(arrow, plan);
  } else {
    arrow = scene.line(points, strokeOptions);
  }

  registerSemanticEdge(scene, arrow, source.id, target.id, occupiedEdges);
  return { arrow, points };
}

function validateOptions(opts: BranchCurveOptions): void {
  if (opts.kind !== undefined && !VALID_KINDS.has(opts.kind)) {
    throw new Error(`Invalid branchCurve kind '${String(opts.kind)}'. Expected fork, merge, straight, or corridor.`);
  }
  if (opts.corridorY !== undefined && (typeof opts.corridorY !== "number" || !Number.isFinite(opts.corridorY))) {
    throw new Error(`branchCurve corridorY must be a finite number (got ${String(opts.corridorY)}).`);
  }
  if (opts.via !== undefined) {
    if (!Array.isArray(opts.via)) {
      throw new Error("branchCurve via must be an array of [x, y] points.");
    }
    opts.via.forEach((point, index) => assertPoint(point, `opts.via[${index}]`));
  }
}

/** Sync cached polyline points after an enclosing block already moved `edge.arrow`. */
export function refreshCurvePoints(edge: BranchCurveResult): void {
  const arrowPoints = edge.arrow.points as PointTuple[] | undefined;
  if (!arrowPoints || arrowPoints.length === 0 || edge.points.length === 0) return;
  const dx = Number(edge.arrow.x ?? 0) + arrowPoints[0][0] - edge.points[0][0];
  const dy = Number(edge.arrow.y ?? 0) + arrowPoints[0][1] - edge.points[0][1];
  if (dx !== 0 || dy !== 0) {
    edge.points = edge.points.map(([x, y]) => [x + dx, y + dy]);
  }
}

function resolveEndpoint(endpoint: BranchCurveEndpoint, label: "from" | "to"): ResolvedEndpoint {
  if (Array.isArray(endpoint)) {
    const point = assertPoint(endpoint, label);
    return { point, via: [] };
  }
  if (typeof endpoint !== "object" || endpoint === null) {
    throw new Error(`Invalid branchCurve ${label} endpoint: expected DotNodeResult, TimelinePort, or [x, y].`);
  }
  const port: TimelinePort = isDotNodeResult(endpoint)
    ? (label === "from" ? endpoint.exit : endpoint.entry)
    : endpoint;
  if (typeof port !== "object" || port === null || !("point" in port) || !("anchor" in port)) {
    throw new Error(`Invalid branchCurve ${label} port: expected { point, anchor }.`);
  }
  const point = assertPoint(port.point, `${label}.point`);
  const via = (port.via ?? []).map((pt, index) => assertPoint(pt, `${label}.via[${index}]`));
  const id = typeof port.id === "string" && port.id.trim().length > 0 ? port.id.trim() : undefined;
  return { point, anchor: port.anchor, via, id };
}

function isDotNodeResult(value: object): value is DotNodeResult {
  return "entry" in value && "exit" in value;
}

function assertPoint(value: unknown, label: string): PointTuple {
  if (
    !Array.isArray(value)
    || value.length !== 2
    || typeof value[0] !== "number"
    || typeof value[1] !== "number"
    || !Number.isFinite(value[0])
    || !Number.isFinite(value[1])
  ) {
    throw new Error(`Expected finite [x, y] tuple for ${label}.`);
  }
  return [value[0], value[1]];
}

/**
 * Round internal row-to-spine elbows on a port stem while preserving crisp
 * T-junctions where multiple rows share a vertical comb or gather spine.
 */
function buildPortStem(rawPoints: PointTuple[], side: "source" | "target"): PointTuple[] {
  const pts = dedupeConsecutive(rawPoints);
  if (pts.length <= 2) return pts;
  if (pts.length === 4 && isHorizontalVerticalHorizontal(pts[0], pts[1], pts[2], pts[3])) {
    // Only the bend at the individual row should curve. Keep the common junction square.
    return side === "source"
      ? [...roundedPolyline(pts.slice(0, 3), ELBOW_CORNER_RADIUS), pts[3]]
      : [pts[0], ...roundedPolyline(pts.slice(1), ELBOW_CORNER_RADIUS)];
  }
  return roundedPolyline(pts, ELBOW_CORNER_RADIUS);
}

function buildOuterCurve(start: PointTuple, end: PointTuple, opts: BranchCurveOptions): PointTuple[] {
  const via = opts.via && opts.via.length > 0 ? opts.via : undefined;
  if (via) {
    return buildViaCurve(start, end, via);
  }

  const [x1, y1] = start;
  const [x2, y2] = end;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const kind = opts.kind
    ?? (opts.corridorY !== undefined ? "corridor" : Math.abs(dy) < 0.5 ? "straight" : "fork");

  if (kind === "straight") {
    return [start, end];
  }

  if (kind === "corridor") {
    const corridorY = opts.corridorY ?? (Math.abs(dy) < 0.5 ? y1 - DEFAULT_CORRIDOR_OFFSET : (y1 + y2) / 2);
    return buildUnroutedCorridor(start, end, corridorY);
  }

  if (Math.abs(dy) < 0.5 || Math.abs(dx) < 1) {
    return [start, end];
  }

  const absDx = Math.abs(dx);
  const dir = dx >= 0 ? 1 : -1;
  const span = absDx <= 28 ? absDx : Math.min(absDx * S_CURVE_TENSION, UNROUTED_MAX_SPAN);

  if (kind === "merge") {
    const midX = x2 - dir * span;
    const curve = sampleSCurve([midX, y1], end);
    return Math.abs(midX - x1) > EPS ? [start, ...curve] : curve;
  }

  // kind === "fork"
  const midX = x1 + dir * span;
  const curve = sampleSCurve(start, [midX, y2]);
  return Math.abs(x2 - midX) > EPS ? [...curve, end] : curve;
}

function buildUnroutedCorridor(start: PointTuple, end: PointTuple, corridorY: number): PointTuple[] {
  const [x1, y1] = start;
  const [x2, y2] = end;
  const dx = x2 - x1;
  const absDx = Math.abs(dx);
  if (absDx < 2) {
    return roundedPolyline(dedupeConsecutive([start, [x1, corridorY], [x2, corridorY], end]), ELBOW_CORNER_RADIUS);
  }
  const dir = dx >= 0 ? 1 : -1;
  const lead = Math.min(absDx * 0.3, UNROUTED_CORRIDOR_MAX_LEAD, absDx / 2);
  const xA = x1 + dir * lead;
  const xB = x2 - dir * lead;
  const out: PointTuple[] = [];
  appendPoints(out, Math.abs(corridorY - y1) >= 0.5 ? sampleSCurve(start, [xA, corridorY]) : [start, [xA, corridorY]]);
  if (Math.abs(xB - xA) > EPS) {
    appendPoint(out, [xB, corridorY]);
  }
  appendPoints(out, Math.abs(y2 - corridorY) >= 0.5 ? sampleSCurve([xB, corridorY], end) : [[xB, corridorY], end]);
  return out;
}

function buildViaCurve(start: PointTuple, end: PointTuple, via: PointTuple[]): PointTuple[] {
  const [x1, y1] = start;
  const [x2, y2] = end;

  // Composer fork/merge: two via points sharing x between horizontal runs.
  if (via.length === 2) {
    const [v0, v1] = via;
    if (
      Math.abs(v0[0] - v1[0]) < EPS
      && Math.abs(v0[1] - y1) < EPS
      && Math.abs(v1[1] - y2) < EPS
      && Math.abs(y2 - y1) >= 0.5
      && isMonotoneStep(x1, v0[0], x2)
    ) {
      return buildRoutedSCurveJog(start, v0[0], end);
    }
  }

  // Composer corridor: four via points stepping out to corridorY and back into target.
  if (via.length === 4) {
    const [v0, v1, v2, v3] = via;
    if (
      Math.abs(v0[0] - v1[0]) < EPS
      && Math.abs(v2[0] - v3[0]) < EPS
      && Math.abs(v0[1] - y1) < EPS
      && Math.abs(v1[1] - v2[1]) < EPS
      && Math.abs(v3[1] - y2) < EPS
      && isMonotoneCorridor(x1, v0[0], v2[0], x2)
    ) {
      return buildRoutedCorridor(start, v0[0], v1[1], v2[0], end);
    }
  }

  return roundedPolyline(dedupeConsecutive([start, ...via, end]), ELBOW_CORNER_RADIUS);
}

function buildRoutedSCurveJog(start: PointTuple, x: number, end: PointTuple): PointTuple[] {
  const [x1, y1] = start;
  const [x2, y2] = end;
  const dir = x2 >= x1 ? 1 : -1;
  const availIn = (x - x1) * dir;
  const availOut = (x2 - x) * dir;
  const inSpan = Math.min(ROUTED_JOG_HALF_SPAN, Math.max(0, availIn));
  const outSpan = Math.min(ROUTED_JOG_HALF_SPAN, Math.max(0, availOut));
  if (inSpan + outSpan < 4) {
    return roundedPolyline(dedupeConsecutive([start, [x, y1], [x, y2], end]), ELBOW_CORNER_RADIUS);
  }
  const curveStart: PointTuple = [x - dir * inSpan, y1];
  const curveEnd: PointTuple = [x + dir * outSpan, y2];
  const out: PointTuple[] = [];
  appendPoint(out, start);
  appendPoints(out, sampleSCurve(curveStart, curveEnd));
  appendPoint(out, end);
  return out;
}

function buildRoutedCorridor(
  start: PointTuple,
  outX: number,
  corridorY: number,
  inX: number,
  end: PointTuple,
): PointTuple[] {
  const [x1, y1] = start;
  const [x2, y2] = end;
  const dir = x2 >= x1 ? 1 : -1;
  const corridorSpan = (inX - outX) * dir;
  const halfCorridor = Math.max(0, corridorSpan / 2);

  const inSpan1 = Math.min(CORRIDOR_OUTER_HALF_SPAN, Math.max(0, (outX - x1) * dir));
  const outSpan1 = Math.min(CORRIDOR_INNER_HALF_SPAN, halfCorridor);
  const inSpan2 = Math.min(CORRIDOR_INNER_HALF_SPAN, halfCorridor);
  const outSpan2 = Math.min(CORRIDOR_OUTER_HALF_SPAN, Math.max(0, (x2 - inX) * dir));

  if (inSpan1 + outSpan1 < 4 || inSpan2 + outSpan2 < 4) {
    return roundedPolyline(
      dedupeConsecutive([start, [outX, y1], [outX, corridorY], [inX, corridorY], [inX, y2], end]),
      ELBOW_CORNER_RADIUS,
    );
  }

  const out: PointTuple[] = [];
  appendPoint(out, start);
  const leg1Start: PointTuple = [outX - dir * inSpan1, y1];
  const leg1End: PointTuple = [outX + dir * outSpan1, corridorY];
  appendPoints(out, Math.abs(corridorY - y1) >= 0.5 ? sampleSCurve(leg1Start, leg1End) : [leg1Start, leg1End]);

  const leg2Start: PointTuple = [inX - dir * inSpan2, corridorY];
  const leg2End: PointTuple = [inX + dir * outSpan2, y2];
  appendPoints(out, Math.abs(y2 - corridorY) >= 0.5 ? sampleSCurve(leg2Start, leg2End) : [leg2Start, leg2End]);
  appendPoint(out, end);
  return out;
}

function isMonotoneStep(x1: number, x: number, x2: number): boolean {
  const a = x - x1;
  const b = x2 - x;
  return Math.abs(a) > 1e-3 && Math.abs(b) > 1e-3 && a * b > 0;
}

function isMonotoneCorridor(x1: number, outX: number, inX: number, x2: number): boolean {
  const d1 = outX - x1;
  const d2 = inX - outX;
  const d3 = x2 - inX;
  if (Math.abs(d1) <= 1e-3 || Math.abs(d3) <= 1e-3) return false;
  if (d1 * d3 <= 0) return false;
  return Math.abs(d2) <= 1e-3 || d1 * d2 > 0;
}

function isHorizontalVerticalHorizontal(a: PointTuple, b: PointTuple, c: PointTuple, d: PointTuple): boolean {
  return (
    Math.abs(a[1] - b[1]) < EPS
    && Math.abs(b[0] - c[0]) < EPS
    && Math.abs(c[1] - d[1]) < EPS
    && Math.abs(b[0] - a[0]) > 1e-3
    && Math.abs(c[1] - b[1]) > 1e-3
    && Math.abs(d[0] - c[0]) > 1e-3
  );
}

/**
 * Sample a horizontal-tangent cubic S-curve between start and end.
 * Because S_CURVE_TENSION < 1 and both control points share endpoint Y values,
 * both X and Y are strictly monotone with zero overshoot.
 */
function sampleSCurve(start: PointTuple, end: PointTuple, steps = S_CURVE_STEPS): PointTuple[] {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  if (Math.hypot(dx, dy) < EPS) return [start];
  if (Math.abs(dx) < EPS || Math.abs(dy) < EPS) return [start, end];

  const c1: PointTuple = [start[0] + dx * S_CURVE_TENSION, start[1]];
  const c2: PointTuple = [end[0] - dx * S_CURVE_TENSION, end[1]];
  const out: PointTuple[] = [];
  for (let i = 0; i <= steps; i += 1) {
    if (i === 0) out.push(start);
    else if (i === steps) out.push(end);
    else out.push(cubicPoint(start, c1, c2, end, i / steps));
  }
  return out;
}

function cubicPoint(p0: PointTuple, p1: PointTuple, p2: PointTuple, p3: PointTuple, t: number): PointTuple {
  const u = 1 - t;
  const u2 = u * u;
  const t2 = t * t;
  return [
    u2 * u * p0[0] + 3 * u2 * t * p1[0] + 3 * u * t2 * p2[0] + t2 * t * p3[0],
    u2 * u * p0[1] + 3 * u2 * t * p1[1] + 3 * u * t2 * p2[1] + t2 * t * p3[1],
  ];
}

function assemblePolyline(
  exactStart: PointTuple,
  exactEnd: PointTuple,
  ...segments: PointTuple[][]
): PointTuple[] {
  const out: PointTuple[] = [];
  for (const segment of segments) {
    appendPoints(out, segment);
  }
  if (out.length === 0) return [exactStart, exactEnd];
  out[0] = exactStart;
  if (out.length === 1) {
    out.push(exactEnd);
  } else {
    out[out.length - 1] = exactEnd;
  }
  return out;
}

function dedupeConsecutive(points: PointTuple[]): PointTuple[] {
  const out: PointTuple[] = [];
  appendPoints(out, points);
  return out;
}

function appendPoints(target: PointTuple[], points: PointTuple[]): void {
  for (const point of points) {
    appendPoint(target, point);
  }
}

function appendPoint(target: PointTuple[], point: PointTuple): void {
  if (target.length === 0 || !samePoint(target[target.length - 1], point)) {
    target.push(point);
  }
}

function chooseSemanticEdgeId(taken: ReadonlySet<string>, baseId: string, arrowId: string): string {
  if (!taken.has(baseId)) return baseId;
  const fallbackId = `${baseId}-${arrowId}`;
  if (!taken.has(fallbackId)) return fallbackId;
  let suffix = 2;
  while (taken.has(`${fallbackId}-${suffix}`)) {
    suffix += 1;
  }
  return `${fallbackId}-${suffix}`;
}

function registerSemanticEdge(
  scene: Scene,
  arrow: ElementLike,
  fromId: string | undefined,
  toId: string | undefined,
  occupiedEdges?: Set<string>,
): void {
  if (!fromId || !toId) return;
  const arrowId = String(arrow.id);
  const taken = occupiedEdges ?? occupiedEdgeIds(scene);
  const id = chooseSemanticEdgeId(taken, `${fromId}--${toId}`, arrowId);
  taken.add(id);
  scene.registerBinding({
    target: { kind: "edge", id },
    title: `${fromId} → ${toId}`,
    elementIds: [arrowId],
    anchorId: arrowId,
    endpoints: { from: `node:${fromId}`, to: `node:${toId}` },
  });
}
