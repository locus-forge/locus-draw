// `flow.band` layout compiler: measures cards, wraps the ribbon into bands and places
// every node by (lane, stage). Contract: docs/system-design/flow-band/flow-band.md
// (revision 1.1) — B1-B3, B6, S3, S6, S8, S10, E1, E4, R2, R3.
// Edges, legend and geometry post-validation are added by the later slices.
import type { ColorRole } from "../../colors.js";
import { applyCardRoleMeta, mergeElementMeta } from "../../htmlMeta.js";
import { Scene } from "../../scene.js";
import { Bounds, ElementLike, PlacedBlock, PointTuple, boundsFor, elementBounds } from "../../bounds.js";
import { ContentCardRow, fitCard } from "../../../card/fit.js";
import { nodeCard } from "../../node.js";
import { resolveSemanticPalette, semanticStatusColor, semanticStatusTint } from "../../palette.js";
import { DiagramDiagnostic, error } from "../../schema.js";
import type { TextMetrics } from "../../text.js";
import {
  BandLaneSpec,
  BandNodeSpec,
  BandNodeType,
  BandStageSpec,
  MAX_BANDS,
  NormalizedBandFlowSpec,
} from "./schema.js";

type ResolvedPalette = ReturnType<typeof resolveSemanticPalette>;

/**
 * Geometry constants own readability (P6); the author never sees them. They are frozen
 * inside a major version exactly like `CHAR_WIDTH_RATIO`, so the same spec keeps
 * producing the same bytes.
 */
const BOARD_X = 64;
const TITLE_Y = 40;
const BAND_TOP = 132;
/** Every node is one column wide, which is what makes stage width uniform (S8 wrap). */
const NODE_WIDTH = 260;
const LANE_HEADER_WIDTH = 176;
const LANE_PADDING = 24;
const STAGE_GAP = 72;
const STAGE_LABEL_HEIGHT = 28;
const CELL_GAP = 20;
const LANE_GAP = 16;
const BAND_GAP = 64;
const LANE_MIN_HEIGHT = 96;
const TITLE_SIZE = 17;
const TITLE_MIN_SIZE = 13;
const DETAIL_SIZE = 13;
const DETAIL_MIN_SIZE = 11;
const SHAPE_PADDING = 10;
const SHAPE_ROW_GAP = 6;
/** Small breathing margin so inscribed text corners stay strictly inside ellipse/diamond strokes. */
const SHAPE_MARGIN = 0.94;
const SHAPE_SWEEP_STEP = 4;
const DIAMOND_WIDTH_MIN_RATIO = 0.46;
const DIAMOND_WIDTH_MAX_RATIO = 0.74;
const ELLIPSE_WIDTH_MIN_RATIO = 0.58;
const ELLIPSE_WIDTH_MAX_RATIO = 0.84;
const DOG_EAR_SIZE = 13;
const DOG_EAR_FILL = "#f1f5f9";

export interface BandInfo {
  index: number;
  bounds: Bounds;
  stageIds: string[];
}

export interface BandLaneInstance {
  band: number;
  bounds: Bounds;
  elementIds: string[];
}

export interface BandDiagramBuildMetadata {
  template: "flow.band";
  bands: BandInfo[];
  lanes: Array<{ id: string; path: string; instances: BandLaneInstance[] }>;
  stages: Array<{ id: string; path: string; band: number; bounds: Bounds }>;
  nodes: Array<{
    id: string;
    path: string;
    band: number;
    bounds: Bounds;
    elementIds: string[];
    frameElementId: string;
  }>;
  title: { bounds: Bounds; elementIds: string[] };
}

export interface BandNodeGridPosition {
  band: number;
  laneIndex: number;
  stageIndex: number;
  cellIndex: number;
  cellCount: number;
}

export interface BandGridGeometry {
  band: number;
  bounds: Bounds;
  /** Stage column X intervals `[left, right]` in band order. */
  stageColumns: Array<[number, number]>;
  /**
   * Vertical corridor center X positions in band order:
   * index `0` is the left band margin corridor, indices `1..stageColumns.length-1`
   * are midpoints of `STAGE_GAP`, and `stageColumns.length` is the right margin corridor.
   */
  stageGutters: number[];
  /** Lane row Y intervals `[top, bottom]` in band order (drawn lanes only). */
  laneRows: Array<[number, number]>;
  /**
   * Horizontal corridor center Y positions in band order:
   * index `0` is the top band margin corridor, indices `1..laneRows.length-1`
   * are midpoints of `LANE_GAP`, and `laneRows.length` is the bottom margin corridor.
   */
  laneGutters: number[];
}

export interface RenderedBandGrid {
  nodes: Map<string, BandNodeGridPosition>;
  bands: BandGridGeometry[];
}

export interface RenderedBandLayout {
  metadata: BandDiagramBuildMetadata;
  /** Node frames in spec order — obstacle set and binding targets for the edge slice. */
  nodeFrames: Map<string, ElementLike>;
  nodeBounds: Map<string, Bounds>;
  /**
   * One block per node holding only its frame, so a routed edge binds to the visible
   * shape and its endpoints land on that shape's own bounds.
   */
  connectBlocks: Map<string, PlacedBlock>;
  /** Bounds of each node's own text, so the label post-pass can keep labels off them. */
  nodeTextBounds: Map<string, Bounds[]>;
  /**
   * Lane headers and stage labels. E5 treats them as obstacles: an arrow crossing a lane
   * caption reads as belonging to that lane. Lane and band background lines are NOT here —
   * cross-lane edges must be able to cross them.
   */
  chromeBounds: Bounds[];
  /** Text warnings surfaced by `fitCard`, keyed by node id (consumed by the warning registry). */
  textWarnings: Map<string, string[]>;
  /**
   * Nodes whose text only fits because it was shrunk to the smallest allowed size. The
   * text is inside its shape, so this is not an error — but a model that cannot look at
   * the picture would never learn the card became unreadably small.
   */
  shrunkNodes: Set<string>;
  /** Structured grid coordinates and inter-stage / inter-lane routing corridors. */
  grid: RenderedBandGrid;
}

export type BandLayoutResult =
  | { ok: true; rendered: RenderedBandLayout }
  | { ok: false; diagnostics: DiagramDiagnostic[] };

interface MeasuredNode {
  spec: BandNodeSpec;
  index: number;
  width: number;
  height: number;
  /** Content box the shape must contain; equals the whole node for card archetypes. */
  contentWidth: number;
  contentHeight: number;
  warnings: string[];
  shrunkToMin: boolean;
}

/**
 * Greedy first-fit over stage boundaries (S8): a stage joins the current band while the
 * band still fits `maxBandWidth`, otherwise it opens the next one.
 */
export function planBands(
  stages: BandStageSpec[],
  maxBandWidth: number,
): { ok: true; bands: string[][] } | { ok: false; tooWideStageIndex: number } | { ok: false; bandCount: number } {
  const fixed = LANE_HEADER_WIDTH + LANE_PADDING * 2;
  if (fixed + NODE_WIDTH > maxBandWidth) {
    return { ok: false, tooWideStageIndex: 0 };
  }
  const bands: string[][] = [];
  let current: string[] = [];
  for (const stage of stages) {
    const candidate = current.length + 1;
    const width = fixed + candidate * NODE_WIDTH + (candidate - 1) * STAGE_GAP;
    if (width > maxBandWidth && current.length > 0) {
      bands.push(current);
      current = [stage.id];
      continue;
    }
    current.push(stage.id);
  }
  if (current.length > 0) {
    bands.push(current);
  }
  if (bands.length > MAX_BANDS) {
    return { ok: false, bandCount: bands.length };
  }
  return { ok: true, bands };
}

export function renderBandLayout(
  scene: Scene,
  spec: NormalizedBandFlowSpec,
): BandLayoutResult {
  const palette = resolveSemanticPalette(spec.palette);
  const plan = planBands(spec.stages, spec.layout.maxBandWidth);
  if (!plan.ok) {
    return { ok: false, diagnostics: [bandPlanDiagnostic(plan, spec)] };
  }

  const metrics = scene.textMetrics === "approximate" ? undefined : scene.textMetrics;
  const measured = spec.nodes.map((node, index) => measureNode(node, index, metrics));
  const byCell = groupByCell(measured);
  const stageBand = new Map<string, number>();
  for (const [bandIndex, stageIds] of plan.bands.entries()) {
    for (const stageId of stageIds) {
      stageBand.set(stageId, bandIndex);
    }
  }

  const titleElement = scene.text(BOARD_X, TITLE_Y, spec.title, {
    size: 28,
    color: palette.swimlane.primary,
    width: spec.layout.maxBandWidth - BOARD_X,
    textRole: "title",
  });
  mergeElementMeta(titleElement, { role: "default" });
  const titleElements = [titleElement];
  if (spec.subtitle) {
    const subtitleElement = scene.text(BOARD_X, TITLE_Y + 40, spec.subtitle, {
      size: 15,
      color: palette.swimlane.neutral,
      width: spec.layout.maxBandWidth - BOARD_X,
    });
    mergeElementMeta(subtitleElement, { role: "note" });
    titleElements.push(subtitleElement);
  }

  const metadata: BandDiagramBuildMetadata = {
    template: "flow.band",
    bands: [],
    lanes: spec.lanes.map((lane, index) => ({
      id: lane.id,
      path: `$.lanes[${index}]`,
      instances: [],
    })),
    stages: [],
    nodes: [],
    title: { bounds: boundsFor(titleElements), elementIds: titleElements.map(elementId) },
  };
  const nodeFrames = new Map<string, ElementLike>();
  const nodeBounds = new Map<string, Bounds>();
  const connectBlocks = new Map<string, PlacedBlock>();
  const nodeTextBounds = new Map<string, Bounds[]>();
  const chromeBounds: Bounds[] = [];
  const textWarnings = new Map<string, string[]>();
  const shrunkNodes = new Set<string>();
  const gridNodes = new Map<string, BandNodeGridPosition>();
  const gridBands: BandGridGeometry[] = [];

  let bandTop = BAND_TOP;
  for (const [bandIndex, stageIds] of plan.bands.entries()) {
    const stageX = new Map<string, number>();
    const stageColumns: Array<[number, number]> = [];
    for (const [localIndex, stageId] of stageIds.entries()) {
      const left = BOARD_X + LANE_HEADER_WIDTH + LANE_PADDING + localIndex * (NODE_WIDTH + STAGE_GAP);
      stageX.set(stageId, left);
      stageColumns.push([left, left + NODE_WIDTH]);
    }

    // S10: a lane with no nodes in this band is not drawn in this band.
    const bandLanes = spec.lanes.filter((lane) =>
      stageIds.some((stageId) => (byCell.get(cellKey(lane.id, stageId)) ?? []).length > 0)
    );

    const labelsTop = bandTop;
    for (const stageId of stageIds) {
      const stage = spec.stages.find((candidate) => candidate.id === stageId)!;
      const label = stage.label ?? stage.id;
      const stageLabel = scene.text(stageX.get(stageId)!, labelsTop, label, {
        size: 14,
        color: palette.swimlane.neutral,
        width: NODE_WIDTH,
        align: "center",
      });
      mergeElementMeta(stageLabel, { role: "note" });
      chromeBounds.push(elementBounds(stageLabel));
    }

    const laneRows: Array<[number, number]> = [];
    let laneTop = labelsTop + STAGE_LABEL_HEIGHT;
    for (const [laneIndex, lane] of bandLanes.entries()) {
      const cellHeights = stageIds.map((stageId) =>
        stackHeight(byCell.get(cellKey(lane.id, stageId)) ?? [])
      );
      const laneHeight = Math.max(LANE_MIN_HEIGHT, ...cellHeights) + LANE_PADDING;
      laneRows.push([laneTop, laneTop + laneHeight]);
      const laneCaption = scene.text(BOARD_X, laneTop + LANE_PADDING / 2, lane.label, {
        size: 14,
        color: palette.swimlane.neutral,
        width: LANE_HEADER_WIDTH,
        textRole: "title",
      });
      mergeElementMeta(laneCaption, { role: "note" });
      chromeBounds.push(elementBounds(laneCaption));
      const laneElements: ElementLike[] = [laneCaption];
      if (lane.sublabel) {
        const laneSubcaption = scene.text(BOARD_X, laneTop + LANE_PADDING / 2 + 22, lane.sublabel, {
          size: 12,
          color: palette.swimlane.neutral,
          width: LANE_HEADER_WIDTH,
        });
        mergeElementMeta(laneSubcaption, { role: "note" });
        chromeBounds.push(elementBounds(laneSubcaption));
        laneElements.push(laneSubcaption);
      }
      const laneDivider = scene.line(
        [
          [BOARD_X, laneTop],
          [BOARD_X + LANE_HEADER_WIDTH + LANE_PADDING * 2 + stageIds.length * NODE_WIDTH
            + (stageIds.length - 1) * STAGE_GAP, laneTop],
        ] as PointTuple[],
        { color: palette.swimlane.neutral, strokeWidth: 1, dashed: true },
      );
      mergeElementMeta(laneDivider, { role: "note" });
      laneElements.push(laneDivider);

      for (const [stageIndex, stageId] of stageIds.entries()) {
        const cell = byCell.get(cellKey(lane.id, stageId)) ?? [];
        let nodeTop = laneTop + LANE_PADDING / 2;
        for (const [cellIndex, node] of cell.entries()) {
          const placed = placeNode(scene, node, stageX.get(stageId)!, nodeTop, palette);
          nodeFrames.set(node.spec.id, placed.frame);
          nodeBounds.set(node.spec.id, placed.bounds);
          connectBlocks.set(
            node.spec.id,
            new PlacedBlock([placed.frame], elementBounds(placed.frame))
              .withBindingTarget(placed.frame),
          );
          nodeTextBounds.set(node.spec.id, placed.texts.map(elementBounds));
          gridNodes.set(node.spec.id, {
            band: bandIndex,
            laneIndex,
            stageIndex,
            cellIndex,
            cellCount: cell.length,
          });
          if (node.warnings.length > 0) {
            textWarnings.set(node.spec.id, node.warnings);
          }
          if (node.shrunkToMin) {
            shrunkNodes.add(node.spec.id);
          }
          metadata.nodes.push({
            id: node.spec.id,
            path: `$.nodes[${node.index}]`,
            band: bandIndex,
            bounds: placed.bounds,
            elementIds: placed.elements.map(elementId),
            frameElementId: elementId(placed.frame),
          });
          nodeTop += node.height + CELL_GAP;
        }
      }

      metadata.lanes.find((entry) => entry.id === lane.id)!.instances.push({
        band: bandIndex,
        bounds: new Bounds(
          BOARD_X,
          laneTop,
          LANE_HEADER_WIDTH + LANE_PADDING * 2 + stageIds.length * NODE_WIDTH
            + (stageIds.length - 1) * STAGE_GAP,
          laneHeight,
        ),
        elementIds: laneElements.map(elementId),
      });
      laneTop += laneHeight + LANE_GAP;
    }

    const bandBottom = laneTop - LANE_GAP;
    const bandBounds = new Bounds(
      BOARD_X,
      labelsTop,
      LANE_HEADER_WIDTH + LANE_PADDING * 2 + stageIds.length * NODE_WIDTH
        + (stageIds.length - 1) * STAGE_GAP,
      bandBottom - labelsTop,
    );
    const stageGutters: number[] = [];
    if (stageColumns.length > 0) {
      stageGutters.push(stageColumns[0][0] - LANE_PADDING / 2);
      for (let i = 1; i < stageColumns.length; i += 1) {
        stageGutters.push((stageColumns[i - 1][1] + stageColumns[i][0]) / 2);
      }
      stageGutters.push(stageColumns[stageColumns.length - 1][1] + LANE_PADDING);
    }
    const laneGutters: number[] = [];
    if (laneRows.length > 0) {
      laneGutters.push(laneRows[0][0]);
      for (let i = 1; i < laneRows.length; i += 1) {
        laneGutters.push((laneRows[i - 1][1] + laneRows[i][0]) / 2);
      }
      laneGutters.push(laneRows[laneRows.length - 1][1] + LANE_GAP / 2);
    }
    gridBands.push({
      band: bandIndex,
      bounds: bandBounds,
      stageColumns,
      stageGutters,
      laneRows,
      laneGutters,
    });
    metadata.bands.push({ index: bandIndex, bounds: bandBounds, stageIds: [...stageIds] });
    for (const stageId of stageIds) {
      const index = spec.stages.findIndex((stage) => stage.id === stageId);
      metadata.stages.push({
        id: stageId,
        path: `$.stages[${index}]`,
        band: bandIndex,
        bounds: new Bounds(stageX.get(stageId)!, labelsTop, NODE_WIDTH, bandBottom - labelsTop),
      });
    }
    bandTop = bandBottom + BAND_GAP;
  }

  // Placement walks bands and lanes; metadata is re-sorted into spec order so a reader
  // can scan it line by line against the spec they wrote (R2).
  metadata.stages.sort((left, right) => specIndex(left.path) - specIndex(right.path));
  metadata.nodes.sort((left, right) => specIndex(left.path) - specIndex(right.path));
  return {
    ok: true,
    rendered: {
      metadata,
      nodeFrames,
      nodeBounds,
      connectBlocks,
      nodeTextBounds,
      chromeBounds,
      textWarnings,
      shrunkNodes,
      grid: {
        nodes: gridNodes,
        bands: gridBands,
      },
    },
  };
}

function bandPlanDiagnostic(
  plan: { ok: false; tooWideStageIndex: number } | { ok: false; bandCount: number },
  spec: NormalizedBandFlowSpec,
): DiagramDiagnostic {
  if ("tooWideStageIndex" in plan) {
    return error(
      "STAGE_TOO_WIDE",
      `$.stages[${plan.tooWideStageIndex}]`,
      `a single stage column needs ${LANE_HEADER_WIDTH + LANE_PADDING * 2 + NODE_WIDTH}px but maxBandWidth is ${spec.layout.maxBandWidth}`,
      "Raise layout.maxBandWidth — one stage cannot be wrapped.",
    );
  }
  return error(
    "BAND_COUNT_EXCEEDED",
    "$.stages",
    `the ribbon wraps into ${plan.bandCount} bands, at most ${MAX_BANDS} stay readable`,
    "Split the flow into views or raise layout.maxBandWidth.",
  );
}

function measureNode(spec: BandNodeSpec, index: number, metrics: TextMetrics | undefined): MeasuredNode {
  if (spec.type === "actor" || spec.type === "decision") {
    return measureInscribedShape(spec, index, metrics);
  }
  const fitted = fitCard({
    metrics,
    id: spec.id,
    title: spec.title,
    width: NODE_WIDTH,
    titleSize: TITLE_SIZE,
    titleMinSize: TITLE_MIN_SIZE,
    titleMaxLines: 2,
    rowSize: DETAIL_SIZE,
    rowMinSize: DETAIL_MIN_SIZE,
    rowMaxLines: 2,
    rows: (spec.details ?? []).map((detail, detailIndex) => ({
      id: `${spec.id}.bullet[${detailIndex}]`,
      text: `- ${detail}`,
      size: DETAIL_SIZE,
      minSize: DETAIL_MIN_SIZE,
      maxLines: 2,
    })),
    iconId: spec.icon ?? null,
    iconSize: 36,
  });
  const shrunkToMin = (fitted.title?.fitted.size ?? TITLE_SIZE) <= TITLE_MIN_SIZE
    || fitted.rows.some((row) => row.fitted.size <= DETAIL_MIN_SIZE);
  const contentHeight = fitted.height;
  return {
    spec,
    index,
    contentWidth: NODE_WIDTH,
    contentHeight,
    width: NODE_WIDTH,
    height: Math.ceil(contentHeight),
    warnings: fitted.warnings,
    shrunkToMin,
  };
}

interface ShapeCandidate {
  contentWidth: number;
  contentHeight: number;
  outerHeight: number;
  overflowed: boolean;
  shrunkToMin: boolean;
  shrinkPenalty: number;
  warnings: string[];
}

/**
 * S6: size `actor` (ellipse) and `decision` (diamond) from their exact inscribed rectangle
 * rather than naive constant scaling. Sweeps candidate inner widths `w` and selects the
 * box `(w, h(w))` that keeps text readable while minimizing outer height `H` subject to:
 *   - diamond:  w/W + h/H <= SHAPE_MARGIN
 *   - ellipse:  (w/W)^2 + (h/H)^2 <= SHAPE_MARGIN^2
 */
function measureInscribedShape(
  spec: BandNodeSpec,
  index: number,
  metrics: TextMetrics | undefined,
): MeasuredNode {
  const isDiamond = spec.type === "decision";
  const minW = Math.round(NODE_WIDTH * (isDiamond ? DIAMOND_WIDTH_MIN_RATIO : ELLIPSE_WIDTH_MIN_RATIO));
  const maxW = Math.round(NODE_WIDTH * (isDiamond ? DIAMOND_WIDTH_MAX_RATIO : ELLIPSE_WIDTH_MAX_RATIO));
  const candidateWidths: number[] = [];
  for (let w = minW; w <= maxW; w += SHAPE_SWEEP_STEP) {
    candidateWidths.push(w);
  }
  if (candidateWidths[candidateWidths.length - 1] !== maxW) {
    candidateWidths.push(maxW);
  }

  const rows = shapeDetailRows(spec);
  let best: ShapeCandidate | undefined;
  for (const w of candidateWidths) {
    const fitted = fitCard({
      metrics,
      id: spec.id,
      title: spec.title,
      width: w,
      padding: SHAPE_PADDING,
      titleSize: TITLE_SIZE,
      titleMinSize: TITLE_MIN_SIZE,
      titleMaxLines: 2,
      rowSize: DETAIL_SIZE,
      rowMinSize: DETAIL_MIN_SIZE,
      rowMaxLines: 2,
      rowGap: SHAPE_ROW_GAP,
      rows,
      iconId: spec.icon ?? null,
      iconSize: 36,
    });
    const u = w / NODE_WIDTH;
    const denom = isDiamond
      ? SHAPE_MARGIN - u
      : Math.sqrt(SHAPE_MARGIN * SHAPE_MARGIN - u * u);
    const outerHeight = Math.ceil(fitted.height / denom);
    const titleSize = fitted.title?.fitted.size ?? TITLE_SIZE;
    const shrunkToMin = titleSize <= TITLE_MIN_SIZE
      || fitted.rows.some((row) => row.fitted.size <= DETAIL_MIN_SIZE);
    const shrinkPenalty = (TITLE_SIZE - titleSize)
      + fitted.rows.reduce((sum, row) => sum + (DETAIL_SIZE - row.fitted.size), 0);
    const candidate: ShapeCandidate = {
      contentWidth: w,
      contentHeight: fitted.height,
      outerHeight,
      overflowed: fitted.overflowed,
      shrunkToMin,
      shrinkPenalty,
      warnings: fitted.warnings,
    };
    if (!best || isBetterShapeCandidate(candidate, best)) {
      best = candidate;
    }
  }

  const chosen = best!;
  return {
    spec,
    index,
    contentWidth: chosen.contentWidth,
    contentHeight: chosen.contentHeight,
    width: NODE_WIDTH,
    height: chosen.outerHeight,
    warnings: chosen.warnings,
    shrunkToMin: chosen.shrunkToMin,
  };
}

function isBetterShapeCandidate(candidate: ShapeCandidate, current: ShapeCandidate): boolean {
  if (candidate.overflowed !== current.overflowed) {
    return !candidate.overflowed;
  }
  if (candidate.shrunkToMin !== current.shrunkToMin) {
    return !candidate.shrunkToMin;
  }
  if (candidate.shrinkPenalty !== current.shrinkPenalty) {
    return candidate.shrinkPenalty < current.shrinkPenalty;
  }
  if (candidate.outerHeight !== current.outerHeight) {
    return candidate.outerHeight < current.outerHeight;
  }
  return candidate.contentWidth > current.contentWidth;
}

function shapeDetailRows(spec: BandNodeSpec): ContentCardRow[] {
  return (spec.details ?? []).map((detail, detailIndex) => ({
    id: `${spec.id}.details[${detailIndex}]`,
    text: detail,
    size: DETAIL_SIZE,
    minSize: DETAIL_MIN_SIZE,
    maxLines: 2,
  }));
}

function groupByCell(measured: MeasuredNode[]): Map<string, MeasuredNode[]> {
  const cells = new Map<string, MeasuredNode[]>();
  for (const node of measured) {
    const key = cellKey(node.spec.lane, node.spec.stage);
    const bucket = cells.get(key) ?? [];
    bucket.push(node);
    cells.set(key, bucket);
  }
  return cells;
}

function cellKey(lane: string, stage: string): string {
  return `${lane}\u0000${stage}`;
}

function stackHeight(cell: MeasuredNode[]): number {
  if (cell.length === 0) {
    return 0;
  }
  return cell.reduce((total, node) => total + node.height, 0) + (cell.length - 1) * CELL_GAP;
}

interface PlacedBandNode {
  frame: ElementLike;
  elements: ElementLike[];
  texts: ElementLike[];
  bounds: Bounds;
}

function placeNode(
  scene: Scene,
  node: MeasuredNode,
  x: number,
  y: number,
  palette: ResolvedPalette,
): PlacedBandNode {
  const color = semanticStatusColor(palette, node.spec.status, archetypeColor(node.spec.type, palette));
  const backgroundColor = semanticStatusTint(palette, node.spec.status, archetypeTint(node.spec.type, palette));
  const nodeRole: ColorRole = node.spec.status
    ?? (node.spec.type === "actor" || node.spec.type === "artifact" ? "note" : "default");
  if (node.spec.type === "actor" || node.spec.type === "decision") {
    // The card is measured at content size and centred inside the outer shape, so the
    // text never leaves the ellipse/diamond it belongs to.
    const insetX = x + (node.width - node.contentWidth) / 2;
    const insetY = y + (node.height - node.contentHeight) / 2;
    const shape = node.spec.type === "actor"
      ? scene.ellipse(x, y, node.width, node.height, { color, strokeWidth: 2, backgroundColor, fillStyle: "solid" })
      : scene.diamond(x, y, node.width, node.height, { color, strokeWidth: 2, backgroundColor, fillStyle: "solid" });
    const card = nodeCard(scene, {
      id: node.spec.id,
      title: node.spec.title,
      rows: shapeDetailRows(node.spec),
      iconId: node.spec.icon,
      x: insetX,
      y: insetY,
      width: node.contentWidth,
      padding: SHAPE_PADDING,
      titleSize: TITLE_SIZE,
      titleMinSize: TITLE_MIN_SIZE,
      titleMaxLines: 2,
      bulletSize: DETAIL_SIZE,
      bulletMaxLines: 2,
      bulletGap: SHAPE_ROW_GAP,
      color,
      bodyColor: palette.bodyText,
      align: "center",
    });
    if (card.icon && card.texts.length > 0) {
      const iconHeight = Number(card.icon.height) || 0;
      const titleHeight = Number(card.texts[0].height) || 0;
      if (iconHeight > titleHeight) {
        card.texts[0].y = Number(card.icon.y) + (iconHeight - titleHeight) / 2;
      }
    }
    // The measured card frame would double the outline inside the shape.
    scene.elements = scene.elements.filter((element) => element !== card.frame);
    applyCardRoleMeta(card, nodeRole);
    mergeElementMeta(shape, { role: nodeRole });
    const elements = [shape, ...card.block.elements.filter((element) => element !== card.frame)];
    // nodeCard registered the inset rectangle. Retarget that same binding to the
    // visible outline and keep the title, detail rows and icon in its hit area.
    const binding = scene.getBindings().find((item) => item.anchorId === card.frame.id)!;
    binding.anchorId = elementId(shape);
    binding.elementIds = elements.map(elementId);
    scene.group(elements);
    return {
      frame: shape,
      elements,
      texts: card.texts,
      bounds: new Bounds(x, y, node.width, node.height),
    };
  }

  const card = nodeCard(scene, {
    id: node.spec.id,
    title: node.spec.title,
    bullets: node.spec.details ?? [],
    iconId: node.spec.icon,
    x,
    y,
    width: node.width,
    color,
    backgroundColor,
    bodyColor: palette.bodyText,
  });
  // Measured card heights are fractional; a routed endpoint lands on the rounded edge
  // and would sit a floating-point hair outside its own binding target. Snapping the
  // frame outward to whole pixels keeps every endpoint inside the shape it binds to.
  const frameWidth = Math.ceil(Number(card.frame.width));
  const frameHeight = Math.ceil(Number(card.frame.height));
  card.frame.width = frameWidth;
  card.frame.height = frameHeight;
  applyCardRoleMeta(card, nodeRole);
  const elements = [...card.block.elements];
  if (node.spec.type === "artifact") {
    card.frame.strokeStyle = "dashed";
    card.frame.roundness = null;
    const fold = Math.min(DOG_EAR_SIZE, Math.floor(frameHeight / 4));
    const inset = 1;
    const top = y + inset;
    const right = x + frameWidth - inset;
    const dogEar = scene.line(
      [
        [right - fold, top],
        [right - fold, top + fold],
        [right, top + fold],
        [right - fold, top],
      ] as PointTuple[],
      {
        color,
        strokeWidth: 1,
        backgroundColor: DOG_EAR_FILL,
        fillStyle: "solid",
        roundness: null,
      },
    );
    mergeElementMeta(dogEar, { role: nodeRole });
    elements.push(dogEar);
  }
  scene.group(elements);
  return {
    frame: card.frame,
    elements,
    texts: card.texts,
    bounds: new Bounds(x, y, frameWidth, frameHeight),
  };
}

function archetypeColor(type: BandNodeType, palette: ResolvedPalette): string {
  switch (type) {
    case "actor":
      return palette.swimlane.neutral;
    case "decision":
      return palette.swimlane.accent;
    case "artifact":
      return palette.swimlane.text;
    default:
      return palette.swimlane.primary;
  }
}

function archetypeTint(type: BandNodeType, palette: ResolvedPalette): string {
  switch (type) {
    case "actor":
      return palette.surface.actor;
    case "decision":
      return palette.surface.decision;
    case "artifact":
      return palette.surface.artifact;
    case "agent":
      return palette.surface.agent;
    default:
      return palette.surface.default;
  }
}

function elementId(element: ElementLike): string {
  return String(element.id);
}

function specIndex(path: string): number {
  const match = /\[(\d+)\]/u.exec(path);
  return match ? Number(match[1]) : 0;
}
