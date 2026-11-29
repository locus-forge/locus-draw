/** Plane geometry for PlantUML SVG transfer: transforms, path flattening and outline tests. */

export type Point = readonly [number, number];
/** SVG affine matrix `[a, b, c, d, e, f]`: x' = a·x + c·y + e, y' = b·x + d·y + f. */
export type Matrix = readonly [number, number, number, number, number, number];

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

export function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

export function apply(m: Matrix, [x, y]: Point): Point {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

/** True when the matrix keeps axes and orientation: rectangles, ellipses and text stay representable. */
export function isAxisAligned(m: Matrix): boolean {
  return Math.abs(m[1]) < 1e-9 && Math.abs(m[2]) < 1e-9 && m[0] > 0 && m[3] > 0;
}

/** Parse an SVG `transform` list. Returns undefined for syntax this module does not understand. */
export function parseTransform(value: string): Matrix | undefined {
  let result: Matrix = IDENTITY;
  const pattern = /\s*(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)\s*,?/gy;
  let consumed = 0;
  for (let match = pattern.exec(value); match; match = pattern.exec(value)) {
    consumed = pattern.lastIndex;
    const args = match[2]!.trim().split(/[\s,]+/).filter(Boolean).map(Number);
    if (!args.every(Number.isFinite)) return undefined;
    const [p = 0, q, r] = args;
    let step: Matrix;
    switch (match[1]) {
      case 'matrix':
        if (args.length !== 6) return undefined;
        step = args as unknown as Matrix;
        break;
      case 'translate':
        step = [1, 0, 0, 1, p, q ?? 0];
        break;
      case 'scale':
        step = [p, 0, 0, q ?? p, 0, 0];
        break;
      case 'rotate': {
        const angle = (p * Math.PI) / 180, cos = Math.cos(angle), sin = Math.sin(angle);
        const rotation: Matrix = [cos, sin, -sin, cos, 0, 0];
        step = q === undefined ? rotation
          : multiply(multiply([1, 0, 0, 1, q, r ?? 0], rotation), [1, 0, 0, 1, -q, -(r ?? 0)]);
        break;
      }
      case 'skewX':
        step = [1, 0, Math.tan((p * Math.PI) / 180), 1, 0, 0];
        break;
      default:
        step = [1, Math.tan((p * Math.PI) / 180), 0, 1, 0, 0];
    }
    result = multiply(result, step);
  }
  return value.slice(consumed).trim() ? undefined : result;
}

/** One continuous run of a path, flattened to straight segments. */
export interface Subpath { points: Point[]; closed: boolean }

const FLATNESS = 0.2;

function flattenCubic(p0: Point, p1: Point, p2: Point, p3: Point, out: Point[], depth = 0): void {
  const flat = distanceToSegment(p1, p0, p3) <= FLATNESS && distanceToSegment(p2, p0, p3) <= FLATNESS;
  if (flat || depth >= 12) {
    out.push(p3);
    return;
  }
  const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const a = mid(p0, p1), b = mid(p1, p2), c = mid(p2, p3), d = mid(a, b), e = mid(b, c), f = mid(d, e);
  flattenCubic(p0, a, d, f, out, depth + 1);
  flattenCubic(f, e, c, p3, out, depth + 1);
}

function flattenArc(from: Point, rx: number, ry: number, rotation: number, large: boolean, sweep: boolean, to: Point, out: Point[]): void {
  // SVG 1.1 implementation notes F.6.5: endpoint to centre parameterisation.
  if (rx === 0 || ry === 0 || (from[0] === to[0] && from[1] === to[1])) {
    out.push(to);
    return;
  }
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  const phi = (rotation * Math.PI) / 180, cos = Math.cos(phi), sin = Math.sin(phi);
  const dx = (from[0] - to[0]) / 2, dy = (from[1] - to[1]) / 2;
  const x1 = cos * dx + sin * dy, y1 = -sin * dx + cos * dy;
  const lambda = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
  if (lambda > 1) {
    rx *= Math.sqrt(lambda);
    ry *= Math.sqrt(lambda);
  }
  const numerator = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
  const factor = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, numerator / (rx * rx * y1 * y1 + ry * ry * x1 * x1)));
  const cx1 = (factor * rx * y1) / ry, cy1 = (-factor * ry * x1) / rx;
  const cx = cos * cx1 - sin * cy1 + (from[0] + to[0]) / 2, cy = sin * cx1 + cos * cy1 + (from[1] + to[1]) / 2;
  const angle = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const start = angle(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry);
  let delta = angle((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry);
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  if (sweep && delta < 0) delta += 2 * Math.PI;
  const step = 2 * Math.acos(Math.max(-1, Math.min(1, 1 - FLATNESS / Math.max(rx, ry))));
  const segments = Math.max(1, Math.ceil(Math.abs(delta) / Math.max(step, 1e-3)));
  for (let index = 1; index <= segments; index += 1) {
    const t = start + (delta * index) / segments;
    const ex = rx * Math.cos(t), ey = ry * Math.sin(t);
    out.push(index === segments ? to : [cos * ex - sin * ey + cx, sin * ex + cos * ey + cy]);
  }
}

/**
 * Parse SVG path data into flattened subpaths in user coordinates.
 * Returns undefined when the data uses syntax outside SVG path grammar.
 */
export function parsePathData(d: string): Subpath[] | undefined {
  const tokens = d.match(/[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? [];
  if (tokens.join('').length !== d.replace(/[\s,]/g, '').length) return undefined;
  const subpaths: Subpath[] = [];
  let current: Subpath | undefined;
  let point: Point = [0, 0], start: Point = [0, 0];
  let lastControl: Point | undefined, lastCommand = '';
  let index = 0, command = '';
  const number = () => {
    const token = tokens[index++];
    if (token === undefined || /[A-Za-z]/.test(token)) throw new Error('missing number');
    return Number(token);
  };
  const flag = () => {
    const value = number();
    if (value !== 0 && value !== 1) throw new Error('invalid flag');
    return value === 1;
  };
  try {
    while (index < tokens.length) {
      if (/[A-Za-z]/.test(tokens[index]!)) command = tokens[index++]!;
      else if (!command || command === 'Z' || command === 'z') return undefined;
      const relative = command === command.toLowerCase();
      const at = (x: number, y: number): Point => (relative ? [point[0] + x, point[1] + y] : [x, y]);
      const upper = command.toUpperCase();
      if (upper !== 'M' && !current) return undefined;
      switch (upper) {
        case 'M':
          point = at(number(), number());
          start = point;
          current = { points: [point], closed: false };
          subpaths.push(current);
          command = relative ? 'l' : 'L';
          lastControl = undefined;
          break;
        case 'L':
          point = at(number(), number());
          current!.points.push(point);
          break;
        case 'H': {
          const x = number();
          point = [relative ? point[0] + x : x, point[1]];
          current!.points.push(point);
          break;
        }
        case 'V': {
          const y = number();
          point = [point[0], relative ? point[1] + y : y];
          current!.points.push(point);
          break;
        }
        case 'C': {
          const c1 = at(number(), number()), c2 = at(number(), number()), end = at(number(), number());
          flattenCubic(point, c1, c2, end, current!.points);
          lastControl = c2;
          point = end;
          break;
        }
        case 'S': {
          const c1: Point = lastControl && /[CS]/i.test(lastCommand) ? [2 * point[0] - lastControl[0], 2 * point[1] - lastControl[1]] : point;
          const c2 = at(number(), number()), end = at(number(), number());
          flattenCubic(point, c1, c2, end, current!.points);
          lastControl = c2;
          point = end;
          break;
        }
        case 'Q':
        case 'T': {
          const q: Point = upper === 'Q' ? at(number(), number())
            : lastControl && /[QT]/i.test(lastCommand) ? [2 * point[0] - lastControl[0], 2 * point[1] - lastControl[1]] : point;
          const end = at(number(), number());
          const c1: Point = [point[0] + (2 / 3) * (q[0] - point[0]), point[1] + (2 / 3) * (q[1] - point[1])];
          const c2: Point = [end[0] + (2 / 3) * (q[0] - end[0]), end[1] + (2 / 3) * (q[1] - end[1])];
          flattenCubic(point, c1, c2, end, current!.points);
          lastControl = q;
          point = end;
          break;
        }
        case 'A': {
          const rx = number(), ry = number(), rotation = number(), large = flag(), sweep = flag();
          const end = at(number(), number());
          flattenArc(point, rx, ry, rotation, large, sweep, end, current!.points);
          point = end;
          break;
        }
        case 'Z':
          current!.closed = true;
          if (!samePoint(point, start)) current!.points.push(start);
          point = start;
          break;
        default:
          return undefined;
      }
      if (!'CSQT'.includes(upper)) lastControl = undefined;
      lastCommand = upper;
    }
  } catch {
    return undefined;
  }
  for (const subpath of subpaths) {
    const first = subpath.points[0]!, last = subpath.points.at(-1)!;
    if (subpath.points.length > 2 && samePoint(first, last, 1e-6)) subpath.closed = true;
  }
  return subpaths;
}

export function samePoint(a: Point, b: Point, tolerance = 1e-6): boolean {
  return Math.abs(a[0] - b[0]) <= tolerance && Math.abs(a[1] - b[1]) <= tolerance;
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

export interface Box { x: number; y: number; width: number; height: number }

export function boundsOf(points: readonly Point[]): Box {
  const xs = points.map(point => point[0]), ys = points.map(point => point[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

export function unionBox(boxes: readonly Box[]): Box {
  return boundsOf(boxes.flatMap(box => [[box.x, box.y] as Point, [box.x + box.width, box.y + box.height] as Point]));
}

export function containsBox(outer: Box, inner: Box, tolerance = 0.5): boolean {
  return inner.x >= outer.x - tolerance && inner.y >= outer.y - tolerance
    && inner.x + inner.width <= outer.x + outer.width + tolerance
    && inner.y + inner.height <= outer.y + outer.height + tolerance;
}

/** Distance from a point to the closed outline through `points`. */
export function distanceToOutline(p: Point, points: readonly Point[]): number {
  let best = Infinity;
  for (let index = 0; index < points.length; index += 1) {
    best = Math.min(best, distanceToSegment(p, points[index]!, points[(index + 1) % points.length]!));
  }
  return best;
}

export function polygonArea(points: readonly Point[]): number {
  let area = 0;
  for (let index = 0; index < points.length; index += 1) {
    const [x1, y1] = points[index]!, [x2, y2] = points[(index + 1) % points.length]!;
    area += x1 * y2 - x2 * y1;
  }
  return Math.abs(area) / 2;
}

export function pointInPolygon(p: Point, points: readonly Point[]): boolean {
  let inside = false;
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index++) {
    const [xi, yi] = points[index]!, [xj, yj] = points[previous]!;
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Distinct vertices of a closed outline: the repeated closing point is dropped. */
export function distinctVertices(points: readonly Point[]): Point[] {
  const result: Point[] = [];
  for (const point of points) if (!result.some(existing => samePoint(existing, point, 1e-3))) result.push(point);
  return result;
}

/** Corner radius when the closed outline traces its bounding box with rounded or square corners. */
export function boxOutlineRadius(points: readonly Point[]): number | undefined {
  const box = boundsOf(points);
  if (box.width < 1 || box.height < 1) return undefined;
  const tolerance = 0.75, corner = Math.min(box.width, box.height) / 2;
  const sides = [
    (p: Point) => Math.abs(p[1] - box.y),
    (p: Point) => Math.abs(p[0] - (box.x + box.width)),
    (p: Point) => Math.abs(p[1] - (box.y + box.height)),
    (p: Point) => Math.abs(p[0] - box.x),
  ];
  const nearCorner = (p: Point) => [[box.x, box.y], [box.x + box.width, box.y], [box.x, box.y + box.height],
    [box.x + box.width, box.y + box.height]].some(([cx, cy]) => Math.abs(p[0] - cx!) <= corner && Math.abs(p[1] - cy!) <= corner);
  if (!points.every(p => sides.some(side => side(p) <= tolerance) || nearCorner(p))) return undefined;
  // Each side keeps a straight run, and every corner is a quarter turn of one
  // radius: a cylinder's top curve spans far more width than height.
  const covered = [0, 0, 0, 0];
  for (let index = 1; index < points.length; index += 1) {
    const a = points[index - 1]!, b = points[index]!;
    sides.forEach((side, sideIndex) => {
      if (side(a) <= tolerance && side(b) <= tolerance) covered[sideIndex]! += sideIndex % 2 ? Math.abs(b[1] - a[1]) : Math.abs(b[0] - a[0]);
    });
  }
  const lengths = [box.width, box.height, box.width, box.height];
  if (covered.some((length, sideIndex) => length < 0.2 * lengths[sideIndex]!)) return undefined;
  const radii = covered.map((length, sideIndex) => Math.max(0, (lengths[sideIndex]! - length) / 2));
  const horizontal = (radii[0]! + radii[2]!) / 2, vertical = (radii[1]! + radii[3]!) / 2;
  if (Math.abs(horizontal - vertical) > Math.max(1.5, 0.25 * Math.max(horizontal, vertical))) return undefined;
  return (horizontal + vertical) / 2;
}

/** True when the closed outline is a rhombus through the midpoints of its bounding box. */
export function isRhombus(points: readonly Point[]): boolean {
  const vertices = distinctVertices(points);
  if (vertices.length !== 4) return false;
  const box = boundsOf(vertices), tolerance = 0.75;
  const midpoints: Point[] = [[box.x + box.width / 2, box.y], [box.x + box.width, box.y + box.height / 2],
    [box.x + box.width / 2, box.y + box.height], [box.x, box.y + box.height / 2]];
  return box.width > 1 && box.height > 1 && midpoints.every(mid => vertices.some(vertex => samePoint(vertex, mid, tolerance)));
}
