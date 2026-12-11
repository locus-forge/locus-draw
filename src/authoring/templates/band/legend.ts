// Auto legend for `flow.band`. Contract: docs/system-design/flow-band/flow-band.md
// — B5, S11. The author says `"auto"` or `"none"`; what goes in and where it sits is the
// engine's call, because the composition is derivable from what the diagram actually uses.
import type { ColorRole } from "../../colors.js";
import { mergeElementMeta } from "../../htmlMeta.js";
import { EXCALIFONT, Scene } from "../../scene.js";
import { Bounds, ElementLike, PlacedBlock, PointTuple, boundsFor } from "../../bounds.js";
import { resolveSemanticPalette } from "../../palette.js";
import type { SemanticStatus } from "../../palette.js";
import {
  legend as renderMeasuredLegend,
  type LegendItem as MeasuredPrimitiveLegendItem,
} from "../../primitives.js";
import { measureText } from "../../text.js";
import {
  BAND_EDGE_KINDS,
  BAND_NODE_TYPES,
  BandEdgeKind,
  BandLocale,
  BandNodeType,
  MAX_MAX_BAND_WIDTH,
  NormalizedBandFlowSpec,
} from "./schema.js";

type ResolvedPalette = ReturnType<typeof resolveSemanticPalette>;

const LEGEND_GAP = 56;
const LEGEND_PADDING_X = 16;
const LEGEND_PADDING_Y = 12;
const LEGEND_TITLE_SIZE = 14;
const LEGEND_TITLE_HEIGHT = 24;
const LEGEND_LABEL_SIZE = 13;
const LEGEND_ROW_GAP = 10;
const LEGEND_SWATCH_WIDTH = 34;
const LEGEND_SWATCH_HEIGHT = 16;
const LEGEND_LABEL_GAP = 10;
const LEGEND_ITEM_GAP = 22;
const LEGEND_DEFAULT_MAX_WIDTH = 1200;
const LEGEND_MIN_INNER_WIDTH = 240;
const DOG_EAR_FILL = "#f1f5f9";
const DOG_EAR_FOLD = 5;
const DOG_EAR_INSET = 1;

const BAND_STATUSES: readonly SemanticStatus[] = ["added", "changed", "removed", "risk"];

interface LegendCopy {
  readonly heading: string;
  readonly nodeTypes: Readonly<Record<BandNodeType, string>>;
  readonly edgeKinds: Readonly<Record<BandEdgeKind, string>>;
  readonly statuses: Readonly<Record<SemanticStatus, string>>;
}

/** Standard wording lives in the library so two diagrams never name the same thing twice. */
const LEGEND_COPY: Readonly<Record<BandLocale, LegendCopy>> = {
  en: {
    heading: "Legend",
    nodeTypes: {
      actor: "External actor",
      agent: "Agent session",
      artifact: "Artifact",
      decision: "Decision",
      step: "Step",
    },
    edgeKinds: {
      primary: "Primary flow",
      provenance: "Provenance",
      feedback: "Feedback",
    },
    statuses: {
      added: "Added",
      changed: "Changed",
      removed: "Removed",
      risk: "Risk",
    },
  },
  ru: {
    heading: "Легенда",
    nodeTypes: {
      actor: "Внешний актор",
      agent: "Сессия агента",
      artifact: "Артефакт",
      decision: "Решение",
      step: "Шаг",
    },
    edgeKinds: {
      primary: "Основной поток",
      provenance: "Артефактная связь",
      feedback: "Возврат",
    },
    statuses: {
      added: "Добавлено",
      changed: "Изменено",
      removed: "Удалено",
      risk: "Риск",
    },
  },
};

type BandLegendItem =
  | { category: "node"; type: BandNodeType; label: string }
  | { category: "edge"; kind: BandEdgeKind; label: string }
  | { category: "status"; status: SemanticStatus; label: string };

export interface RenderedLegend {
  bounds: Bounds;
  elementIds: string[];
  entries: string[];
}

function resolveLegendCopy(locale: BandLocale | undefined): LegendCopy {
  return LEGEND_COPY[locale ?? "en"];
}

function legendItems(spec: NormalizedBandFlowSpec): BandLegendItem[] {
  const copy = resolveLegendCopy(spec.locale);
  const usedTypes = new Set(spec.nodes.map((node) => node.type));
  const usedKinds = new Set(spec.edges.map((edge) => edge.kind));
  const usedStatuses = new Set(
    spec.nodes.map((node) => node.status).filter((status): status is SemanticStatus => Boolean(status)),
  );
  return [
    ...BAND_NODE_TYPES
      .filter((type) => usedTypes.has(type))
      .map((type): BandLegendItem => ({ category: "node", type, label: copy.nodeTypes[type] })),
    ...BAND_EDGE_KINDS
      .filter((kind) => usedKinds.has(kind))
      .map((kind): BandLegendItem => ({ category: "edge", kind, label: copy.edgeKinds[kind] })),
    ...BAND_STATUSES
      .filter((status) => usedStatuses.has(status))
      .map((status): BandLegendItem => ({ category: "status", status, label: copy.statuses[status] })),
  ];
}

/**
 * S11: entries are the archetypes actually used (in enum order), then the edge kinds used,
 * then the statuses used. Nothing that does not appear in the diagram is explained.
 */
export function legendEntries(spec: NormalizedBandFlowSpec): string[] {
  return legendItems(spec).map((item) => item.label);
}

/**
 * Drawn as a compact horizontal wrapping strip under the last band rather than beside it:
 * a side legend competes with the ribbon for the scene width gate (E4), and a tall
 * single-column legend wastes vertical height below the diagram.
 *
 * Delegates item measurement, row packing, and label placement to the shared measured
 * `legend` primitive (`layout.legend`), wrapping its custom semantic-shape and native-arrow
 * swatches in `flow.band`'s dashed container and localized heading.
 */
export function renderBandLegend(
  scene: Scene,
  spec: NormalizedBandFlowSpec,
  bands: Array<{ bounds: Bounds }>,
  maxSceneWidth: number = MAX_MAX_BAND_WIDTH,
): RenderedLegend | undefined {
  if (spec.legend === "none") {
    return undefined;
  }
  const items = legendItems(spec);
  if (items.length === 0) {
    return undefined;
  }
  const entries = items.map((item) => item.label);
  const copy = resolveLegendCopy(spec.locale);
  const palette = resolveSemanticPalette(spec.palette);

  const last = bands[bands.length - 1]?.bounds;
  const x = last ? last.x : 64;
  const y = last ? last.y + last.height + LEGEND_GAP : 132;
  const maxWidth = Math.min(last ? last.width : LEGEND_DEFAULT_MAX_WIDTH, maxSceneWidth);
  const innerMaxWidth = Math.max(LEGEND_MIN_INNER_WIDTH, maxWidth - LEGEND_PADDING_X * 2);

  const primitiveItems: MeasuredPrimitiveLegendItem[] = items.map((item) => ({
    label: item.label,
    glyph: (targetScene, gx, gy) => swatchBlockForItem(targetScene, item, gx, gy, palette),
  }));

  const itemsX = x + LEGEND_PADDING_X;
  const itemsY = y + LEGEND_PADDING_Y + LEGEND_TITLE_HEIGHT;
  const itemsStartIndex = scene.elements.length;
  const itemsBlock = renderMeasuredLegend(scene, itemsX, itemsY, primitiveItems, {
    align: "left",
    direction: "horizontal",
    maxWidth: innerMaxWidth,
    frame: false,
    fontSize: LEGEND_LABEL_SIZE,
    labelColor: palette.swimlane.text,
    labelRole: "default",
    labelTextRole: "body",
    markerGap: LEGEND_LABEL_GAP,
    itemGap: LEGEND_ITEM_GAP,
    rowGap: LEGEND_ROW_GAP,
    group: false,
  });

  const titleWidth = Math.min(
    measureLegendHeadingWidth(scene, copy.heading, LEGEND_TITLE_SIZE) + 4,
    innerMaxWidth,
  );
  const contentWidth = Math.max(titleWidth, itemsBlock.bounds.width);
  const boxWidth = Math.min(maxSceneWidth, contentWidth + LEGEND_PADDING_X * 2);
  const boxHeight = (itemsBlock.bounds.bottom - y) + LEGEND_PADDING_Y;

  const legendFrame = scene.rect(x, y, boxWidth, boxHeight, {
    color: palette.swimlane.neutral,
    strokeWidth: 1,
    dashed: true,
  });
  mergeElementMeta(legendFrame, { role: "note" });
  const legendTitle = scene.text(x + LEGEND_PADDING_X, y + LEGEND_PADDING_Y, copy.heading, {
    size: LEGEND_TITLE_SIZE,
    color: palette.swimlane.primary,
    width: boxWidth - LEGEND_PADDING_X * 2,
    textRole: "title",
  });
  mergeElementMeta(legendTitle, { role: "default" });

  // Place frame and heading before the packed legend items in z-order so the frame sits behind swatches.
  scene.elements.splice(scene.elements.length - 2, 2);
  scene.elements.splice(itemsStartIndex, 0, legendFrame, legendTitle);

  const elements: ElementLike[] = [legendFrame, legendTitle, ...itemsBlock.elements];
  scene.group(elements);
  return {
    bounds: boundsFor(elements),
    elementIds: elements.map((element) => String(element.id)),
    entries,
  };
}

function measureLegendHeadingWidth(scene: Scene, text: string, size: number): number {
  const family = scene.textMetrics === "helvetica" ? 2 : EXCALIFONT;
  const measured = measureText(text, {
    size,
    family,
    metrics: scene.target === "excalidraw" ? undefined : scene.textMetrics,
  });
  return Math.ceil(measured.width);
}

function swatchBlockForItem(
  scene: Scene,
  item: BandLegendItem,
  x: number,
  y: number,
  palette: ResolvedPalette,
): PlacedBlock {
  const swatchBounds = new Bounds(x, y, LEGEND_SWATCH_WIDTH, LEGEND_SWATCH_HEIGHT);
  switch (item.category) {
    case "node":
      return new PlacedBlock(swatchForType(scene, item.type, x, y, palette), swatchBounds);
    case "edge":
      return new PlacedBlock([swatchForKind(scene, item.kind, x, y, palette)], swatchBounds);
    case "status": {
      const statusSwatch = scene.rect(x, y, LEGEND_SWATCH_WIDTH, LEGEND_SWATCH_HEIGHT, {
        color: palette.status[item.status],
        strokeWidth: 2,
        backgroundColor: palette.statusTint[item.status],
        fillStyle: "solid",
      });
      mergeElementMeta(statusSwatch, { role: item.status });
      return new PlacedBlock([statusSwatch], swatchBounds);
    }
  }
}

/** The swatch repeats the archetype's own shape and tint — the grammar is what the legend explains. */
function swatchForType(
  scene: Scene,
  type: BandNodeType,
  x: number,
  y: number,
  palette: ResolvedPalette,
): ElementLike[] {
  const color = palette.swimlane.primary;
  const cardStrokeWidth = scene.style === "handwritten" ? 2 : 1;
  const role: ColorRole = type === "actor" || type === "artifact" ? "note" : "default";
  let elements: ElementLike[];
  switch (type) {
    case "actor":
      elements = [scene.ellipse(x, y, LEGEND_SWATCH_WIDTH, LEGEND_SWATCH_HEIGHT, {
        color: palette.swimlane.neutral,
        strokeWidth: 2,
        backgroundColor: palette.surface.actor,
        fillStyle: "solid",
      })];
      break;
    case "decision":
      elements = [scene.diamond(x, y, LEGEND_SWATCH_WIDTH, LEGEND_SWATCH_HEIGHT, {
        color: palette.swimlane.accent,
        strokeWidth: 2,
        backgroundColor: palette.surface.decision,
        fillStyle: "solid",
      })];
      break;
    case "artifact": {
      const top = y + DOG_EAR_INSET;
      const right = x + LEGEND_SWATCH_WIDTH - DOG_EAR_INSET;
      elements = [
        scene.rect(x, y, LEGEND_SWATCH_WIDTH, LEGEND_SWATCH_HEIGHT, {
          color: palette.swimlane.text,
          strokeWidth: cardStrokeWidth,
          dashed: true,
          backgroundColor: palette.surface.artifact,
          fillStyle: "solid",
          roundness: null,
        }),
        scene.line(
          [
            [right - DOG_EAR_FOLD, top],
            [right - DOG_EAR_FOLD, top + DOG_EAR_FOLD],
            [right, top + DOG_EAR_FOLD],
            [right - DOG_EAR_FOLD, top],
          ] as PointTuple[],
          {
            color: palette.swimlane.text,
            strokeWidth: 1,
            backgroundColor: DOG_EAR_FILL,
            fillStyle: "solid",
            roundness: null,
          },
        ),
      ];
      break;
    }
    case "agent":
      elements = [scene.rect(x, y, LEGEND_SWATCH_WIDTH, LEGEND_SWATCH_HEIGHT, {
        color,
        strokeWidth: cardStrokeWidth,
        backgroundColor: palette.surface.agent,
        fillStyle: "solid",
      })];
      break;
    default:
      elements = [scene.rect(x, y, LEGEND_SWATCH_WIDTH, LEGEND_SWATCH_HEIGHT, {
        color,
        strokeWidth: cardStrokeWidth,
        backgroundColor: palette.surface.default,
        fillStyle: "solid",
      })];
      break;
  }
  for (const element of elements) {
    mergeElementMeta(element, { role });
  }
  return elements;
}

function swatchForKind(
  scene: Scene,
  kind: BandEdgeKind,
  x: number,
  y: number,
  palette: ResolvedPalette,
): ElementLike {
  const middle = y + LEGEND_SWATCH_HEIGHT / 2;
  const points: PointTuple[] = [[x, middle], [x + LEGEND_SWATCH_WIDTH, middle]];
  let arrow: ElementLike;
  switch (kind) {
    case "provenance":
      arrow = scene.arrow(points, { color: palette.swimlane.neutral, strokeWidth: 1, dashed: true });
      mergeElementMeta(arrow, { role: "note" });
      return arrow;
    case "feedback":
      arrow = scene.arrow(points, { color: palette.swimlane.accent, strokeWidth: 2, dashed: true });
      mergeElementMeta(arrow, { role: "default" });
      return arrow;
    default:
      arrow = scene.arrow(points, { color: palette.swimlane.primary, strokeWidth: 2 });
      mergeElementMeta(arrow, { role: "default" });
      return arrow;
  }
}
