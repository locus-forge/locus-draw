import { rgb } from "d3-color";
import { EXCALIFONT, MONOSPACE, textWidth, isMonospaceFamily, type TextMetrics } from "../text.js";
import {
  Bounds,
  PlacedBlock,
  REFRESH_BLOCK_BOUNDS,
  TRANSLATE_BLOCK,
  boundsFor,
  translate,
  elementBounds,
  type ElementLike,
  type PointTuple,
} from "../bounds.js";
import { resolveColor } from "../colors.js";
import { mergeElementMeta } from "../htmlMeta.js";
import type { Scene } from "../scene.js";
import { bindTimelineNode } from "./metadata.js";
import type {
  DotNodeOptions,
  DotNodeResult,
  Footprint,
  TimelinePort,
  TimelineStatus,
} from "./types.js";

const DEFAULT_DOT_COLOR = "#2563eb";
const LABEL_COLOR = "#0f172a";
const KILLED_LABEL_COLOR = "#64748b";
const PLANNED_LABEL_COLOR = "#475569";
const SUBLABEL_COLOR = "#64748b";

const DEFAULT_CHAIN_RADIUS = 6;
const DEFAULT_MERGE_RADIUS = 7;
const SANS_FAMILY = 2;
const LABEL_FONT_SIZE = 13;
const LABEL_LINE_HEIGHT = 1.2;
const SUBLABEL_FONT_SIZE = 11;
const SUBLABEL_LINE_HEIGHT = 1.2;
const TEXT_WIDTH_SLACK = 8;
const LABEL_SUB_GAP = 2;
const LABEL_GAP_Y = 7;
const LABEL_GAP_X = 8;
const DEAD_END_GAP = 2;
const DEAD_END_STEM = 8;
const DEAD_END_AFTER_LABEL_GAP = 4;
const DEAD_END_AFTER_LABEL_STEM = 7;

export const FORK_ROW_DOT_RADIUS = 5;
export const ROW_ANCHOR_RIGHT_PAD = 6;
export const TIMELINE_LINE_WIDTH = 1.5;

const KIND_DEFAULT_COLORS: Record<string, string> = {
  experiment: "#2563eb",
  improvement: "#0d9488",
  milestone: "#7c3aed",
  infra: "#d97706",
  decision: "#db2777",
  idea: "#64748b",
};

const VALID_STATUSES = new Set<TimelineStatus>([
  "accepted",
  "done",
  "active",
  "inconclusive",
  "killed",
  "planned",
]);

const VALID_PLACEMENTS = new Set<"above" | "below" | "right">([
  "above",
  "below",
  "right",
]);

export interface MeasuredTextBox {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  size: number;
  family: number;
  lineHeight: number;
  align: "left" | "center";
  color: string;
}

export interface DotLayout {
  radius: number;
  status: TimelineStatus;
  color: string;
  merge: boolean;
  deadEnd: boolean;
  placement: "above" | "below" | "right";
  mergeRadius: number;
  haloRadius: number;
  glyphRadius: number;
  capStartX: number;
  capEndX: number;
  capHalfHeight: number;
  labelBox: MeasuredTextBox | null;
  sublabelBox: MeasuredTextBox | null;
  labelBounds: Bounds | null;
  footprint: Footprint;
}

export interface BuiltDotVisuals {
  elements: ElementLike[];
  dot: ElementLike;
  labelBounds?: Bounds;
}

export function validatePoint(label: string, point: PointTuple): void {
  if (
    !Array.isArray(point)
    || point.length < 2
    || typeof point[0] !== "number"
    || typeof point[1] !== "number"
    || !Number.isFinite(point[0])
    || !Number.isFinite(point[1])
  ) {
    throw new Error(`${label} requires a finite [x, y] tuple.`);
  }
}

export function validateDotOptions(opts: DotNodeOptions, context: string): void {
  if (opts.radius !== undefined && (typeof opts.radius !== "number" || !Number.isFinite(opts.radius) || opts.radius <= 0)) {
    throw new Error(`${context} requires a finite positive radius (got ${String(opts.radius)}).`);
  }
  if (opts.status !== undefined && !VALID_STATUSES.has(opts.status)) {
    throw new Error(`${context} received unsupported status '${String(opts.status)}'.`);
  }
  if (opts.labelPlacement !== undefined && !VALID_PLACEMENTS.has(opts.labelPlacement)) {
    throw new Error(`${context} received unsupported labelPlacement '${String(opts.labelPlacement)}'.`);
  }
}

export function resolveTimelineColor(color?: string, kind?: string): string {
  if (color && color.trim().length > 0) {
    return resolveColor(color.trim(), DEFAULT_DOT_COLOR);
  }
  if (kind) {
    const mapped = KIND_DEFAULT_COLORS[kind.trim().toLowerCase()];
    if (typeof mapped === "string") return mapped;
  }
  return DEFAULT_DOT_COLOR;
}

function tintFill(paint: string): string {
  const parsed = rgb(paint);
  if (!parsed.displayable()) return "#e2e8f0";
  const blend = (channel: number) => Math.round(255 * 0.78 + channel * 0.22);
  return rgb(blend(parsed.r), blend(parsed.g), blend(parsed.b)).formatHex();
}

function measureTimelineText(
  scene: Scene,
  content: string,
  size: number,
  requestedFamily: number,
  lineHeight: number,
  bold: boolean,
): { width: number; height: number } {
  const effectiveFamily = scene.style === "handwritten" && !isMonospaceFamily(requestedFamily)
    ? EXCALIFONT
    : requestedFamily;
  const metrics: TextMetrics = isMonospaceFamily(effectiveFamily)
    ? "monospace"
    : effectiveFamily === 1 || effectiveFamily === EXCALIFONT
      ? "handwritten"
      : "helvetica";
  const rawWidth = textWidth(content, size, metrics, effectiveFamily);
  const scaledWidth = bold ? rawWidth * 1.05 : rawWidth;
  const lines = content.split("\n");
  return {
    width: Math.ceil(scaledWidth) + TEXT_WIDTH_SLACK,
    height: lines.length * size * lineHeight,
  };
}

function labelColorForStatus(status: TimelineStatus): string {
  if (status === "killed") return KILLED_LABEL_COLOR;
  if (status === "planned") return PLANNED_LABEL_COLOR;
  return LABEL_COLOR;
}

function resolveLabelText(opts: DotNodeOptions): string {
  const raw = opts.label !== undefined ? opts.label : opts.title ?? "";
  return raw.trim();
}

export function computeDotLayout(
  scene: Scene,
  opts: DotNodeOptions = {},
  defaultRadius?: number,
  minRightLabelLeft?: number,
): DotLayout {
  validateDotOptions(opts, "dotNode");
  const merge = Boolean(opts.merge);
  const deadEnd = Boolean(opts.deadEnd);
  const status: TimelineStatus = opts.status ?? "done";
  const placement = opts.labelPlacement ?? "above";
  const color = resolveTimelineColor(opts.color, opts.kind);
  const radius = opts.radius ?? defaultRadius ?? (merge ? DEFAULT_MERGE_RADIUS : DEFAULT_CHAIN_RADIUS);

  const mergeRadius = merge ? radius + 4 : 0;
  const haloRadius = status === "active"
    ? Math.max(radius + 4.5, mergeRadius > 0 ? mergeRadius + 1.5 : 0)
    : 0;
  const glyphRadius = Math.max(radius + 1, mergeRadius > 0 ? mergeRadius + 0.75 : 0, haloRadius);

  const labelText = resolveLabelText(opts);
  const sublabelText = (opts.sublabel ?? "").trim();

  const labelMeasure = labelText
    ? measureTimelineText(scene, labelText, LABEL_FONT_SIZE, SANS_FAMILY, LABEL_LINE_HEIGHT, true)
    : null;
  const subMeasure = sublabelText
    ? measureTimelineText(scene, sublabelText, SUBLABEL_FONT_SIZE, MONOSPACE, SUBLABEL_LINE_HEIGHT, false)
    : null;

  let labelBox: MeasuredTextBox | null = null;
  let sublabelBox: MeasuredTextBox | null = null;
  let labelBounds: Bounds | null = null;

  if (labelMeasure || subMeasure) {
    const blockW = Math.max(labelMeasure?.width ?? 0, subMeasure?.width ?? 0);
    const blockH = (labelMeasure?.height ?? 0)
      + (labelMeasure && subMeasure ? LABEL_SUB_GAP : 0)
      + (subMeasure?.height ?? 0);

    const right = placement === "right";
    const labelLeft = Math.max(glyphRadius + LABEL_GAP_X, minRightLabelLeft ?? 0);
    const x = (width: number) => right ? labelLeft : -width / 2;
    const top = right ? -blockH / 2
      : placement === "above" ? -glyphRadius - LABEL_GAP_Y - blockH : glyphRadius + LABEL_GAP_Y;
    const align = right ? "left" : "center";
    labelBounds = new Bounds(x(blockW), top, blockW, blockH);
    if (labelMeasure) {
      labelBox = {
        ...labelMeasure, text: labelText, x: x(labelMeasure.width), y: top,
        size: LABEL_FONT_SIZE, family: SANS_FAMILY, lineHeight: LABEL_LINE_HEIGHT,
        align, color: labelColorForStatus(status),
      };
    }
    if (subMeasure) {
      sublabelBox = {
        ...subMeasure, text: sublabelText, x: x(subMeasure.width),
        y: top + (labelMeasure ? labelMeasure.height + LABEL_SUB_GAP : 0),
        size: SUBLABEL_FONT_SIZE, family: MONOSPACE, lineHeight: SUBLABEL_LINE_HEIGHT,
        align, color: SUBLABEL_COLOR,
      };
    }
  }

  const capHalfHeight = deadEnd ? Math.max(4, Math.round(radius * 0.65)) : 0;
  let capStartX = 0;
  let capEndX = 0;
  if (deadEnd) {
    if (placement === "right" && labelBounds) {
      capStartX = labelBounds.right + DEAD_END_AFTER_LABEL_GAP;
      capEndX = capStartX + DEAD_END_AFTER_LABEL_STEM;
    } else {
      capStartX = Math.max(radius, mergeRadius) + DEAD_END_GAP;
      capEndX = capStartX + DEAD_END_STEM;
    }
  }

  const left = Math.max(glyphRadius, labelBounds ? Math.max(0, -labelBounds.left) : 0);
  const right = Math.max(
    glyphRadius,
    deadEnd ? capEndX + 1 : 0,
    labelBounds ? Math.max(0, labelBounds.right) : 0,
  );
  const above = Math.max(
    glyphRadius,
    capHalfHeight,
    labelBounds ? Math.max(0, -labelBounds.top) : 0,
  );
  const below = Math.max(
    glyphRadius,
    capHalfHeight,
    labelBounds ? Math.max(0, labelBounds.bottom) : 0,
  );

  return {
    radius,
    status,
    color,
    merge,
    deadEnd,
    placement,
    mergeRadius,
    haloRadius,
    glyphRadius,
    capStartX,
    capEndX,
    capHalfHeight,
    labelBox,
    sublabelBox,
    labelBounds,
    footprint: { left, right, above, below },
  };
}

export function buildDotVisuals(
  scene: Scene,
  at: PointTuple,
  layout: DotLayout,
): BuiltDotVisuals {
  const [cx, cy] = at;
  const { radius: r, status, color, merge, deadEnd, mergeRadius, haloRadius } = layout;
  const surface = scene.background || "#ffffff";
  const elements: ElementLike[] = [];

  if (haloRadius > 0) {
    const halo = scene.ellipse(cx - haloRadius, cy - haloRadius, haloRadius * 2, haloRadius * 2, {
      color: "transparent",
      backgroundColor: color,
      fillStyle: "solid",
      strokeWidth: 0,
      opacity: 22,
      roughness: 0,
    });
    mergeElementMeta(halo, { solidFill: true });
    elements.push(halo);
  }

  if (merge && mergeRadius > 0) {
    const ring = scene.ellipse(cx - mergeRadius, cy - mergeRadius, mergeRadius * 2, mergeRadius * 2, {
      color,
      backgroundColor: "transparent",
      fillStyle: "solid",
      strokeWidth: 1.35,
      opacity: 65,
      roughness: 0,
    });
    elements.push(ring);
  }

  const filled = status === "accepted" || status === "done" || status === "active";
  const dot = scene.ellipse(cx - r, cy - r, r * 2, r * 2, {
    color,
    backgroundColor: filled ? color : status === "inconclusive" ? tintFill(color) : surface,
    fillStyle: "solid",
    strokeWidth: status === "inconclusive" ? 1.8 : status === "killed" ? 1.6 : TIMELINE_LINE_WIDTH,
    dashed: status === "planned",
    opacity: status === "killed" ? 82 : 100,
    roughness: 0,
  });
  if (filled) mergeElementMeta(dot, { solidFill: true });
  elements.push(dot);

  if (status === "accepted" || status === "killed") {
    const accepted = status === "accepted";
    const pinR = accepted ? Math.max(1.8, r * 0.34) : Math.max(1.3, r * 0.24);
    const pin = scene.ellipse(cx - pinR, cy - pinR, pinR * 2, pinR * 2, {
      color: "transparent", backgroundColor: accepted ? surface : color, fillStyle: "solid",
      strokeWidth: 0, opacity: accepted ? 100 : 45, roughness: 0,
    });
    if (!accepted) mergeElementMeta(pin, { solidFill: true });
    elements.push(pin);
  }

  if (deadEnd) {
    const stem = scene.line([[cx + layout.capStartX, cy], [cx + layout.capEndX, cy]], {
      color,
      strokeWidth: 1.35,
      opacity: 55,
      roughness: 0,
      roundness: null,
    });
    const cap = scene.line(
      [[cx + layout.capEndX, cy - layout.capHalfHeight], [cx + layout.capEndX, cy + layout.capHalfHeight]],
      {
        color,
        strokeWidth: 1.5,
        opacity: 68,
        roughness: 0,
        roundness: null,
      },
    );
    elements.push(stem, cap);
  }

  const textElements: ElementLike[] = [];
  for (const box of [layout.labelBox, layout.sublabelBox]) {
    if (!box) continue;
    const { x, y, text, size, color, width, align, family, lineHeight } = box;
    textElements.push(scene.text(cx + x, cy + y, text, {
      size, color, width, align, family, lineHeight,
      textRole: box === layout.labelBox ? "title" : "code",
    }));
  }
  elements.push(...textElements);
  const labelBounds = textElements.length > 0 ? boundsFor(textElements) : undefined;
  return { elements, dot, labelBounds };
}

function shiftPoint(point: PointTuple, dx: number, dy: number): PointTuple {
  return [point[0] + dx, point[1] + dy];
}

function shiftBounds(bounds: Bounds, dx: number, dy: number): Bounds {
  return new Bounds(bounds.x + dx, bounds.y + dy, bounds.width, bounds.height);
}

function shiftPortMetadata(port: TimelinePort, dx: number, dy: number): void {
  port.point = shiftPoint(port.point, dx, dy);
  if (port.via) {
    port.via = port.via.map((pt) => shiftPoint(pt, dx, dy));
  }
  port.anchor.bounds = boundsFor(port.anchor.elements);
}

export class TimelineDotBlock extends PlacedBlock implements DotNodeResult {
  center: PointTuple;
  entry: TimelinePort;
  exit: TimelinePort;
  dot: ElementLike;
  labelBounds?: Bounds;

  constructor(
    elements: ElementLike[],
    bounds: Bounds,
    init: {
      center: PointTuple;
      entry: TimelinePort;
      exit: TimelinePort;
      dot: ElementLike;
      bindingTarget: ElementLike;
      labelBounds?: Bounds;
    },
  ) {
    super(elements, bounds);
    this.center = [init.center[0], init.center[1]];
    this.entry = init.entry;
    this.exit = init.exit;
    this.dot = init.dot;
    this.labelBounds = init.labelBounds;
    this.withBindingTarget(init.bindingTarget);
  }

  /** Shift metadata when an enclosing block already translated `this.elements`. */
  shiftMetadata(dx: number, dy: number): void {
    this.bounds = shiftBounds(this.bounds, dx, dy);
    this.center = shiftPoint(this.center, dx, dy);
    if (this.labelBounds) {
      this.labelBounds = shiftBounds(this.labelBounds, dx, dy);
    }
    shiftPortMetadata(this.entry, dx, dy);
    if (this.exit !== this.entry) {
      shiftPortMetadata(this.exit, dx, dy);
    }
  }

  translated(dx: number, dy: number): this {
    translate(this.elements, dx, dy);
    this.shiftMetadata(dx, dy);
    return this;
  }

  [TRANSLATE_BLOCK](dx: number, dy: number): this {
    return this.translated(dx, dy);
  }

  [REFRESH_BLOCK_BOUNDS](): void {
    super[REFRESH_BLOCK_BOUNDS]();
    const dotBox = elementBounds(this.dot);
    const dx = dotBox.centerX - this.center[0];
    const dy = dotBox.centerY - this.center[1];
    this.center = [dotBox.centerX, dotBox.centerY];
    if (dx !== 0 || dy !== 0) {
      if (this.labelBounds) {
        this.labelBounds = shiftBounds(this.labelBounds, dx, dy);
      }
      shiftPortMetadata(this.entry, dx, dy);
      if (this.exit !== this.entry) {
        shiftPortMetadata(this.exit, dx, dy);
      }
    } else {
      this.entry.anchor.bounds = boundsFor(this.entry.anchor.elements);
      this.exit.anchor.bounds = boundsFor(this.exit.anchor.elements);
    }
  }
}

/** Bind to the outside of a labeled row so outgoing lines never run under the text. */
export function rowAnchor(scene: Scene, left: number, right: number, cy: number, halfHeight: number): ElementLike {
  return scene.rect(left, cy - halfHeight, right - left, halfHeight * 2, {
    color: "transparent", backgroundColor: "transparent", fillStyle: "solid",
    strokeWidth: 0, roughness: 0, roundness: null,
  });
}

function nodeFootprint(layout: DotLayout): Footprint {
  const size = layout.footprint;
  return layout.placement === "right" && layout.labelBounds
    ? { ...size, right: size.right + ROW_ANCHOR_RIGHT_PAD }
    : size;
}

export function measureDotNode(scene: Scene, opts: DotNodeOptions = {}): Footprint {
  return nodeFootprint(computeDotLayout(scene, opts));
}

export function dotNode(scene: Scene, at: PointTuple, opts: DotNodeOptions = {}): DotNodeResult {
  validatePoint("dotNode", at);
  const layout = computeDotLayout(scene, opts);
  const { elements, dot, labelBounds } = buildDotVisuals(scene, at, layout);
  const dotBox = elementBounds(dot);
  const anchor = new PlacedBlock([dot], dotBox).withBindingTarget(dot);
  let exitAnchor = anchor;
  if (layout.placement === "right" && labelBounds) {
    const size = nodeFootprint(layout);
    const row = rowAnchor(scene, dotBox.left, at[0] + size.right, at[1], Math.max(size.above, size.below));
    elements.push(row);
    exitAnchor = new PlacedBlock([row], elementBounds(row)).withBindingTarget(row);
  }
  scene.group(elements);
  const entry: TimelinePort = {
    point: [dotBox.left, at[1]],
    anchor,
    ...(opts.id ? { id: opts.id } : {}),
  };
  const exit: TimelinePort = {
    point: [exitAnchor.bounds.right, at[1]],
    anchor: exitAnchor,
    ...(opts.id ? { id: opts.id } : {}),
  };

  const block = new TimelineDotBlock(elements, boundsFor(elements), {
    center: [at[0], at[1]],
    entry,
    exit,
    dot,
    bindingTarget: dot,
    labelBounds,
  });

  if (opts.id) {
    bindTimelineNode(block, opts);
  }

  return block;
}
