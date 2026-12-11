// Public build entry for `flow.band`: validate -> place -> route -> legend -> gates ->
// geometry. Contract: docs/system-design/flow-band/flow-band.md (revision 1.2)
// — R1-R5, E4, E8, E9, A3.
import { SCENE_EPOCH, Scene } from "../../scene.js";
import { Bounds, ElementLike, PointTuple, boundsFor } from "../../bounds.js";
import { getElementMeta } from "../../htmlMeta.js";
import { DiagramDiagnostic, DiagramSpecOptions, error } from "../../schema.js";
import { ValidationIssue, ValidationResult, validateDiagram } from "../../validate.js";
import { validateNativeBindings } from "../../bindings.js";
import { inspectSceneQuality } from "../../quality.js";
import { renderedTextWidth, wrapNativeText } from "../../../presentation/cards/text.js";
import { NormalizedBandFlowSpec, validateBandFlowSpec } from "./schema.js";
import { BandDiagramBuildMetadata, renderBandLayout } from "./render.js";
import { BandEdgeMetadata, renderBandEdges } from "./edges.js";
import { renderBandLegend } from "./legend.js";
import { BandGeometryCode, diagnosticCodeFor, diagnosticPolicy } from "./diagnostics.js";

/** E4(b): the full scene, legend and captions included, must stay inside this width. */
export const MAX_SCENE_WIDTH = 2700;
/** Readability band for the whole scene; outside it the reader has to zoom (warning only). */
const ASPECT_MIN = 0.4;
const ASPECT_MAX = 2.5;
/** Collinear edge overlap thresholds: parallel segments within 2px overlapping more than 8px. */
const COLLINEAR_TOLERANCE = 2;
const COLLINEAR_MIN_OVERLAP = 8;
const COLLINEAR_SIN_TOLERANCE = 0.05;
/** Minimum fraction of declared (lane, stage) cells occupied before flagging matrix sparsity. */
const MIN_MATRIX_OCCUPANCY = 0.42;
/** Standard desktop display width for evaluating effective font readability scale. */
const READABILITY_TARGET_DISPLAY_WIDTH = 1280;
/** Minimum effective primary-text size at READABILITY_TARGET_DISPLAY_WIDTH before warning. */
const PRIMARY_READABILITY_FLOOR = 9.5;
/** Minimum effective edge-label size at READABILITY_TARGET_DISPLAY_WIDTH before warning. */
const EDGE_LABEL_READABILITY_FLOOR = 8;
const BLOCK_GAP = 16;
const DEFAULT_SEED = 42;

export interface BandDiagramBuildResultMetadata extends BandDiagramBuildMetadata {
  edges: BandEdgeMetadata[];
  legend?: { bounds: Bounds; elementIds: string[]; entries: string[] };
}

export type BandDiagramBuildResult =
  | {
      ok: true;
      scene: Scene;
      metadata: BandDiagramBuildResultMetadata;
      geometry: ValidationResult;
      diagnostics: DiagramDiagnostic[];
    }
  | { ok: false; diagnostics: DiagramDiagnostic[]; geometry?: ValidationResult };

export function buildBandFlowSpec(
  value: unknown,
  options: DiagramSpecOptions = {},
): BandDiagramBuildResult {
  const validation = validateBandFlowSpec(value, options);
  if (!validation.ok) {
    return validation;
  }
  const spec = validation.value;

  // E1/P4: the clock is not an input of this template, so two builds a millisecond apart
  // produce identical bytes.
  const scene = new Scene({
    style: options.style,
    seed: options.seed ?? DEFAULT_SEED,
    now: SCENE_EPOCH,
    assetRegistry: options.assetRegistry ?? null,
  });

  const layout = renderBandLayout(scene, spec);
  if (!layout.ok) {
    return { ok: false, diagnostics: [...validation.diagnostics, ...layout.diagnostics] };
  }
  const routing = renderBandEdges(scene, spec, layout.rendered);
  if (!routing.ok) {
    return { ok: false, diagnostics: [...validation.diagnostics, ...routing.diagnostics] };
  }
  const legend = renderBandLegend(scene, spec, layout.rendered.metadata.bands, MAX_SCENE_WIDTH);

  const diagnostics: DiagramDiagnostic[] = [...validation.diagnostics];

  // E4(a): each band was planned to fit, but the planner works on stage columns while the
  // drawn band includes captions — so the drawn width is what gets checked.
  for (const band of layout.rendered.metadata.bands) {
    if (band.bounds.width > spec.layout.maxBandWidth) {
      diagnostics.push(error(
        "GEOMETRY_ERROR",
        "$.layout.maxBandWidth",
        `band ${band.index} is ${Math.ceil(band.bounds.width)}px wide, over the ${spec.layout.maxBandWidth}px ceiling`,
        "Raise layout.maxBandWidth or move a stage out of this diagram.",
      ));
    }
  }
  // E4(b): the second gate covers everything the first one does not — legend included.
  const sceneBounds = scene.bounds();
  if (sceneBounds.width > MAX_SCENE_WIDTH) {
    diagnostics.push(error(
      "GEOMETRY_ERROR",
      "$",
      `the scene is ${Math.ceil(sceneBounds.width)}px wide, over the ${MAX_SCENE_WIDTH}px maximum`,
      'Lower layout.maxBandWidth or set legend: "none".',
    ));
  }

  // E8: the compiler validates its own output; handing back a scene it considers invalid
  // is not an option the caller should have to remember.
  const geometry = validateDiagram({
    blocks: [...layout.rendered.nodeBounds.entries()].map(([id, bounds]) => ({ id, bounds })),
    edges: routing.edges.map((edge) => ({
      id: edge.id,
      points: edge.points,
      // Without the endpoints the validator treats an edge as unrelated to the very
      // blocks it connects and reports every arrow as passing through its own nodes.
      from: edge.from,
      to: edge.to,
      ...(edge.labelBounds ? { label: { id: `${edge.id}-label`, bounds: edge.labelBounds } } : {}),
    })),
    gap: BLOCK_GAP,
    tolerateEdgeLabelOverlap: true,
  });
  for (const issue of geometry.issues) {
    diagnostics.push(geometryDiagnostic(issue, layout.rendered.metadata, routing.edges));
  }

  // Findings the shared validator does not compute — the eyes a blind model is missing.
  for (const warning of routing.warnings) {
    diagnostics.push(bandWarning(warning.code, warning.path, warning.message, warning.hint));
  }
  for (const [index, node] of spec.nodes.entries()) {
    if (layout.rendered.shrunkNodes.has(node.id)) {
      diagnostics.push(bandWarning(
        "text-shrunk-to-min",
        `$.nodes[${index}]`,
        `node '${node.id}' only fits because its text was shrunk to the smallest allowed size`,
        "Shorten title or details so the card stays readable.",
      ));
    }
  }
  for (const crossing of edgeCrossings(routing.edges)) {
    diagnostics.push(bandWarning(
      "edge-crossings",
      crossing.path,
      `edges ${crossing.first} and ${crossing.second} cross each other`,
      "Move one endpoint to another stage or lane so the lines stop competing.",
    ));
  }
  for (const overlap of collinearEdgeOverlaps(routing.edges)) {
    diagnostics.push(bandWarning(
      "collinear-edge-overlap",
      overlap.path,
      `edges ${overlap.first} and ${overlap.second} overlap collinearly`,
      "Separate overlapping corridors or antiparallel edges by moving an endpoint to another stage or lane.",
    ));
  }
  const occupiedCells = new Set(spec.nodes.map((node) => `${node.lane}\u0000${node.stage}`)).size;
  const totalCells = spec.lanes.length * spec.stages.length;
  const occupancy = totalCells > 0 ? occupiedCells / totalCells : 1;
  if (occupancy < MIN_MATRIX_OCCUPANCY) {
    const percent = Number((occupancy * 100).toFixed(1));
    diagnostics.push(bandWarning(
      "sparse-band-matrix",
      "$",
      `band matrix is sparse: ${occupiedCells}/${totalCells} cells occupied (${percent}%, below ${Math.round(MIN_MATRIX_OCCUPANCY * 100)}%)`,
      `Only ${percent}% of the ${spec.lanes.length}×${spec.stages.length} grid is occupied; consolidate lanes or stages, or switch to sequence.interaction.`,
    ));
  }
  const titleIds = new Set(layout.rendered.metadata.title.elementIds);
  const legendIds = new Set(legend?.elementIds ?? []);
  const contentElements: ElementLike[] = [];
  for (const element of scene.elements) {
    const id = String(element.id);
    if (titleIds.has(id)) {
      // Keep headings out of primary label font selection and drop their full allocated box,
      // but include their actual painted extent so wide titles/subtitles govern the scale.
      const headingExtent = paintedHeadingExtent(element);
      if (headingExtent) {
        contentElements.push(headingExtent);
      }
      continue;
    }
    // Keep the legend frame in the content width measurement, but exclude its text
    // elements (e.g. the 14px "Legend" heading) from the primary node text floor.
    if (legendIds.has(id) && element.type === "text") {
      continue;
    }
    contentElements.push(element);
  }
  const quality = inspectSceneQuality(
    { elements: contentElements, files: scene.files },
    {
      nodeCount: spec.nodes.length,
      annotatedCards: true,
      targetDisplayWidth: READABILITY_TARGET_DISPLAY_WIDTH,
    },
  );
  const contentBoundsWidth = contentElements.length > 0 ? boundsFor(contentElements).width : 0;
  const scaleAtTarget = contentBoundsWidth > 0
    ? Math.min(1, READABILITY_TARGET_DISPLAY_WIDTH / contentBoundsWidth)
    : 1;
  const readabilityFail = quality.findings.find(
    (finding) => finding.code === "EFFECTIVE_READABILITY_FLOOR" && finding.severity === "fail",
  );
  const rawEffectivePrimaryFont = quality.metrics.minPrimaryFontSize !== null
    ? quality.metrics.minPrimaryFontSize * scaleAtTarget
    : null;
  const primaryTooSmall = Boolean(readabilityFail)
    || (rawEffectivePrimaryFont !== null && rawEffectivePrimaryFont < PRIMARY_READABILITY_FLOOR);
  const edgeElementIds = new Set(routing.edges.flatMap((edge) => edge.elementIds));
  const edgeLabelFontSizes = contentElements
    .filter((element) => element.type === "text" && edgeElementIds.has(String(element.id)))
    .map((element) => Number(element.fontSize ?? 0))
    .filter((size) => Number.isFinite(size) && size > 0);
  const minEdgeLabelFontSize = edgeLabelFontSizes.length > 0 ? Math.min(...edgeLabelFontSizes) : null;
  const rawEffectiveEdgeLabelFont = minEdgeLabelFontSize !== null
    ? minEdgeLabelFontSize * scaleAtTarget
    : null;
  const edgeLabelTooSmall = rawEffectiveEdgeLabelFont !== null
    && rawEffectiveEdgeLabelFont < EDGE_LABEL_READABILITY_FLOOR;
  if (primaryTooSmall || edgeLabelTooSmall) {
    const parts: string[] = [];
    if (primaryTooSmall && rawEffectivePrimaryFont !== null) {
      parts.push(`primary text scales to ${Number(rawEffectivePrimaryFont.toFixed(1))}px`);
    }
    if (edgeLabelTooSmall && rawEffectiveEdgeLabelFont !== null) {
      parts.push(`edge labels scale to ${Number(rawEffectiveEdgeLabelFont.toFixed(1))}px`);
    }
    diagnostics.push(bandWarning(
      "low-readability-scale",
      "$",
      `${parts.join(" and ")} at ${READABILITY_TARGET_DISPLAY_WIDTH}px display width (content width ${quality.metrics.width}px)`,
      "Lower layout.maxBandWidth to wrap into bands, or split into views / sequence.interaction.",
    ));
  }
  const aspect = sceneBounds.height > 0 ? sceneBounds.width / sceneBounds.height : 0;
  if (aspect < ASPECT_MIN || aspect > ASPECT_MAX) {
    diagnostics.push(bandWarning(
      "aspect-ratio",
      "$",
      `the scene is ${aspect.toFixed(2)}:1, outside the readable ${ASPECT_MIN}-${ASPECT_MAX} range`,
      "Lower layout.maxBandWidth to wrap the ribbon, or split the flow into views.",
    ));
  }

  // E7: an unbound arrow means the diagram stops being editable, which is a guarantee.
  const bindings = validateNativeBindings(scene.elements);
  for (const issue of bindings.issues) {
    diagnostics.push(error("NATIVE_BINDING_ERROR", "$.edges", issue.message));
  }

  if (diagnostics.some((diagnostic) => diagnostic.severity === "error")) {
    return { ok: false, diagnostics, geometry };
  }

  return {
    ok: true,
    scene,
    metadata: {
      ...layout.rendered.metadata,
      edges: routing.edges,
      ...(legend ? { legend } : {}),
    },
    geometry,
    diagnostics,
  };
}

/**
 * R5: `severity` has one spelling in a build result. The shared geometry validator says
 * `"warn"`, the spec diagnostics say `"warning"`; normalising happens here, at the
 * template's own boundary, so the low-level type keeps its public shape.
 */
function geometryDiagnostic(
  issue: ValidationIssue,
  metadata: BandDiagramBuildMetadata,
  edges: BandEdgeMetadata[],
): DiagramDiagnostic {
  const policy = diagnosticPolicy(issue.code);
  const path = issue.ids
    .map((id) =>
      metadata.nodes.find((node) => node.id === id)?.path
      ?? edges.find((edge) => edge.id === id || `${edge.id}-label` === id)?.path
    )
    .find((candidate): candidate is string => Boolean(candidate)) ?? "$";
  return {
    severity: policy.severity,
    code: diagnosticCodeFor(issue.code),
    path,
    message: issue.message,
    hint: actionHint(issue.code),
  };
}

function bandWarning(
  code: BandGeometryCode,
  path: string,
  message: string,
  hint: string,
): DiagramDiagnostic {
  return {
    severity: diagnosticPolicy(code).severity,
    code: diagnosticCodeFor(code),
    path,
    message,
    hint: `${hint} (${actionHint(code)})`,
  };
}

function actionHint(code: BandGeometryCode): string {
  return `registry action: ${diagnosticPolicy(code).action}`;
}

interface EdgeCrossing {
  path: string;
  first: string;
  second: string;
}

/** Edges crossing each other is the classic "valid but unreadable" case; nothing else checks it. */
function edgeCrossings(edges: BandEdgeMetadata[]): EdgeCrossing[] {
  const crossings: EdgeCrossing[] = [];
  for (let first = 0; first < edges.length; first += 1) {
    for (let second = first + 1; second < edges.length; second += 1) {
      if (polylinesCross(edges[first].points, edges[second].points)) {
        crossings.push({
          path: edges[first].path,
          first: edges[first].id,
          second: edges[second].id,
        });
      }
    }
  }
  return crossings;
}

function polylinesCross(first: PointTuple[], second: PointTuple[]): boolean {
  for (let a = 0; a < first.length - 1; a += 1) {
    for (let b = 0; b < second.length - 1; b += 1) {
      if (segmentsCross(first[a], first[a + 1], second[b], second[b + 1])) {
        return true;
      }
    }
  }
  return false;
}

function segmentsCross(p1: PointTuple, p2: PointTuple, p3: PointTuple, p4: PointTuple): boolean {
  const d1 = cross(p3, p4, p1);
  const d2 = cross(p3, p4, p2);
  const d3 = cross(p1, p2, p3);
  const d4 = cross(p1, p2, p4);
  // Touching endpoints (shared source or target) are not a crossing.
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0))
    && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

function cross(a: PointTuple, b: PointTuple, point: PointTuple): number {
  return (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]);
}

interface EdgeOverlap {
  path: string;
  first: string;
  second: string;
}

/**
 * Detects pairs of routed edges whose segments overlap collinearly for more than
 * `COLLINEAR_MIN_OVERLAP` px within `COLLINEAR_TOLERANCE` px. Only a continuous
 * same-direction shared prefix (fan-out from one source) or suffix (fan-in to one
 * target) is tolerated; later corridor rejoins, antiparallel pairs, parallel duplicate
 * pairs, opposite-direction merges, and unrelated edges sharing a corridor are flagged.
 */
export function collinearEdgeOverlaps(edges: BandEdgeMetadata[]): EdgeOverlap[] {
  const overlaps: EdgeOverlap[] = [];
  for (let first = 0; first < edges.length; first += 1) {
    for (let second = first + 1; second < edges.length; second += 1) {
      const edgeA = edges[first];
      const edgeB = edges[second];
      const shareOnlyFrom = edgeA.from === edgeB.from && edgeA.to !== edgeB.to;
      const shareOnlyTo = edgeA.to === edgeB.to && edgeA.from !== edgeB.from;
      if (polylinesOverlapCollinear(edgeA.points, edgeB.points, shareOnlyFrom, shareOnlyTo)) {
        overlaps.push({
          path: edgeA.path,
          first: edgeA.id,
          second: edgeB.id,
        });
      }
    }
  }
  return overlaps;
}

function polylinesOverlapCollinear(
  first: PointTuple[],
  second: PointTuple[],
  shareOnlyFrom: boolean,
  shareOnlyTo: boolean,
): boolean {
  const segCountA = first.length - 1;
  const segCountB = second.length - 1;
  if (segCountA <= 0 || segCountB <= 0) {
    return false;
  }

  let sharedPrefix = 0;
  if (shareOnlyFrom) {
    const maxPrefix = Math.min(segCountA, segCountB);
    while (sharedPrefix < maxPrefix) {
      const a1 = first[sharedPrefix];
      const a2 = first[sharedPrefix + 1];
      const b1 = second[sharedPrefix];
      const b2 = second[sharedPrefix + 1];
      const match = segmentsCollinearMatch(a1, a2, b1, b2);
      if (!((match && match.sameDirection) || segmentsCoincident(a1, a2, b1, b2))) {
        break;
      }
      sharedPrefix += 1;
    }
  }

  let sharedSuffix = 0;
  if (shareOnlyTo) {
    const maxSuffix = Math.min(segCountA, segCountB);
    while (sharedSuffix < maxSuffix) {
      const a = segCountA - 1 - sharedSuffix;
      const b = segCountB - 1 - sharedSuffix;
      const a1 = first[a];
      const a2 = first[a + 1];
      const b1 = second[b];
      const b2 = second[b + 1];
      const match = segmentsCollinearMatch(a1, a2, b1, b2);
      if (!((match && match.sameDirection) || segmentsCoincident(a1, a2, b1, b2))) {
        break;
      }
      sharedSuffix += 1;
    }
  }

  for (let a = 0; a < segCountA; a += 1) {
    for (let b = 0; b < segCountB; b += 1) {
      const match = segmentsCollinearMatch(first[a], first[a + 1], second[b], second[b + 1]);
      if (!match) {
        continue;
      }
      if (match.sameDirection) {
        const inPrefix = shareOnlyFrom && a === b && a < sharedPrefix;
        const inSuffix = shareOnlyTo
          && (segCountA - 1 - a) === (segCountB - 1 - b)
          && (segCountA - 1 - a) < sharedSuffix;
        if (inPrefix || inSuffix) {
          continue;
        }
      }
      return true;
    }
  }
  return false;
}

function segmentsCoincident(
  a1: PointTuple,
  a2: PointTuple,
  b1: PointTuple,
  b2: PointTuple,
): boolean {
  return Math.hypot(a1[0] - b1[0], a1[1] - b1[1]) <= COLLINEAR_TOLERANCE
    && Math.hypot(a2[0] - b2[0], a2[1] - b2[1]) <= COLLINEAR_TOLERANCE;
}

function segmentsCollinearMatch(
  a1: PointTuple,
  a2: PointTuple,
  b1: PointTuple,
  b2: PointTuple,
): { sameDirection: boolean } | null {
  const dxA = a2[0] - a1[0];
  const dyA = a2[1] - a1[1];
  const dxB = b2[0] - b1[0];
  const dyB = b2[1] - b1[1];
  const lenA = Math.hypot(dxA, dyA);
  const lenB = Math.hypot(dxB, dyB);
  if (lenA <= COLLINEAR_MIN_OVERLAP || lenB <= COLLINEAR_MIN_OVERLAP) {
    return null;
  }

  const ux = dxA / lenA;
  const uy = dyA / lenA;
  const vx = dxB / lenB;
  const vy = dyB / lenB;
  if (Math.abs(ux * vy - uy * vx) > COLLINEAR_SIN_TOLERANCE) {
    return null;
  }

  // Project B onto A's local frame: t along A (0..lenA), d perpendicular to A.
  const tB1 = (b1[0] - a1[0]) * ux + (b1[1] - a1[1]) * uy;
  const tB2 = (b2[0] - a1[0]) * ux + (b2[1] - a1[1]) * uy;
  const dB1 = (b1[0] - a1[0]) * -uy + (b1[1] - a1[1]) * ux;
  const dB2 = (b2[0] - a1[0]) * -uy + (b2[1] - a1[1]) * ux;

  const lo = Math.max(0, Math.min(tB1, tB2));
  const hi = Math.min(lenA, Math.max(tB1, tB2));
  if (hi - lo <= COLLINEAR_MIN_OVERLAP) {
    return null;
  }

  // Perpendicular distance dB(t) is linear on [lo, hi]; measure the contiguous sub-interval
  // of [lo, hi] where |dB(t)| <= COLLINEAR_TOLERANCE.
  const dt = tB2 - tB1;
  if (Math.abs(dt) <= 1e-9) {
    return null;
  }
  const dLo = dB1 + ((lo - tB1) / dt) * (dB2 - dB1);
  const dHi = dB1 + ((hi - tB1) / dt) * (dB2 - dB1);
  const dd = dHi - dLo;
  let closeLength: number;
  if (Math.abs(dd) <= 1e-9) {
    closeLength = Math.abs(dLo) <= COLLINEAR_TOLERANCE ? hi - lo : 0;
  } else {
    const slope = dd / (hi - lo);
    const tNeg = lo + (-COLLINEAR_TOLERANCE - dLo) / slope;
    const tPos = lo + (COLLINEAR_TOLERANCE - dLo) / slope;
    const closeLo = Math.max(lo, Math.min(tNeg, tPos));
    const closeHi = Math.min(hi, Math.max(tNeg, tPos));
    closeLength = Math.max(0, closeHi - closeLo);
  }
  if (closeLength <= COLLINEAR_MIN_OVERLAP) {
    return null;
  }

  return { sameDirection: dxA * dxB + dyA * dyB > 0 };
}

/**
 * Measure the actual painted horizontal extent of a heading (title or subtitle) without
 * counting its full reserved `maxBandWidth - BOARD_X` allocation box or feeding it into
 * `inspectSceneQuality`'s primary node-text floor.
 */
function paintedHeadingExtent(element: ElementLike): ElementLike | null {
  const text = typeof element.text === "string" ? element.text : "";
  if (!text.trim()) {
    return null;
  }
  const fontSize = Number(element.fontSize ?? 16);
  const fontFamily = Number(element.fontFamily ?? 5);
  const family = fontFamily === 1 || fontFamily === 5 ? 5 : 2;
  const allocatedWidth = Number(element.width ?? 0);
  const wrapped = allocatedWidth > 0
    ? wrapNativeText(text, allocatedWidth, fontSize, (chunk, size) => renderedTextWidth(chunk, size, family))
    : text;
  const isTitle = getElementMeta(element)?.textRole === "title";
  let maxAdvance = 0;
  for (const line of wrapped.replace(/\r\n?/g, "\n").split("\n")) {
    if (!line.trim()) {
      continue;
    }
    const baseAdvance = renderedTextWidth(line, fontSize, family);
    maxAdvance = Math.max(maxAdvance, isTitle ? baseAdvance * 1.04 : baseAdvance);
  }
  if (maxAdvance <= 0) {
    return null;
  }
  return {
    type: "heading-extent",
    x: Number(element.x ?? 0),
    y: Number(element.y ?? 0),
    width: maxAdvance,
    height: Number(element.height ?? fontSize),
  };
}

export type { NormalizedBandFlowSpec };
