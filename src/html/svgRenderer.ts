import rough from "roughjs";
import type { Drawable, OpSet, Options } from "roughjs/bin/core.js";
import type { RoughGenerator } from "roughjs/bin/generator.js";
import type { PointTuple as Point } from "../authoring/bounds.js";
import { resolveColor, type ColorRole } from "../authoring/colors.js";
import type { Scene } from "../authoring/scene.js";
import { commonMarkVisibleText, parseCommonMarkBody } from "../markdown/index.js";
import { monospaceTextWidth, wrapMonospaceText } from "../card/text-fit.js";
import { renderedTextWidth, wrapNativeText } from "../presentation/cards/text.js";
import { resolveBindings } from "./bindings.js";
import { resolveHtmlColor } from "./color.js";
import {
  dedupePoints, normalizeScene, type Arrowhead, type NormalizedElement, type NormalizedImage, type NormalizedLine,
  type NormalizedShape, type NormalizedText,
} from "./normalize.js";
import { computeFoldAnalysis, type PaintedBox } from "./reflow.js";
import { escapeXml, namespaceSvgIds } from "./sanitize.js";
import type { HtmlDiagramArtifact, HtmlObjectDetails, HtmlRenderResult, HtmlThemeMode, RenderHtmlOptions } from "./types.js";

// Node ESM imports the CommonJS entry as an object.
const generator = (rough as typeof rough & { generator(): RoughGenerator }).generator();
type Transform = (point: Point) => Point;
type Segment = { end: Point; controls?: [Point, Point] };
type Path = { start: Point; segments: Segment[]; close?: boolean };
type Box = [number, number, number, number];
const attrs = (values: Record<string, string | number | undefined>) => Object.entries(values)
  .filter(([, value]) => value !== undefined)
  .map(([key, value]) => ` ${key}="${escapeXml(String(value))}"`).join("");
const pointText = ([x, y]: Point) => `${x} ${y}`;
const visible = (paint: string) => paint !== "none" && paint !== "transparent";

class Extents {
  left = Infinity;
  top = Infinity;
  right = -Infinity;
  bottom = -Infinity;

  add([x, y]: Point) {
    this.left = Math.min(this.left, x);
    this.top = Math.min(this.top, y);
    this.right = Math.max(this.right, x);
    this.bottom = Math.max(this.bottom, y);
  }

  include(bounds: Extents, radius = 0) {
    if (bounds.left === Infinity) return;
    this.add([bounds.left - radius, bounds.top - radius]);
    this.add([bounds.right + radius, bounds.bottom + radius]);
  }

  box(padding = 0, minimum = 1): Box {
    if (this.left === Infinity) return [-padding, -padding, Math.max(minimum, padding * 2), Math.max(minimum, padding * 2)];
    return [
      this.left - padding, this.top - padding,
      Math.max(minimum, this.right - this.left + 2 * padding),
      Math.max(minimum, this.bottom - this.top + 2 * padding),
    ];
  }
}

function linearPath(points: Point[], close = false): Path {
  return { start: points[0], segments: points.slice(1).map((end) => ({ end })), close };
}

function pathData({ start, segments, close }: Path) {
  const commands = segments.map(({ end, controls }) => controls
    ? `C${pointText(controls[0])} ${pointText(controls[1])} ${pointText(end)}`
    : `L${pointText(end)}`);
  return `M${pointText(start)}${commands.join("")}${close ? "Z" : ""}`;
}

function cubicExtrema(start: number, first: number, second: number, end: number) {
  const a = -start + 3 * first - 3 * second + end;
  const b = 2 * (start - 2 * first + second);
  const c = first - start;
  const discriminant = b * b - 4 * a * c;
  const roots = a === 0 ? (b ? [-c / b] : [])
    : discriminant < 0 ? []
    : [(-b + Math.sqrt(discriminant)) / (2 * a), (-b - Math.sqrt(discriminant)) / (2 * a)];
  return roots.filter((t) => t > 0 && t < 1).map((t) =>
    (1 - t) ** 3 * start + 3 * (1 - t) ** 2 * t * first + 3 * (1 - t) * t * t * second + t ** 3 * end);
}

function pathExtents(paths: Path[], transform: Transform): Extents {
  const bounds = new Extents();
  for (const { start, segments } of paths) {
    let previous = transform(start);
    bounds.add(previous);
    for (const segment of segments) {
      const end = transform(segment.end);
      bounds.add(end);
      if (segment.controls) {
        const [first, second] = segment.controls.map(transform);
        for (const x of cubicExtrema(previous[0], first[0], second[0], end[0])) bounds.add([x, end[1]]);
        for (const y of cubicExtrema(previous[1], first[1], second[1], end[1])) bounds.add([end[0], y]);
      }
      previous = end;
    }
  }
  return bounds;
}

const corners = (x: number, y: number, w: number, h: number): Point[] =>
  [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

function connectorPath(element: NormalizedLine, closedLine = false): Path {
  const points = dedupePoints(element.points);
  if (points.length < 3 || element.roundness?.type !== 2) {
    return linearPath(closedLine ? points.slice(0, -1) : points, closedLine);
  }
  // Convert the interpolating Catmull–Rom spline to SVG cubic segments.
  const segments = points.slice(1).map((end, index): Segment => {
    const start = points[index];
    const previous = points[index - 1] ?? start;
    const next = points[index + 2] ?? end;
    return {
      end,
      controls: [
        [start[0] + (end[0] - previous[0]) / 6, start[1] + (end[1] - previous[1]) / 6],
        [end[0] - (next[0] - start[0]) / 6, end[1] - (next[1] - start[1]) / 6],
      ],
    };
  });
  return { start: points[0], segments, close: closedLine };
}

function arrowhead(path: Path, kind: Arrowhead, start: boolean): Path | undefined {
  const segment = start ? path.segments[0] : path.segments.at(-1);
  if (!segment) return undefined;
  const previous = start ? path.start : path.segments.at(-2)?.end ?? path.start;
  const tip = start ? previous : segment.end;
  const otherEnd = start ? segment.end : previous;
  const tangent = segment.controls?.[start ? 0 : 1] ?? otherEnd;
  const dx = tangent[0] - tip[0];
  const dy = tangent[1] - tip[1];
  const distance = Math.hypot(dx, dy);
  if (distance === 0) return undefined;
  const length = Math.min(kind === "arrow" ? 25 : 15, Math.hypot(otherEnd[0] - tip[0], otherEnd[1] - tip[1]) / 2);
  // Work in the local tangent frame so both ends rotate with a bent connector.
  const at = (along: number, across: number): Point => [
    tip[0] + (along * dx - across * dy) / distance,
    tip[1] + (along * dy + across * dx) / distance,
  ];
  if (kind === "diamond" || kind === "diamond_outline") {
    return linearPath([tip, at(length / 2, length / 3), at(length, 0), at(length / 2, -length / 3)], true);
  }
  if (kind === "crowfoot_one") return linearPath([at(length, -length / 2), at(length, length / 2)]);
  if (kind === "crowfoot_many") return linearPath([at(0, -length / 2), at(length, 0), at(0, length / 2)]);
  const heading = Math.atan2(dy, dx);
  const angle = (kind === "arrow" ? 20 : 25) * Math.PI / 180;
  const wing = (direction: number): Point => [tip[0] + length * Math.cos(direction), tip[1] + length * Math.sin(direction)];
  return linearPath([wing(heading - angle), tip, wing(heading + angle)], kind !== "arrow");
}

function rotation({ x, y, width, height, angle }: NormalizedElement) {
  const cx = x + width / 2;
  const cy = y + height / 2;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    attribute: angle ? `rotate(${angle * 180 / Math.PI} ${cx} ${cy})` : undefined,
    transform: (angle ? ([px, py]: Point): Point => [
      cx + (px - cx) * cos - (py - cy) * sin,
      cy + (px - cx) * sin + (py - cy) * cos,
    ] : (p: Point) => p),
    cos, sin,
  };
}

function roughPaths(set: OpSet): Path[] {
  const paths: Path[] = [];
  for (const { op, data } of set.ops) {
    if (op === "move") paths.push({ start: [data[0], data[1]], segments: [] });
    else if (op === "lineTo") paths.at(-1)?.segments.push({ end: [data[0], data[1]] });
    else paths.at(-1)?.segments.push({ end: [data[4], data[5]], controls: [[data[0], data[1]], [data[2], data[3]]] });
  }
  return paths;
}

function dashPattern(element: NormalizedElement): number[] | undefined {
  if (element.strokeStyle === "dashed") return [4 * element.strokeWidth, 3 * element.strokeWidth];
  if (element.strokeStyle === "dotted") return [0, 3 * element.strokeWidth];
}

function svgPath(
  d: string,
  stroke: string,
  fill: string,
  width: number,
  dash?: number[],
  extra?: Record<string, string | number | undefined>,
): string {
  return `<path${attrs({
    d, stroke, fill, "stroke-width": width, "stroke-linecap": "round", "stroke-linejoin": "round",
    "stroke-dasharray": dash?.join(" "),
    ...extra,
  })}/>`;
}

function roughMarkup(
  drawable: Drawable,
  transform: Transform,
  bounds: Extents,
  dash?: number[],
  extra?: Record<string, string | number | undefined>,
) {
  return drawable.sets.map((set) => {
    const { stroke, fill = "none", strokeWidth, fillWeight } = drawable.options;
    const isLine = set.type === "path";
    const isHatch = set.type === "fillSketch";
    const paint = isLine ? stroke : fill;
    const width = isLine ? strokeWidth : isHatch ? (fillWeight < 0 ? strokeWidth / 2 : fillWeight) : 0;
    if (!visible(paint) || ((isLine || isHatch) && width === 0)) return "";
    bounds.include(pathExtents(roughPaths(set), transform), width / 2);
    return svgPath(generator.opsToPath(set), isLine || isHatch ? paint : "none", isLine || isHatch ? "none" : paint,
      width, isLine ? dash : undefined, extra);
  }).join("");
}

interface PaintContext {
  staticBackground?: string;
  theme: HtmlThemeMode;
  sketchPalette: RenderHtmlOptions["sketchPalette"];
  resources: HtmlDiagramArtifact["resources"];
  symbols: Map<string, string>;
  definitions: string[];
}

function paintElement(
  element: NormalizedElement,
  context: PaintContext,
  role?: ColorRole,
) {
  const { x, y, width, height, opacity, strokeWidth } = element;
  const { attribute, transform } = rotation(element);
  const stroke = resolveHtmlColor(element.stroke, element.type === "text" ? "text" : "stroke", context.theme, context.sketchPalette, role);
  // A contact is part of the message ink. Card fills use a lighter adaptive tint.
  const fill = resolveHtmlColor(element.fill, element.meta?.sequenceContact ? "stroke" : "fill",
    context.theme, context.sketchPalette, role);
  const bounds = new Extents();
  const dash = strokeWidth ? dashPattern(element) : undefined;
  const roughOptions: Options = { stroke, fill, strokeWidth, roughness: element.roughness, fillStyle: element.fillStyle, seed: element.seed };
  const sketch = context.theme === "sketch" && (element.roughness > 0 || element.fillStyle !== "solid");
  const strokeRadius = visible(stroke) ? strokeWidth / 2 : 0;
  let content: string;
  let hitPath: string | undefined;

  switch (element.type) {
    case "text":
      content = paintText(element, stroke, transform, bounds, context.staticBackground !== undefined);
      break;
    case "image":
      content = paintImage(element, context, role);
      for (const point of corners(x, y, width, height)) bounds.add(transform(point));
      break;
    case "line":
    case "arrow": {
      const path = connectorPath(element, element.closed);
      hitPath = pathData(path);
      const lineFill = element.closed ? fill : "none";
      if (!strokeRadius && !visible(lineFill)) {
        content = "";
        break;
      }
      if (sketch) {
        const drawable = generator.path(hitPath, { ...roughOptions, fill: lineFill });
        content = roughMarkup(drawable, transform, bounds, dash);
      } else {
        bounds.include(pathExtents([path], transform), strokeRadius);
        content = svgPath(hitPath, strokeRadius ? stroke : "none", lineFill, strokeRadius ? strokeWidth : 0, dash);
      }
      for (const [kind, start] of [[element.startArrowhead, true], [element.endArrowhead, false]] as const) {
        if (!kind || !strokeRadius) continue;
        const head = arrowhead(path, kind, start);
        if (!head) continue;
        const d = pathData(head);
        const headFill = kind === "triangle" || kind === "diamond" ? stroke
          : kind.endsWith("_outline") ? context.staticBackground ?? (context.sketchPalette === "paper" ? "#fff" : "var(--ld-bg)") : "none";
        const headExtra = { "data-ld-arrowhead": start ? "start" : "end" };
        if (sketch) {
          content += roughMarkup(generator.path(d, { ...roughOptions, fill: headFill, fillStyle: "solid" }), transform, bounds, undefined, headExtra);
        } else {
          bounds.include(pathExtents([head], transform), strokeRadius);
          content += svgPath(d, stroke, headFill, strokeWidth, undefined, headExtra);
        }
      }
      break;
    }
    default:
      content = paintShape(element, stroke, fill, sketch ? roughOptions : undefined, dash, bounds);
  }

  if (opacity === 0) return { content: "", bounds: new Extents(), hitPath, transform: attribute, opacity };
  return { content, bounds, hitPath, transform: attribute, opacity };
}

function rectangleRadius(element: Pick<NormalizedShape, "width" | "height" | "roundness">) {
  return element.roundness
    ? Math.max(0, Math.min(element.width / 2, element.height / 2, element.roundness.value ?? Math.min(32, Math.min(element.width, element.height) / 4)))
    : 0;
}

const normalizeLabel = (value?: string) => (value ?? "").replace(/\s+/g, " ").trim();

function hitTooltip(
  object: Pick<HtmlObjectDetails, "title" | "summary" | "details" | "detailsFormat" | "sources" | "statusLabel">,
): string {
  const titleKey = normalizeLabel(object.title);
  const rawPreview = object.details && object.detailsFormat === "commonmark-v1"
    ? commonMarkVisibleText(parseCommonMarkBody(object.details).nodes)
    : object.details;
  const extraSummary = normalizeLabel(object.summary) && normalizeLabel(object.summary) !== titleKey
    ? object.summary!.trim()
    : "";
  const extraPreview = normalizeLabel(rawPreview) && normalizeLabel(rawPreview) !== titleKey
    ? rawPreview!.trim()
    : "";
  const extra = extraSummary || (extraPreview ? extraPreview.slice(0, 160) : "")
    || (object.sources?.length ? `Sources: ${object.sources.join(", ")}` : "")
    || (normalizeLabel(object.statusLabel) ? object.statusLabel!.trim() : "");
  const hasDetail = Boolean(extra || normalizeLabel(object.details));
  if (!hasDetail) return "";
  return extra ? `<title>${escapeXml(`${object.title}\n${extra}`)}</title>` : `<title>${escapeXml(object.title)}</title>`;
}

function shapeHitElement(
  element: NormalizedElement | undefined,
  transform: string | undefined,
  hitAttributes: string,
  tooltip: string,
): string | undefined {
  if (!element || element.width <= 0 || element.height <= 0) return undefined;
  const pad = Math.max(2, element.strokeWidth / 2 + 1);
  const { x, y, width: w, height: h } = element;
  const paintAttrs = { transform, fill: "transparent", stroke: "transparent" };

  if (element.type === "ellipse") {
    return `<ellipse${hitAttributes}${attrs({ ...paintAttrs, cx: x + w / 2, cy: y + h / 2, rx: w / 2 + pad, ry: h / 2 + pad })}>${tooltip}</ellipse>`;
  }
  if (element.type === "diamond") {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const points: Point[] = [[cx, y - pad], [x + w + pad, cy], [cx, y + h + pad], [x - pad, cy]];
    return `<polygon${hitAttributes}${attrs({ ...paintAttrs, points: points.map(pointText).join(" ") })}>${tooltip}</polygon>`;
  }
  if (element.type === "rectangle") {
    const r = rectangleRadius(element);
    return `<rect${hitAttributes}${attrs({ ...paintAttrs, x: x - pad, y: y - pad, width: w + pad * 2, height: h + pad * 2, rx: r ? r + pad : undefined })}>${tooltip}</rect>`;
  }
  return undefined;
}

function paintShape(
  element: NormalizedShape,
  stroke: string,
  fill: string,
  roughOptions: Options | undefined,
  dash: number[] | undefined,
  bounds: Extents,
) {
  const { x, y, width: w, height: h, strokeWidth } = element;
  const { transform, cos, sin } = rotation(element);
  const strokeRadius = visible(stroke) ? strokeWidth / 2 : 0;
  if (w === 0 || h === 0 || (!visible(fill) && !strokeRadius)) return "";
  const brush = {
    fill, stroke, "stroke-width": strokeWidth, "stroke-linejoin": "round", "stroke-linecap": "round",
    "stroke-dasharray": dash?.join(" "),
  };

  if (element.type === "ellipse") {
    const rx = w / 2;
    const ry = h / 2;
    const cx = x + rx;
    const cy = y + ry;
    if (roughOptions) return roughMarkup(generator.ellipse(cx, cy, w, h, roughOptions), transform, bounds, dash);
    const dx = Math.hypot(rx * cos, ry * sin) + strokeRadius;
    const dy = Math.hypot(rx * sin, ry * cos) + strokeRadius;
    bounds.add([cx - dx, cy - dy]);
    bounds.add([cx + dx, cy + dy]);
    return `<ellipse${attrs({ cx, cy, rx, ry, ...brush })}/>`;
  }

  if (element.type === "diamond") {
    const points: Point[] = [[x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2]];
    if (roughOptions) return roughMarkup(generator.polygon(points, roughOptions), transform, bounds, dash);
    bounds.include(pathExtents([linearPath(points, true)], transform), strokeRadius);
    return `<polygon${attrs({ points: points.map(pointText).join(" "), ...brush })}/>`;
  }

  const radius = rectangleRadius(element);
  if (roughOptions) {
    const drawable = radius
      ? generator.path(roundedRectangle(x, y, w, h, radius), roughOptions)
      : generator.rectangle(x, y, w, h, roughOptions);
    return roughMarkup(drawable, transform, bounds, dash);
  }
  const core = corners(x + radius, y + radius, w - radius * 2, h - radius * 2);
  bounds.include(pathExtents([linearPath(core, true)], transform), radius + strokeRadius);
  return `<rect${attrs({ x, y, width: w, height: h, rx: radius || undefined, ...brush })}/>`;
}

function roundedRectangle(x: number, y: number, width: number, height: number, r: number) {
  const right = x + width, bottom = y + height;
  return `M${x + r} ${y}H${right - r}A${r} ${r} 0 0 1 ${right} ${y + r}`
    + `V${bottom - r}A${r} ${r} 0 0 1 ${right - r} ${bottom}`
    + `H${x + r}A${r} ${r} 0 0 1 ${x} ${bottom - r}`
    + `V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
}

function paintText(element: NormalizedText, color: string, transform: Transform, bounds: Extents, standalone: boolean) {
  const { text, fontSize, fontFamily, textAlign, verticalAlign, x, y, width, height, autoResize } = element;
  if (!visible(color) || !text.trim()) return "";
  const font = fontFamily === 3 || fontFamily === 8 ? "mono" : fontFamily === 1 || fontFamily === 5 ? "sketch" : "sans";
  const family = font === "mono" ? 3 : font === "sketch" ? 5 : 2;
  const wrapped = !autoResize && width > 0
    ? (font === "mono"
      ? wrapMonospaceText(text, width, fontSize).join("\n")
      : wrapNativeText(text, width, fontSize, (chunk, size) => renderedTextWidth(chunk, size, family)))
    : text;
  const lines = wrapped.replace(/\r\n?/g, "\n").split("\n");
  const lineHeight = element.lineHeight * fontSize;
  const blockHeight = lines.length * lineHeight;
  const top = verticalAlign === "middle" ? y + (height - blockHeight) / 2 : verticalAlign === "bottom" ? y + height - blockHeight : y;
  const anchor = textAlign === "center" ? "middle" : textAlign === "right" ? "end" : "start";
  const textX = textAlign === "center" ? x + width / 2 : textAlign === "right" ? x + width : x;

  const isTitle = element.meta?.textRole === "title";
  const spans = lines.map((line, index) => {
    if (line.trim()) {
      const baseAdvance = font === "mono" ? monospaceTextWidth(line, fontSize) : renderedTextWidth(line, fontSize, family);
      const advance = isTitle ? baseAdvance * 1.04 : baseAdvance;
      const left = anchor === "middle" ? textX - advance / 2 : anchor === "end" ? textX - advance : textX;
      for (const point of corners(left, top + index * lineHeight, advance, Math.max(lineHeight, fontSize))) {
        bounds.add(transform(point));
      }
    }
    // resvg skips empty runs. Absolute baselines keep the following line in place.
    if (standalone) return line.trim()
      ? `<tspan x="${textX}" y="${top + fontSize * 0.9 + index * lineHeight}">${escapeXml(line)}</tspan>`
      : "";
    // A placeholder preserves the baseline advance for an empty line.
    return `<tspan x="${textX}" dy="${index ? lineHeight : 0}">${escapeXml(line || "\u200B")}</tspan>`;
  });
  return `<text${attrs({
    class: `ld-text ld-font-${font}${isTitle ? " ld-text-title" : ""}`,
    "data-locus-font": font,
    "font-family": standalone ? { mono: "Cascadia Code", sketch: "Excalifont", sans: "Liberation Sans" }[font] : undefined,
    "data-locus-text-role": element.meta?.textRole,
    "xml:space": "preserve",
    x: textX,
    y: top + fontSize * 0.9,
    "font-size": fontSize,
    "font-weight": isTitle ? 600 : undefined,
    "text-anchor": anchor,
    fill: color,
  })}>${spans.join("")}</text>`;
}

function paintImage(element: NormalizedImage, context: PaintContext, role?: ColorRole): string {
  const { x, y, width, height, scale, svg, dataUrl, fileId, mediaType, provenance } = element;
  const imageAttrs = {
    x, y, width, height,
    transform: scale[0] === 1 && scale[1] === 1 ? undefined
      : `translate(${x + width / 2} ${y + height / 2}) scale(${scale.join(" ")}) translate(${-x - width / 2} ${-y - height / 2})`,
  };
  if (svg && context.staticBackground !== undefined) {
    const color = resolveHtmlColor(provenance?.tint ?? resolveColor(provenance?.tintRole, "currentColor"),
      "stroke", context.theme, context.sketchPalette);
    const prefix = "img-" + context.symbols.size;
    context.symbols.set(prefix, prefix);
    return `<svg${attrs({ ...imageAttrs, viewBox: svg.viewBox, preserveAspectRatio: svg.preserveAspectRatio, color: color.toLowerCase() === "currentcolor" ? "#000000" : color })}>`
      + namespaceSvgIds(svg.innerMarkup, prefix) + "</svg>";
  }
  if (svg?.hasCurrentColor) {
    const symbolSource = `${svg.viewBox}|${svg.preserveAspectRatio ?? ""}>${svg.innerMarkup}`;
    let symbol = context.symbols.get(symbolSource);
    if (!symbol) {
      symbol = `sym-${context.symbols.size + 1}`;
      context.symbols.set(symbolSource, symbol);
      const markup = namespaceSvgIds(svg.innerMarkup, symbol);
      context.definitions.push(`<symbol${attrs({
        id: symbol,
        viewBox: svg.viewBox,
        preserveAspectRatio: svg.preserveAspectRatio,
      })}>${markup}</symbol>`);
    }
    const tintRole = provenance?.tintRole ?? role;
    const tint = resolveHtmlColor(provenance?.tint ?? resolveColor(tintRole, "currentColor"), "stroke",
      context.theme, context.sketchPalette, provenance?.tint === undefined ? tintRole : undefined);
    return `<use${attrs({ href: `#${symbol}`, ...imageAttrs, color: visible(tint) && tint.toLowerCase() !== "currentcolor" ? tint : undefined })}/>`;
  }
  context.resources[fileId] = { mediaType, dataUrl };
  return `<image${attrs({ [context.staticBackground === undefined ? "href" : "xlink:href"]: dataUrl, ...imageAttrs, preserveAspectRatio: "xMidYMid meet" })}/>`;
}

/** Reuse the viewer's geometry without interactive hit targets or page CSS. */
export function paintStaticSvg(elements: NormalizedElement[], background: string) {
  const context: PaintContext = {
    theme: "sketch", sketchPalette: "paper", staticBackground: background,
    resources: Object.create(null), symbols: new Map(), definitions: [],
  };
  const bounds = new Extents();
  const layers = elements.map(element => {
    const result = paintElement(element, context);
    if (!result.content) return "";
    bounds.include(result.bounds);
    return `<g${attrs({ transform: result.transform, opacity: result.opacity })}>${result.content}</g>`;
  });
  const viewBox = bounds.box(24);
  const [x, y, width, height] = viewBox;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"`
    + attrs({ width, height, viewBox: viewBox.join(" ") }) + ">"
    + `<rect${attrs({ x, y, width, height, fill: background })}/>` + layers.join("") + "</svg>";
  return { width, height, svg };
}

export function renderSceneHtml(scene: Scene, options: RenderHtmlOptions = {}): HtmlRenderResult {
  const id = options.id ?? "diagram";
  const title = options.title ?? "Diagram";
  const theme = options.theme ?? "t3-adaptive";
  const sketchPalette = options.sketchPalette;
  const { elements, diagnostics } = normalizeScene(scene.toSnapshot());
  const semantics = resolveBindings(scene, elements, options, diagnostics);
  const elementById = new Map(elements.map((element) => [element.id, element]));
  const context: PaintContext = { theme, sketchPalette, resources: Object.create(null), symbols: new Map(), definitions: [] };
  const allBounds = new Extents();
  const painted = new Map<string, ReturnType<typeof paintElement>>();
  let minFontSize = Infinity;

  const r2 = (value: number) => Math.round(value * 100) / 100;
  const yRangeAttr = (bounds: Extents): string | undefined =>
    bounds.top !== Infinity && bounds.bottom !== -Infinity ? `${r2(bounds.top)},${r2(bounds.bottom)}` : undefined;

  const paintedBounds = new Map<string, PaintedBox>();
  let firstReadingBox: PaintedBox | undefined;
  const layerData = elements.map((element) => {
    const key = semantics.byElement.get(element.id);
    const binding = key !== undefined ? semantics.bindings.get(key) : undefined;
    const role = element.meta?.role ?? binding?.role;
    const paintRole = element.meta?.preserveColor ? undefined : role;
    const result = paintElement(element, context, paintRole);
    painted.set(element.id, result);
    if (result.bounds.left !== Infinity) {
      const box: PaintedBox = {
        left: result.bounds.left,
        top: result.bounds.top,
        right: result.bounds.right,
        bottom: result.bounds.bottom,
      };
      paintedBounds.set(element.id, box);
      allBounds.include(result.bounds);
      if (
        element.meta?.sequenceText === "message"
        && (
          !firstReadingBox
          || box.top < firstReadingBox.top
          || (box.top === firstReadingBox.top && box.left < firstReadingBox.left)
        )
      ) {
        firstReadingBox = box;
      }
    }
    if (element.type === "text" && result.content !== "") minFontSize = Math.min(minFontSize, element.fontSize);
    return { element, key, binding, role, result };
  });

  const { reflow, foldControls, foldControlSides, boundEdges, unboundEdges, unboundCrossEdges, unboundStems } = computeFoldAnalysis(
    elementById,
    paintedBounds,
    semantics,
    options.foldReflow,
  );
  if (foldControls) {
    for (const [px, py] of Object.values(foldControls)) {
      allBounds.add([px - 10, py - 10]);
      allBounds.add([px + 10, py + 10]);
    }
  }
  // Folding hides a connector with its child in every reflow mode; horizontal
  // and top-down tree reflows re-route the connectors of their own tree.
  const reroutedEdges = new Set(
    reflow?.mode === "horizontal" || reflow?.mode === "top-down"
      ? (reflow.edges ?? []).map((edge) => edge.key)
      : [],
  );

  const layers = layerData.map(({ element, key, binding, role, result }) => {
    if (!result.content) return "";
    const isLine = element.type === "line" || element.type === "arrow";
    const boundHorizontalEdge = key !== undefined && boundEdges.has(key) && reroutedEdges.has(key);
    const unboundEdge = key === undefined ? unboundEdges.get(element.id) : undefined;
    const unboundCrossEnds = key === undefined ? unboundCrossEdges.get(element.id) : undefined;
    const unboundStemOwner = key === undefined ? unboundStems.get(element.id) : undefined;
    return `<g${attrs({
      "data-locus-object": key,
      "data-locus-kind": binding?.target.kind,
      "data-locus-role": role,
      "data-locus-parent": key !== undefined ? semantics.parents.get(key) : undefined,
      "data-ld-y": reflow ? yRangeAttr(result.bounds) : undefined,
      "data-ld-edge": boundHorizontalEdge && isLine ? key
        : unboundEdge && reroutedEdges.has(unboundEdge.key) ? unboundEdge.key : undefined,
      "data-ld-edge-to": unboundEdge?.to,
      "data-ld-edge-ends": unboundCrossEnds?.length ? JSON.stringify(unboundCrossEnds) : undefined,
      "data-ld-edge-label": boundHorizontalEdge && !isLine ? key : undefined,
      "data-ld-stem-owner": unboundStemOwner,
      transform: result.transform,
      opacity: result.opacity === 1 ? undefined : result.opacity,
    })}>${result.content}</g>`;
  });
  const entries = [...semantics.bindings];
  // Broad area hits sit beneath specific objects. A connector hit follows its
  // path, so its empty bounding-box interior does not intercept nearby nodes.
  const ordered = [...entries.filter(([, binding]) => binding.target.kind === "area"), ...entries.filter(([, binding]) => binding.target.kind !== "area")];
  const hits = ordered.map(([key, binding]) => {
    const object = semantics.objects[key];
    const tooltip = hitTooltip(object);
    const anchorKeyId = binding.anchorId ?? (binding.elementIds.length === 1 ? binding.elementIds[0] : undefined);
    const anchor = anchorKeyId ? painted.get(anchorKeyId) : undefined;
    const baseHitAttrs = {
      class: "ld-hit", "data-locus-hit": key, "data-locus-object": key,
      "data-locus-kind": binding.target.kind, "data-locus-role": binding.role, "data-locus-parent": semantics.parents.get(key),
      "aria-label": object.title,
    };
    if (binding.target.kind === "edge" && anchor?.hitPath) {
      const hitAttributes = attrs(baseHitAttrs);
      const d = anchor.hitPath;
      const isHorizBoundEdge = boundEdges.has(key) && reroutedEdges.has(key);
      const paths = `<path${attrs({ d, stroke: "transparent", "stroke-width": 14, "pointer-events": "stroke", fill: "none" })}/>`
        + `<path${attrs({ d, class: "ld-hit-outline", "stroke-width": 2, "pointer-events": "none", fill: "none" })}/>`;
      const labels = binding.elementIds.filter((id) => painted.get(id)?.hitPath === undefined).map((id) => {
        const labelBounds = painted.get(id)!.bounds;
        const [x, y, width, height] = labelBounds.box(2);
        return `<rect${attrs({
          x, y, width, height, rx: 3, fill: "transparent", stroke: "transparent",
          "data-ld-y": reflow ? yRangeAttr(labelBounds) : undefined,
          "data-ld-rigid": reflow ? "1" : undefined,
          "data-ld-edge-label": isHorizBoundEdge ? key : undefined,
        })}/>`;
      }).join("");
      return `<g${hitAttributes}>${tooltip}<g${attrs({
        transform: anchor.transform,
        "data-ld-y": reflow ? yRangeAttr(anchor.bounds) : undefined,
        "data-ld-edge": isHorizBoundEdge ? key : undefined,
      })}>${paths}</g>${labels}</g>`;
    }

    const anchorElement = anchorKeyId ? elementById.get(anchorKeyId) : undefined;
    if (anchor && anchor.bounds.left !== Infinity) {
      const hitAttributes = attrs({
        ...baseHitAttrs,
        "data-ld-y": reflow ? yRangeAttr(anchor.bounds) : undefined,
      });
      const shapeHit = shapeHitElement(anchorElement, anchor.transform, hitAttributes, tooltip);
      if (shapeHit) return shapeHit;
    }

    const hitBounds = new Extents();
    if (binding.anchorId && anchor) hitBounds.include(anchor.bounds);
    if (hitBounds.left === Infinity) {
      for (const id of binding.elementIds) hitBounds.include(painted.get(id)!.bounds);
    }
    if (hitBounds.left === Infinity) return "";
    const [x, y, width, height] = hitBounds.box(2);
    const hitAttributes = attrs({
      ...baseHitAttrs,
      "data-ld-y": reflow ? `${r2(y)},${r2(y + height)}` : undefined,
    });
    return `<rect${hitAttributes}${attrs({ x, y, width, height, rx: 4, fill: "transparent", stroke: "transparent" })}>${tooltip}</rect>`;
  });

  const defaultPadding = scene.target === "t3-html" ? 20 : 24;
  const padding = options.padding ?? defaultPadding;
  const viewBox = allBounds.box(Number.isFinite(padding) ? Math.max(0, padding) : defaultPadding);
  const [, , width, height] = viewBox;
  const defs = context.definitions.length ? `<defs>${context.definitions.join("")}</defs>` : "";
  const svg = `<svg${attrs({
    class: "ld-svg", xmlns: "http://www.w3.org/2000/svg", viewBox: viewBox.join(" "), width, height,
    role: "img", "aria-label": title,
  })}>${defs}${layers.join("")}<g class="ld-hits">${hits.join("")}</g></svg>`;
  const edgeEndpoints = Object.keys(semantics.edgeEndpoints).length > 0
    ? { ...semantics.edgeEndpoints }
    : undefined;
  const readingStart: [number, number, number, number] | undefined = firstReadingBox
    ? [
        r2(firstReadingBox.left),
        r2(firstReadingBox.top),
        r2(Math.max(0, firstReadingBox.right - firstReadingBox.left)),
        r2(Math.max(0, firstReadingBox.bottom - firstReadingBox.top)),
      ]
    : undefined;
  return {
    artifact: {
      format: "locus-draw-html", version: 1, id, title, theme, sketchPalette, resources: { ...context.resources },
      pages: [{
        id: "page-1", svg, width, height, viewBox, minFontSize: Number.isFinite(minFontSize) ? minFontSize : 0,
        objects: semantics.objects, roles: semantics.roles, adjacency: semantics.adjacency, branches: semantics.branches,
        ...(edgeEndpoints ? { edgeEndpoints } : {}),
        ...(foldControls ? { foldControls } : {}),
        ...(foldControlSides ? { foldControlSides } : {}),
        ...(reflow ? { reflow } : {}),
        ...(readingStart ? { readingStart } : {}),
      }],
    },
    diagnostics,
  };
}
