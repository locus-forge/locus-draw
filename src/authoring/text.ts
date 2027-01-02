import type { Scene } from "./scene.js";
import { Bounds, ElementLike, PlacedBlock, boundsFor } from "./bounds.js";
import type { ColorRole } from "./colors.js";
import { setElementFitOverflow, type ElementTextRole } from "./htmlMeta.js";
import { fitText, FitTextOptions, FittedText, isMonospaceFamily, TextMetrics, textWidth } from "../card/text-fit.js";
export * from "../card/text-fit.js";

export const EXCALIFONT = 5;
export const MONOSPACE = 3;

export function measureText(
  content: string,
  options: { size?: number; width?: number | null; family?: number; lineHeight?: number; metrics?: TextMetrics } = {},
): Bounds {
  if (typeof options !== "object" || options === null || Array.isArray(options)) {
    const actual = options === null ? "null" : Array.isArray(options) ? "array" : `${typeof options} (${String(options)})`;
    throw new TypeError(
      `measureText(content, options) expects an options object such as { size: 14, metrics: "handwritten" }, got ${actual}.`,
    );
  }
  const size = options.size ?? 18;
  const lineHeight = options.lineHeight ?? 1.22;
  const lines = content.split("\n");
  const fixedWidth = options.width ?? null;
  const measuredWidth = fixedWidth ?? (
    isMonospaceFamily(options.family) || (options.metrics && options.metrics !== "approximate")
      ? textWidth(content, size, options.metrics ?? "approximate", options.family)
      : Math.max(...lines.map((line) => line.length), 0) * size * 0.62
  );
  return new Bounds(0, 0, measuredWidth, lines.length * size * lineHeight);
}

export interface TextBoxOptions extends FitTextOptions {
  color?: string;
  align?: string;
  valign?: string;
  textRole?: ElementTextRole;
  role?: ColorRole;
}

export interface PlacedTextBox {
  element: ElementLike;
  block: PlacedBlock;
  bounds: Bounds;
  fitted: FittedText;
  overflowed: boolean;
  warnings: string[];
}

export function textBox(scene: Scene, x: number, y: number, content: string, options: TextBoxOptions): PlacedTextBox {
  const width = options.width;
  const family = options.family;
  const fitted = fitText(content, {
    width,
    maxLines: options.maxLines,
    size: options.size,
    minSize: options.minSize,
    lineHeight: options.lineHeight,
    overflow: options.overflow,
    id: options.id,
    family,
    metrics: options.metrics ?? (scene.textMetrics === "approximate" ? undefined : scene.textMetrics),
    balanceLines: options.balanceLines,
  });
  const element = scene.text(x, y, fitted.text, {
    size: fitted.size,
    color: options.color,
    width,
    align: options.align,
    valign: options.valign,
    family,
    lineHeight: fitted.lineHeight,
    textRole: options.textRole,
    role: options.role,
  });
  if (fitted.overflowed) {
    setElementFitOverflow(element, { id: options.id ?? "textBox", warnings: fitted.warnings });
  }
  const block = new PlacedBlock([element], boundsFor([element]));
  return { element, block, bounds: block.bounds, fitted, overflowed: fitted.overflowed, warnings: fitted.warnings };
}

export const text_box = textBox;
