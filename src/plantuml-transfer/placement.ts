import type { SourceDiagnostic } from '../source/types.js';
import { DrawSourceError } from '../source/errors.js';
import { boundsOf, containsBox, unionBox, type Box, type Point } from './geometry.js';
import { DRAW_PREFIX, refusal, type PageRecords, type PlaceRecord } from './records.js';
import { along, boxCrosses, placeLabel, routeLink, cornerRadius, type Shape } from './reroute.js';
import type { TransferElement, TransferPage } from './scene.js';

/**
 * Grid placement of a transferred page, from its `'draw:` records
 * (`./records.ts`).
 *
 * A page's grid comes from PlantUML's layout of its named elements: the step
 * on each axis is the median distance between neighbouring rows (columns) of
 * element centers, the origin is the center of the top-left element. `place`
 * moves one named element's center onto a cell, in steps of 0.5, and reroutes
 * its links; every other element keeps PlantUML's position.
 */

/** Space kept around a moved element when the canvas has to grow to hold it. */
const CANVAS_MARGIN = 10;

type Cell = [number, number];
export interface GridElement {
  name: string;
  kind: string;
  /** Center of the element's shape in scene coordinates, unrounded. */
  center: { x: number; y: number };
  /** Center in grid cells, rounded to 0.001; null when the page has no grid. */
  cell: Cell | null;
  /** The nearest cell a `place` record can name (multiples of 0.5). */
  nearest: Cell | null;
  /** Present for a placed element: PlantUML's cell and the cell it was moved to. */
  placed?: { from: Cell; to: Cell };
}
/** The `<page>.grid.json` written beside each page's scene. */
export interface GridReport {
  page: number;
  scene: string;
  /** Null on an axis with no step: no element pairs and no `grid step` record. */
  step: { x: number | null; y: number | null; source: { x: StepSource; y: StepSource } };
  origin: { x: number; y: number; element: string } | null;
  elements: GridElement[];
  /** Named elements with no shape to place, such as sequence participants. */
  notOnGrid: Array<{ name: string; kind: string }>;
}
type StepSource = 'layout' | 'other-axis' | 'source' | 'none';

export interface NamedObject {
  name: string;
  kind: string;
  elements: TransferElement[];
  /** The element links bind to: a transparent binding frame, else the main shape. */
  target?: TransferElement;
  container: boolean;
}

const boxOf = (element: TransferElement): Box => ({
  x: element.x as number, y: element.y as number, width: element.width as number, height: element.height as number,
});
const centerOf = (box: Box): Point => [box.x + box.width / 2, box.y + box.height / 2];
const round = (value: number, places: number) => Math.round(value * 10 ** places) / 10 ** places + 0;

/** Named, non-link objects of a transferred page, in scene order. */
export function namedObjects(elements: readonly TransferElement[]): NamedObject[] {
  const objects = new Map<string, NamedObject>();
  const links = new Set<string>();
  for (const element of elements) {
    const address = (element.customData as { plantuml?: { kind: string; name?: string; part: string; from?: string; to?: string } } | undefined)?.plantuml;
    if (!address?.name) continue;
    const key = `${address.kind}\u0000${address.name}`;
    if (element.type === 'arrow' || address.from || address.to) links.add(key);
    const object = objects.get(key) ?? { name: address.name, kind: address.kind, elements: [], container: false };
    object.elements.push(element);
    if (address.part === 'bindingFrame' || (address.part === 'shape' && !object.target)) object.target = element;
    objects.set(key, object);
  }
  const list = [...objects].filter(([key]) => !links.has(key)).map(([, object]) => object);
  for (const object of list) {
    if (!object.target) continue;
    const box = boxOf(object.target);
    object.container = list.some(other => other !== object && other.target && containsBox(box, boxOf(other.target), 1));
  }
  return list;
}

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b), middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
};

/**
 * Rows (or columns) of centers on one axis: sorted centers closer than half
 * the median element extent form one row. Returns each row's median center.
 */
function axisRows(centers: readonly number[], extents: readonly number[]): number[] {
  const tolerance = 0.5 * median(extents);
  const rows: number[][] = [];
  for (const value of [...centers].sort((a, b) => a - b)) {
    const last = rows.at(-1);
    if (last && value - last.at(-1)! <= tolerance) last.push(value);
    else rows.push([value]);
  }
  return rows.map(median);
}

interface Grid { step: { x: number | null; y: number | null }; source: { x: StepSource; y: StepSource }; origin: GridReport['origin'] }

/**
 * The page's grid from PlantUML's layout of its leaf elements (containers
 * such as boundaries and clusters left out). The step on an axis is the
 * median gap between neighbouring rows of centers, so one irregular gap does
 * not change it; an axis with a single row takes the other axis's step.
 */
function layoutGrid(objects: readonly NamedObject[], step?: PageRecords['step']): Grid {
  const leaves = objects.filter(object => object.target && !object.container).map(object => {
    const box = boxOf(object.target!);
    return { object, box, center: centerOf(box) };
  });
  if (!leaves.length) return { step: { x: step?.x ?? null, y: step?.y ?? null }, source: { x: step ? 'source' : 'none', y: step ? 'source' : 'none' }, origin: null };
  const measured = (axis: 0 | 1) => {
    const rows = axisRows(leaves.map(leaf => leaf.center[axis]), leaves.map(leaf => (axis ? leaf.box.height : leaf.box.width)));
    return rows.length > 1 ? round(median(rows.slice(1).map((value, index) => value - rows[index]!)), 2) : null;
  };
  let x: number | null, y: number | null, source: Grid['source'];
  if (step) {
    [x, y, source] = [step.x, step.y, { x: 'source', y: 'source' }];
  } else {
    const [mx, my] = [measured(0), measured(1)];
    x = mx ?? my;
    y = my ?? mx;
    source = { x: mx !== null ? 'layout' : my !== null ? 'other-axis' : 'none', y: my !== null ? 'layout' : mx !== null ? 'other-axis' : 'none' };
  }
  // The top row is the first row of centers; its leftmost element is the origin.
  const topRow = axisRows(leaves.map(leaf => leaf.center[1]), leaves.map(leaf => leaf.box.height))[0]!;
  const tolerance = 0.5 * median(leaves.map(leaf => leaf.box.height));
  const first = leaves.filter(leaf => Math.abs(leaf.center[1] - topRow) <= tolerance)
    .reduce((best, leaf) => (leaf.center[0] < best.center[0] ? leaf : best));
  return { step: { x, y }, source, origin: { x: first.center[0], y: first.center[1], element: first.object.name } };
}

const absolutePoints = (arrow: TransferElement): Point[] =>
  (arrow.points as Point[]).map(([px, py]) => [px + (arrow.x as number), py + (arrow.y as number)] as Point);

function setPoints(arrow: TransferElement, points: readonly Point[]): void {
  const [ox, oy] = points[0]!;
  const xs = points.map(point => point[0]), ys = points.map(point => point[1]);
  Object.assign(arrow, {
    x: ox, y: oy, width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys),
    points: points.map(([px, py]) => [px - ox, py - oy]),
  });
}

function shift(page: TransferPage, element: TransferElement, dx: number, dy: number): void {
  element.x = (element.x as number) + dx;
  element.y = (element.y as number) + dy;
  const anchor = page.textAnchors[element.id];
  if (anchor) anchor.x += dx;
}

/** A name in a record matches an element's full address or, when unique, its last dotted segment (`api` for `system.api`). */
export function resolve(objects: readonly NamedObject[], name: string): NamedObject[] {
  const exact = objects.filter(object => object.name === name);
  return exact.length ? exact : objects.filter(object => object.name.split('.').at(-1) === name);
}

type Address = { kind: string; name?: string; part: string; from?: string; to?: string };
const addressOf = (element: TransferElement) => (element.customData as { plantuml?: Address } | undefined)?.plantuml;

/**
 * Every object a link or label can run into, named or not (a legend, a
 * note, a frame): its binding frame or main shape, keyed by that element's id.
 * `containers` are the ids of shapes that held another shape in PlantUML's layout.
 */
function shapesOf(elements: readonly TransferElement[], containers?: ReadonlySet<string>): Map<string, Shape> {
  const groups = new Map<string, { target?: TransferElement; link: boolean }>();
  for (const element of elements) {
    const address = addressOf(element);
    if (!address || element.id === 'canvas') continue;
    const key = address.name ? `${address.kind}\u0000${address.name}` : (element.groupIds as string[])[0] ?? element.id;
    const group = groups.get(key) ?? { link: false };
    if (element.type === 'arrow' || address.from || address.to) group.link = true;
    if (['rectangle', 'ellipse', 'diamond'].includes(element.type)
      && (address.part === 'bindingFrame' || (address.part === 'shape' && !group.target))) group.target = element;
    groups.set(key, group);
  }
  const shapes = new Map<string, Shape>();
  for (const { target, link } of groups.values()) {
    if (!target || link) continue;
    const address = addressOf(target)!, box = boxOf(target);
    const roundness = target.roundness as { type: number; value?: number } | null | undefined;
    shapes.set(target.id, {
      id: target.id, label: address.name ?? `${address.kind} ${target.id}`, type: target.type, box,
      radius: target.type === 'rectangle' ? cornerRadius(roundness, box.width, box.height) : 0, container: false,
    });
  }
  for (const shape of shapes.values()) {
    shape.container = containers ? containers.has(shape.id)
      : [...shapes.values()].some(other => other !== shape && containsBox(shape.box, other.box, 1));
  }
  return shapes;
}

/** Text lines of a link's label as one block; widths come from the SVG anchors where known. */
function labelBlock(page: TransferPage, texts: readonly TransferElement[]): Box | undefined {
  const boxes = texts.map(text => {
    const anchor = page.textAnchors[text.id], fontSize = text.fontSize as number, x = text.x as number;
    const lines = String(text.text).split('\n');
    const width = anchor?.anchor === 'middle' ? 2 * (anchor.x - x) : anchor?.anchor === 'end' ? anchor.x - x
      : Math.max(...lines.map(line => line.length)) * fontSize * 0.6;
    return { x, y: text.y as number, width, height: lines.length * fontSize * (text.fontFamily === 3 ? 1.2 : 1.15) };
  });
  return boxes.length ? unionBox(boxes) : undefined;
}

const grow = (box: Box, margin: number): Box => ({ x: box.x - margin, y: box.y - margin, width: box.width + 2 * margin, height: box.height + 2 * margin });
const names = (shapes: readonly Shape[]) => shapes.map(shape => shape.label).join(', ');

/**
 * Apply one page's `place` records and report its grid. Without records the
 * page is returned as it is, so its scene and PNG do not change. Refuses with
 * `DRAW_NAME_UNKNOWN`, `DRAW_NAME_AMBIGUOUS`, `DRAW_PLACE_UNSUPPORTED` (no
 * shape to move, such as a sequence participant, or a container whose
 * contents would stay behind), `DRAW_COMMAND_INVALID` (one element placed
 * twice) or `DRAW_GRID_UNDEFINED`.
 *
 * Links of a placed element are rerouted by {@link routeLink} and keep their
 * bindings; their labels go beside the new route ({@link placeLabel}). Warns
 * with `DRAW_PLACE_OVERLAP` when a placed element overlaps another shape
 * (named or not; a container that held it may still hold it), and with
 * `DRAW_LINK_CROSSING` when a rerouted link or its label crosses a shape.
 */
export function placeOnGrid(page: TransferPage, records: PageRecords | undefined, { pageNumber = 1, scene = '' }: { pageNumber?: number; scene?: string } = {}):
  { page: TransferPage; grid: GridReport; diagnostics: SourceDiagnostic[] } {
  const before = namedObjects(page.elements);
  const grid = layoutGrid(before, records?.step);
  const cellOf = (point: Point): Cell | null => (grid.origin && grid.step.x && grid.step.y
    ? [round((point[0] - grid.origin.x) / grid.step.x, 3), round((point[1] - grid.origin.y) / grid.step.y, 3)] : null);
  const placements = records?.place ?? [];
  const diagnostics: SourceDiagnostic[] = [];
  const warn = (code: string, message: string) => diagnostics.push({ code, path: `/pages/${pageNumber}`, severity: 'warning', message });
  let result = page;
  const moved = new Map<string, { from: Cell; to: Cell; delta: Point }>();
  if (placements.length) {
    result = structuredClone(page);
    const objects = namedObjects(result.elements);
    const problems: SourceDiagnostic[] = [];
    const chosen: Array<{ object: NamedObject; record: PlaceRecord }> = [];
    for (const record of placements) {
      const found = resolve(objects, record.name);
      if (!found.length) {
        problems.push(refusal('DRAW_NAME_UNKNOWN', `Page ${pageNumber} has no named element ${record.name}. Named elements: ${objects.map(object => object.name).join(', ') || 'none'}.`, record.origin));
      } else if (found.length > 1) {
        problems.push(refusal('DRAW_NAME_AMBIGUOUS', `${record.name} names ${found.length} elements on page ${pageNumber} (${found.map(object => `${object.kind} ${object.name}`).join(', ')}); write the full name.`, record.origin));
      } else if (!found[0]!.target) {
        problems.push(refusal('DRAW_PLACE_UNSUPPORTED', `${found[0]!.kind} ${found[0]!.name} has no shape to place; a sequence participant keeps PlantUML's position, which its lifeline and messages follow.`, record.origin));
      } else if (found[0]!.container) {
        problems.push(refusal('DRAW_PLACE_UNSUPPORTED', `${found[0]!.kind} ${found[0]!.name} contains other elements, which would stay behind; place the elements inside it instead.`, record.origin));
      } else if (chosen.some(entry => entry.object === found[0])) {
        problems.push(refusal('DRAW_COMMAND_INVALID', `${found[0]!.name} is placed more than once on page ${pageNumber}.`, record.origin));
      } else chosen.push({ object: found[0]!, record });
    }
    if (!problems.length && !(grid.origin && grid.step.x && grid.step.y)) {
      problems.push(refusal('DRAW_GRID_UNDEFINED', `Page ${pageNumber} has too few named elements to measure a grid step; add '${DRAW_PREFIX} grid step (<x>, <y>)'.`, placements[0]!.origin));
    }
    if (problems.length) throw new DrawSourceError(problems);

    const containers = new Set([...shapesOf(page.elements).values()].filter(shape => shape.container).map(shape => shape.id));
    for (const { object, record } of chosen) {
      const center = centerOf(boxOf(object.target!));
      const [dx, dy] = [grid.origin!.x + record.cell[0] * grid.step.x! - center[0], grid.origin!.y + record.cell[1] * grid.step.y! - center[1]];
      for (const element of object.elements) shift(result, element, dx, dy);
      moved.set(object.target!.id, { from: cellOf(center)!, to: record.cell, delta: [dx, dy] });
    }
    const shapes = shapesOf(result.elements, containers);
    const obstacles = [...shapes.values()];
    const movedShapes = obstacles.filter(shape => moved.has(shape.id));
    const extents: Box[] = movedShapes.map(shape => shape.box);
    for (const shape of movedShapes) {
      const hits = obstacles.filter(other => other !== shape && boxCrosses(shape.box, other));
      if (hits.length) warn('DRAW_PLACE_OVERLAP', `${shape.label} placed on page ${pageNumber} overlaps ${names(hits)}.`);
    }
    const arrows = result.elements.filter(element => element.type === 'arrow');
    const rerouted: Array<{ arrow: TransferElement; old: Point[]; link: string }> = [];
    for (const arrow of arrows) {
      const startId = (arrow.start as { id: string } | undefined)?.id, endId = (arrow.end as { id: string } | undefined)?.id;
      if (!(startId && moved.has(startId)) && !(endId && moved.has(endId))) continue;
      const old = absolutePoints(arrow);
      const start = startId ? shapes.get(startId) : undefined, end = endId ? shapes.get(endId) : undefined;
      const address = addressOf(arrow);
      const link = address?.from && address.to ? `${address.from}->${address.to}` : arrow.id;
      let points: Point[];
      if (start && start === end) {
        const [dx, dy] = moved.get(start.id)!.delta;
        points = old.map(([px, py]) => [px + dx, py + dy] as Point);
      } else {
        const route = routeLink(start ?? old[0]!, end ?? old.at(-1)!, movedShapes, obstacles);
        points = route.points;
        if (route.throughMoved.length) warn('DRAW_LINK_CROSSING', `Link ${link} passes through ${names(route.throughMoved)}: its ends overlap.`);
        if (route.crossed.length) warn('DRAW_LINK_CROSSING', `Link ${link} crosses ${names(route.crossed)}.`);
      }
      setPoints(arrow, points);
      extents.push(boundsOf(points));
      rerouted.push({ arrow, old, link });
    }
    // Labels once every route is final, so a label also keeps clear of the other links.
    const paths = arrows.map(absolutePoints);
    for (const { arrow, old, link } of rerouted) {
      const group = (arrow.groupIds as string[])[0];
      if (!group) continue;
      const points = absolutePoints(arrow);
      const parts = result.elements.filter(part => part !== arrow && (part.groupIds as string[]).includes(group));
      const block = labelBlock(result, parts.filter(part => part.type === 'text'));
      let delta: Point;
      if (block) {
        // The label keeps the side of the link it was on, now beside the new route.
        const was = along(old, 0.5), oldCenter = centerOf(block);
        const offset = (oldCenter[0] - was.point[0]) * -was.direction[1] + (oldCenter[1] - was.point[1]) * was.direction[0];
        const placed = placeLabel(points, block, offset < 0 ? -1 : 1, obstacles, paths);
        delta = [placed.center[0] - oldCenter[0], placed.center[1] - oldCenter[1]];
        extents.push({ ...block, x: block.x + delta[0], y: block.y + delta[1] });
        if (placed.crossed.length) warn('DRAW_LINK_CROSSING', `The label of link ${link} crosses ${names(placed.crossed)}.`);
      } else {
        const [a, b] = [along(old, 0.5).point, along(points, 0.5).point];
        delta = [b[0] - a[0], b[1] - a[1]];
      }
      for (const part of parts) shift(result, part, delta[0], delta[1]);
    }
    const canvas = result.elements.find(element => element.id === 'canvas');
    const canvasBox = canvas ? boxOf(canvas) : result.canvas;
    const needed = unionBox([canvasBox, ...extents.map(box => grow(box, CANVAS_MARGIN))]);
    if (!containsBox(canvasBox, needed, 0)) {
      result.canvas = needed;
      if (canvas) Object.assign(canvas, needed);
    }
  }

  const elements: GridElement[] = [];
  const notOnGrid: GridReport['notOnGrid'] = [];
  for (const object of namedObjects(result.elements)) {
    if (!object.target) {
      notOnGrid.push({ name: object.name, kind: object.kind });
      continue;
    }
    const center = centerOf(boxOf(object.target));
    const cell = cellOf(center);
    const placed = moved.get(object.target.id);
    elements.push({ name: object.name, kind: object.kind, center: { x: center[0], y: center[1] }, cell,
      nearest: cell && cell.map(value => Math.round(value * 2) / 2 + 0) as Cell, ...(placed ? { placed: { from: placed.from, to: placed.to } } : {}) });
  }
  return {
    page: result,
    grid: { page: pageNumber, scene, step: { ...grid.step, source: grid.source }, origin: grid.origin, elements, notOnGrid },
    diagnostics,
  };
}
