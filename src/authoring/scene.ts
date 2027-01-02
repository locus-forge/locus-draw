import { checkAssetPorts } from "../assets/ports.js";
import { Composition, type CompositionReport } from "./composition.js";
import { fitPanel, type ConnectOptions } from "./layout.js";
import { calloutRail, type CalloutItem, type CalloutRailOptions } from "./primitives.js";
import {
  ModuleBlock, PortRef, type ModuleOptions, type ModulePorts, type ConnectionTarget, type SvgComponentOptions,
} from "./module.js";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { AssetRegistry } from "../assets/registry.js";
import { detectImageMimeType, fileIdPrefixForMimeType, tintSvgBytes } from "../assets/imageMime.js";
import { Bounds, ElementLike, PlacedBlock, type PointTuple, REFRESH_BLOCK_BOUNDS, boundsFor, translate } from "./bounds.js";
import { roundedPolyline } from "./polyline.js";
import { BLUE, resolveColor, type ColorRole } from "./colors.js";
import {
  getAssetProvenance,
  getElementMeta,
  mergeElementMeta,
  recordSceneBindingOrder,
  setAssetProvenance,
  setElementMeta,
  type ElementTextRole,
  type SceneTarget,
} from "./htmlMeta.js";
import { toHtmlDocument } from "../html/package.js";
import { renderSceneHtml } from "../html/svgRenderer.js";
import type { HtmlRenderResult, RenderHtmlOptions, SceneBinding, SceneToHtmlOptions } from "../html/types.js";
import { EXCALIFONT, isMonospaceFamily, measureText, type TextMetrics } from "./text.js";

export const WHITE = "transparent";
export { EXCALIFONT, MONOSPACE } from "./text.js";

export interface TextStyleOptions {
  size?: number;
  color?: string;
  family?: number;
  lineHeight?: number;
  align?: string;
  valign?: string;
}

export class TextStyle {
  readonly size: number;
  readonly color: string;
  readonly family: number;
  readonly lineHeight: number;
  readonly align: string;
  readonly valign: string;

  constructor(options: TextStyleOptions = {}) {
    this.size = options.size ?? 18;
    this.color = options.color ?? BLUE;
    this.family = options.family ?? EXCALIFONT;
    this.lineHeight = options.lineHeight ?? 1.22;
    this.align = options.align ?? "left";
    this.valign = options.valign ?? "top";
  }
}

export interface SceneOptions {
  target?: SceneTarget;
  style?: "default" | "handwritten";
  seed?: number;
  assetRegistry?: AssetRegistry | null;
  asset_registry?: AssetRegistry | null;
  background?: string;
  /**
   * Timestamp written to every element's `updated`. Defaults to `Date.now()`, so
   * existing templates keep their current byte output. Templates that promise
   * byte-identical scenes pass a fixed value instead (see `SCENE_EPOCH`).
   */
  now?: number;
}

/**
 * Frozen timestamp for templates whose contract promises byte-identical output.
 * Zero matches the normalization the repository already applies before hashing
 * and rendering; the field is written but never read back by this package.
 */
export const SCENE_EPOCH = 0;

export interface BaseOptions {
  color?: string;
  strokeWidth?: number;
  stroke_width?: number;
  dashed?: boolean;
  strokeStyle?: "solid" | "dashed" | "dotted";
  backgroundColor?: string;
  background_color?: string;
  fillStyle?: "solid" | "hachure" | "cross-hatch";
  fill_style?: "solid" | "hachure" | "cross-hatch";
  roughness?: number;
  opacity?: number;
  roundness?: { type: number; value?: number } | null;
  cornerRadius?: number;
  corner_radius?: number;
  startArrowhead?: string | null;
  endArrowhead?: string | null;
}

export interface TextOptions {
  size?: number;
  color?: string;
  w?: number;
  width?: number;
  align?: string;
  valign?: string;
  family?: number;
  lineHeight?: number;
  line_height?: number;
  style?: TextStyle | null;
  textRole?: ElementTextRole;
  role?: ColorRole;
}

export interface EmbedImageOptions {
  mimeType?: string;
  mime_type?: string;
}

export interface AssetPlacementOptions {
  registry?: AssetRegistry | null;
  tint?: string;
  tintRole?: ColorRole;
}

export interface ExcalidrawSceneObject {
  type: "excalidraw";
  version: 2;
  source: string;
  elements: ElementLike[];
  appState: Record<string, unknown>;
  files: Record<string, Record<string, unknown>>;
}

export class Scene {
  #composition?: Composition;
  readonly #allocatedText = new WeakSet<ElementLike>();
  readonly #bindings: SceneBinding[] = [];
  readonly target: SceneTarget;
  readonly widthBudget: number | undefined;
  readonly textMetrics: TextMetrics;
  readonly random: SeededRandom;
  readonly style: "default" | "handwritten";
  readonly now: number;
  readonly files: Record<string, Record<string, unknown>>;
  readonly assetRegistry: AssetRegistry | null;
  readonly background: string;
  elements: ElementLike[];

  constructor(options: SceneOptions = {}) {
    this.style = options.style ?? "default";
    this.target = options.target ?? "excalidraw";
    this.widthBudget = this.target === "t3-html" ? 712 : undefined;
    this.textMetrics = this.style === "handwritten" ? "handwritten"
      : this.target === "excalidraw" ? "approximate" : "helvetica";
    this.random = new SeededRandom(options.seed ?? 7);
    this.now = options.now ?? Date.now();
    this.elements = [];
    this.files = {};
    this.assetRegistry = options.assetRegistry ?? options.asset_registry ?? null;
    this.background = options.background ?? "#ffffff";
  }

  base(color = BLUE, strokeWidth = 2, dashed = false, card = false): ElementLike {
    return {
      id: this.id(),
      angle: 0,
      strokeColor: color,
      backgroundColor: WHITE,
      fillStyle: card && this.style === "handwritten" ? "hachure" : "solid",
      strokeWidth,
      strokeStyle: dashed ? "dashed" : "solid",
      roughness: this.textMetrics === "helvetica" ? 0 : 1,
      opacity: 100,
      groupIds: [],
      frameId: null,
      roundness: { type: 3 },
      seed: this.seed(),
      version: 1,
      versionNonce: this.seed(),
      isDeleted: false,
      boundElements: [],
      updated: this.now,
      link: null,
      locked: false,
    };
  }

  add<T extends ElementLike>(element: T): T {
    this.elements.push(element);
    return element;
  }

  rect(x: number, y: number, w: number, h: number, options: BaseOptions = {}): ElementLike {
    assertFiniteNumbers("rect", { x, y, w, h });
    const element = this.base(options.color ?? BLUE, options.strokeWidth ?? options.stroke_width ?? 2, options.dashed ?? false);
    Object.assign(element, { type: "rectangle", x, y, width: w, height: h });
    applyBaseOptions(element, options);
    return this.add(element);
  }

  ellipse(x: number, y: number, w: number, h: number, options: BaseOptions = {}): ElementLike {
    assertFiniteNumbers("ellipse", { x, y, w, h });
    const element = this.base(options.color ?? BLUE, options.strokeWidth ?? options.stroke_width ?? 2, options.dashed ?? false);
    Object.assign(element, { type: "ellipse", x, y, width: w, height: h });
    applyBaseOptions(element, options);
    return this.add(element);
  }

  diamond(x: number, y: number, w: number, h: number, options: BaseOptions = {}): ElementLike {
    assertFiniteNumbers("diamond", { x, y, w, h });
    const element = this.base(options.color ?? BLUE, options.strokeWidth ?? options.stroke_width ?? 2, options.dashed ?? false);
    Object.assign(element, { type: "diamond", x, y, width: w, height: h });
    applyBaseOptions(element, options);
    return this.add(element);
  }

  text(x: number, y: number, content: string, options: TextOptions = {}): ElementLike {
    assertFiniteNumbers("text", { x, y });
    let size = options.size ?? 18;
    let color = options.color ?? BLUE;
    let family = options.family ?? (this.textMetrics === "helvetica" ? 2 : EXCALIFONT);
    let lineHeight = options.lineHeight ?? options.line_height ?? 1.22;
    let align = options.align ?? "left";
    let valign = options.valign ?? "top";

    if (options.style) {
      size = options.style.size;
      color = options.style.color;
      family = options.style.family;
      lineHeight = options.style.lineHeight;
      align = options.style.align;
      valign = options.style.valign;
    }

    if (this.style === "handwritten" && !isMonospaceFamily(family)) family = EXCALIFONT;
    const measured = measureText(content, {
      size,
      width: options.width ?? options.w ?? null,
      family,
      lineHeight,
      metrics: this.target === "excalidraw" ? undefined : this.textMetrics,
    });
    const element = this.base(color, 1);
    Object.assign(element, {
      type: "text",
      x,
      y,
      width: measured.width,
      height: measured.height,
      strokeColor: color,
      fontSize: size,
      fontFamily: family,
      text: content,
      textAlign: align,
      verticalAlign: valign,
      baseline: Math.trunc(size * 0.9),
      containerId: null,
      originalText: content,
      lineHeight,
      roundness: null,
    });
    if (options.width !== undefined || options.w !== undefined) this.#allocatedText.add(element);
    if (options.textRole || options.role) {
      mergeElementMeta(element, {
        ...(options.textRole ? { textRole: options.textRole } : {}),
        ...(options.role ? { role: options.role } : {}),
      });
    }
    return this.add(element);
  }

  line(points: PointTuple[], options: BaseOptions = {}): ElementLike {
    return this.linearElement("line", points, options);
  }

  arrow(points: PointTuple[], options: BaseOptions = {}): ElementLike {
    return this.linearElement("arrow", points, options);
  }

  private linearElement(type: "line" | "arrow", points: PointTuple[], options: BaseOptions): ElementLike {
    const [minX, minY, maxX, maxY] = pointBounds(points);
    const route = options.roundness === undefined && isOpenOrthogonalPath(points)
      ? roundedPolyline(points, options.cornerRadius ?? options.corner_radius)
      : points;
    const { startArrowhead = null, endArrowhead = "arrow" } = options;
    const element = this.base(options.color ?? BLUE, options.strokeWidth ?? options.stroke_width ?? 2, options.dashed ?? false);
    Object.assign(element, {
      type,
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
      points: route.map(([px, py]) => [px - minX, py - minY]),
      lastCommittedPoint: null,
      startBinding: null,
      endBinding: null,
      startArrowhead: type === "arrow" ? startArrowhead : null,
      endArrowhead: type === "arrow" ? endArrowhead : null,
      roundness: options.roundness !== undefined ? options.roundness : points.length > 2 ? null : { type: 2 },
    });
    applyBaseOptions(element, options, { preserveRoundness: true });
    return this.add(element);
  }

  divider(x: number, y1: number, y2: number): ElementLike {
    return this.line([[x, y1], [x, y2]], { strokeWidth: 1, dashed: true });
  }

  bullets(x: number, y: number, items: string[], options: { size?: number; gap?: number; color?: string } = {}): PlacedBlock {
    const size = options.size ?? 14;
    const gap = options.gap ?? 24;
    const color = options.color ?? BLUE;
    const elements = items.map((item, index) => this.text(x, y + index * gap, `- ${item}`, { size, color }));
    return new PlacedBlock(elements, boundsFor(elements));
  }

  smallNumber(x: number, y: number, n: number): PlacedBlock {
    const elements = [this.ellipse(x, y, 20, 20, { strokeWidth: 1 }), this.text(x + 6, y + 1, String(n), { size: 14, w: 10 })];
    return new PlacedBlock(elements, boundsFor(elements));
  }

  embedImageData(
    data: Buffer | Uint8Array,
    x: number,
    y: number,
    w: number,
    h: number,
    options: EmbedImageOptions = {},
  ): ElementLike {
    const bytes = Buffer.from(data);
    const mimeType = options.mimeType ?? options.mime_type ?? detectImageMimeType(bytes);
    const prefix = fileIdPrefixForMimeType(mimeType);
    const fileId = `${prefix}_${createHash("sha1").update(bytes).digest("hex").slice(0, 24)}`;
    this.files[fileId] = {
      id: fileId,
      mimeType,
      dataURL: `data:${mimeType};base64,${bytes.toString("base64")}`,
      created: this.now,
      lastRetrieved: this.now,
    };
    const element = this.base(BLUE, 1);
    Object.assign(element, {
      type: "image",
      x,
      y,
      width: w,
      height: h,
      fileId,
      scale: [1, 1],
      status: "saved",
      strokeColor: "transparent",
      backgroundColor: "transparent",
      roundness: null,
    });
    return this.add(element);
  }

  embedImage(
    path: string,
    x: number,
    y: number,
    w: number,
    h: number,
    options: EmbedImageOptions = {},
  ): ElementLike {
    const bytes = readFileSync(path);
    const mimeType = options.mimeType ?? options.mime_type ?? detectImageMimeType(bytes, path);
    return this.embedImageData(bytes, x, y, w, h, { mimeType });
  }

  embed_image_data(
    data: Buffer | Uint8Array,
    x: number,
    y: number,
    w: number,
    h: number,
    options: EmbedImageOptions = {},
  ): ElementLike {
    return this.embedImageData(data, x, y, w, h, options);
  }

  embed_image(
    path: string,
    x: number,
    y: number,
    w: number,
    h: number,
    options: EmbedImageOptions = {},
  ): ElementLike {
    return this.embedImage(path, x, y, w, h, options);
  }

  embedSvgData(data: Buffer | Uint8Array, x: number, y: number, w: number, h: number): ElementLike {
    return this.embedImageData(data, x, y, w, h, { mimeType: "image/svg+xml" });
  }

  embedSvg(path: string, x: number, y: number, w: number, h: number): ElementLike {
    return this.embedSvgData(readFileSync(path), x, y, w, h);
  }

  svgImage(path: string, x: number, y: number, w: number, h: number): ElementLike {
    return this.embedSvg(path, x, y, w, h);
  }

  embed_svg(path: string, x: number, y: number, w: number, h: number): ElementLike {
    return this.embedSvg(path, x, y, w, h);
  }

  placeAsset(iconId: string, x: number, y: number, size = 64, options: AssetPlacementOptions = {}): ElementLike {
    return this.placeAssetRect(iconId, x, y, size, size, options);
  }

  placeAssetRect(iconId: string, x: number, y: number, w: number, h: number, options: AssetPlacementOptions = {}): ElementLike {
    const registry = this.resolveRegistry(options.registry ?? null);
    const asset = registry.resolve(iconId);
    const tint = options.tint ?? (options.tintRole ? resolveColor(options.tintRole) : undefined);
    const data = tintSvgBytes(asset.data, asset.mimeType, tint);
    const element = this.embedImageData(data, x, y, w, h, { mimeType: asset.mimeType });
    setAssetProvenance(element, {
      assetId: iconId,
      rawSvg: asset.mimeType === "image/svg+xml" ? asset.data.toString("utf8") : undefined,
      mimeType: asset.mimeType,
      tint: options.tint,
      tintRole: options.tintRole,
    });
    return element;
  }

  place_asset(iconId: string, x: number, y: number, size = 64, options: AssetPlacementOptions = {}): ElementLike {
    return this.placeAsset(iconId, x, y, size, options);
  }

  place_asset_rect(iconId: string, x: number, y: number, w: number, h: number, options: AssetPlacementOptions = {}): ElementLike {
    return this.placeAssetRect(iconId, x, y, w, h, options);
  }

  bounds(elements: ElementLike[] | null = null): Bounds {
    return boundsFor(elements ?? this.elements);
  }

  group(elements: ElementLike[]): PlacedBlock {
    const groupId = this.id();
    for (const element of elements) {
      const groupIds = Array.isArray(element.groupIds) ? element.groupIds : [];
      groupIds.push(groupId);
      element.groupIds = groupIds;
    }
    return new PlacedBlock(elements, boundsFor(elements));
  }

  private get composition(): Composition {
    return this.#composition ??= new Composition();
  }

  /** Wrap measured content in a fitted frame and expose only its named ports. */
  module<P extends ModulePorts = {}>(id: string, body: PlacedBlock, options: ModuleOptions<P> = {}): ModuleBlock<P> {
    this.requireLocal(body);
    const ports = options.ports ?? {} as P;
    for (const [name, port] of Object.entries(ports)) {
      const child = port instanceof PortRef ? port.block : port;
      if (name === "self" || !name.trim() || !(child instanceof PlacedBlock)
        || !child.elements.length || !child.elements.every(e => body.elements.includes(e))) {
        throw new Error(`Invalid port "${name}" on module "${id}". Use a child block and reserve self for the frame.`);
      }
    }
    const frame = fitPanel(this, body, { x: 0, y: 0, ...options.frame });
    const module = new ModuleBlock(id, frame, ports, options.overlay);
    this.composition.modules.push(module);
    return module;
  }

  svgComponent(iconId: string, options: SvgComponentOptions = {}): ModuleBlock<Record<string, PortRef>> {
    const registry = this.resolveRegistry(options.registry ?? null);
    const asset = registry.resolve(iconId);
    const size = options.size ?? 64;
    if (asset.mimeType !== "image/svg+xml" || !Number.isFinite(size) || size <= 0) {
      throw new Error(`Expected an SVG with a positive size for "${iconId}".`);
    }
    const pins = { ...asset.ports, ...options.ports };
    checkAssetPorts(pins, iconId);
    const image = this.placeAsset(iconId, 0, 0, size, { ...options, registry });
    const block = new PlacedBlock([image], boundsFor([image])).withBindingTarget(image);
    const ports = Object.fromEntries(Object.entries(pins).map(([name, { side, u, v }]) =>
      [name, new PortRef(block, { side, slot: side === "top" || side === "bottom" ? u : v })]));
    const module = new ModuleBlock(iconId, block, ports);
    this.composition.modules.push(module);
    return module;
  }

  /** Align cards with their anchors after the outer row has moved both columns. */
  calloutRail(items: CalloutItem[], options: CalloutRailOptions = {}): ModuleBlock<Record<string, PlacedBlock>> {
    for (const { anchor, id, number } of items) {
      if ((id ?? String(number)) === "self") throw new Error("Callout port self is reserved.");
      if (anchor) this.requireLocal(anchor);
    }
    const rail = calloutRail(this, items, { ...options, connect: false });
    const module = new ModuleBlock(options.idPrefix ?? "notes", rail.block, rail.cards);
    this.composition.modules.push(module);
    if (!items.some(item => item.anchor || item.anchorY !== undefined)) return module;
    // The rail may itself move with an outer group. Retain only the offset
    // introduced by the previous alignment, relative to that placement.
    let offset = 0;
    this.composition.alignRails.push(() => {
      const floor = rail.block.bounds.top - offset;
      let cursor = floor;
      items.forEach((item, index) => {
        const card = rail.cardList[index];
        const center = item.anchorY ?? item.anchor?.bounds.centerY;
        const top = center === undefined ? cursor : Math.max(cursor, center - card.bounds.height / 2);
        translate(card, 0, top - card.bounds.top);
        cursor = card.bounds.bottom + (options.minGap ?? 14);
      });
      module[REFRESH_BLOCK_BOUNDS]();
      offset = rail.block.bounds.top - floor;
      return module;
    });
    items.forEach(({ anchor }, index) => {
      if (anchor && options.connect !== false) this.connect(anchor, rail.cardList[index], {
        from: "right", to: "left", dashed: options.dashed ?? true, color: options.connectorColor ?? "#2563eb",
        strokeWidth: options.strokeWidth ?? 1.5, bindings: options.bindings !== false && !!anchor.bindingTarget,
      });
    });
    return module;
  }

  private requireLocal(block: PlacedBlock): void {
    if (!block.elements.every(element => this.elements.includes(element))) {
      throw new Error("The block must belong to the current scene.");
    }
  }

  setRoot(root: PlacedBlock, options: { minGap?: number } = {}): void {
    this.requireLocal(root);
    const gap = options.minGap ?? 0;
    if (!Number.isFinite(gap) || gap < 0) throw new Error("minGap must be finite and non-negative.");
    this.composition.root = root;
    this.composition.minGap = gap;
  }

  /** Defer routing until placement is complete. Native bindings are on by default. */
  connect(source: ConnectionTarget, target: ConnectionTarget, options: ConnectOptions = {}): void {
    this.requireLocal(source instanceof PortRef ? source.block : source);
    this.requireLocal(target instanceof PortRef ? target.block : target);
    this.composition.connect(source, target, options);
  }

  validate(): CompositionReport {
    return this.composition.validate(this);
  }

  finalize(): CompositionReport {
    const report = this.validate();
    if (!report.ok) throw new Error(report.issues.map(i => `${i.code}: ${i.message}`).join("\n"));
    return report;
  }

  toObject(): ExcalidrawSceneObject {
    if (this.#composition) this.finalize();
    return {
      type: "excalidraw",
      version: 2,
      source: "https://excalidraw.com",
      elements: this.elements,
      appState: {
        gridSize: null,
        viewBackgroundColor: this.background,
        currentItemFontFamily: EXCALIFONT,
        ...(this.style === "handwritten" ? {currentItemFillStyle: "solid", currentItemRoughness: 1} : {}),
      },
      files: this.files,
    };
  }

  toSnapshot(): ExcalidrawSceneObject {
    const snapshot = structuredClone(this.toObject());
    for (const [index, original] of this.elements.entries()) {
      const element = snapshot.elements[index];
      if (this.#allocatedText.has(original)) element.autoResize = false;
      const meta = getElementMeta(original);
      if (meta) setElementMeta(element, meta);
      const provenance = getAssetProvenance(original);
      if (provenance) setAssetProvenance(element, provenance);
    }
    return snapshot;
  }

  registerBinding(binding: SceneBinding): void {
    this.#bindings.push(binding);
    recordSceneBindingOrder(this);
  }

  getBindings(): readonly SceneBinding[] {
    return this.#bindings;
  }

  renderHtml(options?: RenderHtmlOptions): HtmlRenderResult {
    return renderSceneHtml(this, options);
  }

  toHtml(options?: SceneToHtmlOptions): string {
    return toHtmlDocument(this.renderHtml(options).artifact, options);
  }

  writeHtml(path: string, options?: SceneToHtmlOptions): HtmlRenderResult {
    const result = this.renderHtml(options);
    const html = toHtmlDocument(result.artifact, options);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, html, "utf8");
    return result;
  }

  toDict(): ExcalidrawSceneObject {
    return this.toObject();
  }

  to_dict(): ExcalidrawSceneObject {
    return this.toObject();
  }

  toJson(options: { indent?: number } = {}): string {
    return JSON.stringify(this.toObject(), null, options.indent ?? 2);
  }

  to_json(options: { indent?: number } = {}): string {
    return this.toJson(options);
  }

  write(path: string): void {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, this.toJson({ indent: 2 }), "utf8");
  }

  /** Export the scene, PNG, diagnostics and optional SVG to a new directory (or replace an existing one with `overwrite: true`). */
  async export(
    outDir: string,
    options: { renderer?: "auto" | "chromium" | "resvg"; chromiumPath?: string; timeoutMs?: number; svg?: boolean; overwrite?: boolean } = {},
  ): Promise<void> {
    const destination = resolve(outDir);
    const chromiumPath = options.chromiumPath ?? (options.renderer === "resvg" ? undefined : process.env.CHROMIUM_PATH || undefined);
    const browser = { ...options, chromiumPath: chromiumPath && resolve(chromiumPath) };
    const snapshot = this.toSnapshot();
    const { exportDrawing } = await import("../standalone/node/exportDrawing.js");
    await exportDrawing(snapshot, destination, browser);
  }

  private resolveRegistry(registry: AssetRegistry | null): AssetRegistry {
    if (registry) {
      return registry;
    }
    if (this.assetRegistry) {
      return this.assetRegistry;
    }
    return AssetRegistry.bundled();
  }

  private id(): string {
    const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    let candidate: string;
    do {
      candidate = Array.from(
        { length: 20 },
        () => chars[this.random.int(0, chars.length - 1)],
      ).join("");
    } while (this.elements.some((element) => element.id === candidate));
    return candidate;
  }

  private seed(): number {
    return this.random.int(1, 2_000_000_000);
  }
}

class SeededRandom {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  next(): number {
    this.state = (1664525 * this.state + 1013904223) >>> 0;
    return this.state / 0x100000000;
  }

  int(min: number, max: number): number {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }
}

function assertFiniteNumbers(label: string, values: Record<string, number>): void {
  for (const [name, value] of Object.entries(values)) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new Error(`Scene.${label} requires a finite number for '${name}' (got ${String(value)}).`);
    }
  }
}

function applyBaseOptions(
  element: ElementLike,
  options: BaseOptions,
  { preserveRoundness = false }: { preserveRoundness?: boolean } = {},
): void {
  const backgroundColor = options.backgroundColor ?? options.background_color;
  if (backgroundColor !== undefined) element.backgroundColor = backgroundColor;
  const fillStyle = options.fillStyle ?? options.fill_style;
  if (fillStyle !== undefined) element.fillStyle = fillStyle;
  if (options.strokeStyle !== undefined) element.strokeStyle = options.strokeStyle;
  if (options.roughness !== undefined) element.roughness = options.roughness;
  if (options.opacity !== undefined) element.opacity = options.opacity;
  if (!preserveRoundness) {
    const cornerRadius = options.cornerRadius ?? options.corner_radius;
    if (options.roundness !== undefined) {
      element.roundness = options.roundness;
    } else if (cornerRadius !== undefined) {
      element.roundness = cornerRadius > 0 ? { type: 3, value: cornerRadius } : null;
    }
  }
}

function isOpenOrthogonalPath(points: PointTuple[]): boolean {
  if (points.length <= 2) return false;
  const [x, y] = points[0];
  const [endX, endY] = points[points.length - 1];
  return Math.hypot(endX - x, endY - y) > 1e-3
    && points.every(([px, py], i) => !i || px === points[i - 1][0] || py === points[i - 1][1]);
}

function pointBounds(points: PointTuple[]): [number, number, number, number] {
  if (points.length === 0) {
    throw new Error("At least one point is required.");
  }
  for (let index = 0; index < points.length; index += 1) {
    const [x, y] = points[index];
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw new Error(`Point at index ${index} requires finite coordinates (got [${String(x)}, ${String(y)}]).`);
    }
  }
  return [
    Math.min(...points.map(([x]) => x)),
    Math.min(...points.map(([, y]) => y)),
    Math.max(...points.map(([x]) => x)),
    Math.max(...points.map(([, y]) => y)),
  ];
}
