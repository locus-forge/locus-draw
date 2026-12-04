import { handwrittenElement } from "../scene/handwritten.js";
import type { SourceDiagnostic } from '../source/types.js';
import { parseSvgDocument } from './svg-document.js';
import { readPrimitives, primitiveBox, type Owner, type Primitive } from './primitives.js';
import { cornerRadius } from './reroute.js';
import {
  boundsOf, boxOutlineRadius, containsBox, distance, distanceToOutline, distinctVertices, isRhombus,
  pointInPolygon, polygonArea, unionBox, type Box, type Point,
} from './geometry.js';

/** An Excalidraw element skeleton accepted by the official `convertToExcalidrawElements`. */
export type TransferElement = Record<string, unknown> & { id: string; type: string };

export interface TransferFile { id: string; dataURL: string; mimeType: string; created: number }

/** Address and role of a transferred element, stored as `customData.plantuml`. */
export interface TransferAddress {
  /** SVG group kind (`entity`, `participant`, `link`, `node`, `edge`, …) or `shape`/`arrow`/`line`/`text`/`image` for unnamed primitives. */
  kind: string;
  /** `data-qualified-name` or the Graphviz title of the owning object. */
  name?: string;
  /** Role of this element inside its object: `shape`, `text`, `lifeline`, `head`, `bindingFrame`, `arrow`, … */
  part: string;
  /** Link ends by object name, when the SVG names them. */
  from?: string;
  to?: string;
}

export interface TransferStats {
  /** Objects with their own group: named by the SVG plus recovered from geometry. */
  objects: number;
  namedObjects: number;
  geometricObjects: number;
  arrows: number;
  /** Arrows bound at both ends. */
  boundArrows: number;
  /** Arrows bound at exactly one end. */
  halfBoundArrows: number;
  texts: number;
  simplifications: number;
}

/** One transferred page: element skeletons plus what the browser step needs to finish them. */
export interface TransferPage {
  diagramType: string;
  canvas: Box;
  elements: TransferElement[];
  files: Record<string, TransferFile>;
  appState: { viewBackgroundColor: string };
  /** Text elements whose SVG anchor must be re-applied after the editor measures their width. */
  textAnchors: Record<string, { x: number; anchor: 'middle' | 'end' }>;
  diagnostics: SourceDiagnostic[];
  stats: TransferStats;
}

const SIMPLIFICATION_CODES = {
  shadow: 'TRANSFER_SIMPLIFIED_SHADOW',
  gradient: 'TRANSFER_SIMPLIFIED_GRADIENT',
  link: 'TRANSFER_SIMPLIFIED_LINK',
  bold: 'TRANSFER_SIMPLIFIED_BOLD',
  italic: 'TRANSFER_SIMPLIFIED_ITALIC',
} as const;

/** Excalidraw 0.18.1 text metrics: baseline offset from the box top, in font sizes. */
const BASELINE = { helvetica: 1577 / 2048 + (1.15 - 1) / 2, cascadia: 1900 / 2048 + (1.2 - 2380 / 2048) / 2 };
const FONT_HELVETICA = 2, FONT_CASCADIA = 3;
const JOIN = 0.6, TOUCH = 1.5, HEAD_SIZE = 20;

type Outline = Extract<Primitive, { kind: 'outline' }>;

interface Chain { points: Point[]; members: Outline[]; start?: Head; end?: Head }
/** An arrowhead found at one end of a link: the SVG primitives it replaces, its tip and the Excalidraw kind. */
interface Head { primitives: Outline[]; tip: Point; arrowhead: string; /** The head's shape differs from the arrowhead drawn. */ approximate?: boolean }
interface ObjectInfo {
  key: string; slug: string; kind: string; name?: string; named: boolean; members: Primitive[];
  /** The shape arrows bind to. */
  main?: Primitive;
  /** A transparent frame that takes the bindings when no member is an editor shape. */
  proxy?: Box;
}

function sameColor(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

function isClosedShape(primitive: Primitive): boolean {
  return primitive.kind === 'rect' || primitive.kind === 'ellipse' || (primitive.kind === 'outline' && primitive.closed);
}

/** Excalidraw linear geometry: origin at the first point, relative points and their extent. */
function linear(points: readonly Point[]): { x: number; y: number; width: number; height: number; points: Point[] } {
  const [ox, oy] = points[0]!;
  const box = boundsOf(points);
  return { x: ox, y: oy, width: box.width, height: box.height, points: points.map(([px, py]) => [px - ox, py - oy] as Point) };
}

function fallbackKindOf(primitive: Primitive): string {
  return primitive.kind === 'outline' ? (primitive.closed ? 'shape' : 'line') : primitive.kind === 'rect' || primitive.kind === 'ellipse' ? 'shape' : primitive.kind;
}

function area(box: Box): number {
  return box.width * box.height;
}

function outlineOf(primitive: Primitive): Point[] {
  if (primitive.kind === 'outline') return primitive.points;
  const box = primitiveBox(primitive);
  if (primitive.kind === 'ellipse') {
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    return Array.from({ length: 72 }, (_, index) => {
      const angle = (index / 72) * 2 * Math.PI;
      return [cx + (box.width / 2) * Math.cos(angle), cy + (box.height / 2) * Math.sin(angle)] as Point;
    });
  }
  return [[box.x, box.y], [box.x + box.width, box.y], [box.x + box.width, box.y + box.height], [box.x, box.y + box.height]];
}

/** Merge PlantUML's word-by-word text runs back into one editable line. */
function mergeTextRuns(primitives: Primitive[]): Primitive[] {
  const result: Primitive[] = [];
  for (const primitive of primitives) {
    const previous = result.at(-1);
    if (primitive.kind === 'text' && previous?.kind === 'text' && previous.owner?.key === primitive.owner?.key
      && previous.anchor === 'start' && primitive.anchor === 'start'
      && previous.textLength !== undefined && primitive.textLength !== undefined
      && Math.abs(previous.y - primitive.y) < 0.01 && previous.fontSize === primitive.fontSize
      && previous.fontFamily === primitive.fontFamily && previous.bold === primitive.bold && previous.italic === primitive.italic
      && sameColor(previous.paint.fill, primitive.paint.fill)
      && Math.abs(previous.x + previous.textLength - primitive.x) < 0.5) {
      result[result.length - 1] = { ...previous, text: previous.text + primitive.text, textLength: primitive.x + primitive.textLength - previous.x };
      continue;
    }
    result.push(primitive);
  }
  return result.filter(primitive => primitive.kind !== 'text' || primitive.text.trim() !== '');
}

function headCandidate(primitive: Primitive): primitive is Outline {
  if (primitive.kind !== 'outline' || !primitive.closed) return false;
  const box = boundsOf(primitive.points);
  const vertices = distinctVertices(primitive.points).length;
  return vertices >= 3 && vertices <= 6 && Math.max(box.width, box.height) <= HEAD_SIZE;
}

/** Point a short way back along the chain from its `end` (0 = first point, 1 = last point). */
function approach(points: readonly Point[], atEnd: boolean): Point {
  const ordered = atEnd ? [...points].reverse() : points;
  const tip = ordered[0]!;
  for (const point of ordered.slice(1)) if (distance(point, tip) >= 5) return point;
  return ordered[1] ?? tip;
}

/**
 * Classify a closed head shape at a link end as an Excalidraw arrowhead.
 * A triangle (also PlantUML's notched head) and a diamond map directly. A head
 * with a flat front (Graphviz `tee`, `box`, `inv`) or one that fills too little
 * of its triangle (`vee`, `crow`) becomes the nearest arrowhead, `bar` for a
 * thin one and `triangle` otherwise, and is marked approximate.
 */
function attachHead(points: readonly Point[], atEnd: boolean, head: Outline): Head {
  const end = atEnd ? points.at(-1)! : points[0]!;
  const back = approach(points, atEnd);
  const length = distance(end, back) || 1;
  const direction: Point = [(end[0] - back[0]) / length, (end[1] - back[1]) / length];
  const vertices = distinctVertices(head.points);
  const depth = (vertex: Point) => (vertex[0] - end[0]) * direction[0] + (vertex[1] - end[1]) * direction[1];
  const tip = vertices.reduce((best, vertex) => (depth(vertex) > depth(best) ? vertex : best));
  const along = (vertex: Point) => depth(tip) - depth(vertex);
  const lateral = (vertex: Point) => Math.abs((vertex[0] - tip[0]) * direction[1] - (vertex[1] - tip[1]) * direction[0]);
  const offset = (vertex: Point) => (vertex[0] - end[0]) * direction[1] - (vertex[1] - end[1]) * direction[0];
  const others = vertices.filter(vertex => vertex !== tip);
  const fill = head.paint.fill.toLowerCase();
  const hollow = fill === 'transparent' || fill === '#ffffff' || fill === '#fff' || fill === 'white';
  const named = (shape: string) => (hollow && shape !== 'bar' ? `${shape}_outline` : shape);
  const headLength = Math.max(...vertices.map(along));
  const width = Math.max(...vertices.map(offset)) - Math.min(...vertices.map(offset));
  // A flat front: more than one vertex at the foremost depth.
  if (vertices.filter(vertex => along(vertex) <= Math.max(0.5, headLength * 0.08)).length > 1) {
    const front: Point = [end[0] + direction[0] * depth(tip), end[1] + direction[1] * depth(tip)];
    return { primitives: [head], tip: depth(tip) > 0.05 ? front : end, arrowhead: named(headLength < width * 0.4 ? 'bar' : 'triangle'), approximate: true };
  }
  let shape = 'triangle';
  if (others.length === 3) {
    const sorted = [...others].sort((a, b) => lateral(b) - lateral(a));
    const wing = Math.max(along(sorted[0]!), along(sorted[1]!));
    if (along(sorted[2]!) > wing * 1.3) shape = 'diamond';
  }
  // Graphviz `vee` fills about 0.38 of its triangle, PlantUML's notched head about 0.6.
  const approximate = shape === 'triangle' && polygonArea(head.points) < 0.5 * (0.5 * headLength * width);
  return { primitives: [head], tip: depth(tip) > 0.05 ? tip : end, arrowhead: named(shape), ...(approximate ? { approximate } : {}) };
}

/** Join open strokes whose ends coincide. In unnamed drawings a join needs exactly two strokes at the point. */
function buildChains(strokes: Outline[], strictJunctions: boolean): Chain[] {
  const used = new Set<Outline>();
  const ends = (stroke: Outline): Point[] => [stroke.points[0]!, stroke.points.at(-1)!];
  const degree = (point: Point) => strokes.reduce((count, stroke) => count + ends(stroke).filter(end => distance(end, point) <= JOIN).length, 0);
  const extend = (chain: Chain, atEnd: boolean): void => {
    for (;;) {
      const tail = atEnd ? chain.points.at(-1)! : chain.points[0]!;
      if (strictJunctions && degree(tail) !== 2) return;
      const next = strokes.find(stroke => !used.has(stroke) && ends(stroke).some(end => distance(end, tail) <= JOIN)
        && sameColor(stroke.paint.stroke, chain.members[0]!.paint.stroke));
      if (!next) return;
      used.add(next);
      chain.members.push(next);
      const forward = distance(next.points[0]!, tail) <= JOIN ? next.points : [...next.points].reverse();
      if (atEnd) chain.points.push(...forward.slice(1));
      else chain.points.unshift(...[...forward].reverse().slice(0, -1));
    }
  };
  const chains: Chain[] = [];
  // Start at free ends first so a chain is not split in its middle.
  const ordered = [...strokes].sort((a, b) => Number(ends(a).every(end => degree(end) === 2)) - Number(ends(b).every(end => degree(end) === 2)));
  for (const stroke of ordered) {
    if (used.has(stroke)) continue;
    used.add(stroke);
    const chain: Chain = { points: [...stroke.points], members: [stroke] };
    extend(chain, true);
    extend(chain, false);
    chains.push(chain);
  }
  return chains;
}

function findHead(chain: Chain, atEnd: boolean, heads: Outline[], used: Set<Outline>, matchColor: boolean): Head | undefined {
  const end = atEnd ? chain.points.at(-1)! : chain.points[0]!;
  const color = chain.members[0]!.paint.stroke;
  let best: { head: Outline; gap: number } | undefined;
  for (const head of heads) {
    if (used.has(head)) continue;
    if (matchColor && !sameColor(head.paint.stroke, color) && !sameColor(head.paint.fill, color)) continue;
    const gap = pointInPolygon(end, head.points) ? 0 : distanceToOutline(end, head.points);
    if (gap <= 1 && (!best || gap < best.gap)) best = { head, gap };
  }
  if (!best) return undefined;
  used.add(best.head);
  return attachHead(chain.points, atEnd, best.head);
}

function pathLength(points: readonly Point[]): number {
  return points.slice(1).reduce((sum, point, index) => sum + distance(points[index]!, point), 0);
}

function crossing(a: readonly [Point, Point], b: readonly [Point, Point]): boolean {
  const side = (p: Point, q: Point, r: Point) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return side(a[0], a[1], b[0]) * side(a[0], a[1], b[1]) < 0 && side(b[0], b[1], a[0]) * side(b[0], b[1], a[1]) < 0;
}

type MarkerKind = 'cross' | 'head' | 'unknown';

/**
 * Open marker strokes at one end of a link's trace, drawn by PlantUML as
 * separate lines: `->>` (an open chevron whose apex is the trace end) becomes
 * Excalidraw's `arrow` head; `->x` (two crossing strokes) becomes the nearest
 * supported head, `bar`, and is reported. Other strokes there stay lines and
 * are reported too. The tip stays on the trace end, so the trace keeps its points.
 */
function findMarker(chain: Chain, atEnd: boolean, candidates: Chain[], used: Set<Chain>, report: (kind: MarkerKind) => void): Head | undefined {
  const end = atEnd ? chain.points.at(-1)! : chain.points[0]!;
  const near = candidates.filter(candidate => !used.has(candidate) && candidate.points.every(point => distance(point, end) <= HEAD_SIZE));
  if (!near.length) return undefined;
  const segments = near.flatMap(candidate => candidate.points.slice(1).map((point, index) => [candidate.points[index]!, point] as const));
  const primitives = near.flatMap(candidate => candidate.members);
  if (segments.length === 2) {
    const [a, b] = segments as [readonly [Point, Point], readonly [Point, Point]];
    const apex = [a[0], a[1]].find(point => distance(point, b[0]) <= JOIN || distance(point, b[1]) <= JOIN);
    if (apex && distance(apex, end) <= 2) {
      near.forEach(candidate => used.add(candidate));
      return { primitives, tip: end, arrowhead: 'arrow' };
    }
    if (crossing(a, b)) {
      near.forEach(candidate => used.add(candidate));
      report('cross');
      return { primitives, tip: end, arrowhead: 'bar' };
    }
  }
  report('unknown');
  return undefined;
}

/** Arrows point at their end: a head found only at the start reverses the chain. */
function orient(chain: Chain): Chain {
  if (chain.start && !chain.end) {
    chain.points.reverse();
    chain.end = chain.start;
    delete chain.start;
  }
  return chain;
}

/** Put the arrowhead tip into the path: replace a collinear last point, otherwise append it. */
function withTip(points: Point[], tip: Point): Point[] {
  const last = points.at(-1)!, before = points.at(-2);
  if (distance(tip, last) <= 0.05) return points;
  if (before) {
    const cross = (last[0] - before[0]) * (tip[1] - before[1]) - (last[1] - before[1]) * (tip[0] - before[0]);
    const forward = (last[0] - before[0]) * (tip[0] - last[0]) + (last[1] - before[1]) * (tip[1] - last[1]);
    if (Math.abs(cross) <= 0.05 * distance(tip, before) && forward >= 0) return [...points.slice(0, -1), tip];
  }
  return [...points, tip];
}

function slugPart(value: string): string {
  return value.replace(/[^\w.:@>-]+/g, '_');
}

/**
 * Convert one PlantUML SVG page into Excalidraw element skeletons.
 *
 * Objects come from named SVG groups where PlantUML or Graphviz names them and
 * from closed shapes with text inside where it does not. Links become arrows
 * with Excalidraw arrowheads, bound by name to their end objects or by touch
 * to the shape their end meets. Every element carries `customData.plantuml`
 * ({@link TransferAddress}). Refusals throw `DrawSourceError` with
 * `TRANSFER_INVALID_SVG` or `TRANSFER_UNSUPPORTED`; simplifications become
 * warnings named `TRANSFER_SIMPLIFIED_*`.
 */
export function convertPlantumlSvg(svg: string, { page = 1, style: appearance }: { page?: number; style?: "default" | "handwritten" } = {}): TransferPage {
  const set = readPrimitives(parseSvgDocument(svg));
  const diagnostics: SourceDiagnostic[] = [];
  const path = `/pages/${page}`;
  const canvasArea = area(set.canvas);
  let background = set.background;
  const primitives = mergeTextRuns(set.primitives).filter(primitive => {
    const isBackground = primitive.owner === undefined && isClosedShape(primitive) && primitive.paint.stroke === 'transparent'
      && containsBox(primitiveBox(primitive), set.canvas, 1) && area(primitiveBox(primitive)) <= canvasArea * 1.2;
    if (isBackground) background ??= primitive.paint.fill;
    return !isBackground;
  });

  // Arrows: strokes of a named link, or unnamed strokes that end in an arrowhead.
  const consumed = new Set<Primitive>();
  const linkChains = new Map<string, Chain[]>();
  const heads = primitives.filter(headCandidate);
  const usedHeads = new Set<Outline>();
  const markers = new Map<MarkerKind, number>();
  const countMarker = (kind: MarkerKind) => markers.set(kind, (markers.get(kind) ?? 0) + 1);
  const owners = new Map<string, Owner>();
  for (const primitive of primitives) if (primitive.owner) owners.set(primitive.owner.key, primitive.owner);
  for (const owner of owners.values()) {
    if (!owner.ends) continue;
    const strokes = primitives.filter((primitive): primitive is Outline => primitive.kind === 'outline' && !primitive.closed && primitive.owner?.key === owner.key);
    const ownHeads = heads.filter(head => head.owner?.key === owner.key);
    // The link's trace is its longest stroke chain; short strokes at its ends are markers.
    const [trace, ...rest] = buildChains(strokes, false).sort((a, b) => pathLength(b.points) - pathLength(a.points));
    if (!trace) continue;
    const usedMarkers = new Set<Chain>();
    trace.end = findHead(trace, true, ownHeads, usedHeads, false) ?? findMarker(trace, true, rest, usedMarkers, countMarker);
    trace.start = findHead(trace, false, ownHeads, usedHeads, false) ?? findMarker(trace, false, rest, usedMarkers, countMarker);
    for (const head of [trace.end, trace.start]) if (head?.approximate) countMarker('head');
    linkChains.set(owner.key, [orient(trace)]);
  }
  const looseStrokes = primitives.filter((primitive): primitive is Outline => primitive.kind === 'outline' && !primitive.closed && !primitive.owner);
  const looseHeads = heads.filter(head => !head.owner);
  const looseArrows: Chain[] = [];
  for (const chain of buildChains(looseStrokes, true)) {
    chain.end = findHead(chain, true, looseHeads, usedHeads, true);
    chain.start = findHead(chain, false, looseHeads, usedHeads, true);
    if (chain.start || chain.end) looseArrows.push(orient(chain));
    for (const head of [chain.end, chain.start]) if (head?.approximate) countMarker('head');
  }
  const arrowChains = [...[...linkChains.values()].flat(), ...looseArrows];
  for (const chain of arrowChains) {
    for (const member of chain.members) consumed.add(member);
    for (const primitive of [...(chain.start?.primitives ?? []), ...(chain.end?.primitives ?? [])]) consumed.add(primitive);
  }

  // Objects: named groups, then unnamed closed shapes with what lies inside them.
  const objects = new Map<string, ObjectInfo>();
  const objectOf = new Map<Primitive, ObjectInfo>();
  const usedSlugs = new Set<string>();
  const uniqueSlug = (base: string) => {
    let slug = slugPart(base), counter = 2;
    while (usedSlugs.has(slug)) slug = `${slugPart(base)}#${counter++}`;
    usedSlugs.add(slug);
    return slug;
  };
  const nameOfReference = (reference: string): string | undefined => {
    const key = set.references.get(reference) ?? set.references.get(reference.split(':')[0]!);
    return key ? owners.get(key)?.name : undefined;
  };
  for (const primitive of primitives) {
    const owner = primitive.owner;
    // Strokes and heads joined into an arrow stay members of their link for grouping.
    if (!owner || (consumed.has(primitive) && owner.ends === undefined)) continue;
    let info = objects.get(owner.key);
    if (!info) {
      const label = owner.ends
        ? `${owner.kind}:${nameOfReference(owner.ends[0]) ?? owner.ends[0]}->${nameOfReference(owner.ends[1]) ?? owner.ends[1]}`
        : owner.name !== undefined ? `${owner.kind}:${owner.name}` : owner.key;
      info = { key: owner.key, slug: uniqueSlug(label), kind: owner.kind, ...(owner.name ? { name: owner.name } : {}), named: owner.name !== undefined, members: [] };
      objects.set(owner.key, info);
    }
    info.members.push(primitive);
    objectOf.set(primitive, info);
  }
  for (const info of objects.values()) {
    if (owners.get(info.key)?.ends) continue;
    const shapes = info.members.filter(member => isClosedShape(member) && !consumed.has(member));
    // Sequence messages bind to PlantUML's own invisible 8-unit lifeline hit area.
    // Excalidraw 0.18.1 re-projects bound ends by focus and gap; narrower frames
    // (1–4 units) made ends near a lifeline's end flip to its other half.
    info.main = shapes.find(shape => shape.part === 'lifeline')
      ?? shapes.find(shape => shape.kind !== 'outline' || isRhombus(shape.points) || boxOutlineRadius(shape.points) !== undefined);
    if (!info.main) {
      // No member is an editor shape (a database cylinder): a transparent frame takes the bindings.
      const solid = info.members.filter(member => member.kind !== 'text');
      if (solid.length) info.proxy = unionBox(solid.map(primitiveBox));
      info.main = shapes[0];
    }
  }
  const looseShapes = primitives.filter(primitive => !primitive.owner && isClosedShape(primitive) && !consumed.has(primitive));
  const container = (inner: Box, candidates: Primitive[], self?: Primitive) => {
    let best: Primitive | undefined;
    for (const candidate of candidates) {
      if (candidate === self) continue;
      const box = primitiveBox(candidate);
      if (!containsBox(box, inner, 1) || (self && area(box) <= area(primitiveBox(self)))) continue;
      if (!best || area(box) < area(primitiveBox(best))) best = candidate;
    }
    return best;
  };
  const looseObjects = new Map<Primitive, ObjectInfo>();
  let shapeCounter = 0;
  for (const shape of looseShapes) {
    const info: ObjectInfo = { key: `shape:${shapeCounter}`, slug: uniqueSlug(`shape:${shapeCounter++}`), kind: 'shape', named: false, members: [shape], main: shape };
    looseObjects.set(shape, info);
    objectOf.set(shape, info);
  }
  const withText = new Set<Primitive>();
  for (const primitive of primitives) {
    if (primitive.owner || (primitive.kind !== 'text' && primitive.kind !== 'image')) continue;
    const host = container(primitiveBox(primitive), looseShapes);
    if (!host) continue;
    const info = objectOf.get(host)!;
    info.members.push(primitive);
    objectOf.set(primitive, info);
    if (primitive.kind === 'text') withText.add(host);
  }
  // A shape without text of its own inside another shape is part of it (the dot of an end marker).
  for (const shape of looseShapes) {
    if (withText.has(shape)) continue;
    const host = container(primitiveBox(shape), looseShapes, shape);
    if (!host) continue;
    const from = objectOf.get(shape)!, into = objectOf.get(host)!;
    if (from === into) continue;
    for (const member of from.members) {
      into.members.push(member);
      objectOf.set(member, into);
    }
    looseObjects.delete(shape);
  }
  for (const info of new Set(looseObjects.values())) {
    objects.set(info.key, info);
    const main = info.main!;
    if (main.kind === 'outline' && !isRhombus(main.points) && boxOutlineRadius(main.points) === undefined) info.proxy = primitiveBox(main);
  }

  // Emit elements in document order.
  const elements: TransferElement[] = [];
  const files: Record<string, TransferFile> = {};
  const textAnchors: TransferPage['textAnchors'] = {};
  const idOf = new Map<Primitive, string>();
  const usedIds = new Set<string>();
  const elementId = (slug: string, part: string) => {
    let id = `${slug}/${part}`, counter = 2;
    while (usedIds.has(id)) id = `${slug}/${part}-${counter++}`;
    usedIds.add(id);
    return id;
  };
  // Link ends are filled in after binding, from the objects each arrow end is bound to.
  const linkAddresses = new Map<ObjectInfo, TransferAddress[]>();
  const addressOf = (info: ObjectInfo | undefined, part: string, fallbackKind: string): TransferAddress => {
    if (!info) return { kind: fallbackKind, part };
    const address: TransferAddress = { kind: info.kind, part, ...(info.name ? { name: info.name } : {}) };
    if (owners.get(info.key)?.ends) linkAddresses.set(info, [...(linkAddresses.get(info) ?? []), address]);
    return address;
  };
  const style = (primitive: Primitive) => ({
    strokeColor: primitive.paint.stroke,
    backgroundColor: primitive.paint.fill,
    fillStyle: 'solid',
    strokeWidth: primitive.paint.strokeWidth,
    strokeStyle: primitive.paint.strokeStyle,
    roughness: 0,
    opacity: primitive.paint.opacity,
    angle: 0,
    locked: false,
  });
  const groupFor = (info: ObjectInfo | undefined) => (info && info.members.length + (info.proxy ? 1 : 0) > 1 ? [`group:${info.slug}`] : []);
  const proxies = new Map<ObjectInfo, string>();
  const chainOf = new Map<Primitive, Chain>();
  for (const chain of arrowChains) chainOf.set(chain.members[0]!, chain);
  const pendingArrows: Array<{ element: TransferElement; info?: ObjectInfo }> = [];
  let simplifiedCorners = false;
  const rectangleRoundness = (id: string, box: Box, requested: number, svgRadii?: Point) => {
    if (requested <= 0) return null;
    const roundness = { type: 3, value: requested };
    const drawn = cornerRadius(roundness, box.width, box.height);
    // An SVG rect clamps its two radii independently at half the corresponding side.
    const svgX = Math.min(svgRadii?.[0] ?? requested, box.width / 2);
    const svgY = Math.min(svgRadii?.[1] ?? requested, box.height / 2);
    if (box.width > 0 && box.height > 0 && (svgX !== drawn || svgY !== drawn)) {
      const radii = svgX === svgY ? `radius ${svgX}` : `radii ${svgX} × ${svgY}`;
      const source = svgRadii ? 'SVG rectangle' : 'Estimated SVG outline';
      diagnostics.push({ code: 'TRANSFER_SIMPLIFIED_CORNER_RADIUS', path: `${path}/${id}`, severity: 'warning',
        message: `${source} corner ${radii} becomes radius ${drawn} on this Excalidraw rectangle.` });
      simplifiedCorners = true;
    }
    return roundness;
  };

  elements.push({
    id: 'canvas', type: 'rectangle', x: set.canvas.x, y: set.canvas.y, width: set.canvas.width, height: set.canvas.height,
    strokeColor: 'transparent', backgroundColor: background ?? '#ffffff', fillStyle: 'solid', strokeWidth: 1, strokeStyle: 'solid',
    roughness: 0, opacity: 100, angle: 0, locked: true, roundness: null, groupIds: [], customData: { plantuml: { kind: 'canvas', part: 'canvas' } },
  });
  for (const primitive of primitives) {
    if (consumed.has(primitive) && !chainOf.has(primitive)) continue;
    const info = objectOf.get(primitive);
    const slug = info?.slug ?? `${fallbackKindOf(primitive)}:${primitive.order}`;
    const groupIds = groupFor(info);
    const chain = chainOf.get(primitive);
    if (chain) {
      let points = [...chain.points];
      if (chain.end) points = withTip(points, chain.end.tip);
      if (chain.start) points = withTip(points.reverse(), chain.start.tip).reverse();
      const element: TransferElement = {
        id: elementId(info?.slug ?? `arrow:${primitive.order}`, 'arrow'), type: 'arrow', ...style(primitive),
        backgroundColor: 'transparent', ...linear(points),
        roundness: null, elbowed: false, startArrowhead: chain.start?.arrowhead ?? null, endArrowhead: chain.end?.arrowhead ?? null,
        groupIds: info ? groupIds : [], customData: { plantuml: addressOf(info, 'arrow', 'arrow') },
      };
      elements.push(element);
      idOf.set(primitive, element.id);
      pendingArrows.push({ element, ...(info ? { info } : {}) });
      continue;
    }
    const fallbackKind = fallbackKindOf(primitive);
    const part = !info ? fallbackKind : primitive.part ?? (primitive.kind === 'text' ? (owners.get(info.key)?.ends ? 'label' : 'text')
      : primitive === info.main ? 'shape' : primitive.kind === 'image' ? 'image' : 'decoration');
    const common = { ...style(primitive), groupIds, customData: { plantuml: addressOf(info, part, fallbackKind) } };
    const id = elementId(slug, part);
    if (primitive.kind === 'rect' || primitive.kind === 'ellipse') {
      const box = primitive.box;
      elements.push({ id, type: primitive.kind === 'rect' ? 'rectangle' : 'ellipse', ...common, x: box.x, y: box.y, width: box.width, height: box.height,
        roundness: primitive.kind === 'rect' ? rectangleRoundness(id, box, primitive.radius, primitive.svgRadii) : null });
    } else if (primitive.kind === 'outline') {
      const radius = primitive.closed ? boxOutlineRadius(primitive.points) : undefined;
      const box = boundsOf(primitive.points);
      if (primitive.closed && isRhombus(primitive.points)) {
        elements.push({ id, type: 'diamond', ...common, x: box.x, y: box.y, width: box.width, height: box.height, roundness: null });
      } else if (radius !== undefined) {
        elements.push({ id, type: 'rectangle', ...common, x: box.x, y: box.y, width: box.width, height: box.height,
          roundness: radius > 0.5 ? rectangleRoundness(id, box, radius) : null });
      } else {
        elements.push({ id, type: 'line', ...common, backgroundColor: primitive.closed ? primitive.paint.fill : 'transparent',
          ...linear(primitive.points), roundness: null });
      }
    } else if (primitive.kind === 'text') {
      const mono = /mono|courier|consol|menlo|cascadia/i.test(primitive.fontFamily);
      const width = primitive.textLength;
      const center = primitive.anchor === 'middle' ? primitive.x : primitive.anchor === 'end' ? undefined : width !== undefined ? primitive.x + width / 2 : undefined;
      const left = primitive.anchor === 'start' ? primitive.x : primitive.x - (width ?? 0) / (primitive.anchor === 'middle' ? 2 : 1);
      elements.push({ id, type: 'text', ...common, strokeColor: primitive.paint.fill, backgroundColor: 'transparent', strokeWidth: 1,
        x: left, y: primitive.y - (mono ? BASELINE.cascadia : BASELINE.helvetica) * primitive.fontSize,
        text: primitive.text, fontSize: primitive.fontSize, fontFamily: mono ? FONT_CASCADIA : FONT_HELVETICA,
        textAlign: 'left', verticalAlign: 'top' });
      if (center !== undefined) textAnchors[id] = { x: center, anchor: 'middle' };
      else if (primitive.anchor === 'end') textAnchors[id] = { x: primitive.x, anchor: 'end' };
    } else {
      const fileId = `file:${id}`;
      files[fileId] = { id: fileId, dataURL: primitive.href, mimeType: primitive.mimeType, created: 1 };
      elements.push({ id, type: 'image', ...common, x: primitive.box.x, y: primitive.box.y, width: primitive.box.width, height: primitive.box.height,
        fileId, status: 'saved', scale: [1, 1], roundness: null });
    }
    idOf.set(primitive, id);
    if (info?.proxy && !proxies.has(info)) {
      const frame = info.proxy;
      const proxyId = elementId(info.slug, 'bindingFrame');
      elements.push({ id: proxyId, type: 'rectangle', x: frame.x, y: frame.y, width: frame.width, height: frame.height,
        strokeColor: 'transparent', backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: 1, strokeStyle: 'solid',
        roughness: 0, opacity: 100, angle: 0, locked: false, roundness: null, groupIds,
        customData: { plantuml: addressOf(info, 'bindingFrame', 'shape') } });
      proxies.set(info, proxyId);
    }
  }

  // Bindings: by name for named links, by touch for unnamed arrows.
  const bindableOf = (info: ObjectInfo | undefined): { id: string; box: Box; outline: Point[]; info: ObjectInfo } | undefined => {
    if (!info) return undefined;
    const proxy = proxies.get(info);
    if (proxy) {
      const frame = info.proxy!;
      const outline: Point[] = info.main ? outlineOf(info.main)
        : [[frame.x, frame.y], [frame.x + frame.width, frame.y], [frame.x + frame.width, frame.y + frame.height], [frame.x, frame.y + frame.height]];
      return { id: proxy, box: frame, outline, info };
    }
    if (!info.main) return undefined;
    const id = idOf.get(info.main);
    return id ? { id, box: primitiveBox(info.main), outline: outlineOf(info.main), info } : undefined;
  };
  const boxGap = (point: Point, box: Box) => Math.hypot(Math.max(box.x - point[0], 0, point[0] - box.x - box.width), Math.max(box.y - point[1], 0, point[1] - box.y - box.height));
  const targets = [...objects.values()].filter(info => !owners.get(info.key)?.ends).map(info => ({ info, bindable: bindableOf(info) }))
    .filter((entry): entry is { info: ObjectInfo; bindable: NonNullable<ReturnType<typeof bindableOf>> } => Boolean(entry.bindable));
  for (const { element, info } of pendingArrows) {
    const points = (element.points as Point[]).map(([px, py]) => [px + (element.x as number), py + (element.y as number)] as Point);
    const first = points[0]!, last = points.at(-1)!;
    const owner = info ? owners.get(info.key) : undefined;
    let start: string | undefined, end: string | undefined;
    if (owner?.ends) {
      const resolve = (reference: string) => {
        const key = set.references.get(reference) ?? set.references.get(reference.split(':')[0]!);
        return key ? bindableOf(objects.get(key)) : undefined;
      };
      const a = resolve(owner.ends[0]), b = resolve(owner.ends[1]);
      const straight = (a ? boxGap(first, a.box) : 0) + (b ? boxGap(last, b.box) : 0);
      const crossed = (b ? boxGap(first, b.box) : 0) + (a ? boxGap(last, a.box) : 0);
      const [from, to] = straight <= crossed ? [a, b] : [b, a];
      start = from?.id;
      end = to?.id;
      // The arrow points at its head, so its bound ends give the direction even for PlantUML's reverse links.
      for (const linkAddress of linkAddresses.get(info!) ?? []) {
        if (from?.info.name) linkAddress.from = from.info.name;
        if (to?.info.name) linkAddress.to = to.info.name;
      }
      owner.ends.forEach((reference, index) => {
        if (!(index === 0 ? a : b)) diagnostics.push({ code: 'TRANSFER_UNBOUND_END', path: `${path}/${info!.slug}`, severity: 'warning',
          message: `Link end ${reference} names no transferred object; that arrow end stays free.` });
      });
    } else {
      const touching = (point: Point) => {
        let best: { id: string; size: number } | undefined;
        for (const { bindable } of targets) {
          if (distanceToOutline(point, bindable.outline) > TOUCH) continue;
          const size = area(bindable.box);
          if (!best || size < best.size) best = { id: bindable.id, size };
        }
        return best?.id;
      };
      start = touching(first);
      end = touching(last);
    }
    if (start) element.start = { id: start };
    if (end) element.end = { id: end };
  }

  for (const [kind, count] of markers) {
    diagnostics.push({ code: 'TRANSFER_SIMPLIFIED_MARKER', path, severity: 'warning',
      message: (kind === 'cross'
        ? 'A cross link end (->x, --x) became a bar arrowhead: Excalidraw has no cross arrowhead'
        : kind === 'head'
          ? 'A link end head with no matching Excalidraw arrowhead (such as Graphviz vee, tee, box, inv or crow) became the nearest one, bar or triangle'
          : 'Link end strokes that match no Excalidraw arrowhead stay separate lines and do not follow the arrow')
        + (count > 1 ? ` (${count} places)` : '') });
  }
  for (const [kind, entry] of set.simplifications) {
    diagnostics.push({ code: SIMPLIFICATION_CODES[kind], path, severity: 'warning',
      message: `${entry.detail}${entry.count > 1 ? ` (${entry.count} places)` : ''}` });
  }
  const arrows = elements.filter(element => element.type === 'arrow');
  const objectList = [...objects.values()].filter(info => !owners.get(info.key)?.ends && (info.main || info.proxy));
  const stats: TransferStats = {
    objects: objectList.length,
    namedObjects: objectList.filter(info => info.named).length,
    geometricObjects: objectList.filter(info => !info.named && info.kind === 'shape').length,
    arrows: arrows.length,
    boundArrows: arrows.filter(arrow => arrow.start && arrow.end).length,
    halfBoundArrows: arrows.filter(arrow => Boolean(arrow.start) !== Boolean(arrow.end)).length,
    texts: elements.filter(element => element.type === 'text').length,
    simplifications: set.simplifications.size + markers.size + Number(simplifiedCorners),
  };
  return {
    diagramType: set.diagramType,
    canvas: set.canvas,
    elements: appearance === 'handwritten' ? elements.map(element => handwrittenElement(element)) : elements,
    files,
    appState: { viewBackgroundColor: background ?? '#ffffff' },
    textAnchors,
    diagnostics,
    stats,
  };
}
