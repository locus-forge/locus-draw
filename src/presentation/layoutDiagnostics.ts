import { createWorkBudget, LayoutResourceError, assertDerivedBox, assertDerivedPoints, type WorkBudget } from '../limits.js';
import { absoluteRoutePoints, elementBounds, measureRoute, routeSegments, RouteGeometryError, type MeasuredRoute, type RouteBox, type RoutePoint } from './routeGeometry.js';
import { EDITORIAL_V5_PROFILE, isDiagramPresentationProfile } from './profiles.js';
import { renderedTextWidth } from './cards/text.js';
import type { Box } from '../graph-layout/types.js';
import type { SceneElementView } from '../scene/types.js';

type ArrowPoints = Parameters<typeof absoluteRoutePoints>[0];
type ArrowCandidate = Partial<ArrowPoints & Pick<SceneElementView, 'type' | 'isDeleted' | 'angle' | 'roundness' | 'elbowed'>>;
type TextGeometry = Pick<SceneElementView, 'type' | 'width' | 'height' | 'angle'>;
type MeasurableText = TextGeometry & Pick<SceneElementView, 'x' | 'y' | 'text' | 'fontSize' | 'fontFamily' | 'textAlign'>;
type PositionedBox = Box & Pick<SceneElementView, 'angle'>;
type DiagnosticScene = readonly SceneElementView[] | { readonly elements: readonly SceneElementView[] };
type LayoutDiagnosticOptions = Readonly<{
  ancestorPairs?: ReadonlySet<string>;
  edgeEndpoints?: ReadonlyMap<string, readonly string[]>;
  operationBudget?: WorkBudget;
}>;
type ElementBounds = SceneElementView & { box: RouteBox };
type RouteSegment = ReturnType<typeof routeSegments>[number];
type InspectedRoute = ElementBounds & { route: MeasuredRoute; segments: RouteSegment[] };

const finite = (value: unknown): value is number => Number.isFinite(value);
const isElementArray = (scene: DiagnosticScene | null | undefined): scene is readonly SceneElementView[] =>
  Array.isArray(scene);

export const supportedArrow = (arrow: ArrowCandidate | null | undefined): arrow is ArrowCandidate & ArrowPoints & { type: 'arrow' } =>
  arrow?.type === 'arrow' && !arrow.isDeleted && arrow.angle === 0
  && !arrow.roundness && !arrow.elbowed && Number.isFinite(arrow.x) && Number.isFinite(arrow.y)
  && Array.isArray(arrow.points) && arrow.points.length >= 2 && arrow.points.length <= 18
  && arrow.points.every(point => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite));
export const absolutePoints = absoluteRoutePoints;
/** Excalidraw 0.18.1 positions arrow-bound text from the middle point/segment.
 * Stored text x/y is not its painted position after a native arrow reshape. */
export function boundTextBox(text: TextGeometry | null | undefined, arrow: ArrowCandidate | null | undefined): Box | null {
  if (!supportedArrow(arrow) || text?.type !== 'text' || text.angle !== 0 || !finite(text.width) || !finite(text.height) || text.width <= 0 || text.height <= 0) return null;
  const points = absolutePoints(arrow), middle = Math.floor(points.length / 2);
  const center = points.length % 2 ? points[middle] : [(points[middle - 1][0] + points[middle][0]) / 2, (points[middle - 1][1] + points[middle][1]) / 2];
  return { x: center[0] - text.width / 2, y: center[1] - text.height / 2, width: text.width, height: text.height };
}

/** Geometry shared by live drift checks and saved-scene semantic admission. */
export function firstPointY(element: Pick<ArrowPoints, 'y'> & Partial<Pick<ArrowPoints, 'points'>>) {
  const point = element.points?.[0];
  if (!Array.isArray(point) || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) return NaN;
  return element.y + point[1];
}

export function containsBox(parent: PositionedBox, child: PositionedBox) {
  // Half a scene unit tolerates native floating-point/measurement rounding,
  // without accepting a visually detached child or text tier.
  const rotate = (x: number, y: number, angle: number): RoutePoint => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)];
  const px = parent.x + parent.width / 2, py = parent.y + parent.height / 2;
  const cx = child.x + child.width / 2, cy = child.y + child.height / 2;
  return [[-1, -1], [-1, 1], [1, -1], [1, 1]].every(([sx, sy]) => {
    const [dx, dy] = rotate(sx * child.width / 2, sy * child.height / 2, child.angle || 0);
    const [x, y] = rotate(cx + dx - px, cy + dy - py, -(parent.angle || 0));
    return Math.abs(x) <= parent.width / 2 + 0.5 && Math.abs(y) <= parent.height / 2 + 0.5;
  });
}

type PaintedTextOptions = { typography?: boolean; legacyBullets?: boolean };

function measurePaintedText(text: MeasurableText | null | undefined, budget: WorkBudget, options?: PaintedTextOptions) {
  if (text?.type !== 'text' || !finite(text.x) || !finite(text.y)
    || !finite(text.width) || !finite(text.height) || !finite(text.fontSize)) return null;
  const { x, y, width, height, fontSize } = text;
  const textPath = budget.purpose === 'inspection' ? '/inspection/text' : '/layout/text';
  const lines = String(text.text ?? '').split('\n'), lineHeight = height / lines.length;
  const boxes = lines.map((line, index) => {
    budget.charge('comparisons', 1, textPath);
    const lineWidth = line.length ? Math.min(width, renderedTextWidth(line, fontSize, text.fontFamily, options)) : 0;
    const offset = text.textAlign === 'center' ? (width - lineWidth) / 2
      : text.textAlign === 'right' ? width - lineWidth : 0;
    return { x: x + offset, y: y + index * lineHeight, width: lineWidth, height: lineHeight };
  });
  return { boxes, y, height };
}

export function paintedTextLines(text: MeasurableText | null | undefined, budget: WorkBudget, options?: PaintedTextOptions): Box[] | null {
  return measurePaintedText(text, budget, options)?.boxes ?? null;
}

export function paintedTextBox(text: MeasurableText | null | undefined, budget: WorkBudget, options?: PaintedTextOptions): Box | null {
  const measured = measurePaintedText(text, budget, options);
  if (!measured) return null;
  const widest = measured.boxes.reduce((a, b) => a.width >= b.width ? a : b);
  return { x: widest.x, y: measured.y, width: widest.width, height: measured.height };
}

/** Painted bounding box for a text obstacle, falling back to container bounds when unmeasurable.
 * Returns null when the text has no painted glyphs or nonpositive dimensions. */
export function paintedTextObstacle(
  text: Partial<MeasurableText> | null | undefined,
  budget: WorkBudget,
  options?: PaintedTextOptions,
): Box | null {
  if (text?.type !== 'text' || !finite(text.x) || !finite(text.y)
    || !finite(text.width) || !finite(text.height)) return null;
  if (typeof text.text === 'string' && finite(text.fontSize)) {
    const painted = paintedTextBox(text as MeasurableText, budget, options);
    if (painted) return painted.width > 0 && painted.height > 0 ? painted : null;
  }
  return text.width > 0 && text.height > 0
    ? { x: text.x, y: text.y, width: text.width, height: text.height }
    : null;
}

/** Read-only clearance diagnostics for actual converted/saved scene geometry.
 * Bounds are conservative (including diamonds/ellipses); stroke width, arrowheads
 * and glyph silhouettes are not modeled. This is not routing or semantic QA. */
export function inspectLayout(scene: DiagnosticScene | null | undefined, options: LayoutDiagnosticOptions = {}) {
  const operationBudget = options.operationBudget ?? createWorkBudget('inspection');
  try { return inspectLayoutWithinBudget(scene, {...options, operationBudget}); }
  catch (error) {
    if (!(error instanceof LayoutResourceError)) throw error;
    return {complete: false, limited: true,
      counts: {edgeNodeIntersections: 0, edgeTextIntersections: 0, edgeCrossings: 0, nodeOverlaps: 0, textOverlaps: 0, textNodeOverlaps: 0, glyphTextOverlaps: 0},
      readerCounts: {sharedEdgeRuns: 0, sharedEndpointCrossings: 0, labelNodeOverlaps: 0, labelLabelOverlaps: 0, labelEdgeOverlaps: 0},
      diagnostics: error.diagnostics, omittedDiagnostics: 0, unsupported: ['resource-budget']};
  }
}
function inspectLayoutWithinBudget(scene: DiagnosticScene | null | undefined, {
  ancestorPairs = new Set(), edgeEndpoints = new Map(), operationBudget,
}: LayoutDiagnosticOptions & { operationBudget: WorkBudget }) {
  const elements = isElementArray(scene) ? scene : scene?.elements;
  if (!isElementArray(elements)) throw new TypeError('Expected converted scene elements.');
  operationBudget.list(elements.length, '/inspection/elements');
  operationBudget.charge('values', elements.length, '/inspection/elements');
  const nodes: ElementBounds[] = [], texts: ElementBounds[] = [], glyphs: ElementBounds[] = [];
  const arrows: InspectedRoute[] = [], unsupported: string[] = [];
  const byId = new Map(elements.map(element => [element.id, element]));
  const strictEndpointRoutes = elements.some(element => isDiagramPresentationProfile(element.part?.presentation));
  const textOptions = elements.some(element => element.part?.presentation === EDITORIAL_V5_PROFILE) ? { typography: true } : undefined;
  const maximumRoutePoints = strictEndpointRoutes ? 256 : 18;
  const overlap = (a: RouteBox, b: RouteBox, minimum = 0) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > minimum
    && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > minimum;
  const enclosed = (parent: RouteBox, child: RouteBox, tolerance = 1) => child.left >= parent.left - tolerance && child.right <= parent.right + tolerance
    && child.top >= parent.top - tolerance && child.bottom <= parent.bottom + tolerance;
  const expanded = (box: RouteBox, gap: number) => ({ left: box.left - gap, top: box.top - gap, right: box.right + gap, bottom: box.bottom + gap });
  const paintedTextBounds = (text: SceneElementView) => {
    // Keep the original TypeError and property access when a glyph label is unmeasurable.
    const box = paintedTextBox(text, operationBudget, textOptions)!;
    return { left: box.x, top: box.y, right: box.x + box.width, bottom: box.y + box.height };
  };
  for (const e of elements) {
    if (e.isDeleted) continue;
    if (typeof e.text === "string") operationBudget.text(e.text, "/inspection/text");
    const mapping = e.part;
    const node = mapping?.kind === 'node' && mapping.role === 'shape';
    const arrow = mapping?.kind === 'edge' && e.type === 'arrow';
    const glyph = mapping?.kind === 'node' && ['icon-body', 'icon-detail', 'icon-tab', 'icon-badge'].includes(mapping.role);
    if (!node && !arrow && !glyph && e.type !== 'text') continue;
    if (!finite(e.x) || !finite(e.y) || !finite(e.width) || !finite(e.height) || e.width < 0 || e.height < 0 || e.angle !== 0) { unsupported.push(e.id); continue; }
    const geometry = { x: e.x, y: e.y, width: e.width, height: e.height };
    assertDerivedBox(geometry, '/inspection/geometry');
    if (arrow) {
      if (e.elbowed || !Array.isArray(e.points) || e.points.length < 2 || e.points.length > maximumRoutePoints || e.points.some(p => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite)) || (e.roundness && !(strictEndpointRoutes && e.roundness.type === 2 && e.roughness === 0))) { unsupported.push(e.id); continue; }
      const points = absoluteRoutePoints({ x: e.x, y: e.y, points: e.points });
      assertDerivedPoints(points, "/inspection/routes", operationBudget);
      try {
        const route = measureRoute(e, {budget:operationBudget,path:'/inspection/routes'});
        arrows.push({...e, route, segments:routeSegments(route).filter(([a, b]) => !samePoint(a, b)), box:route.bounds});
      } catch (error) {
        if (!(error instanceof RouteGeometryError)) throw error;
        unsupported.push(e.id);
      }
    } else if (node) nodes.push({ ...e, box: elementBounds(geometry) });
    else if (glyph) glyphs.push({ ...e, box: elementBounds(geometry) });
    else {
      const bound = e.containerId && byId.get(e.containerId)?.type === 'arrow'
        ? boundTextBox(e, byId.get(e.containerId)) : null;
      const usePainted = !bound && e.part?.kind !== 'edge' && e.part?.kind !== 'node' && typeof e.text === 'string';
      const box = bound ?? (usePainted ? (paintedTextBox(e, operationBudget, textOptions) ?? geometry) : geometry);
      assertDerivedBox(box, "/inspection/text");
      texts.push({ ...e, box: elementBounds(box) });
    }
  }
  const counts = { edgeNodeIntersections: 0, edgeTextIntersections: 0, edgeCrossings: 0, nodeOverlaps: 0, textOverlaps: 0, textNodeOverlaps: 0,
    glyphTextOverlaps: 0 };
  const readerCounts = { sharedEdgeRuns: 0, sharedEndpointCrossings: 0, labelNodeOverlaps: 0, labelLabelOverlaps: 0, labelEdgeOverlaps: 0 };
  type Count = keyof typeof counts;
  type DiagnosticKind = Count | keyof typeof readerCounts;
  const diagnostics: { kind: DiagnosticKind; ids: string[] }[] = [];
  let comparisons = 0, limited = false;
  const budget = () => { if (++comparisons > 250_000) { limited = true; return false; } operationBudget.charge("comparisons", 1, "/inspection/comparisons"); return true; };
  const countsGeometry = (kind: DiagnosticKind): kind is Count => Object.hasOwn(counts, kind);
  const record = (kind: DiagnosticKind, a: Pick<SceneElementView, 'id'>, b: Pick<SceneElementView, 'id'>) => {
    if (countsGeometry(kind)) counts[kind]++;
    else readerCounts[kind]++;
    if (diagnostics.length < 100) diagnostics.push({ kind, ids: [a.id, b.id] });
  };
  const semanticEndpoints = (arrow: InspectedRoute): readonly string[] => {
    const id = arrow.part?.subjectId;
    return id === undefined ? [] : edgeEndpoints.get(id) ?? [];
  };
  for (const arrow of arrows) {
    const endpointElementIds = [arrow.startBinding?.elementId, arrow.endBinding?.elementId, arrow.start?.id, arrow.end?.id]
      .filter(Boolean);
    const endpointSemanticIds = semanticEndpoints(arrow);
    for (const node of nodes) {
      if (!budget()) break;
      if (!strictEndpointRoutes && endpointElementIds.includes(node.id)) continue;
      const subjectId = node.part?.subjectId;
      const foreign = !endpointElementIds.includes(node.id)
        && (subjectId === undefined || !endpointSemanticIds.includes(subjectId));
      if (foreign ? arrow.route.touchesBox(node.box, 4) : arrow.route.intersectsBox(node.box)) {
        record('edgeNodeIntersections', arrow, node);
      }
    }
    for (const text of texts) {
      if (!budget()) break;
      if (text.containerId === arrow.id) continue; // Native own label masks its stroke intentionally.
      const label = text.part?.kind === 'edge' && text.part.role === 'label';
      if (label && text.part?.subjectId === arrow.part?.subjectId) continue;
      const actual = arrow.route.intersectsBox(text.box);
      if (actual) record('edgeTextIntersections', arrow, text);
      if (label && arrow.route.intersectsBox(expanded(text.box, 4))) record('labelEdgeOverlaps', arrow, text);
    }
    if (limited) break;
  }
  for (let i = 0; i < arrows.length && !limited; i++) for (let j = i + 1; j < arrows.length; j++) {
    if (!budget()) break;
    const a = arrows[i], b = arrows[j];
    // Include zero-width/height bounds: ordinary straight arrows are common.
    if (a.box.left > b.box.right || b.box.left > a.box.right || a.box.top > b.box.bottom || b.box.top > a.box.bottom) continue;
    let crosses = false, sharedRun = false, sharedLength = 0;
    const leftEnds = semanticEndpoints(a);
    const rightEnds = semanticEndpoints(b);
    const sharesSemanticEndpoint = leftEnds.some(id => rightEnds.includes(id));
    for (let li = 0; li < a.segments.length; li++) {
      const left = a.segments[li];
      for (let ri = 0; ri < b.segments.length; ri++) {
        const right = b.segments[ri];
        if (!budget()) break;
        if (!crosses && properPathCrossing(a.segments, li, b.segments, ri)) crosses = true;
        const run = collinearRunLength(left, right);
        if (a.route.kind === 'native-curve' || b.route.kind === 'native-curve') { sharedLength += run; if (sharedLength > 16) sharedRun = true; }
        else if (run > 16) sharedRun = true;
        if (crosses && sharedRun) break;
      }
      if ((crosses && sharedRun) || limited) break;
    }
    if (crosses && a.route.intersectsPath(b.route)) record(sharesSemanticEndpoint ? 'sharedEndpointCrossings' : 'edgeCrossings', a, b);
    if (sharedRun) record('sharedEdgeRuns', a, b);
    if (limited) break;
  }
  for (const [items, kind] of [[nodes, 'nodeOverlaps'], [texts, 'textOverlaps']] as const) {
    for (let i = 0; i < items.length && !limited; i++) for (let j = i + 1; j < items.length; j++) {
      if (!budget()) break;
      const leftPart = items[i].part, rightPart = items[j].part;
      const bothLabels = kind === 'textOverlaps'
        && leftPart?.kind === 'edge' && leftPart.role === 'label'
        && rightPart?.kind === 'edge' && rightPart.role === 'label';
      const actual = overlap(items[i].box, items[j].box, kind === 'nodeOverlaps' ? 1 : 0);
      if (kind === 'nodeOverlaps') {
        const left = leftPart?.subjectId, right = rightPart?.subjectId;
        if (ancestorPairs.has(`${left}\u0000${right}`) && enclosed(items[i].box, items[j].box)
            || ancestorPairs.has(`${right}\u0000${left}`) && enclosed(items[j].box, items[i].box)) continue;
      }
      if (actual) record(kind, items[i], items[j]);
      if (bothLabels && overlap(expanded(items[i].box, 2), expanded(items[j].box, 2))) {
        record('labelLabelOverlaps', items[i], items[j]);
      }
    }
  }
  for (const text of texts.filter(item => item.part?.kind === 'edge' && item.part.role === 'label')) {
    for (const node of nodes) {
      if (!budget()) break;
      if (overlap(text.box, node.box)) record('textNodeOverlaps', text, node);
      if (overlap(expanded(text.box, 4), node.box)) record('labelNodeOverlaps', text, node);
    }
    if (limited) break;
  }
  for (const glyph of glyphs) for (const text of texts) {
    if (!budget()) break;
    if (text.part?.kind !== 'node'
      || text.part.subjectId !== glyph.part?.subjectId) continue;
    if (overlap(glyph.box, paintedTextBounds(text))) record('glyphTextOverlaps', glyph, text);
  }
  return { complete: !limited && !unsupported.length, counts, readerCounts, diagnostics,
    omittedDiagnostics: Math.max(0, [...Object.values(counts), ...Object.values(readerCounts)].reduce((a, b) => a + b, 0) - diagnostics.length), unsupported, limited };
}

const samePoint = (a: RoutePoint, b: RoutePoint) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= 1e-7;
const orient = (p: RoutePoint, q: RoutePoint, r: RoutePoint) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
const opposite = (x: number, y: number) => (x > 1e-7 && y < -1e-7) || (x < -1e-7 && y > 1e-7);

// At a path vertex the two incident rays must alternate with the other path's
// rays. End contacts, tangencies and shared runs do not alternate.
function properPathCrossing(left: readonly RouteSegment[], li: number, right: readonly RouteSegment[], ri: number) {
  const [a, b] = left[li], [c, d] = right[ri];
  if (opposite(orient(a, b, c), orient(a, b, d)) && opposite(orient(c, d, a), orient(c, d, b))) return true;
  const onSegment = (p: RoutePoint, x: RoutePoint, y: RoutePoint) => Math.abs(orient(x, y, p)) <= 1e-7 * Math.hypot(y[0] - x[0], y[1] - x[1])
    && p[0] >= Math.min(x[0], y[0]) - 1e-7 && p[0] <= Math.max(x[0], y[0]) + 1e-7
    && p[1] >= Math.min(x[1], y[1]) - 1e-7 && p[1] <= Math.max(x[1], y[1]) + 1e-7;
  const rays = (segments: readonly RouteSegment[], index: number, p: RoutePoint) => {
    const [start, end] = segments[index];
    const before = samePoint(p, start) ? segments[index - 1]?.[0] : start;
    const after = samePoint(p, end) ? segments[index + 1]?.[1] : end;
    return before && after ? [before, after].map(q => Math.atan2(q[1] - p[1], q[0] - p[0])) : null;
  };
  for (const p of [a, b, c, d]) {
    if (!onSegment(p, a, b) || !onSegment(p, c, d)) continue;
    const one = rays(left, li, p), two = rays(right, ri, p);
    if (!one || !two) continue;
    const angles = [...one.map(angle => ({angle, path: 0})), ...two.map(angle => ({angle, path: 1}))]
      .sort((x, y) => x.angle - y.angle);
    if (angles.every((ray, index) => {
      const next = angles[(index + 1) % 4];
      const gap = (next.angle - ray.angle + 2 * Math.PI) % (2 * Math.PI);
      return ray.path !== next.path && gap > 1e-7;
    })) return true;
  }
  return false;
}

function collinearRunLength([a, b]: RouteSegment, [c, d]: RouteSegment) {
  const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
  if (length < 1e-7) return 0;
  const cross = (point: RoutePoint) => dx * (point[1] - a[1]) - dy * (point[0] - a[0]);
  if (Math.abs(cross(c)) > 1e-7 * length || Math.abs(cross(d)) > 1e-7 * length) return 0;
  const project = (point: RoutePoint) => ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / length;
  const [left, right] = [project(c), project(d)].sort((x, y) => x - y);
  return Math.max(0, Math.min(length, right) - Math.max(0, left));
}
