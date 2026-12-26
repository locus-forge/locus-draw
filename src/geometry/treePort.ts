import type { Box, Position } from '../graph-layout/types.js';

/** Distance in scene units between a parent's outgoing edge and its single outgoing port. */
export const TREE_PORT_OFFSET = 18;
/** Cubic samples in a polyline route; enough for a curve to read as smooth. */
export const TREE_PORT_CURVE_SAMPLES = 16;

/** Shared geometry of one parent-to-child edge in a left-to-right or top-down tree. */
export interface TreePortPath {
  /** Parent's outgoing edge midpoint, where the short straight stem starts. */
  start: Position;
  /** The parent's single outgoing port. Every child edge starts here. */
  port: Position;
  /** Cubic control points. Both keep a tangent aligned with the tree axis at each end. */
  control1: Position;
  control2: Position;
  /** End of the curve. It equals `end` unless the caller requests a straight lead-in. */
  curveEnd: Position;
  /** Child's incoming edge midpoint. */
  end: Position;
}

function checkBox(box: Box) {
  if (![box.x, box.y, box.width, box.height].every(Number.isFinite) || box.width <= 0 || box.height <= 0)
    throw new RangeError('A tree port needs a finite box with positive dimensions.');
}

function checkLeadIn(leadIn: number) {
  if (!Number.isFinite(leadIn) || leadIn < 0) throw new RangeError('A tree port lead-in must be finite and non-negative.');
}

function samplePortRoute(path: TreePortPath, samples: number): number[][] {
  if (!Number.isInteger(samples) || samples < 1) throw new RangeError('Tree port samples must be a positive integer.');
  const { start, port, control1: c1, control2: c2, curveEnd, end } = path;
  const points = [[start.x, start.y], [port.x, port.y]];
  for (let i = 1; i <= samples; i++) {
    const t = i / samples, u = 1 - t;
    const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    points.push([a * port.x + b * c1.x + c * c2.x + d * curveEnd.x, a * port.y + b * c1.y + c * c2.y + d * curveEnd.y]);
  }
  if (curveEnd.x !== end.x || curveEnd.y !== end.y) points.push([end.x, end.y]);
  return points;
}

/** The single outgoing port of a box with visible children, just outside its right edge. */
export function treePort(box: Box): Position {
  checkBox(box);
  return { x: box.x + box.width + TREE_PORT_OFFSET, y: box.y + box.height / 2 };
}

/**
 * Stem to the parent's port, then a cubic with horizontal end tangents to the
 * child's left-middle. `leadIn` ends the curve earlier and keeps a straight
 * approach of that length, for example beneath an edge caption. Callers place
 * the child at least `TREE_PORT_OFFSET + leadIn` right of the parent.
 */
export function treePortPath(parent: Box, child: Box, leadIn = 0): TreePortPath {
  checkBox(child);
  checkLeadIn(leadIn);
  const port = treePort(parent);
  const end = { x: child.x, y: child.y + child.height / 2 };
  const curveEnd = { x: end.x - leadIn, y: end.y };
  const half = (curveEnd.x - port.x) / 2;
  return {
    start: { x: parent.x + parent.width, y: port.y },
    port,
    control1: { x: port.x + half, y: port.y },
    control2: { x: curveEnd.x - half, y: curveEnd.y },
    curveEnd,
    end,
  };
}

/** The same path as polyline points: stem start, port, curve samples and an optional lead-in end. */
export function treePortRoute(parent: Box, child: Box, options: { samples?: number; leadIn?: number } = {}): number[][] {
  return samplePortRoute(treePortPath(parent, child, options.leadIn), options.samples ?? TREE_PORT_CURVE_SAMPLES);
}

/** The single outgoing port of a box with visible children in a top-down tree, just below its bottom edge. */
export function verticalTreePort(box: Box): Position {
  checkBox(box);
  return { x: box.x + box.width / 2, y: box.y + box.height + TREE_PORT_OFFSET };
}

/**
 * Vertical stem from the parent's bottom-middle to its port, then a cubic with
 * vertical end tangents to the child's top-middle. `leadIn` ends the curve
 * earlier and keeps a straight vertical approach of that length.
 */
export function verticalTreePortPath(parent: Box, child: Box, leadIn = 0): TreePortPath {
  checkBox(child);
  checkLeadIn(leadIn);
  const port = verticalTreePort(parent);
  const end = { x: child.x + child.width / 2, y: child.y };
  const curveEnd = { x: end.x, y: end.y - leadIn };
  const half = (curveEnd.y - port.y) / 2;
  return {
    start: { x: port.x, y: parent.y + parent.height },
    port,
    control1: { x: port.x, y: port.y + half },
    control2: { x: curveEnd.x, y: curveEnd.y - half },
    curveEnd,
    end,
  };
}

/** Vertical counterpart to `treePortRoute`: stem start, port, curve samples and an optional vertical lead-in end. */
export function verticalTreePortRoute(parent: Box, child: Box, options: { samples?: number; leadIn?: number } = {}): number[][] {
  return samplePortRoute(verticalTreePortPath(parent, child, options.leadIn), options.samples ?? TREE_PORT_CURVE_SAMPLES);
}
