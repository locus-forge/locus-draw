import type { Box, Point } from './geometry.js';

/**
 * Geometry for the links of an element placed on the grid: the route a link
 * takes between the outlines of its ends, and where its label goes beside it.
 * Shapes are the editor shapes links bind to: rectangles (with Excalidraw's
 * adaptive corner radius), ellipses and diamonds.
 */
export interface Shape {
  id: string;
  /** How warnings name the shape: the element's name, or its kind and scene id. */
  label: string;
  type: string;
  box: Box;
  /** Corner radius of a rounded rectangle, 0 otherwise. */
  radius: number;
  /** The shape held other shapes in PlantUML's layout (a boundary, cluster or package). */
  container: boolean;
}

/** Clearance of a route that goes around its ends, and between a label and its link. */
const CLEARANCE = 20, LABEL_GAP = 6;
/** Distance between the points a route is sampled at. */
const SAMPLE = 2;

const center = (box: Box): Point => [box.x + box.width / 2, box.y + box.height / 2];

/** A rectangle's corner radius as Excalidraw 0.18.1 draws it (`getCornerRadius` of the shorter side). */
export function cornerRadius(roundness: { type: number; value?: number } | null | undefined, width: number, height: number): number {
  if (!roundness) return 0;
  const size = Math.min(width, height);
  // ROUNDNESS.ADAPTIVE_RADIUS (3): a fixed radius, proportional below four times it; the others are proportional.
  if (roundness.type !== 3) return size * 0.25;
  const fixed = roundness.value ?? 32;
  return size <= fixed / 0.25 ? size * 0.25 : fixed;
}

/**
 * Whether `point` lies inside the shape, at least `margin` from its outline.
 * A rounded rectangle's corner is Excalidraw 0.18.1's quadratic Bézier from
 * `r` before the box corner to `r` after it, with the box corner as its
 * control point: at distances `p` and `q` from the box corner along the two
 * sides, the curve is `√(p/r) + √(q/r) = 1`.
 */
export function inside(shape: Shape, [px, py]: Point, margin = 0.5): boolean {
  const [cx, cy] = center(shape.box);
  const a = shape.box.width / 2 - margin, b = shape.box.height / 2 - margin;
  if (a <= 0 || b <= 0) return false;
  const dx = Math.abs(px - cx), dy = Math.abs(py - cy);
  if (shape.type === 'ellipse') return (dx / a) ** 2 + (dy / b) ** 2 < 1;
  if (shape.type === 'diamond') return dx / a + dy / b < 1;
  if (dx >= a || dy >= b) return false;
  const r = Math.min(Math.max(0, shape.radius - margin), a, b);
  const p = a - dx, q = b - dy;
  return !(r > 0 && p < r && q < r && Math.sqrt(p / r) + Math.sqrt(q / r) <= 1);
}

/** Where the ray from the shape's center towards `toward` crosses its outline (rounded corners included). */
export function exitPoint(shape: Shape, toward: Point): Point {
  const [cx, cy] = center(shape.box);
  let dx = toward[0] - cx, dy = toward[1] - cy;
  if (Math.hypot(dx, dy) < 1e-9) [dx, dy] = [0, 1];
  const a = shape.box.width / 2, b = shape.box.height / 2;
  if (shape.type === 'ellipse') {
    const t = 1 / Math.hypot(dx / a, dy / b);
    return [cx + dx * t, cy + dy * t];
  }
  if (shape.type === 'diamond') {
    const t = 1 / (Math.abs(dx) / a + Math.abs(dy) / b);
    return [cx + dx * t, cy + dy * t];
  }
  let outer = Math.min(dx ? a / Math.abs(dx) : Infinity, dy ? b / Math.abs(dy) : Infinity);
  if (shape.radius <= 0) return [cx + dx * outer, cy + dy * outer];
  // The ray leaves the box side or a corner curve: find the crossing of the editor's outline by bisection.
  let inner = 0;
  for (let step = 0; step < 60; step++) {
    const middle = (inner + outer) / 2;
    if (inside(shape, [cx + dx * middle, cy + dy * middle], 0)) inner = middle;
    else outer = middle;
  }
  return [cx + dx * outer, cy + dy * outer];
}

function length(points: readonly Point[]): number {
  return points.slice(1).reduce((sum, point, index) => sum + Math.hypot(point[0] - points[index]![0], point[1] - points[index]![1]), 0);
}

/** The point at `fraction` of the path's length, with the direction of the segment it lies on. */
export function along(points: readonly Point[], fraction: number): { point: Point; direction: Point } {
  let remaining = length(points) * fraction;
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1]!, b = points[index]!;
    const segment = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (segment > 0 && (remaining <= segment || index === points.length - 1)) {
      const t = Math.min(1, remaining / segment);
      return { point: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], direction: [(b[0] - a[0]) / segment, (b[1] - a[1]) / segment] };
    }
    remaining -= segment;
  }
  return { point: points[0]!, direction: [1, 0] };
}

/** Points along the path, every {@link SAMPLE} units, without the two ends. */
function samples(points: readonly Point[]): Point[] {
  const result: Point[] = [];
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1]!, b = points[index]!;
    const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / SAMPLE));
    for (let step = index === 1 ? 1 : 0; step < steps; step++) result.push([a[0] + ((b[0] - a[0]) * step) / steps, a[1] + ((b[1] - a[1]) * step) / steps]);
  }
  return result;
}

/**
 * Whether a path crosses the shape: it passes through a shape's inside, or,
 * for a container, through its border (some of the path inside, some outside).
 */
export function pathCrosses(points: readonly Point[], shape: Shape): boolean {
  const flags = samples(points).map(point => inside(shape, point));
  if (!shape.container) return flags.some(Boolean);
  const ends = [points[0]!, points.at(-1)!].map(point => inside(shape, point, -0.5));
  return [...flags, ...ends].some(Boolean) && [...flags, ...ends].some(flag => !flag);
}

function overlap(a: Box, b: Box): boolean {
  return Math.min(a.x + a.width, b.x + b.width) > Math.max(a.x, b.x) && Math.min(a.y + a.height, b.y + b.height) > Math.max(a.y, b.y);
}
function contains(outer: Box, inner: Box): boolean {
  return inner.x >= outer.x - 1 && inner.y >= outer.y - 1 && inner.x + inner.width <= outer.x + outer.width + 1 && inner.y + inner.height <= outer.y + outer.height + 1;
}

/** Whether a box overlaps the shape: any overlap, or for a container that holds it, crossing its border. */
export function boxCrosses(box: Box, shape: Shape): boolean {
  return overlap(box, shape.box) && !(shape.container && contains(shape.box, box));
}

type End = Shape | Point;
const isShape = (end: End): end is Shape => !Array.isArray(end);
const endBox = (end: End): Box => (isShape(end) ? end.box : { x: end[0], y: end[1], width: 0, height: 0 });

/** Midpoint of the side of an end that faces `side` (a free end is its own point). */
function sidePoint(end: End, side: 'top' | 'bottom' | 'left' | 'right'): Point {
  const box = endBox(end), [cx, cy] = center(box);
  return side === 'top' ? [cx, box.y] : side === 'bottom' ? [cx, box.y + box.height] : side === 'left' ? [box.x, cy] : [box.x + box.width, cy];
}

/**
 * Candidate routes from `start` to `end`: a straight segment between the
 * outlines, the two elbows along a side of each end, and the four routes that
 * leave both ends on the same side and go around them.
 */
function candidates(start: End, end: End): Point[][] {
  const [sx, sy] = center(endBox(start)), [ex, ey] = center(endBox(end));
  const straight = [isShape(start) ? exitPoint(start, [ex, ey]) : start, isShape(end) ? exitPoint(end, [sx, sy]) : end];
  const horizontal = ex >= sx ? 'right' : 'left', vertical = ey >= sy ? 'bottom' : 'top';
  const back = { right: 'left', left: 'right', top: 'bottom', bottom: 'top' } as const;
  const elbows = [
    [sidePoint(start, horizontal), [ex, sy] as Point, sidePoint(end, back[vertical])],
    [sidePoint(start, vertical), [sx, ey] as Point, sidePoint(end, back[horizontal])],
  ];
  const a = endBox(start), b = endBox(end);
  const around = (['top', 'bottom', 'left', 'right'] as const).map(side => {
    const p = sidePoint(start, side), q = sidePoint(end, side);
    if (side === 'top' || side === 'bottom') {
      const y = side === 'top' ? Math.min(a.y, b.y) - CLEARANCE : Math.max(a.y + a.height, b.y + b.height) + CLEARANCE;
      return [p, [p[0], y] as Point, [q[0], y] as Point, q];
    }
    const x = side === 'left' ? Math.min(a.x, b.x) - CLEARANCE : Math.max(a.x + a.width, b.x + b.width) + CLEARANCE;
    return [p, [x, p[1]] as Point, [x, q[1]] as Point, q];
  });
  return [straight, ...elbows, ...around].map(route => route.filter((point, index) => index === 0
    || Math.hypot(point[0] - route[index - 1]![0], point[1] - route[index - 1]![1]) > 1e-9));
}

export interface Route {
  points: Point[];
  /** Other shapes the route crosses, and a stationary end it runs through (a placed end inside it). */
  crossed: Shape[];
  /** Placed shapes the route runs through: only when every route does, because its ends overlap. */
  throughMoved: Shape[];
}

/**
 * The route of a link with at least one moved end. A route that passes
 * through a moved shape is used only when every route does; among the rest
 * the one that crosses the fewest other shapes (its own ends included) wins,
 * then the shortest, with each bend counted as {@link CLEARANCE} units.
 */
export function routeLink(start: End, end: End, moved: readonly Shape[], obstacles: readonly Shape[]): Route {
  const ends = [start, end].filter(isShape);
  let best: (Route & { score: number }) | undefined;
  for (const points of candidates(start, end)) {
    const throughMoved = moved.filter(shape => pathCrosses(points, { ...shape, container: false }));
    const crossed = obstacles.filter(shape => !ends.includes(shape) && pathCrosses(points, shape));
    const throughEnds = ends.filter(shape => !moved.includes(shape) && pathCrosses(points, { ...shape, container: false }));
    const score = throughMoved.length * 1e9 + (crossed.length + throughEnds.length) * 1e6 + length(points) + (points.length - 2) * CLEARANCE;
    if (!best || score < best.score) best = { points, crossed: [...crossed, ...throughEnds], throughMoved, score };
  }
  return { points: best!.points, crossed: best!.crossed, throughMoved: best!.throughMoved };
}

/**
 * Where a link's label goes: beside the route, its block's near edge
 * {@link LABEL_GAP} units from the line, on the side it had before. Positions
 * from the middle outwards and both sides are tried; the first that touches
 * no shape, its route or another link (`links`) wins, then the first that
 * touches no shape and not its route, else the middle on the old side.
 * Returns the block's new center and the shapes it still crosses.
 */
export function placeLabel(points: readonly Point[], block: { width: number; height: number }, side: 1 | -1, obstacles: readonly Shape[],
  links: readonly (readonly Point[])[] = []): { center: Point; crossed: Shape[] } {
  const route = samples(points).concat([points[0]!, points.at(-1)!]);
  const others = links.flatMap(link => samples(link).concat([link[0]!, link.at(-1)!]));
  const options: Array<{ center: Point; crossed: Shape[]; touchesRoute: boolean }> = [];
  for (const fraction of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
    const { point, direction } = along(points, fraction);
    const normal: Point = [-direction[1], direction[0]];
    for (const sign of [side, -side]) {
      const offset = Math.abs(normal[0]) * block.width / 2 + Math.abs(normal[1]) * block.height / 2 + LABEL_GAP;
      const middle: Point = [point[0] + sign * normal[0] * offset, point[1] + sign * normal[1] * offset];
      const box = { x: middle[0] - block.width / 2, y: middle[1] - block.height / 2, width: block.width, height: block.height };
      const crossed = obstacles.filter(shape => boxCrosses(box, shape));
      const touches = ([x, y]: Point) => x > box.x - 1 && x < box.x + box.width + 1 && y > box.y - 1 && y < box.y + box.height + 1;
      const touchesRoute = route.some(touches);
      if (!crossed.length && !touchesRoute && !others.some(touches)) return { center: middle, crossed };
      options.push({ center: middle, crossed, touchesRoute });
    }
  }
  const fallback = options.find(option => !option.crossed.length && !option.touchesRoute) ?? options[0]!;
  return { center: fallback.center, crossed: fallback.crossed };
}
