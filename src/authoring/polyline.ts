import type { PointTuple } from "./bounds.js";

export const DEFAULT_ROUTED_CORNER_RADIUS = 18;
const ROUNDED_CORNER_STEPS = 4;

export function samePoint(a: PointTuple, b: PointTuple): boolean {
  return Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
}

/** Round locally inside each bend. A spline through the original corners
 * can overshoot a short lead by a fraction of the entire next segment. */
export function roundedPolyline(points: PointTuple[], radius = DEFAULT_ROUTED_CORNER_RADIUS): PointTuple[] {
  if (points.length <= 2 || !Number.isFinite(radius) || radius <= 0) return points;
  const rounded: PointTuple[] = [points[0]];

  for (let index = 1; index < points.length - 1; index += 1) {
    const previous = points[index - 1];
    const corner = points[index];
    const next = points[index + 1];
    const incomingLength = Math.hypot(corner[0] - previous[0], corner[1] - previous[1]);
    const outgoingLength = Math.hypot(next[0] - corner[0], next[1] - corner[1]);

    if (incomingLength < 1 || outgoingLength < 1) {
      pushDistinctPoint(rounded, corner);
      continue;
    }

    const incoming: PointTuple = [(corner[0] - previous[0]) / incomingLength, (corner[1] - previous[1]) / incomingLength];
    const outgoing: PointTuple = [(next[0] - corner[0]) / outgoingLength, (next[1] - corner[1]) / outgoingLength];
    const dot = incoming[0] * outgoing[0] + incoming[1] * outgoing[1];
    if (Math.abs(dot) > 0.999) {
      pushDistinctPoint(rounded, corner);
      continue;
    }

    const cornerRadius = Math.min(radius, incomingLength / 2, outgoingLength / 2);
    if (cornerRadius < 2) {
      pushDistinctPoint(rounded, corner);
      continue;
    }

    const curveStart: PointTuple = [
      corner[0] - incoming[0] * cornerRadius,
      corner[1] - incoming[1] * cornerRadius,
    ];
    const curveEnd: PointTuple = [
      corner[0] + outgoing[0] * cornerRadius,
      corner[1] + outgoing[1] * cornerRadius,
    ];

    pushDistinctPoint(rounded, curveStart);
    for (let step = 1; step <= ROUNDED_CORNER_STEPS; step += 1) {
      const t = step / (ROUNDED_CORNER_STEPS + 1);
      pushDistinctPoint(rounded, quadraticPoint(curveStart, corner, curveEnd, t));
    }
    pushDistinctPoint(rounded, curveEnd);
  }

  pushDistinctPoint(rounded, points[points.length - 1]);
  return rounded;
}

function quadraticPoint(start: PointTuple, control: PointTuple, end: PointTuple, t: number): PointTuple {
  const inverse = 1 - t;
  return [
    inverse * inverse * start[0] + 2 * inverse * t * control[0] + t * t * end[0],
    inverse * inverse * start[1] + 2 * inverse * t * control[1] + t * t * end[1],
  ];
}

function pushDistinctPoint(points: PointTuple[], point: PointTuple): void {
  if (!samePoint(points[points.length - 1], point)) {
    points.push(point);
  }
}
