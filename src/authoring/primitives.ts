import { withOrigin, type Placement } from "./placement.js";
import { contain } from "./containment.js";
import { fitText, isMonospaceFamily, textWidth, type TextMetrics, type TextOverflow } from "../card/text-fit.js";
import { Bounds, ElementLike, PlacedBlock, REFRESH_BLOCK_BOUNDS, TRANSLATE_BLOCK, boundsFor, translate } from "./bounds.js";
import { isColorRole, resolveColor, type ColorRole } from "./colors.js";
import { mergeElementMeta, type ElementTextRole } from "./htmlMeta.js";
import type { Scene } from "./scene.js";
import { connectRouted } from "./layout.js";

const MONOSPACE_FAMILY = 3;
const EXCALIFONT_FAMILY = 5;
const LEGEND_GRAPHEMES = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const WIDE_FALLBACK_CHAR = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u2E80-\u9FFF\uF900-\uFAFF\uFE30-\uFE6F\uFF00-\uFFEF]|\p{Extended_Pictographic}/u;

function metricsForScene(scene: Scene, override?: TextMetrics): TextMetrics {
  return override ?? scene.textMetrics;
}

/**
 * Resolve the actual Excalidraw font family `Scene.text` will emit for `family`
 * on `scene`, and measure a single-line legend label so SVG and official browser
 * exports do not wrap unexpectedly (covering Excalifont, Helvetica, Cascadia/monospace
 * including wide CJK/emoji fallback glyphs, and wider Excalidraw sans families such as Nunito).
 */
function resolveEmittedTextFont(
  scene: Scene,
  requestedFamily?: number,
  metricsOverride?: TextMetrics,
): { family: number; metrics: TextMetrics; wideSansScale: number } {
  let family = requestedFamily ?? (scene.textMetrics === "helvetica" ? 2 : EXCALIFONT_FAMILY);
  if (scene.style === "handwritten" && !isMonospaceFamily(family)) {
    family = EXCALIFONT_FAMILY;
  }
  if (metricsOverride !== undefined) {
    return { family, metrics: metricsOverride, wideSansScale: 1 };
  }
  if (isMonospaceFamily(family)) {
    return { family, metrics: "monospace", wideSansScale: 1 };
  }
  if (family === 1 || family === EXCALIFONT_FAMILY) {
    return { family, metrics: "handwritten", wideSansScale: 1 };
  }
  if (family === 2) {
    return { family, metrics: "helvetica", wideSansScale: 1 };
  }
  // Excalidraw proportional sans/display families (e.g. Nunito = 6, Lilita One = 7)
  // render wider uppercase/Latin advances than Helvetica.
  return { family, metrics: "helvetica", wideSansScale: 1.15 };
}

function measureLegendMonospaceWidth(text: string, size: number): number {
  if (text.length === 0) return 0;
  let units = 0;
  for (const { segment } of LEGEND_GRAPHEMES.segment(text)) {
    units += WIDE_FALLBACK_CHAR.test(segment) ? 1.08 : (600 / 1024) * 1.04;
  }
  return units * size + 2;
}

function measureLegendLabelWidth(
  label: string,
  size: number,
  effectiveFamily: number,
  effectiveMetrics: TextMetrics,
  wideSansScale: number,
  explicitMetrics: TextMetrics | undefined,
): number {
  if (explicitMetrics !== undefined) {
    // Honor explicit metrics override verbatim even when family is monospace.
    return explicitMetrics === "monospace"
      ? measureLegendMonospaceWidth(label, size)
      : textWidth(label, size, explicitMetrics);
  }
  if (effectiveMetrics === "monospace") {
    return measureLegendMonospaceWidth(label, size);
  }
  const base = textWidth(label, size, effectiveMetrics, effectiveFamily);
  if (wideSansScale > 1) {
    return Math.max(base * wideSansScale, textWidth(label, size, "handwritten"));
  }
  return base;
}

function insertElementsBefore(scene: Scene, moving: ElementLike[], before: ElementLike[]): void {
  if (moving.length === 0 || before.length === 0) return;
  const movingSet = new Set(moving);
  const beforeSet = new Set(before);
  const remaining = scene.elements.filter((el) => !movingSet.has(el));
  const insertAt = remaining.findIndex((el) => beforeSet.has(el));
  if (insertAt < 0) return;
  scene.elements = [
    ...remaining.slice(0, insertAt),
    ...moving,
    ...remaining.slice(insertAt),
  ];
}

// ---------------------------------------------------------------------------
// 1. Native vector micro-glyphs (folder / file)
// ---------------------------------------------------------------------------

export interface GlyphOptions {
  /** Nominal icon width in px (default 16). */
  size?: number;
  color?: string;
  backgroundColor?: string;
  accentColor?: string;
  strokeWidth?: number;
  roughness?: number;
  group?: boolean;
}

/** Draw a crisp, editable Excalidraw vector folder micro-glyph (zero raster). */
export function folderGlyph(scene: Scene, ...args: Placement<[options?: GlyphOptions]>): PlacedBlock {
  const [x, y, options = {}] = withOrigin(args, 1);
  const w = options.size ?? 16;
  const h = Math.round(w * 0.82);
  const tabW = Math.round(w * 0.44);
  const tabH = Math.max(3, Math.round(h * 0.28));
  const color = options.color ?? "#b45309";
  const backgroundColor = options.backgroundColor ?? "#fef3c7";
  const tabFill = options.accentColor ?? "#fde68a";
  const strokeWidth = options.strokeWidth ?? 1.25;
  const roughness = options.roughness ?? 0;

  const tab = scene.rect(x + 0.5, y, tabW, tabH + 2, {
    color,
    backgroundColor: tabFill,
    fillStyle: "solid",
    strokeWidth,
    roughness,
    cornerRadius: 2,
  });
  const body = scene.rect(x, y + tabH, w, h - tabH, {
    color,
    backgroundColor,
    fillStyle: "solid",
    strokeWidth,
    roughness,
    cornerRadius: 2.5,
  });
  const elements = [tab, body];
  if (options.group) scene.group(elements);
  return new PlacedBlock(elements, boundsFor(elements)).withBindingTarget(body);
}

/** Draw a crisp, editable Excalidraw vector file micro-glyph (zero raster). */
export function fileGlyph(scene: Scene, ...args: Placement<[options?: GlyphOptions]>): PlacedBlock {
  const [x, y, options = {}] = withOrigin(args, 1);
  const h = options.size ?? 16;
  const w = Math.round(h * 0.82);
  const color = options.color ?? "#475569";
  const backgroundColor = options.backgroundColor ?? "#ffffff";
  const ruleColor = options.accentColor ?? "#94a3b8";
  const strokeWidth = options.strokeWidth ?? 1.25;
  const roughness = options.roughness ?? 0;

  const page = scene.rect(x, y, w, h, {
    color,
    backgroundColor,
    fillStyle: "solid",
    strokeWidth,
    roughness,
    cornerRadius: 2,
  });
  const padX = Math.max(2.5, w * 0.22);
  const y1 = y + h * 0.36;
  const y2 = y + h * 0.62;
  const line1 = scene.line([[x + padX, y1], [x + w - padX, y1]], {
    color: ruleColor,
    strokeWidth: 1,
    roughness: 0,
    roundness: null,
  });
  const line2 = scene.line([[x + padX, y2], [x + w - padX * 1.4, y2]], {
    color: ruleColor,
    strokeWidth: 1,
    roughness: 0,
    roundness: null,
  });
  const elements = [page, line1, line2];
  if (options.group) scene.group(elements);
  return new PlacedBlock(elements, boundsFor(elements)).withBindingTarget(page);
}

// ---------------------------------------------------------------------------
// 2. Measured Badge & Pill primitives
// ---------------------------------------------------------------------------

export interface BadgeOptions {
  size?: number;
  fontSize?: number;
  color?: string;
  backgroundColor?: string;
  textColor?: string;
  strokeWidth?: number;
  roughness?: number;
  group?: boolean;
}

/** Draw a circular numbered/short badge with optically centered Excalidraw text. */
export function badge(scene: Scene, ...args: Placement<[label: string | number, options?: BadgeOptions]>): PlacedBlock {
  const [x, y, label, options = {}] = withOrigin(args, 2);
  const diameter = options.size ?? 24;
  const textStr = String(label);
  const fontSize = options.fontSize ?? Math.max(11, Math.round(diameter * 0.54));
  const color = options.color ?? "#1d4ed8";
  const backgroundColor = options.backgroundColor ?? "#2563eb";
  const textColor = options.textColor ?? "#ffffff";
  const strokeWidth = options.strokeWidth ?? 1;
  const roughness = options.roughness ?? 0;

  const circle = scene.ellipse(x, y, diameter, diameter, {
    color,
    backgroundColor,
    fillStyle: "solid",
    strokeWidth,
    roughness,
  });
  const lineHeight = 1.15;
  const textHeight = fontSize * lineHeight;
  const textY = y + (diameter - textHeight) / 2 + 0.5;
  const labelEl = scene.text(x, textY, textStr, {
    size: fontSize,
    color: textColor,
    width: diameter,
    align: "center",
    lineHeight,
  });
  const elements = [circle, labelEl];
  if (options.group !== false) scene.group(elements);
  return new PlacedBlock(elements, boundsFor([circle])).withBindingTarget(circle);
}

export interface PillOptions {
  fontSize?: number;
  paddingX?: number;
  paddingY?: number;
  minWidth?: number;
  height?: number;
  color?: ColorRole | string;
  backgroundColor?: string;
  textColor?: ColorRole | string;
  role?: ColorRole;
  family?: number;
  textRole?: ElementTextRole;
  strokeWidth?: number;
  cornerRadius?: number;
  roughness?: number;
  metrics?: TextMetrics;
  group?: boolean;
}

/** Draw a measured rounded text pill/chip with native Excalidraw text. */
export function pill(scene: Scene, ...args: Placement<[text: string, options?: PillOptions]>): PlacedBlock {
  const [x, y, text, options = {}] = withOrigin(args, 2);
  const fontSize = options.fontSize ?? 12;
  const paddingX = options.paddingX ?? 10;
  const paddingY = options.paddingY ?? 4;
  const lineHeight = 1.2;
  const metrics = metricsForScene(scene, options.metrics);
  const measuredW = Math.ceil(textWidth(text, fontSize, metrics, options.family)) + 4;
  const width = Math.max(options.minWidth ?? 0, measuredW + paddingX * 2);
  const textH = fontSize * lineHeight;
  const height = options.height ?? Math.ceil(textH + paddingY * 2);
  const role = options.role ?? (options.color && isColorRole(options.color) ? options.color : undefined);
  const color = resolveColor(options.color ?? role, "#93c5fd");
  const backgroundColor = options.backgroundColor ?? "#eff6ff";
  const textColor = resolveColor(options.textColor ?? role, "#1e40af");
  const strokeWidth = options.strokeWidth ?? 1;
  const cornerRadius = options.cornerRadius ?? 6;
  const roughness = options.roughness ?? 0;

  const rect = scene.rect(x, y, width, height, {
    color,
    backgroundColor,
    fillStyle: "solid",
    strokeWidth,
    roughness,
    cornerRadius,
  });
  const textEl = scene.text(x, y + (height - textH) / 2, text, {
    size: fontSize,
    color: textColor,
    width,
    align: "center",
    family: options.family,
    lineHeight,
    textRole: options.textRole,
    role,
  });
  if (role) mergeElementMeta(rect, { role });
  const elements = [rect, textEl];
  if (options.group !== false) scene.group(elements);
  return new PlacedBlock(elements, boundsFor([rect])).withBindingTarget(rect);
}

// ---------------------------------------------------------------------------
// 3. Indented Tree List primitive
// ---------------------------------------------------------------------------

export interface IndentedTreeNode {
  id?: string;
  name: string;
  kind?: "folder" | "file" | "none";
  badge?: string | number;
  highlighted?: boolean;
  children?: IndentedTreeNode[];
}

type NamedItem = { name: string } | { label: string } | { title: string };
export type TreeItem = Omit<IndentedTreeNode, "name" | "children"> & NamedItem & {
  children?: TreeItem[];
};

function itemName(item: NamedItem): string {
  if ("name" in item) return item.name;
  return "title" in item ? item.title : item.label;
}

export interface IndentedTreeOptions {
  x?: number;
  y?: number;
  width?: number;
  indent?: number;
  rowHeight?: number;
  paddingX?: number;
  paddingY?: number;
  fontSize?: number;
  framed?: boolean;
  frameColor?: string;
  frameBackground?: string;
  frameCornerRadius?: number;
  frameRoughness?: number;
  highlightStyle?: "pill" | "band";
  anchorDot?: boolean;
  /** Soft corner radius on tree branch elbows (default 8; set 0 for sharp 90° bends). */
  branchRadius?: number;
  guideColor?: string;
  accentColor?: string;
  highlightFill?: string;
  highlightStroke?: string;
  folderColor?: string;
  folderFill?: string;
  fileColor?: string;
  fileFill?: string;
  textColor?: string;
  highlightTextColor?: string;
  badgeSize?: number;
  metrics?: TextMetrics;
  groupRows?: boolean;
  /** Optional prefix applied to auto-registered HTML binding IDs and `row.id` (e.g. `"repo"` -> `"repo:root"`), while keeping `rows` keyed by local node IDs. */
  idPrefix?: string;
}

export interface IndentedTreeRow {
  id: string;
  path: string;
  name: string;
  kind: "folder" | "file" | "none";
  depth: number;
  block: PlacedBlock;
  /** Bindable anchor block (highlight pill/band when present, otherwise row block). */
  anchorBlock: PlacedBlock;
  centerY: number;
  bounds: Bounds;
}

export interface IndentedTreeResult {
  block: PlacedBlock;
  rows: Record<string, IndentedTreeRow>;
  rowList: IndentedTreeRow[];
}

const treeRowGuidesMap = new WeakMap<IndentedTreeRow, ElementLike[]>();

export function treeRowGuides(row: IndentedTreeRow): ElementLike[] {
  return treeRowGuidesMap.get(row) ?? [];
}

interface FlatTreeEntry {
  localId: string;
  id: string;
  path: string;
  name: string;
  kind: "folder" | "file" | "none";
  depth: number;
  parentIndex: number;
  badge?: string | number;
  highlighted: boolean;
  childIndices: number[];
}

function qualifyPrefixedId(id: string, idPrefix?: string): string {
  if (idPrefix === undefined) return id;
  const trimmed = idPrefix.trim();
  if (trimmed.length === 0) return id;
  const separator = trimmed.endsWith(":") || trimmed.endsWith("/") ? "" : ":";
  return `${trimmed}${separator}${id}`;
}

class IndentedTreeBlock extends PlacedBlock {
  constructor(
    elements: ElementLike[],
    bounds: Bounds,
    private readonly rowList: IndentedTreeRow[],
  ) {
    super(elements, bounds);
  }

  [TRANSLATE_BLOCK](dx: number, dy: number): this {
    super.translated(dx, dy);
    this.refreshRowGeometry();
    return this;
  }

  translated(dx: number, dy: number): this {
    return this[TRANSLATE_BLOCK](dx, dy);
  }

  [REFRESH_BLOCK_BOUNDS](): void {
    super[REFRESH_BLOCK_BOUNDS]();
    this.refreshRowGeometry();
  }

  private refreshRowGeometry(): void {
    for (const row of this.rowList) {
      row.block.bounds = boundsFor(row.block.elements);
      row.anchorBlock.bounds = boundsFor(row.anchorBlock.elements);
      row.bounds = row.block.bounds;
      row.centerY = row.anchorBlock.bounds.centerY;
    }
  }
}

function clampBranchRadius(requested: number, dx: number, dy: number): number {
  if (!Number.isFinite(requested) || requested <= 0) return 0;
  const maxR = Math.min(requested, Math.max(0, dx - 1), Math.max(0, dy - 1));
  return maxR >= 2 ? maxR : 0;
}

function roundedBranchElbow(trunkX: number, cy: number, targetX: number, r: number): Array<[number, number]> {
  const start: [number, number] = [trunkX, cy - r];
  const corner: [number, number] = [trunkX, cy];
  const endCurve: [number, number] = [trunkX + r, cy];
  const points: Array<[number, number]> = [start];
  const steps = 4;
  for (let step = 1; step <= steps; step += 1) {
    const t = step / (steps + 1);
    const inv = 1 - t;
    points.push([
      inv * inv * start[0] + 2 * inv * t * corner[0] + t * t * endCurve[0],
      inv * inv * start[1] + 2 * inv * t * corner[1] + t * t * endCurve[1],
    ]);
  }
  points.push(endCurve);
  if (targetX > endCurve[0] + 0.5) {
    points.push([targetX, cy]);
  }
  return points;
}

/** Render a vertical indented hierarchy with soft rounded branch guides and folder/file glyphs. */
export function indentedTree(
  scene: Scene,
  root: TreeItem,
  options: IndentedTreeOptions = {},
): IndentedTreeResult {
  const x = options.x ?? 0;
  const y = options.y ?? 0;
  const highlightStyle = options.highlightStyle ?? "pill";
  const indent = options.indent ?? 26;
  const rowHeight = options.rowHeight ?? (highlightStyle === "band" ? 34 : 46);
  const paddingX = options.paddingX ?? 20;
  const paddingY = options.paddingY ?? 16;
  const fontSize = options.fontSize ?? 15;
  const framed = options.framed ?? true;
  const anchorDot = options.anchorDot ?? (highlightStyle === "pill");
  const guideColor = options.guideColor ?? "#cbd5e1";
  const accentColor = options.accentColor ?? "#2563eb";
  const highlightFill = options.highlightFill ?? "#eff6ff";
  const highlightStroke = options.highlightStroke ?? "#93c5fd";
  const textColor = options.textColor ?? "#0f172a";
  const highlightTextColor = options.highlightTextColor ?? "#1e3a8a";
  const badgeSize = options.badgeSize ?? 22;
  const metrics = metricsForScene(scene, options.metrics);
  const groupRows = options.groupRows ?? true;

  const entries: FlatTreeEntry[] = [];
  const usedIds = new Set<string>();
  const walk = (node: TreeItem, depth: number, parentIndex: number, parentPath: string): number => {
    const name = itemName(node);
    const cleanName = name.replace(/\/+$/, "");
    const path = depth === 0 ? name : `${parentPath ? `${parentPath}/` : ""}${name}`;
    const baseId = node.id ?? (depth === 0 ? "root" : `${parentPath ? `${parentPath}/` : ""}${cleanName}`);
    let localId = baseId;
    let suffix = 2;
    while (usedIds.has(localId)) {
      localId = `${baseId}-${suffix++}`;
    }
    usedIds.add(localId);
    const id = qualifyPrefixedId(localId, options.idPrefix);

    const index = entries.length;
    const entry: FlatTreeEntry = {
      localId,
      id,
      path,
      name,
      kind: node.kind ?? (node.children?.length || name.endsWith("/") ? "folder" : "file"),
      depth,
      parentIndex,
      badge: node.badge,
      highlighted: Boolean(node.highlighted ?? node.badge !== undefined),
      childIndices: [],
    };
    entries.push(entry);
    if (parentIndex >= 0) entries[parentIndex].childIndices.push(index);

    const nextParentPath = depth === 0 ? "" : `${parentPath ? `${parentPath}/` : ""}${cleanName}`;
    for (const child of node.children ?? []) {
      walk(child, depth + 1, index, nextParentPath);
    }
    return index;
  };
  walk(root, 0, -1, "");

  const glyphSlot = 22;
  const lineHeight = 1.2;
  const textHeight = fontSize * lineHeight;
  const pillPadLeft = 10;
  const pillPadRight = 14;
  const pillH = Math.min(rowHeight - 8, Math.max(30, Math.ceil(textHeight + 12)));

  let maxContentRight = 0;
  for (const entry of entries) {
    const textW = Math.ceil(textWidth(entry.name, fontSize, metrics)) + 6;
    const baseRight = entry.depth * indent + glyphSlot + textW;
    const extra = entry.highlighted
      ? (highlightStyle === "band" ? badgeSize + 36 : pillPadRight + 12)
      : 8;
    maxContentRight = Math.max(maxContentRight, baseRight + extra);
  }
  const width = options.width ?? Math.max(260, Math.ceil(paddingX * 2 + maxContentRight));
  const height = paddingY * 2 + entries.length * rowHeight;

  const allElements: ElementLike[] = [];
  let frameRect: ElementLike | undefined;
  if (framed) {
    frameRect = scene.rect(x, y, width, height, {
      color: options.frameColor ?? "#cbd5e1",
      backgroundColor: options.frameBackground ?? "#f8fafc",
      fillStyle: "solid",
      strokeWidth: 1.25,
      roughness: options.frameRoughness ?? 0.6,
      cornerRadius: options.frameCornerRadius ?? 12,
    });
    allElements.push(frameRect);
  }

  const rowCenterY = (index: number) => y + paddingY + index * rowHeight + rowHeight / 2;
  const rowContentX = (depth: number) => x + paddingX + depth * indent;

  // Draw highlight backgrounds first so branch trunks pass cleanly over band margins
  const highlightRects = new Map<number, ElementLike>();
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (!entry.highlighted) continue;
    const cy = rowCenterY(i);
    if (highlightStyle === "band") {
      const bandInset = Math.max(8, Math.round(paddingX * 0.55));
      const bandH = rowHeight - 4;
      const rect = scene.rect(x + bandInset, cy - bandH / 2, width - bandInset * 2, bandH, {
        color: highlightStroke,
        backgroundColor: highlightFill,
        fillStyle: "solid",
        strokeWidth: 1,
        roughness: 0.4,
        cornerRadius: 6,
      });
      highlightRects.set(i, rect);
      allElements.push(rect);
    } else {
      const contentX = rowContentX(entry.depth);
      const textW = Math.ceil(textWidth(entry.name, fontSize, metrics)) + 6;
      const px = contentX - pillPadLeft;
      const pw = Math.min(width - (px - x) - 10, pillPadLeft + glyphSlot + textW + pillPadRight);
      const rect = scene.rect(px, cy - pillH / 2, pw, pillH, {
        color: highlightStroke,
        backgroundColor: highlightFill,
        fillStyle: "solid",
        strokeWidth: 1.25,
        roughness: 0.5,
        cornerRadius: 8,
      });
      highlightRects.set(i, rect);
      allElements.push(rect);
    }
  }

  // Soft rounded branch guides (vertical trunks + smooth curved child elbows)
  const branchRadius = options.branchRadius ?? 8;
  const guideElements: ElementLike[] = [];
  const rowGuides = entries.map((): ElementLike[] => []);
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (entry.childIndices.length === 0) continue;
    const trunkX = rowContentX(entry.depth) + 8;
    const startY = rowCenterY(i) + 10;
    const lastChildIdx = entry.childIndices[entry.childIndices.length - 1];
    const lastChild = entries[lastChildIdx];
    const lastChildY = rowCenterY(lastChildIdx);
    const lastTargetX = lastChild.highlighted && highlightStyle === "pill"
      ? rowContentX(lastChild.depth) - pillPadLeft
      : rowContentX(lastChild.depth) - 4;
    const lastR = clampBranchRadius(branchRadius, lastTargetX - trunkX, lastChildY - startY);

    if (lastChildY - lastR > startY + 0.5) {
      const trunk = scene.line([[trunkX, startY], [trunkX, lastChildY - lastR]], {
        color: guideColor,
        strokeWidth: 1.25,
        roughness: 0,
        roundness: null,
      });
      guideElements.push(trunk);
      rowGuides[entry.childIndices[0]].push(trunk);
    }
    for (const childIdx of entry.childIndices) {
      const child = entries[childIdx];
      const cy = rowCenterY(childIdx);
      const targetX = child.highlighted && highlightStyle === "pill"
        ? rowContentX(child.depth) - pillPadLeft
        : rowContentX(child.depth) - 4;
      if (targetX > trunkX + 1) {
        const r = clampBranchRadius(branchRadius, targetX - trunkX, cy - startY);
        const pts: Array<[number, number]> = r >= 2
          ? roundedBranchElbow(trunkX, cy, targetX, r)
          : [[trunkX, cy], [targetX, cy]];
        const elbow = scene.line(pts, {
          color: guideColor,
          strokeWidth: 1.25,
          roughness: 0,
          roundness: null,
        });
        guideElements.push(elbow);
        rowGuides[childIdx].push(elbow);
      }
    }
  }
  if (guideElements.length > 0 && groupRows) scene.group(guideElements);
  allElements.push(...guideElements);

  // Foreground rows (glyph + label + optional badge/dot)
  const rows: Record<string, IndentedTreeRow> = {};
  const rowList: IndentedTreeRow[] = [];
  const rowAnchorIds: string[] = [];

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const cy = rowCenterY(i);
    const contentX = rowContentX(entry.depth);
    const rowEls: ElementLike[] = [];
    const highlightRect = highlightRects.get(i);
    if (highlightRect) rowEls.push(highlightRect);

    let textX = contentX;
    if (entry.kind === "folder") {
      const glyph = folderGlyph(scene, contentX, cy - 6.5, {
        size: 16,
        color: options.folderColor,
        backgroundColor: options.folderFill,
      });
      rowEls.push(...glyph.elements);
      textX = contentX + glyphSlot;
    } else if (entry.kind === "file") {
      const glyph = fileGlyph(scene, contentX + 1, cy - 8, {
        size: 16,
        color: options.fileColor,
        backgroundColor: options.fileFill,
      });
      rowEls.push(...glyph.elements);
      textX = contentX + glyphSlot;
    }

    const labelW = Math.ceil(textWidth(entry.name, fontSize, metrics)) + 8;
    const labelEl = scene.text(textX, cy - textHeight / 2, entry.name, {
      size: fontSize,
      color: entry.highlighted ? highlightTextColor : textColor,
      width: labelW,
      lineHeight,
    });
    rowEls.push(labelEl);

    if (entry.badge !== undefined && highlightStyle === "band") {
      const bandInset = Math.max(8, Math.round(paddingX * 0.55));
      const bx = x + width - bandInset - badgeSize - 10;
      const b = badge(scene, bx, cy - badgeSize / 2, entry.badge, {
        size: badgeSize,
        backgroundColor: accentColor,
        color: accentColor,
        group: false,
      });
      rowEls.push(...b.elements);
    } else if (entry.highlighted && anchorDot && highlightRect) {
      const dotR = 3.5;
      const dotX = Number(highlightRect.x) + Number(highlightRect.width) - dotR;
      const dot = scene.ellipse(dotX, cy - dotR, dotR * 2, dotR * 2, {
        color: accentColor,
        backgroundColor: accentColor,
        fillStyle: "solid",
        strokeWidth: 1,
        roughness: 0,
      });
      rowEls.push(dot);
    }

    // Track only newly added foreground elements (highlightRect was already pushed to allElements)
    for (const el of rowEls) {
      if (el !== highlightRect) allElements.push(el);
    }
    if (groupRows) scene.group(rowEls);

    const rowBlock = new PlacedBlock(rowEls, boundsFor(rowEls));
    const anchorBlock = highlightRect
      ? new PlacedBlock([highlightRect], boundsFor([highlightRect])).withBindingTarget(highlightRect)
      : rowBlock;
    const rowInfo: IndentedTreeRow = {
      id: entry.id,
      path: entry.path,
      name: entry.name,
      kind: entry.kind,
      depth: entry.depth,
      block: rowBlock,
      anchorBlock,
      centerY: cy,
      bounds: rowBlock.bounds,
    };
    rows[entry.localId] = rowInfo;
    rowList.push(rowInfo);
    treeRowGuidesMap.set(rowInfo, [...rowGuides[i]]);
    const anchorId = String((highlightRect ?? labelEl).id);
    rowAnchorIds.push(anchorId);
    scene.registerBinding({
      target: { kind: "node", id: entry.id },
      title: entry.name,
      elementIds: [...rowEls, ...rowGuides[i]].map((element) => String(element.id)),
      anchorId,
      parentId: rowAnchorIds[entry.parentIndex],
    });
  }

  const outerBlock = new IndentedTreeBlock(allElements, boundsFor(allElements), rowList);
  if (frameRect) outerBlock.withBindingTarget(frameRect);
  return { block: outerBlock, rows, rowList };
}

// ---------------------------------------------------------------------------
// 4. Callout Rail primitive
// ---------------------------------------------------------------------------

export interface CalloutRailItem {
  id?: string;
  anchor?: PlacedBlock;
  anchorY?: number;
  number?: string | number;
  title: string;
  path?: string;
  body: string;
}

export type CalloutItem = Omit<CalloutRailItem, "title"> & NamedItem;

export interface CalloutRailOptions {
  x?: number;
  y?: number;
  width?: number;
  minGap?: number;
  /** Draw dashed connectors from each item's `anchor` to its card (default true when anchors exist). */
  connect?: boolean;
  /** Emit native Excalidraw bindings when anchors provide a binding target (default true). */
  bindings?: boolean;
  dashed?: boolean;
  connectorColor?: string;
  strokeWidth?: number;
  cardBackground?: string;
  cardBorder?: string;
  cornerRadius?: number;
  roughness?: number;
  badgeSize?: number;
  badgeColor?: string;
  badgeTextColor?: string;
  titleSize?: number;
  bodySize?: number;
  titleColor?: string;
  bodyColor?: string;
  showPathPill?: boolean;
  /** When `connect === false`, distribute gap so the stack matches this height cleanly. */
  targetHeight?: number;
  balanceLines?: boolean;
  metrics?: TextMetrics;
  groupCards?: boolean;
  /** Optional prefix applied to auto-registered HTML binding IDs (e.g. `"notes"` -> `"notes:1"`), while keeping `cards` keyed by local item IDs. */
  idPrefix?: string;
}

export interface CalloutRailResult {
  block: PlacedBlock;
  cards: Record<string, PlacedBlock>;
  cardList: PlacedBlock[];
  connectors: ElementLike[];
}

class CalloutRailBlock extends PlacedBlock {
  constructor(
    elements: ElementLike[],
    bounds: Bounds,
    private readonly cardList: PlacedBlock[],
  ) {
    super(elements, bounds);
    contain(this, cardList);
  }

  [TRANSLATE_BLOCK](dx: number, dy: number): this {
    super.translated(dx, dy);
    this.refreshCardGeometry();
    return this;
  }

  translated(dx: number, dy: number): this {
    return this[TRANSLATE_BLOCK](dx, dy);
  }

  [REFRESH_BLOCK_BOUNDS](): void {
    super[REFRESH_BLOCK_BOUNDS]();
    this.refreshCardGeometry();
  }

  private refreshCardGeometry(): void {
    for (const card of this.cardList) {
      card.bounds = card.bindingTarget ? boundsFor([card.bindingTarget]) : boundsFor(card.elements);
    }
  }
}

/** Place an aligned vertical rail of callout cards, optionally connected to left anchors with bound leaders. */
export function calloutRail(
  scene: Scene,
  items: CalloutItem[],
  options: CalloutRailOptions = {},
): CalloutRailResult {
  const x = options.x ?? 0;
  const topFloor = options.y ?? 0;
  const width = options.width ?? 430;
  const minGap = options.minGap ?? 14;
  const connect = options.connect ?? items.some((item) => Boolean(item.anchor));
  const useBindings = options.bindings ?? true;
  const dashed = options.dashed ?? true;
  const connectorColor = options.connectorColor ?? "#2563eb";
  const strokeWidth = options.strokeWidth ?? 1.5;
  const cardBackground = options.cardBackground ?? "#ffffff";
  const cardBorder = options.cardBorder ?? "#93c5fd";
  const cornerRadius = options.cornerRadius ?? 10;
  const roughness = options.roughness ?? 0.6;
  const badgeSize = options.badgeSize ?? 24;
  const badgeColor = options.badgeColor ?? "#2563eb";
  const badgeTextColor = options.badgeTextColor ?? "#ffffff";
  const titleSize = options.titleSize ?? 15;
  const bodySize = options.bodySize ?? 13;
  const titleColor = options.titleColor ?? "#0f172a";
  const bodyColor = options.bodyColor ?? "#475569";
  const showPathPill = options.showPathPill ?? true;
  const balanceLines = options.balanceLines ?? true;
  const metrics = metricsForScene(scene, options.metrics);
  const groupCards = options.groupCards ?? true;

  const padX = 16;
  const padTop = 12;
  const padBottom = 13;
  const titleBodyGap = 6;
  const badgeGap = 10;
  const lineHeight = 1.24;

  const pillFont = 11.5;
  const pillH = 22;
  const pillRowGap = 6;
  const seenKeys = new Set<string>();
  // Pass 1: measure every card height (including wrapped titles and stacked path pills when tight)
  const measured = items.map((input, index) => {
    const item = { ...input, title: "title" in input ? input.title : itemName(input) };
    const key = item.id ?? String(item.number ?? index + 1);
    if (seenKeys.has(key)) {
      throw new Error(`Duplicate calloutRail item key '${key}'; pass unique item ids or numbers.`);
    }
    seenKeys.add(key);

    const hasBadge = item.number !== undefined;
    const textOffsetX = hasBadge ? badgeSize + badgeGap : 0;
    const cardInnerW = Math.max(80, width - padX * 2);
    const bodyWidth = Math.max(80, cardInnerW - textOffsetX);
    const hasPathPill = Boolean(showPathPill && item.path);
    const pillMultiline = hasPathPill && item.path!.includes("\n");
    const naturalPillW = hasPathPill ? Math.ceil(textWidth(item.path!, pillFont, metrics)) + 4 + 16 : 0;
    const inlineTitleW = cardInnerW - textOffsetX - (hasPathPill ? naturalPillW + 10 : 0);
    const inlineTitleFit = hasPathPill && !pillMultiline && inlineTitleW >= 80
      ? fitText(item.title, { width: inlineTitleW, size: titleSize, lineHeight: 1.2, metrics })
      : null;
    const stackPathPill = hasPathPill && (pillMultiline || !inlineTitleFit || inlineTitleFit.overflowed);

    let pillW = naturalPillW;
    let pillBoxH = pillH;
    let pillOffsetX = textOffsetX;
    let pillText = item.path ?? "";
    let pillTextSize = pillFont;
    let pillLineHeight = 1.2;
    let pillTextH = pillFont * 1.2;
    let pillClamped = false;
    if (hasPathPill && stackPathPill) {
      if (pillMultiline || naturalPillW > cardInnerW) {
        const innerPillTextW = Math.max(24, cardInnerW - 16);
        const fittedPill = fitText(item.path!, {
          width: innerPillTextW,
          size: pillFont,
          minSize: 8.5,
          lineHeight: 1.2,
          metrics,
        });
        pillClamped = true;
        pillW = naturalPillW > cardInnerW ? cardInnerW : Math.min(cardInnerW, Math.ceil(fittedPill.width) + 16);
        pillOffsetX = textOffsetX + pillW <= cardInnerW ? textOffsetX : 0;
        pillBoxH = Math.max(pillH, Math.ceil(fittedPill.height + 8));
        pillText = fittedPill.text;
        pillTextSize = fittedPill.size;
        pillLineHeight = fittedPill.lineHeight;
        pillTextH = fittedPill.height;
      } else if (textOffsetX + naturalPillW > cardInnerW) {
        pillOffsetX = 0;
      }
    }

    const titleMaxW = stackPathPill
      ? bodyWidth
      : Math.max(1, hasPathPill ? inlineTitleW : bodyWidth);
    const fittedTitle = stackPathPill || !inlineTitleFit
      ? fitText(item.title, { width: titleMaxW, size: titleSize, lineHeight: 1.2, metrics })
      : inlineTitleFit;
    const fittedBody = fitText(item.body, {
      width: bodyWidth,
      size: bodySize,
      lineHeight,
      metrics,
      balanceLines,
    });
    const titleRowH = Math.max(
      hasBadge ? badgeSize : 0,
      hasPathPill && !stackPathPill ? pillH : 0,
      Math.ceil(fittedTitle.height),
    );
    const headerH = stackPathPill ? titleRowH + pillRowGap + pillBoxH : titleRowH;
    const height = Math.ceil(padTop + headerH + titleBodyGap + fittedBody.height + padBottom);
    const desiredCenterY = item.anchorY ?? item.anchor?.bounds.centerY;
    return {
      key,
      item,
      index,
      hasBadge,
      hasPathPill,
      pillW,
      pillBoxH,
      pillOffsetX,
      pillText,
      pillTextSize,
      pillLineHeight,
      pillTextH,
      pillClamped,
      stackPathPill,
      textOffsetX,
      bodyWidth,
      titleMaxW,
      fittedTitle,
      fittedBody,
      titleRowH,
      headerH,
      height,
      desiredCenterY,
    };
  });

  // Pass 2: compute Y positions (anchor-aligned monotonic rail OR height-equalized stack)
  const cardTops: number[] = [];
  if (connect || measured.some((m) => m.desiredCenterY !== undefined)) {
    let cursor = topFloor;
    for (const m of measured) {
      const idealTop = m.desiredCenterY !== undefined ? m.desiredCenterY - m.height / 2 : cursor;
      const top = Math.max(cursor, idealTop);
      cardTops.push(top);
      cursor = top + m.height + minGap;
    }
  } else {
    const totalCardH = measured.reduce((sum, m) => sum + m.height, 0);
    const gap = options.targetHeight && measured.length > 1
      ? Math.max(minGap, (options.targetHeight - totalCardH) / (measured.length - 1))
      : minGap;
    let cursor = topFloor;
    for (const m of measured) {
      cardTops.push(cursor);
      cursor += m.height + gap;
    }
  }

  // Pass 3: render cards and optional bound connectors
  const cards: Record<string, PlacedBlock> = {};
  const cardList: PlacedBlock[] = [];
  const connectors: ElementLike[] = [];
  const allElements: ElementLike[] = [];

  for (let i = 0; i < measured.length; i += 1) {
    const m = measured[i];
    const cardY = cardTops[i];
    const cardEls: ElementLike[] = [];

    const cardRect = scene.rect(x, cardY, width, m.height, {
      color: cardBorder,
      backgroundColor: cardBackground,
      fillStyle: "solid",
      strokeWidth: 1.25,
      roughness,
      cornerRadius,
    });
    cardEls.push(cardRect);

    const headerTopY = cardY + padTop;
    const badgeTopY = headerTopY + (m.titleRowH - badgeSize) / 2;
    if (m.hasBadge) {
      const b = badge(scene, x + padX, badgeTopY, m.item.number!, {
        size: badgeSize,
        backgroundColor: badgeColor,
        color: badgeColor,
        textColor: badgeTextColor,
        group: false,
      });
      cardEls.push(...b.elements);
    }

    const titleX = x + padX + m.textOffsetX;
    if (m.hasPathPill) {
      const pillX = m.stackPathPill ? x + padX + m.pillOffsetX : x + width - padX - m.pillW;
      const pillY = m.stackPathPill
        ? headerTopY + m.titleRowH + pillRowGap
        : headerTopY + (m.titleRowH - pillH) / 2;
      if (m.pillClamped) {
        const pRect = scene.rect(pillX, pillY, m.pillW, m.pillBoxH, {
          color: "#c7d2fe",
          backgroundColor: "#eef2ff",
          fillStyle: "solid",
          strokeWidth: 1,
          roughness: 0,
          cornerRadius: 6,
        });
        const pText = scene.text(pillX, pillY + Math.max(0, (m.pillBoxH - m.pillTextH) / 2), m.pillText, {
          size: m.pillTextSize,
          color: "#3730a3",
          width: m.pillW,
          align: "center",
          lineHeight: m.pillLineHeight,
        });
        cardEls.push(pRect, pText);
      } else {
        const p = pill(scene, pillX, pillY, m.pillText, {
          fontSize: m.pillTextSize,
          paddingX: 8,
          height: m.pillBoxH,
          minWidth: m.pillW,
          color: "#c7d2fe",
          backgroundColor: "#eef2ff",
          textColor: "#3730a3",
          cornerRadius: 6,
          metrics,
          group: false,
        });
        cardEls.push(...p.elements);
      }
    }

    const titleY = headerTopY + Math.max(0, (m.titleRowH - m.fittedTitle.height) / 2);
    const titleEl = scene.text(titleX, titleY, m.fittedTitle.text, {
      size: m.fittedTitle.size,
      color: titleColor,
      width: m.titleMaxW,
      lineHeight: m.fittedTitle.lineHeight,
      textRole: "title",
    });
    cardEls.push(titleEl);

    const bodyY = cardY + padTop + m.headerH + titleBodyGap;
    const bodyEl = scene.text(titleX, bodyY, m.fittedBody.text, {
      size: m.fittedBody.size,
      color: bodyColor,
      width: m.bodyWidth,
      lineHeight: m.fittedBody.lineHeight,
    });
    cardEls.push(bodyEl);

    if (groupCards) scene.group(cardEls);
    const cardBlock = new PlacedBlock(cardEls, boundsFor([cardRect])).withBindingTarget(cardRect);
    const key = m.key;
    cards[key] = cardBlock;
    cardList.push(cardBlock);
    allElements.push(...cardEls);

    let leader: ElementLike | undefined;
    if (connect && m.item.anchor) {
      const canBind = useBindings && Boolean(m.item.anchor.bindingTarget);
      const dy = Math.abs(m.item.anchor.bounds.centerY - cardBlock.bounds.centerY);
      const routed = connectRouted(scene, m.item.anchor, cardBlock, {
        from: "right",
        to: "left",
        path: dashed ? (dy <= 12 ? "straight" : "orthogonal") : undefined,
        dashed,
        bindings: canBind,
        color: connectorColor,
        strokeWidth,
      });
      leader = routed.arrow;
      connectors.push(leader);
      allElements.push(leader);
    }
    scene.registerBinding({
      target: { kind: "area", id: qualifyPrefixedId(key, options.idPrefix) },
      title: m.item.title,
      elementIds: [...cardEls, ...(leader ? [leader] : [])].map((element) => String(element.id)),
      anchorId: String(cardRect.id),
    });
  }

  return {
    block: new CalloutRailBlock(allElements, boundsFor(allElements), cardList),
    cards,
    cardList,
    connectors,
  };
}

// ---------------------------------------------------------------------------
// 5. Window Frame wrapper primitive
// ---------------------------------------------------------------------------

export interface WindowFrameOptions {
  x?: number;
  y?: number;
  width?: number;
  minHeight?: number;
  title?: string;
  chip?: string;
  trafficLights?: boolean;
  titleBarHeight?: number;
  paddingX?: number;
  paddingY?: number;
  color?: string;
  backgroundColor?: string;
  dividerColor?: string;
  titleColor?: string;
  cornerRadius?: number;
  roughness?: number;
  groupChrome?: boolean;
}

/** Wrap any placed block in a crisp hand-drawn window frame with titlebar and divider. */
export function windowFrame(
  scene: Scene,
  content: PlacedBlock,
  options: WindowFrameOptions = {},
): PlacedBlock {
  const titleBarHeight = options.titleBarHeight ?? 42;
  const paddingX = options.paddingX ?? 12;
  const paddingY = options.paddingY ?? 10;
  const trafficLights = options.trafficLights ?? true;
  const width = options.width ?? Math.max(280, Math.ceil(content.bounds.width + paddingX * 2));
  const metrics = metricsForScene(scene);

  const titleLeftOffset = trafficLights ? 16 + 3 * 16 + 10 : 16;
  const fullInnerW = Math.max(24, width - 32);
  const chipH = 24;
  const chipFont = 12;
  const chipMultiline = Boolean(options.chip && options.chip.includes("\n"));
  const naturalChipW = options.chip ? Math.ceil(textWidth(options.chip, chipFont, metrics)) + 24 : 0;
  const chipMinLeft = trafficLights ? 16 + 2 * 16 + 10 + 10 : 14;
  const maxInlineChipW = width - chipMinLeft - 14;
  const stackChip = Boolean(options.chip && (chipMultiline || naturalChipW > maxInlineChipW));

  let chipW = naturalChipW;
  let chipBoxH = chipH;
  let chipText = options.chip ?? "";
  let chipTextSize = chipFont;
  let chipLineHeight = 1.2;
  let chipTextH = chipFont * 1.2;
  let chipClamped = false;
  if (stackChip && options.chip && (chipMultiline || naturalChipW > fullInnerW)) {
    const fittedChip = fitText(options.chip, {
      width: Math.max(20, fullInnerW - 20),
      size: chipFont,
      minSize: 9,
      lineHeight: 1.2,
      metrics,
    });
    chipClamped = true;
    chipW = naturalChipW > fullInnerW ? fullInnerW : Math.min(fullInnerW, Math.ceil(fittedChip.width) + 20);
    chipBoxH = Math.max(chipH, Math.ceil(fittedChip.height + 8));
    chipText = fittedChip.text;
    chipTextSize = fittedChip.size;
    chipLineHeight = fittedChip.lineHeight;
    chipTextH = fittedChip.height;
  }

  const row1Height = Math.max(
    titleBarHeight,
    options.chip && !stackChip ? chipH + 8 : 0,
    trafficLights ? 22 : 18,
  );
  const rightReserve = options.chip && !stackChip ? 14 + chipW + 10 : 16;
  const inlineTitleW = width - titleLeftOffset - rightReserve;

  let stackedTitle = false;
  let fittedTitle: ReturnType<typeof fitText> | null = null;
  let titleWidth = Math.max(1, inlineTitleW);
  let headerCursorY = row1Height;
  let stackedChipTopOffset = 0;
  if (stackChip) {
    stackedChipTopOffset = headerCursorY + 2;
    headerCursorY = stackedChipTopOffset + chipBoxH + 6;
  }

  let stackedTitleTopOffset = 0;
  if (options.title) {
    const inlineFit = !stackChip && inlineTitleW >= 40
      ? fitText(options.title, {
        width: inlineTitleW,
        size: 14,
        minSize: 11,
        maxLines: 1,
        lineHeight: 1.2,
        metrics,
      })
      : null;
    if (inlineFit && !inlineFit.overflowed) {
      fittedTitle = inlineFit;
      titleWidth = inlineTitleW;
    } else {
      stackedTitle = true;
      titleWidth = fullInnerW;
      fittedTitle = fitText(options.title, {
        width: titleWidth,
        size: 14,
        minSize: 10,
        lineHeight: 1.2,
        metrics,
      });
      stackedTitleTopOffset = headerCursorY + 2;
      headerCursorY = stackedTitleTopOffset + Math.ceil(fittedTitle.height) + 8;
    }
  }
  const effectiveTitleBarHeight = headerCursorY;

  const x = options.x ?? content.bounds.left - paddingX;
  const y = options.y ?? content.bounds.top - effectiveTitleBarHeight - paddingY;
  const targetContentX = x + paddingX;
  const targetContentY = y + effectiveTitleBarHeight + paddingY;

  const dx = targetContentX - content.bounds.left;
  const dy = targetContentY - content.bounds.top;
  if (dx !== 0 || dy !== 0) {
    content[TRANSLATE_BLOCK](dx, dy);
  }

  const naturalHeight = effectiveTitleBarHeight + paddingY * 2 + content.bounds.height;
  const height = Math.max(options.minHeight ?? 0, Math.ceil(naturalHeight));
  const color = options.color ?? "#334155";
  const backgroundColor = options.backgroundColor ?? "#ffffff";
  const dividerColor = options.dividerColor ?? "#e2e8f0";
  const titleColor = options.titleColor ?? "#334155";
  const cornerRadius = options.cornerRadius ?? 14;
  const roughness = options.roughness ?? 0.7;

  const outerRect = scene.rect(x, y, width, height, {
    color,
    backgroundColor,
    fillStyle: "solid",
    strokeWidth: 1.5,
    roughness,
    cornerRadius,
  });

  const chromeEls: ElementLike[] = [outerRect];
  const barCenterY = y + row1Height / 2;
  const titleLeft = x + titleLeftOffset;

  if (trafficLights) {
    const dotSize = 10;
    const dotColors = ["#f87171", "#fbbf24", "#4ade80"];
    dotColors.forEach((fill, idx) => {
      chromeEls.push(
        scene.ellipse(x + 16 + idx * 16, barCenterY - dotSize / 2, dotSize, dotSize, {
          color: fill,
          backgroundColor: fill,
          fillStyle: "solid",
          strokeWidth: 1,
          roughness: 0,
        }),
      );
    });
  }

  if (options.chip) {
    const chipX = stackChip ? x + 16 : x + width - 14 - chipW;
    const chipY = stackChip ? y + stackedChipTopOffset : barCenterY - chipBoxH / 2;
    if (chipClamped) {
      const cRect = scene.rect(chipX, chipY, chipW, chipBoxH, {
        color: "#cbd5e1",
        backgroundColor: "#f8fafc",
        fillStyle: "solid",
        strokeWidth: 1,
        roughness: 0,
        cornerRadius: 6,
      });
      const cText = scene.text(chipX, chipY + Math.max(0, (chipBoxH - chipTextH) / 2), chipText, {
        size: chipTextSize,
        color: "#475569",
        width: chipW,
        align: "center",
        lineHeight: chipLineHeight,
      });
      chromeEls.push(cRect, cText);
    } else {
      const chipBlock = pill(scene, chipX, chipY, chipText, {
        fontSize: chipTextSize,
        paddingX: 10,
        height: chipBoxH,
        minWidth: chipW,
        color: "#cbd5e1",
        backgroundColor: "#f8fafc",
        textColor: "#475569",
        cornerRadius: 6,
        metrics,
        group: false,
      });
      chromeEls.push(...chipBlock.elements);
    }
  }

  if (options.title && fittedTitle) {
    const tx = stackedTitle ? x + 16 : titleLeft;
    const ty = stackedTitle ? y + stackedTitleTopOffset : barCenterY - fittedTitle.height / 2;
    chromeEls.push(
      scene.text(tx, ty, fittedTitle.text, {
        size: fittedTitle.size,
        color: titleColor,
        width: titleWidth,
        lineHeight: fittedTitle.lineHeight,
        textRole: "title",
      }),
    );
  }

  chromeEls.push(
    scene.line([[x + 1, y + effectiveTitleBarHeight], [x + width - 1, y + effectiveTitleBarHeight]], {
      color: dividerColor,
      strokeWidth: 1,
      roughness: 0,
      roundness: null,
    }),
  );

  // Place outer window rect strictly behind content so rows render on top
  insertElementsBefore(scene, [outerRect], content.elements);
  if (options.groupChrome !== false) scene.group(chromeEls);

  const allElements = [...chromeEls, ...content.elements];
  const window = new WindowFrameBlock(allElements, outerRect, content).withBindingTarget(outerRect);
  contain(window, [content], { x: paddingX, y: paddingY, header: effectiveTitleBarHeight });
  return window;
}

class WindowFrameBlock extends PlacedBlock {
  constructor(
    elements: ElementLike[],
    private readonly outerRect: ElementLike,
    private readonly content: PlacedBlock,
  ) {
    super(elements, boundsFor([outerRect]));
  }

  [TRANSLATE_BLOCK](dx: number, dy: number): this {
    translate(this.elements, dx, dy);
    this.bounds = boundsFor([this.outerRect]);
    this.content[REFRESH_BLOCK_BOUNDS]();
    return this;
  }

  translated(dx: number, dy: number): this {
    return this[TRANSLATE_BLOCK](dx, dy);
  }

  [REFRESH_BLOCK_BOUNDS](): void {
    this.bounds = boundsFor([this.outerRect]);
    this.content[REFRESH_BLOCK_BOUNDS]();
  }
}

// ---------------------------------------------------------------------------
// 6. Clipped Diagonal Hatch Overlay
// ---------------------------------------------------------------------------

export type HatchOverlayRect =
  | Bounds
  | PlacedBlock
  | { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
  | { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  | ElementLike;

export interface HatchOverlayOptions {
  /** Axis spacing in px between adjacent diagonal hatch lines (default: 10). */
  step?: number;
  /** Uniform inset padding inside the rectangle in px (default: 4). */
  pad?: number;
  /** Stroke color for hatch lines (default: "#94a3b8"). */
  color?: string;
  /** Stroke width in px (default: 1). */
  strokeWidth?: number;
  /** Excalidraw opacity from 0 to 100 (default: 40). */
  opacity?: number;
  /** Excalidraw roughness (default: 0). */
  roughness?: number;
  /** Diagonal direction: "/" (bottom-left to top-right, default) or "\\" (top-left to bottom-right). */
  direction?: "/" | "\\";
  /** Group created hatch line elements together (default: false). */
  group?: boolean;
}

function resolveHatchRect(rect: HatchOverlayRect): { x: number; y: number; width: number; height: number } {
  if (rect instanceof PlacedBlock) {
    return resolveHatchRect(rect.bounds);
  }
  if (rect instanceof Bounds) {
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  }
  if (!rect || typeof rect !== "object") {
    throw new Error("addHatchOverlay requires a rectangle with finite x, y, width, and height.");
  }
  const raw = rect as Record<string, unknown>;
  const x = raw.x;
  const y = raw.y;
  const width = raw.width !== undefined ? raw.width : raw.w;
  const height = raw.height !== undefined ? raw.height : raw.h;
  if (
    typeof x !== "number" || !Number.isFinite(x)
    || typeof y !== "number" || !Number.isFinite(y)
    || typeof width !== "number" || !Number.isFinite(width)
    || typeof height !== "number" || !Number.isFinite(height)
  ) {
    throw new Error("addHatchOverlay requires finite numeric x, y, width, and height.");
  }
  return { x, y, width, height };
}

/**
 * Draw deterministic diagonal hatching lines clipped strictly inside `rect`.
 * Useful for marking settled, archived, or draft cards without ad-hoc line math.
 */
export function addHatchOverlay(
  scene: Scene,
  rect: HatchOverlayRect,
  options: HatchOverlayOptions = {},
): PlacedBlock {
  const { x, y, width, height } = resolveHatchRect(rect);
  const step = options.step ?? 10;
  const pad = options.pad ?? 4;
  const color = options.color ?? "#94a3b8";
  const strokeWidth = options.strokeWidth ?? 1;
  const opacity = options.opacity ?? 40;
  const roughness = options.roughness ?? 0;
  const direction = options.direction ?? "/";

  if (!Number.isFinite(step) || step <= 0) {
    throw new Error(`addHatchOverlay requires a finite positive 'step' (got ${String(step)}).`);
  }
  if (!Number.isFinite(pad) || pad < 0) {
    throw new Error(`addHatchOverlay requires a finite non-negative 'pad' (got ${String(pad)}).`);
  }
  if (!Number.isFinite(strokeWidth) || strokeWidth <= 0) {
    throw new Error(`addHatchOverlay requires a finite positive 'strokeWidth' (got ${String(strokeWidth)}).`);
  }
  if (!Number.isFinite(opacity) || opacity < 0 || opacity > 100) {
    throw new Error(`addHatchOverlay requires 'opacity' between 0 and 100 (got ${String(opacity)}).`);
  }
  if (!Number.isFinite(roughness) || roughness < 0) {
    throw new Error(`addHatchOverlay requires a finite non-negative 'roughness' (got ${String(roughness)}).`);
  }
  if (direction !== "/" && direction !== "\\") {
    throw new Error(`addHatchOverlay requires 'direction' to be "/" or "\\\\" (got ${String(direction)}).`);
  }

  const left = x + pad;
  const top = y + pad;
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  if (innerW <= 0 || innerH <= 0) {
    return new PlacedBlock([], new Bounds(left, top, 0, 0));
  }

  const span = innerW + innerH;
  const elements: ElementLike[] = [];
  for (let k = 1; ; k += 1) {
    const d = k * step;
    if (d >= span - 1e-9) break;
    const uMin = Math.max(0, d - innerH);
    const uMax = Math.min(innerW, d);
    if (uMax - uMin <= 1e-9) continue;

    const p1: [number, number] = direction === "\\"
      ? [left + uMin, top + innerH - (d - uMin)]
      : [left + uMin, top + (d - uMin)];
    const p2: [number, number] = direction === "\\"
      ? [left + uMax, top + innerH - (d - uMax)]
      : [left + uMax, top + (d - uMax)];

    elements.push(
      scene.line([p1, p2], {
        color,
        strokeWidth,
        opacity,
        roughness,
        roundness: null,
      }),
    );
  }

  if (options.group && elements.length > 0) {
    scene.group(elements);
  }
  return new PlacedBlock(
    elements,
    elements.length > 0 ? boundsFor(elements) : new Bounds(left, top, innerW, innerH),
  );
}

// ---------------------------------------------------------------------------
// 7. Analytical Card Primitives (divider, insetPanel, keyValueRow, segmentBar)
// ---------------------------------------------------------------------------

function assertFiniteNumber(fn: string, name: string, value: number): void {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${fn} requires a finite numeric '${name}' (got ${String(value)}).`);
  }
}

function assertPositiveNumber(fn: string, name: string, value: number): void {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new Error(`${fn} requires a finite positive '${name}' (got ${String(value)}).`);
  }
}

function assertNonNegativeNumber(fn: string, name: string, value: number): void {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new Error(`${fn} requires a finite non-negative '${name}' (got ${String(value)}).`);
  }
}

function assertOpacity(fn: string, name: string, value: number): void {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100) {
    throw new Error(`${fn} requires '${name}' between 0 and 100 (got ${String(value)}).`);
  }
}

export interface DividerOptions {
  /** Stroke color or semantic ColorRole (default: "#cbd5e1"). */
  color?: ColorRole | string;
  /** Semantic ColorRole for t3-adaptive HTML/SVG styling. */
  role?: ColorRole;
  /** Stroke width in px (default: 1). */
  strokeWidth?: number;
  /** Draw a dashed rule (default: false). */
  dashed?: boolean;
  /** Explicit Excalidraw stroke style ("solid" | "dashed" | "dotted"). */
  strokeStyle?: "solid" | "dashed" | "dotted";
  /** Excalidraw opacity from 0 to 100 (default: 100). */
  opacity?: number;
  /** Excalidraw roughness (default: 0). */
  roughness?: number;
}

/** Draw a crisp horizontal rule across `[x, x + width]` at `y`. */
export function divider(scene: Scene, ...args: Placement<[width: number, options?: DividerOptions]>): PlacedBlock {
  const [x, y, width, options = {}] = withOrigin(args, 2);
  assertFiniteNumber("divider", "x", x);
  assertFiniteNumber("divider", "y", y);
  assertPositiveNumber("divider", "width", width);

  const strokeWidth = options.strokeWidth ?? 1;
  const opacity = options.opacity ?? 100;
  const roughness = options.roughness ?? 0;
  assertPositiveNumber("divider", "strokeWidth", strokeWidth);
  assertOpacity("divider", "opacity", opacity);
  assertNonNegativeNumber("divider", "roughness", roughness);

  const role = options.role ?? (options.color && isColorRole(options.color) ? options.color : undefined);
  const color = resolveColor(options.color ?? role, "#cbd5e1");

  const line = scene.line([[x, y], [x + width, y]], {
    color,
    strokeWidth,
    dashed: options.dashed,
    strokeStyle: options.strokeStyle,
    opacity,
    roughness,
    roundness: null,
  });
  if (role) mergeElementMeta(line, { role });

  return new PlacedBlock([line], boundsFor([line]));
}

export interface InsetPanelOptions {
  /** Border stroke color or semantic ColorRole (default: "#cbd5e1"). */
  color?: ColorRole | string;
  /** Fill color for Excalidraw / editorial rendering (default: "#f1f5f9"). */
  backgroundColor?: string;
  /** Semantic ColorRole for t3-adaptive HTML/SVG tinting. */
  role?: ColorRole;
  fillStyle?: "solid" | "hachure" | "cross-hatch";
  /** Border width in px (default: 1). */
  strokeWidth?: number;
  dashed?: boolean;
  strokeStyle?: "solid" | "dashed" | "dotted";
  /** Corner radius in px (default: 6). */
  cornerRadius?: number;
  /** Excalidraw roughness (default: 0). */
  roughness?: number;
  /** Excalidraw opacity from 0 to 100 (default: 100). */
  opacity?: number;
  /** Optional compact eyebrow/section header rendered inside the top of the panel. */
  title?: string;
  titleSize?: number;
  titleColor?: ColorRole | string;
  titleRole?: ColorRole;
  titleFamily?: number;
  titleTextRole?: ElementTextRole;
  paddingX?: number;
  paddingY?: number;
  metrics?: TextMetrics;
  /** Group created elements when multiple elements are emitted (default: true when titled). */
  group?: boolean;
}

/** Draw a subtle tinted/bordered inner box for formulas, metric comparisons, or callouts. */
export function insetPanel(scene: Scene,
  ...args: Placement<[width: number, height: number, options?: InsetPanelOptions]>
): PlacedBlock {
  const [x, y, width, height, options = {}] = withOrigin(args, 3);
  assertFiniteNumber("insetPanel", "x", x);
  assertFiniteNumber("insetPanel", "y", y);
  assertPositiveNumber("insetPanel", "width", width);
  assertPositiveNumber("insetPanel", "height", height);

  const strokeWidth = options.strokeWidth ?? 1;
  const cornerRadius = options.cornerRadius ?? 6;
  const roughness = options.roughness ?? 0;
  const opacity = options.opacity ?? 100;
  const paddingX = options.paddingX ?? 10;
  const paddingY = options.paddingY ?? 8;
  const titleSize = options.titleSize ?? 11;
  assertPositiveNumber("insetPanel", "strokeWidth", strokeWidth);
  assertNonNegativeNumber("insetPanel", "cornerRadius", cornerRadius);
  assertNonNegativeNumber("insetPanel", "roughness", roughness);
  assertOpacity("insetPanel", "opacity", opacity);
  assertNonNegativeNumber("insetPanel", "paddingX", paddingX);
  assertNonNegativeNumber("insetPanel", "paddingY", paddingY);
  assertPositiveNumber("insetPanel", "titleSize", titleSize);

  const role = options.role ?? (options.color && isColorRole(options.color) ? options.color : undefined);
  const strokeColor = resolveColor(options.color ?? role, "#cbd5e1");
  const backgroundColor = options.backgroundColor ?? "#f1f5f9";

  // Validate and fit optional title before mutating the scene so errors leave no stray shapes.
  const hasTitle = options.title !== undefined && options.title.trim().length > 0;
  let titlePlan:
    | {
      text: string;
      size: number;
      lineHeight: number;
      innerWidth: number;
      color: string;
      role?: ColorRole;
    }
    | undefined;
  if (hasTitle) {
    const innerWidth = width - paddingX * 2;
    if (innerWidth <= 0) {
      throw new Error(
        `insetPanel width (${width}) is too narrow for paddingX (${paddingX}) with a title.`,
      );
    }
    const metrics = metricsForScene(scene, options.metrics);
    const fittedTitle = fitText(options.title!, {
      width: innerWidth,
      size: titleSize,
      minSize: Math.min(titleSize, 9),
      maxLines: 1,
      lineHeight: 1.2,
      overflow: "ellipsis",
      family: options.titleFamily,
      metrics,
    });
    if (fittedTitle.text.trim().length === 0 || fittedTitle.width > innerWidth + 1e-9) {
      throw new Error(
        `insetPanel inner width (${innerWidth}) is too narrow to render title "${options.title}" without overflow.`,
      );
    }
    const minHeightForTitle = paddingY * 2 + fittedTitle.height;
    if (height < minHeightForTitle - 1e-9) {
      throw new Error(
        `insetPanel height (${height}) is too short to contain its title and paddingY (${paddingY}); need at least ${Math.ceil(minHeightForTitle)}.`,
      );
    }
    const titleRole = options.titleRole
      ?? (options.titleColor && isColorRole(options.titleColor)
        ? options.titleColor
        : options.titleColor === undefined
          ? (role ?? "note")
          : undefined);
    const titleColor = resolveColor(options.titleColor ?? titleRole, "#475569");
    titlePlan = {
      text: fittedTitle.text,
      size: fittedTitle.size,
      lineHeight: fittedTitle.lineHeight,
      innerWidth,
      color: titleColor,
      role: titleRole,
    };
  }

  const rect = scene.rect(x, y, width, height, {
    color: strokeColor,
    backgroundColor,
    fillStyle: options.fillStyle ?? "solid",
    strokeWidth,
    dashed: options.dashed,
    strokeStyle: options.strokeStyle,
    cornerRadius,
    roughness,
    opacity,
  });
  if (role) mergeElementMeta(rect, { role });

  const elements: ElementLike[] = [rect];

  if (titlePlan) {
    const titleEl = scene.text(x + paddingX, y + paddingY, titlePlan.text, {
      size: titlePlan.size,
      color: titlePlan.color,
      width: titlePlan.innerWidth,
      family: options.titleFamily,
      lineHeight: titlePlan.lineHeight,
      textRole: options.titleTextRole ?? "title",
      role: titlePlan.role,
    });
    elements.push(titleEl);
  }

  if (options.group === true || (options.group !== false && elements.length > 1)) {
    scene.group(elements);
  }

  return new PlacedBlock(elements, boundsFor([rect])).withBindingTarget(rect);
}

export interface KeyValueRowOptions {
  /** Fixed key column width in px (recommended when aligning stacked rows). */
  labelWidth?: number;
  /** Horizontal gap between label and value columns in px (default: 10). */
  gap?: number;
  /** Shared font size in px when labelSize / valueSize are omitted (default: 12). */
  fontSize?: number;
  labelSize?: number;
  valueSize?: number;
  minSize?: number;
  lineHeight?: number;
  /** Max wrapped lines for the value column (default: 3). */
  maxLines?: number;
  /** Max wrapped lines for the label column (default: 2). */
  labelMaxLines?: number;
  overflow?: TextOverflow;
  labelColor?: ColorRole | string;
  valueColor?: ColorRole | string;
  labelRole?: ColorRole;
  valueRole?: ColorRole;
  /** Shorthand semantic ColorRole applied to the value text when valueRole is omitted. */
  role?: ColorRole;
  /** Render the value in monospace (`family: 3` / `MONOSPACE`) with monospace metrics. */
  monospace?: boolean;
  labelFamily?: number;
  valueFamily?: number;
  /** Value alignment: "left" (default) or "right". */
  valueAlign?: "left" | "right";
  labelTextRole?: ElementTextRole;
  valueTextRole?: ElementTextRole;
  metrics?: TextMetrics;
  balanceLines?: boolean;
  /** Group label and value elements together (default: true). */
  group?: boolean;
}

/**
 * Draw an aligned key/value row within `[x, x + width]`, with optional monospace
 * value rendering (`monospace: true` or `valueFamily: MONOSPACE`) and semantic roles.
 */
export function keyValueRow(scene: Scene,
  ...args: Placement<[width: number, label: string, value: string, options?: KeyValueRowOptions]>
): PlacedBlock {
  const [x, y, width, label, value, options = {}] = withOrigin(args, 4);
  assertFiniteNumber("keyValueRow", "x", x);
  assertFiniteNumber("keyValueRow", "y", y);
  assertPositiveNumber("keyValueRow", "width", width);

  const gap = options.gap ?? 10;
  const fontSize = options.fontSize ?? 12;
  const labelSize = options.labelSize ?? fontSize;
  const valueSize = options.valueSize ?? fontSize;
  const minSize = options.minSize ?? Math.min(labelSize, valueSize, 10);
  const lineHeight = options.lineHeight ?? 1.22;
  const maxLines = options.maxLines ?? 3;
  const labelMaxLines = options.labelMaxLines ?? 2;
  const overflow = options.overflow ?? "shrink";
  const valueAlign = options.valueAlign ?? "left";
  assertNonNegativeNumber("keyValueRow", "gap", gap);
  assertPositiveNumber("keyValueRow", "fontSize", fontSize);
  assertPositiveNumber("keyValueRow", "labelSize", labelSize);
  assertPositiveNumber("keyValueRow", "valueSize", valueSize);
  assertPositiveNumber("keyValueRow", "minSize", minSize);
  assertPositiveNumber("keyValueRow", "lineHeight", lineHeight);
  if (valueAlign !== "left" && valueAlign !== "right") {
    throw new Error(`keyValueRow requires 'valueAlign' to be "left" or "right" (got ${String(valueAlign)}).`);
  }

  const labelFamily = options.labelFamily;
  const valueFamily = options.valueFamily ?? (options.monospace ? MONOSPACE_FAMILY : undefined);
  const metrics = metricsForScene(scene, options.metrics);

  const available = width - gap;
  if (available <= 2) {
    throw new Error(`keyValueRow width (${width}) is too narrow for gap (${gap}).`);
  }

  let labelW: number;
  let valueW: number;
  if (options.labelWidth !== undefined) {
    assertPositiveNumber("keyValueRow", "labelWidth", options.labelWidth);
    if (options.labelWidth >= available) {
      throw new Error(
        `keyValueRow labelWidth (${options.labelWidth}) + gap (${gap}) must be less than width (${width}).`,
      );
    }
    labelW = options.labelWidth;
    valueW = available - labelW;
  } else if (valueAlign === "right") {
    const measuredLblW = Math.ceil(textWidth(label, labelSize, metrics, labelFamily)) + 4;
    const measuredValW = Math.ceil(textWidth(value, valueSize, metrics, valueFamily)) + 4;
    if (measuredLblW + measuredValW <= available) {
      labelW = Math.max(1, measuredLblW);
      valueW = available - labelW;
    } else {
      const minCol = Math.min(48, Math.floor(available / 2));
      labelW = Math.max(minCol, Math.min(available - minCol, Math.round(available * 0.48), measuredLblW));
      valueW = available - labelW;
    }
  } else {
    const measuredLblW = Math.ceil(textWidth(label, labelSize, metrics, labelFamily)) + 4;
    const minCol = Math.min(48, Math.floor(available / 2));
    labelW = Math.max(minCol, Math.min(Math.floor(available * 0.42), measuredLblW));
    valueW = available - labelW;
  }

  const fittedLabel = fitText(label, {
    width: labelW,
    size: labelSize,
    minSize: Math.min(minSize, labelSize),
    maxLines: labelMaxLines,
    lineHeight,
    overflow,
    family: labelFamily,
    metrics,
  });
  const fittedValue = fitText(value, {
    width: valueW,
    size: valueSize,
    minSize: Math.min(minSize, valueSize),
    maxLines,
    lineHeight,
    overflow,
    family: valueFamily,
    metrics,
    balanceLines: options.balanceLines,
  });

  if (label.trim().length > 0 && fittedLabel.width > labelW + 1e-9) {
    throw new Error(
      `keyValueRow label column width (${labelW}) is too narrow to hold label "${label}" at minSize (${Math.min(minSize, labelSize)}).`,
    );
  }
  if (value.trim().length > 0 && fittedValue.width > valueW + 1e-9) {
    throw new Error(
      `keyValueRow value column width (${valueW}) is too narrow to hold value "${value}" at minSize (${Math.min(minSize, valueSize)}).`,
    );
  }

  const labelRole = options.labelRole
    ?? (options.labelColor && isColorRole(options.labelColor)
      ? options.labelColor
      : options.labelColor === undefined
        ? "note"
        : undefined);
  const valueRole = options.valueRole
    ?? (options.valueColor && isColorRole(options.valueColor)
      ? options.valueColor
      : options.role ?? (options.valueColor === undefined ? "default" : undefined));

  const labelColor = resolveColor(options.labelColor ?? labelRole, "#475569");
  const valueColor = resolveColor(
    options.valueColor ?? options.valueRole ?? options.role,
    "#0f172a",
  );
  const labelTextRole = options.labelTextRole ?? "note";
  const valueTextRole = options.valueTextRole ?? (isMonospaceFamily(valueFamily) ? "code" : "body");

  const labelEl = scene.text(x, y, fittedLabel.text, {
    size: fittedLabel.size,
    color: labelColor,
    width: labelW,
    align: "left",
    family: labelFamily,
    lineHeight: fittedLabel.lineHeight,
    textRole: labelTextRole,
    role: labelRole,
  });
  const valueEl = scene.text(x + labelW + gap, y, fittedValue.text, {
    size: fittedValue.size,
    color: valueColor,
    width: valueW,
    align: valueAlign,
    family: valueFamily,
    lineHeight: fittedValue.lineHeight,
    textRole: valueTextRole,
    role: valueRole,
  });

  const elements = [labelEl, valueEl];
  if (options.group !== false) scene.group(elements);
  return new PlacedBlock(elements, boundsFor(elements));
}

export interface SegmentBarOptions {
  /** Height of each discrete segment in px (default: 10). */
  height?: number;
  /** Horizontal gap between segments in px (default: 4). */
  gap?: number;
  /** Corner radius of each segment in px (default: 3). */
  cornerRadius?: number;
  strokeWidth?: number;
  roughness?: number;
  /** Semantic ColorRole for filled segments in t3-adaptive HTML/SVG. */
  role?: ColorRole;
  /** Fill color for completed segments (default: resolved from role or "#087f3f"). */
  filledColor?: ColorRole | string;
  /** Stroke color for completed segments (default: filledColor). */
  filledStrokeColor?: ColorRole | string;
  /** Fill color for unfilled segments (default: "transparent"). */
  emptyColor?: ColorRole | string;
  /** Stroke color for unfilled segments (default: "#cbd5e1"). */
  emptyStrokeColor?: ColorRole | string;
  /** Semantic ColorRole for unfilled segments (default: "note"). */
  emptyRole?: ColorRole;
  /** Opacity for unfilled segments from 0 to 100 (default: 60). */
  emptyOpacity?: number;
  /** Optional progress/gate label such as "4/4" or "3/4 blocks". */
  label?: string;
  labelPosition?: "right" | "left";
  labelGap?: number;
  labelSize?: number;
  labelColor?: ColorRole | string;
  labelRole?: ColorRole;
  labelFamily?: number;
  labelTextRole?: ElementTextRole;
  metrics?: TextMetrics;
  /** Group created elements together (default: true when multiple elements exist). */
  group?: boolean;
}

/**
 * Draw a discrete segmented progress/gate bar (`filled` of `total` segments)
 * with an optional inline monospace label, fitted strictly inside `[x, x + width]`.
 */
export function segmentBar(scene: Scene,
  ...args: Placement<[width: number, filled: number, total: number, options?: SegmentBarOptions]>
): PlacedBlock {
  const [x, y, width, filled, total, options = {}] = withOrigin(args, 4);
  assertFiniteNumber("segmentBar", "x", x);
  assertFiniteNumber("segmentBar", "y", y);
  assertPositiveNumber("segmentBar", "width", width);

  if (typeof total !== "number" || !Number.isInteger(total) || total < 1) {
    throw new Error(`segmentBar requires an integer 'total' >= 1 (got ${String(total)}).`);
  }
  if (typeof filled !== "number" || !Number.isInteger(filled) || filled < 0 || filled > total) {
    throw new Error(`segmentBar requires an integer 'filled' between 0 and total (${total}) (got ${String(filled)}).`);
  }

  const barHeight = options.height ?? 10;
  const gap = options.gap ?? 4;
  const cornerRadius = options.cornerRadius ?? 3;
  const strokeWidth = options.strokeWidth ?? 1;
  const roughness = options.roughness ?? 0;
  const emptyOpacity = options.emptyOpacity ?? 60;
  const labelPosition = options.labelPosition ?? "right";
  const labelGap = options.labelGap ?? 8;
  const labelSize = options.labelSize ?? 11.5;

  assertPositiveNumber("segmentBar", "height", barHeight);
  assertNonNegativeNumber("segmentBar", "gap", gap);
  assertNonNegativeNumber("segmentBar", "cornerRadius", cornerRadius);
  assertPositiveNumber("segmentBar", "strokeWidth", strokeWidth);
  assertNonNegativeNumber("segmentBar", "roughness", roughness);
  assertOpacity("segmentBar", "emptyOpacity", emptyOpacity);
  assertNonNegativeNumber("segmentBar", "labelGap", labelGap);
  assertPositiveNumber("segmentBar", "labelSize", labelSize);
  if (labelPosition !== "right" && labelPosition !== "left") {
    throw new Error(`segmentBar requires 'labelPosition' to be "right" or "left" (got ${String(labelPosition)}).`);
  }

  const metrics = metricsForScene(scene, options.metrics);
  const hasLabel = options.label !== undefined && options.label.length > 0;
  const labelFamily = options.labelFamily ?? MONOSPACE_FAMILY;
  const labelLineHeight = 1.2;
  const labelTextH = labelSize * labelLineHeight;
  const labelW = hasLabel
    ? Math.ceil(textWidth(options.label!, labelSize, metrics, labelFamily)) + 4
    : 0;

  const barWidth = hasLabel ? width - labelW - labelGap : width;
  const segW = (barWidth - gap * (total - 1)) / total;
  if (segW <= 0) {
    throw new Error(
      `segmentBar width (${width}) is too narrow for ${total} segments${hasLabel ? ` and label "${options.label}"` : ""}.`,
    );
  }

  const totalH = Math.max(barHeight, hasLabel ? labelTextH : 0);
  const barY = y + (totalH - barHeight) / 2;
  const barStartX = hasLabel && labelPosition === "left" ? x + labelW + labelGap : x;

  const filledRole = options.role
    ?? (options.filledColor && isColorRole(options.filledColor) ? options.filledColor : undefined);
  const filledFill = resolveColor(options.filledColor ?? filledRole, "#087f3f");
  const filledStroke = resolveColor(options.filledStrokeColor ?? options.filledColor ?? filledRole, filledFill);

  const emptyRole = options.emptyRole
    ?? (options.emptyColor && isColorRole(options.emptyColor)
      ? options.emptyColor
      : options.emptyStrokeColor && isColorRole(options.emptyStrokeColor)
        ? options.emptyStrokeColor
        : options.emptyColor === undefined && options.emptyStrokeColor === undefined
          ? "note"
          : undefined);
  const emptyFill = options.emptyColor !== undefined ? resolveColor(options.emptyColor) : "transparent";
  const emptyStroke = resolveColor(options.emptyStrokeColor ?? emptyRole, "#cbd5e1");

  const elements: ElementLike[] = [];
  for (let i = 0; i < total; i += 1) {
    const sx = barStartX + i * (segW + gap);
    const isFilled = i < filled;
    if (isFilled) {
      const seg = scene.rect(sx, barY, segW, barHeight, {
        color: filledStroke,
        backgroundColor: filledFill,
        fillStyle: "solid",
        strokeWidth: Math.max(strokeWidth, 1.25),
        cornerRadius,
        roughness,
      });
      if (filledRole) mergeElementMeta(seg, { role: filledRole });
      elements.push(seg);
    } else {
      const seg = scene.rect(sx, barY, segW, barHeight, {
        color: emptyStroke,
        backgroundColor: emptyFill,
        fillStyle: "solid",
        strokeWidth,
        cornerRadius,
        roughness,
        opacity: emptyOpacity,
      });
      if (emptyRole) mergeElementMeta(seg, { role: emptyRole });
      elements.push(seg);
    }
  }

  if (hasLabel) {
    const labelRole = options.labelRole
      ?? (options.labelColor && isColorRole(options.labelColor)
        ? options.labelColor
        : options.labelColor === undefined
          ? "note"
          : undefined);
    const labelColor = resolveColor(options.labelColor ?? labelRole, "#475569");
    const labelTextRole = options.labelTextRole ?? (isMonospaceFamily(labelFamily) ? "code" : "note");
    const labelX = labelPosition === "left" ? x : x + width - labelW;
    const labelY = y + (totalH - labelTextH) / 2;
    const labelEl = scene.text(labelX, labelY, options.label!, {
      size: labelSize,
      color: labelColor,
      width: labelW,
      align: labelPosition === "left" ? "left" : "right",
      family: labelFamily,
      lineHeight: labelLineHeight,
      textRole: labelTextRole,
      role: labelRole,
    });
    elements.push(labelEl);
  }

  if (options.group === true || (options.group !== false && elements.length > 1)) {
    scene.group(elements);
  }

  return new PlacedBlock(elements, boundsFor(elements));
}

// ---------------------------------------------------------------------------
// 8. Measured Legend primitive
// ---------------------------------------------------------------------------

export type LegendItemKind = "dot" | "rect" | "line" | "dashed";

export interface LegendItem {
  /** Single-line display label measured with the scene's emitted font metrics. */
  label: string;
  /** Built-in marker primary/stroke color or semantic ColorRole (default: resolved from `role` or "#2563eb"). */
  color?: ColorRole | string;
  /** Built-in marker fill color for `"dot"` / `"rect"` (default: stroke color; pass `"transparent"` for hollow markers). */
  backgroundColor?: ColorRole | string;
  /** Built-in marker geometry (default: `"dot"`). Ignored when `glyph` is provided. */
  kind?: LegendItemKind;
  /**
   * Custom vector glyph callback creating and returning a fresh `PlacedBlock`
   * positioned at `(x, y)` (for example `layout.folderGlyph`, `layout.fileGlyph`, or `layout.badge`).
   * The returned `PlacedBlock` must own every element the callback appended to `scene`.
   */
  glyph?: (scene: Scene, x: number, y: number) => PlacedBlock;
  /** Semantic ColorRole attached to the built-in marker for `t3-adaptive` HTML/SVG styling. */
  role?: ColorRole;
  /** Optional stroke width override in px for the built-in marker. */
  strokeWidth?: number;
}

export interface LegendFrameOptions {
  /** Frame border color or semantic ColorRole (default: "#cbd5e1"). */
  color?: ColorRole | string;
  /** Frame fill color (default: "#f8fafc"). */
  backgroundColor?: string;
  /** Semantic ColorRole attached to the outer frame for `t3-adaptive` HTML/SVG styling. */
  role?: ColorRole;
  /** Frame border width in px (default: 1). */
  strokeWidth?: number;
  /** Frame corner radius in px (default: 8). */
  cornerRadius?: number;
  /** Excalidraw roughness for the frame (default: 0). */
  roughness?: number;
  /** Excalidraw fill style for the frame (default: "solid"). */
  fillStyle?: "solid" | "hachure" | "cross-hatch";
  /** Horizontal inner padding in px (default: 12). */
  paddingX?: number;
  /** Vertical inner padding in px (default: 7). */
  paddingY?: number;
}

export interface LegendOptions {
  /**
   * Horizontal anchor alignment relative to `x`:
   * - `"left"` (default): `x` is the left edge (`bounds.left === x`)
   * - `"center"`: `x` is the horizontal center (`bounds.centerX === x`)
   * - `"right"`: `x` is the right edge (`bounds.right === x`)
   */
  align?: "left" | "center" | "right";
  /** Layout direction (default: `"horizontal"`). */
  direction?: "horizontal" | "vertical";
  /**
   * Optional maximum outer width in px for horizontal row packing (including frame `paddingX * 2`).
   * An individual item wider than the available inner width is placed alone on its own row and may
   * exceed `maxWidth` rather than clipping. Ignored for wrapping when `direction` is `"vertical"`.
   */
  maxWidth?: number;
  /**
   * Optional outer pill/frame (`false` by default).
   * Pass `true` for the default neutral card chrome (`#f8fafc` fill, `#cbd5e1` border, `cornerRadius: 8`),
   * or pass a `LegendFrameOptions` object to customize padding and styling.
   */
  frame?: boolean | LegendFrameOptions;
  /** Label font size in px (default: 12). */
  fontSize?: number;
  /** Label text color or semantic ColorRole (default: "#475569"). */
  labelColor?: ColorRole | string;
  /**
   * Semantic ColorRole attached to label text (default: `"note"` when `labelColor` is omitted
   * or a `ColorRole`; `undefined` when `labelColor` is an explicit non-role color).
   */
  labelRole?: ColorRole;
  /** HTML text role metadata for label text (default: `"code"` for monospace, otherwise `"note"`). */
  labelTextRole?: ElementTextRole;
  /** Excalidraw font family ID (e.g. `2` for Helvetica, `3` for monospace, `5` for Excalifont). */
  family?: number;
  /**
   * Explicit text metrics override. When omitted, metrics are derived from the font family
   * actually emitted by `Scene.text` so SVG and Excalidraw renders never unexpectedly wrap.
   */
  metrics?: TextMetrics;
  /** Horizontal gap in px between each marker and its label (default: 6). */
  markerGap?: number;
  /** Horizontal gap in px between adjacent items in a horizontal row (default: 16). */
  itemGap?: number;
  /** Vertical gap in px between wrapped rows or vertical items (default: 8). */
  rowGap?: number;
  /** Nominal built-in marker size in px (default: 10). */
  swatchSize?: number;
  /** Excalidraw roughness for built-in markers (default: 0). */
  roughness?: number;
  /** Group all emitted legend elements together (default: true). */
  group?: boolean;
}

const VALID_LEGEND_KINDS = new Set<LegendItemKind>(["dot", "rect", "line", "dashed"]);
const VALID_FILL_STYLES = new Set(["solid", "hachure", "cross-hatch"]);

interface ResolvedLegendFrame {
  color: string;
  backgroundColor: string;
  role?: ColorRole;
  strokeWidth: number;
  cornerRadius: number;
  roughness: number;
  fillStyle: "solid" | "hachure" | "cross-hatch";
  paddingX: number;
  paddingY: number;
}

function resolveLegendFrame(frame: LegendOptions["frame"]): ResolvedLegendFrame | undefined {
  if (frame === undefined || frame === false) {
    return undefined;
  }
  if (frame !== true && (typeof frame !== "object" || frame === null || Array.isArray(frame))) {
    throw new Error("legend requires 'frame' to be a boolean or a LegendFrameOptions object.");
  }
  const opts: LegendFrameOptions = frame === true ? {} : frame;
  const strokeWidth = opts.strokeWidth ?? 1;
  const cornerRadius = opts.cornerRadius ?? 8;
  const roughness = opts.roughness ?? 0;
  const paddingX = opts.paddingX ?? 12;
  const paddingY = opts.paddingY ?? 7;
  const fillStyle = opts.fillStyle ?? "solid";
  assertPositiveNumber("legend", "frame.strokeWidth", strokeWidth);
  assertNonNegativeNumber("legend", "frame.cornerRadius", cornerRadius);
  assertNonNegativeNumber("legend", "frame.roughness", roughness);
  assertNonNegativeNumber("legend", "frame.paddingX", paddingX);
  assertNonNegativeNumber("legend", "frame.paddingY", paddingY);
  if (!VALID_FILL_STYLES.has(fillStyle)) {
    throw new Error(`legend requires 'frame.fillStyle' to be "solid", "hachure", or "cross-hatch" (got ${String(fillStyle)}).`);
  }
  const role = opts.role ?? (opts.color && isColorRole(opts.color) ? opts.color : undefined);
  const color = resolveColor(opts.color ?? role, "#cbd5e1");
  const backgroundColor = opts.backgroundColor ?? "#f8fafc";
  return { color, backgroundColor, role, strokeWidth, cornerRadius, roughness, fillStyle, paddingX, paddingY };
}

/**
 * Draw a measured horizontal or vertical diagram legend with built-in markers
 * (`"dot"`, `"rect"`, `"line"`, `"dashed"`) or custom vector `glyph` callbacks,
 * optional outer pill/frame chrome, and exact horizontal anchoring (`align`).
 *
 * Declarative input validation always completes before any `glyph` callback runs
 * or any element is added to `scene`. If a `glyph` callback throws or returns an
 * invalid block, elements appended during the failed call are removed from
 * `scene.elements` before rethrowing (non-element side effects such as `scene.files`
 * or registered bindings remain the callback's responsibility).
 */
export function legend(scene: Scene,
  ...args: Placement<[items: readonly LegendItem[], options?: LegendOptions]>
): PlacedBlock {
  const [x, y, items, options = {}] = withOrigin(args, 2);
  assertFiniteNumber("legend", "x", x);
  assertFiniteNumber("legend", "y", y);
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("legend requires a non-empty 'items' array.");
  }

  const align = options.align ?? "left";
  const direction = options.direction ?? "horizontal";
  const fontSize = options.fontSize ?? 12;
  const markerGap = options.markerGap ?? 6;
  const itemGap = options.itemGap ?? 16;
  const rowGap = options.rowGap ?? 8;
  const swatchSize = options.swatchSize ?? 10;
  const roughness = options.roughness ?? 0;

  if (align !== "left" && align !== "center" && align !== "right") {
    throw new Error(`legend requires 'align' to be "left", "center", or "right" (got ${String(align)}).`);
  }
  if (direction !== "horizontal" && direction !== "vertical") {
    throw new Error(`legend requires 'direction' to be "horizontal" or "vertical" (got ${String(direction)}).`);
  }
  assertPositiveNumber("legend", "fontSize", fontSize);
  assertNonNegativeNumber("legend", "markerGap", markerGap);
  assertNonNegativeNumber("legend", "itemGap", itemGap);
  assertNonNegativeNumber("legend", "rowGap", rowGap);
  assertPositiveNumber("legend", "swatchSize", swatchSize);
  assertNonNegativeNumber("legend", "roughness", roughness);
  if (options.maxWidth !== undefined) {
    assertPositiveNumber("legend", "maxWidth", options.maxWidth);
  }
  const frame = resolveLegendFrame(options.frame);

  // Validate every item declaratively before invoking any glyph callback or mutating the scene.
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (!item || typeof item !== "object") {
      throw new Error(`legend items[${i}] must be an object.`);
    }
    if (typeof item.label !== "string" || item.label.trim().length === 0) {
      throw new Error(`legend items[${i}] requires a non-empty string 'label'.`);
    }
    if (/[\r\n]/.test(item.label)) {
      throw new Error(`legend items[${i}].label must be a single line (got "${item.label}").`);
    }
    if (item.kind !== undefined && !VALID_LEGEND_KINDS.has(item.kind)) {
      throw new Error(`legend items[${i}].kind must be "dot", "rect", "line", or "dashed" (got ${String(item.kind)}).`);
    }
    if (item.glyph !== undefined && typeof item.glyph !== "function") {
      throw new Error(`legend items[${i}].glyph must be a function.`);
    }
    if (item.strokeWidth !== undefined) {
      assertPositiveNumber("legend", `items[${i}].strokeWidth`, item.strokeWidth);
    }
  }

  const { family: effectiveFamily, metrics: effectiveMetrics, wideSansScale } = resolveEmittedTextFont(
    scene,
    options.family,
    options.metrics,
  );
  const labelLineHeight = 1.2;
  const labelH = fontSize * labelLineHeight;
  const labelRole = options.labelRole
    ?? (options.labelColor && isColorRole(options.labelColor)
      ? options.labelColor
      : options.labelColor === undefined
        ? "note"
        : undefined);
  const labelColor = resolveColor(options.labelColor ?? labelRole, "#475569");
  const labelTextRole = options.labelTextRole ?? (isMonospaceFamily(effectiveFamily) ? "code" : "note");
  const titleAdvanceScale = labelTextRole === "title" ? 1.04 : 1;

  const lineLength = Math.max(16, swatchSize >= 1 ? Math.round(swatchSize * 1.8) : swatchSize * 1.8);
  const rectWidth = swatchSize >= 1 ? Math.round(swatchSize * 1.4) : swatchSize * 1.4;
  const paddingX = frame ? frame.paddingX : 0;
  const paddingY = frame ? frame.paddingY : 0;

  interface PreparedLegendItem {
    item: LegendItem;
    kind: LegendItemKind;
    glyphBlock?: PlacedBlock;
    markerW: number;
    markerH: number;
    paintedW: number;
    strokePad: number;
    visualH: number;
    markerStrokeWidth: number;
    labelW: number;
    width: number;
    height: number;
  }

  const initialElements = scene.elements.slice();
  try {
    const prepared: PreparedLegendItem[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      const kind: LegendItemKind = item.kind ?? "dot";
      const rawLabelW = measureLegendLabelWidth(
        item.label,
        fontSize,
        effectiveFamily,
        effectiveMetrics,
        wideSansScale,
        options.metrics,
      ) * titleAdvanceScale;
      const labelW = Math.ceil(rawLabelW) + 4;

      if (item.glyph) {
        const beforeElements = scene.elements.slice();
        const glyphBlock = item.glyph(scene, 0, 0);
        if (!(glyphBlock instanceof PlacedBlock)) {
          throw new Error(`legend items[${i}].glyph must return a PlacedBlock.`);
        }
        const b = glyphBlock.bounds;
        if (
          !Number.isFinite(b.x)
          || !Number.isFinite(b.y)
          || !Number.isFinite(b.width)
          || !Number.isFinite(b.height)
          || b.width < 0
          || b.height < 0
        ) {
          throw new Error(`legend items[${i}].glyph returned a PlacedBlock with invalid bounds.`);
        }
        if (
          scene.elements.length < beforeElements.length
          || beforeElements.some((el, idx) => scene.elements[idx] !== el)
        ) {
          throw new Error(`legend items[${i}].glyph must only append new elements without modifying existing scene elements.`);
        }
        const preExisting = new Set(beforeElements);
        if (glyphBlock.elements.some((el) => preExisting.has(el))) {
          throw new Error(`legend items[${i}].glyph must create fresh elements rather than returning pre-existing scene elements.`);
        }
        const returnedSet = new Set(glyphBlock.elements);
        if (returnedSet.size !== glyphBlock.elements.length) {
          throw new Error(`legend items[${i}].glyph returned duplicate element references in its PlacedBlock.`);
        }
        const newlyAppended = scene.elements.slice(beforeElements.length);
        const newlyAppendedSet = new Set(newlyAppended);
        if (
          newlyAppended.length !== glyphBlock.elements.length
          || glyphBlock.elements.some((el) => !newlyAppendedSet.has(el))
          || newlyAppended.some((el) => !returnedSet.has(el))
        ) {
          throw new Error(`legend items[${i}].glyph must return a PlacedBlock containing exactly the elements it added to the scene.`);
        }

        const markerW = b.width;
        const markerH = b.height;
        const visualH = markerH;
        const gapForItem = markerW > 0 ? markerGap : 0;
        prepared.push({
          item,
          kind,
          glyphBlock,
          markerW,
          markerH,
          paintedW: markerW,
          strokePad: 0,
          visualH,
          markerStrokeWidth: 0,
          labelW,
          width: markerW + gapForItem + labelW,
          height: Math.max(visualH, labelH),
        });
      } else {
        const defaultSw = kind === "line" || kind === "dashed" ? 2 : kind === "rect" ? 1.25 : 1;
        const markerStrokeWidth = item.strokeWidth ?? defaultSw;
        const markerW = kind === "line" || kind === "dashed"
          ? lineLength
          : kind === "rect"
            ? rectWidth
            : swatchSize;
        const markerH = kind === "line" || kind === "dashed" ? 0 : swatchSize;
        // Reserve full symmetric half-stroke clearance on all sides when strokeWidth > 2
        // so thick markers never bleed into adjacent labels, previous items, or frame borders.
        const strokePad = markerStrokeWidth > 2 ? markerStrokeWidth / 2 : 0;
        const paintedW = markerW + strokePad * 2;
        const visualH = kind === "line" || kind === "dashed"
          ? Math.max(markerStrokeWidth, 2)
          : markerH + strokePad * 2;
        prepared.push({
          item,
          kind,
          markerW,
          markerH,
          paintedW,
          strokePad,
          visualH,
          markerStrokeWidth,
          labelW,
          width: paintedW + markerGap + labelW,
          height: Math.max(visualH, labelH),
        });
      }
    }

    interface PackedRow {
      entries: PreparedLegendItem[];
      width: number;
      height: number;
    }

    const rows: PackedRow[] = [];
    const verticalMarkerSlot = direction === "vertical"
      ? Math.max(...prepared.map((p) => p.paintedW))
      : 0;

    if (direction === "vertical") {
      for (const entry of prepared) {
        const gapForRow = verticalMarkerSlot > 0 ? markerGap : 0;
        rows.push({
          entries: [entry],
          width: verticalMarkerSlot + gapForRow + entry.labelW,
          height: entry.height,
        });
      }
    } else if (options.maxWidth !== undefined) {
      const maxInnerW = options.maxWidth - paddingX * 2;
      let current: PreparedLegendItem[] = [];
      let currentW = 0;
      let currentH = 0;
      for (const entry of prepared) {
        if (current.length === 0) {
          current = [entry];
          currentW = entry.width;
          currentH = entry.height;
        } else if (currentW + itemGap + entry.width <= maxInnerW + 1e-9) {
          current.push(entry);
          currentW += itemGap + entry.width;
          currentH = Math.max(currentH, entry.height);
        } else {
          rows.push({ entries: current, width: currentW, height: currentH });
          current = [entry];
          currentW = entry.width;
          currentH = entry.height;
        }
      }
      if (current.length > 0) {
        rows.push({ entries: current, width: currentW, height: currentH });
      }
    } else {
      const totalRowW = prepared.reduce((sum, entry) => sum + entry.width, 0) + (prepared.length - 1) * itemGap;
      const maxRowH = Math.max(...prepared.map((entry) => entry.height));
      rows.push({ entries: prepared, width: totalRowW, height: maxRowH });
    }

    const contentW = Math.max(...rows.map((r) => r.width));
    const contentH = rows.reduce((sum, r) => sum + r.height, 0) + Math.max(0, rows.length - 1) * rowGap;
    const outerW = contentW + paddingX * 2;
    const outerH = contentH + paddingY * 2;
    const startX = align === "right" ? x - outerW : align === "center" ? x - outerW / 2 : x;

    const itemElements: ElementLike[] = [];
    let cursorY = y + paddingY;

    for (const row of rows) {
      const rowMidY = cursorY + row.height / 2;
      let cursorX = startX + paddingX;

      for (const entry of row.entries) {
        const markerSlotW = direction === "vertical"
          ? verticalMarkerSlot
          : entry.paintedW;
        const paintedLeft = direction === "vertical"
          ? cursorX + (verticalMarkerSlot - entry.paintedW) / 2
          : cursorX;
        const markerX = paintedLeft + entry.strokePad;

        if (entry.glyphBlock) {
          const b = entry.glyphBlock.bounds;
          const targetY = cursorY + (row.height - b.height) / 2;
          entry.glyphBlock.translated(markerX - b.left, targetY - b.top);
          itemElements.push(...entry.glyphBlock.elements);
        } else {
          const { item, kind, markerW, markerH, markerStrokeWidth } = entry;
          const markerRole = item.role
            ?? (item.color && isColorRole(item.color)
              ? item.color
              : item.backgroundColor && isColorRole(item.backgroundColor)
                ? item.backgroundColor
                : undefined);
          const strokeColor = resolveColor(item.color ?? item.role ?? item.backgroundColor, "#2563eb");
          const fillColor = item.backgroundColor !== undefined
            ? resolveColor(item.backgroundColor)
            : strokeColor;

          let markerEl: ElementLike;
          if (kind === "dot") {
            markerEl = scene.ellipse(markerX, cursorY + (row.height - markerH) / 2, markerW, markerH, {
              color: strokeColor,
              backgroundColor: fillColor,
              fillStyle: "solid",
              strokeWidth: markerStrokeWidth,
              roughness,
            });
          } else if (kind === "rect") {
            markerEl = scene.rect(markerX, cursorY + (row.height - markerH) / 2, markerW, markerH, {
              color: strokeColor,
              backgroundColor: fillColor,
              fillStyle: "solid",
              strokeWidth: markerStrokeWidth,
              cornerRadius: Math.min(3, Math.floor(markerH / 3)),
              roughness,
            });
          } else {
            markerEl = scene.line([[markerX, rowMidY], [markerX + markerW, rowMidY]], {
              color: strokeColor,
              strokeWidth: markerStrokeWidth,
              dashed: kind === "dashed",
              roughness,
              roundness: null,
            });
          }
          if (markerRole) mergeElementMeta(markerEl, { role: markerRole });
          itemElements.push(markerEl);
        }

        const labelX = cursorX + markerSlotW + (markerSlotW > 0 ? markerGap : 0);
        const labelEl = scene.text(labelX, cursorY + (row.height - labelH) / 2, entry.item.label, {
          size: fontSize,
          color: labelColor,
          width: entry.labelW,
          align: "left",
          family: effectiveFamily,
          lineHeight: labelLineHeight,
          textRole: labelTextRole,
          role: labelRole,
        });
        itemElements.push(labelEl);

        if (direction === "horizontal") {
          cursorX += entry.width + itemGap;
        }
      }

      cursorY += row.height + rowGap;
    }

    if (frame) {
      const frameRect = scene.rect(startX, y, outerW, outerH, {
        color: frame.color,
        backgroundColor: frame.backgroundColor,
        fillStyle: frame.fillStyle,
        strokeWidth: frame.strokeWidth,
        cornerRadius: frame.cornerRadius,
        roughness: frame.roughness,
      });
      if (frame.role) mergeElementMeta(frameRect, { role: frame.role });
      insertElementsBefore(scene, [frameRect], itemElements);
      const allElements = [frameRect, ...itemElements];
      if (options.group !== false) scene.group(allElements);
      return new PlacedBlock(allElements, boundsFor([frameRect])).withBindingTarget(frameRect);
    }

    // Align unframed bounds exactly to the requested anchor x even if custom glyphs
    // carry internal geometry slightly outside their reported binding box.
    const unframedBlock = new PlacedBlock(itemElements, boundsFor(itemElements));
    const dx = align === "right"
      ? x - unframedBlock.bounds.right
      : align === "center"
        ? x - unframedBlock.bounds.centerX
        : x - unframedBlock.bounds.left;
    if (Math.abs(dx) > 1e-9) {
      unframedBlock.translated(dx, 0);
    }
    if (options.group !== false) scene.group(itemElements);
    return unframedBlock;
  } catch (error) {
    scene.elements.splice(0, scene.elements.length, ...initialElements);
    throw error;
  }
}
