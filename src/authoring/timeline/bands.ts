import { Bounds, boundsFor, type ElementLike, PlacedBlock } from "../bounds.js";
import type { Scene } from "../scene.js";
import { MONOSPACE, measureText } from "../text.js";
import type { TimeBandsOptions, TimeSlice } from "./types.js";

const HEADER_HEIGHT = 32;
const DIVIDER_HEADER_TICK = 5;
const BAND_ALT_FILL = "#f1f5f9";
const BAND_ALT_OPACITY = 55;
const DIVIDER_COLOR = "#cbd5e1";
const HEADER_RULE_OPACITY = 85;
const DIVIDER_OPACITY = 65;
const GAP_LINE_COLOR = "#94a3b8";
const GAP_LINE_OPACITY = 55;
const LABEL_COLOR = "#0f172a";
const LABEL_SIZE = 11;
const LABEL_LINE_HEIGHT = 1.22;
const GAP_LABEL_COLOR = "#64748b";
const GAP_LABEL_SIZE = 10;
const GAP_LABEL_LINE_HEIGHT = 1.2;
const GAP_LABEL_SAFE_PAD = 6;
const BOUNDARY_EPS = 1e-3;

interface MeasuredSliceLabel {
  left: number;
  right: number;
  width: number;
  height: number;
  centerX: number;
}

/**
 * Draw elastic time-slice columns with subtle alternating fills, hairline
 * dividers, header labels, and +Nd missed-day ticks centered near boundaries.
 * `opts.y` is the top of the 32-unit header and `opts.height` is the full band height.
 */
export function timeBands(
  scene: Scene,
  slices: readonly TimeSlice[],
  opts: TimeBandsOptions,
): PlacedBlock {
  const y = opts.y ?? 0;
  if (typeof y !== "number" || !Number.isFinite(y)) {
    throw new Error(`timeBands requires a finite y coordinate (got ${String(opts.y)}).`);
  }
  if (typeof opts.height !== "number" || !Number.isFinite(opts.height) || opts.height < HEADER_HEIGHT) {
    throw new Error(`timeBands requires height >= ${HEADER_HEIGHT} (got ${String(opts.height)}).`);
  }
  if (!Array.isArray(slices)) {
    throw new Error("timeBands requires an array of TimeSlice items.");
  }
  for (let index = 0; index < slices.length; index += 1) {
    const slice = slices[index];
    if (
      typeof slice.x !== "number" || !Number.isFinite(slice.x)
      || typeof slice.width !== "number" || !Number.isFinite(slice.width) || slice.width <= 0
    ) {
      throw new Error(`timeBands slice[${index}] requires finite x and positive width.`);
    }
    if (
      slice.gapDays !== undefined
      && (typeof slice.gapDays !== "number" || !Number.isFinite(slice.gapDays) || slice.gapDays < 0)
    ) {
      throw new Error(`timeBands slice[${index}] gapDays must be a finite non-negative number.`);
    }
  }

  if (slices.length === 0) {
    return new PlacedBlock([], new Bounds(0, y, 0, opts.height));
  }

  const headerBottom = y + HEADER_HEIGHT;
  const bottom = y + opts.height;
  const bodyHeight = bottom - headerBottom;
  const elements: ElementLike[] = [];
  const metrics = scene.target === "excalidraw" ? undefined : scene.textMetrics;

  // 1. Subtle alternating slice fills below the header (paint beneath dividers and labels).
  if (bodyHeight > 0) {
    slices.forEach((slice, index) => {
      if (index % 2 === 1) {
        elements.push(scene.rect(slice.x, headerBottom, slice.width, bodyHeight, {
          color: "transparent",
          backgroundColor: BAND_ALT_FILL,
          fillStyle: "solid",
          strokeWidth: 0,
          opacity: BAND_ALT_OPACITY,
          roughness: 0,
          roundness: null,
        }));
      }
    });
  }

  // 2. Hairline header rule and vertical slice boundary dividers.
  const bandLeft = Math.min(...slices.map((slice) => slice.x));
  const bandRight = Math.max(...slices.map((slice) => slice.x + slice.width));
  elements.push(scene.line([[bandLeft, headerBottom], [bandRight, headerBottom]], {
    color: DIVIDER_COLOR,
    strokeWidth: 1,
    opacity: HEADER_RULE_OPACITY,
    roughness: 0,
    roundness: null,
  }));

  const dividerXs: number[] = [];
  for (const slice of slices) {
    addDistinctX(dividerXs, slice.x);
    addDistinctX(dividerXs, slice.x + slice.width);
  }
  const dividerTop = Math.max(y, headerBottom - DIVIDER_HEADER_TICK);
  for (const x of dividerXs) {
    elements.push(scene.line([[x, dividerTop], [x, bottom]], {
      color: DIVIDER_COLOR,
      strokeWidth: 1,
      opacity: DIVIDER_OPACITY,
      roughness: 0,
      roundness: null,
    }));
  }

  // 3. Slice header labels centered within each slice column.
  const measuredLabels: MeasuredSliceLabel[] = slices.map((slice) => {
    const centerX = slice.x + slice.width / 2;
    const text = slice.label ?? "";
    const box = measureText(text, {
      size: LABEL_SIZE,
      family: MONOSPACE,
      lineHeight: LABEL_LINE_HEIGHT,
      metrics,
    });
    return {
      left: centerX - box.width / 2,
      right: centerX + box.width / 2,
      width: box.width,
      height: box.height,
      centerX,
    };
  });

  slices.forEach((slice, index) => {
    if (!slice.label) return;
    const layout = measuredLabels[index];
    const labelY = y + Math.max(2, (HEADER_HEIGHT - layout.height) / 2);
    elements.push(scene.text(layout.left, labelY, slice.label, {
      size: LABEL_SIZE,
      family: MONOSPACE,
      lineHeight: LABEL_LINE_HEIGHT,
      align: "center",
      color: LABEL_COLOR,
      textRole: "title",
    }));
  });

  // 4. Missed-day (+Nd) ticks centered near slice boundaries with safe label spacing.
  slices.forEach((slice, index) => {
    const gapDays = slice.gapDays !== undefined ? Math.round(slice.gapDays) : 0;
    if (gapDays <= 0) return;

    const prev = index > 0 ? slices[index - 1] : undefined;
    const prevRight = prev ? prev.x + prev.width : slice.x;
    const gapSpan = prev ? slice.x - prevRight : 0;
    const boundaryCenterX = gapSpan > 1 ? (prevRight + slice.x) / 2 : slice.x;

    if (gapSpan > 1 && bodyHeight > 6) {
      elements.push(scene.line([[boundaryCenterX, headerBottom + 4], [boundaryCenterX, bottom]], {
        color: GAP_LINE_COLOR,
        strokeWidth: 1,
        dashed: true,
        opacity: GAP_LINE_OPACITY,
        roughness: 0,
        roundness: null,
      }));
    }

    const tickLabel = `+${gapDays}d`;
    const tickBox = measureText(tickLabel, {
      size: GAP_LABEL_SIZE,
      family: MONOSPACE,
      lineHeight: GAP_LABEL_LINE_HEIGHT,
      metrics,
    });

    const leftLimit = prev && prev.label
      ? measuredLabels[index - 1].right + GAP_LABEL_SAFE_PAD
      : -Infinity;
    const rightLimit = slice.label
      ? measuredLabels[index].left - GAP_LABEL_SAFE_PAD
      : Infinity;

    const minCenterX = leftLimit + tickBox.width / 2;
    const maxCenterX = rightLimit - tickBox.width / 2;
    const fitsInHeader = minCenterX <= maxCenterX;
    const tickCenterX = fitsInHeader
      ? clamp(boundaryCenterX, minCenterX, maxCenterX)
      : boundaryCenterX;
    const tickY = fitsInHeader
      ? y + Math.max(2, (HEADER_HEIGHT - tickBox.height) / 2)
      : bodyHeight >= tickBox.height + 4
        ? headerBottom + 3
        : y + 1;

    elements.push(scene.text(tickCenterX - tickBox.width / 2, tickY, tickLabel, {
      size: GAP_LABEL_SIZE,
      family: MONOSPACE,
      lineHeight: GAP_LABEL_LINE_HEIGHT,
      align: "center",
      color: GAP_LABEL_COLOR,
      textRole: "note",
    }));
  });

  const contentBounds = boundsFor(elements);
  const left = Math.min(bandLeft, contentBounds.left);
  const top = Math.min(y, contentBounds.top);
  const right = Math.max(bandRight, contentBounds.right);
  const fullBottom = Math.max(bottom, contentBounds.bottom);
  return new PlacedBlock(elements, new Bounds(left, top, right - left, fullBottom - top));
}

function addDistinctX(xs: number[], value: number): void {
  if (!xs.some((existing) => Math.abs(existing - value) <= BOUNDARY_EPS)) {
    xs.push(value);
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
