import { BLUE, GRAY } from "./colors.js";
import { legend } from "./primitives.js";
import type { Scene } from "./scene.js";
import { measureText } from "./text.js";
import {
  Bounds,
  ElementLike,
  PlacedBlock,
  PointTuple,
  boundsFor,
} from "./bounds.js";
import type {
  RoutedEdge,
  SecondaryEdgeSpec,
  SidecarSpec,
  TreeDiagram,
  TreeLayoutOptions,
  TreeLayoutSpec,
  TreeNodeSpec,
  TreePrimaryEdge,
} from "./layout.js";
import { TREE_PORT_OFFSET, treePortRoute, verticalTreePortRoute } from "../geometry/treePort.js";

export type TreeNodeStyle = "open-leaf" | "pill" | "slim-card" | "card";
export type TreeLeafStyle = "open" | "pill";
export type TreeIconMode = "none" | "branches" | "all";
export type TreeTaskStatus = "done" | "active" | "queued" | "blocked";

export interface BranchPaletteEntry {
  stroke: string;
  fill: string;
  text: string;
  dot: string;
}

export const DEFAULT_BRANCH_PALETTE: BranchPaletteEntry[] = [
  { stroke: "#2563eb", fill: "#eff6ff", text: "#1d4ed8", dot: "#2563eb" },
  { stroke: "#0f766e", fill: "#f0fdfa", text: "#115e59", dot: "#0f766e" },
  { stroke: "#b45309", fill: "#fffbeb", text: "#92400e", dot: "#b45309" },
  { stroke: "#7c3aed", fill: "#f5f3ff", text: "#5b21b6", dot: "#7c3aed" },
  { stroke: "#be123c", fill: "#fff1f2", text: "#9f1239", dot: "#be123c" },
];

const STATUS_STYLE: Record<TreeTaskStatus, {
  label: string;
  dot: string;
  bg: string;
  border: string;
  text: string;
}> = {
  done: { label: "done", dot: "#10b981", bg: "#ecfdf5", border: "#6ee7b7", text: "#047857" },
  active: { label: "active", dot: "#3b82f6", bg: "#eff6ff", border: "#93c5fd", text: "#1d4ed8" },
  queued: { label: "queued", dot: "#94a3b8", bg: "#f8fafc", border: "#cbd5e1", text: "#475569" },
  blocked: { label: "blocked", dot: "#ef4444", bg: "#fef2f2", border: "#fca5a5", text: "#b91c1c" },
};

const EXCALIFONT = 5;

function textMetrics(scene: Scene): "handwritten" | "approximate" {
  return scene.style === "handwritten" ? "handwritten" : "approximate";
}

function measureSingleLine(scene: Scene, text: string, size: number): { width: number; height: number } {
  return measureText(text, { size, metrics: textMetrics(scene) });
}

function textFamily(scene: Scene): number {
  return scene.style === "handwritten" ? EXCALIFONT : 2;
}

function collectAllNodes(root: TreeNodeSpec): TreeNodeSpec[] {
  const out: TreeNodeSpec[] = [];
  const visit = (node: TreeNodeSpec) => {
    out.push(node);
    for (const child of node.children ?? []) visit(child);
  };
  visit(root);
  return out;
}

export function resolveTreeNodeStyle(
  spec: TreeLayoutSpec,
  options: TreeLayoutOptions,
  orientation: "horizontal" | "vertical",
): TreeNodeStyle {
  const explicit = options.nodeStyle ?? options.node_style;
  if (explicit) return explicit;
  const all = collectAllNodes(spec.root);
  const hasNote = all.some((n) => typeof n.note === "string" && n.note.trim().length > 0);
  if (hasNote) return "slim-card";
  const rootIcon = spec.root.iconId ?? spec.root.icon_id;
  const hasBullets = all.some((n) => (n.bullets?.length ?? 0) > 0);
  if (!rootIcon && !hasBullets) {
    return orientation === "horizontal" ? "open-leaf" : "pill";
  }
  if (!rootIcon && hasBullets) {
    return "slim-card";
  }
  return "card";
}

function roundedOrthogonalPoints(points: PointTuple[], radius: number): PointTuple[] {
  if (points.length <= 2 || radius <= 0) return points;
  const out: PointTuple[] = [points[0]];
  for (let i = 1; i < points.length - 1; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];
    const dx1 = curr[0] - prev[0];
    const dy1 = curr[1] - prev[1];
    const dx2 = next[0] - curr[0];
    const dy2 = next[1] - curr[1];
    const len1 = Math.hypot(dx1, dy1);
    const len2 = Math.hypot(dx2, dy2);
    if (len1 < 1e-3 || len2 < 1e-3) {
      out.push(curr);
      continue;
    }
    const r = Math.min(radius, len1 * 0.45, len2 * 0.45);
    if (r < 1.5) {
      out.push(curr);
      continue;
    }
    const ux1 = dx1 / len1;
    const uy1 = dy1 / len1;
    const ux2 = dx2 / len2;
    const uy2 = dy2 / len2;
    const p1: PointTuple = [curr[0] - ux1 * r, curr[1] - uy1 * r];
    const p2: PointTuple = [curr[0] + ux2 * r, curr[1] + uy2 * r];
    const mid: PointTuple = [
      curr[0] - ux1 * r * 0.29 + ux2 * r * 0.29,
      curr[1] - uy1 * r * 0.29 + uy2 * r * 0.29,
    ];
    out.push(p1, mid, p2);
  }
  out.push(points[points.length - 1]);
  return out;
}

function cubicBezierSamples(
  p0: PointTuple,
  p1: PointTuple,
  p2: PointTuple,
  p3: PointTuple,
  steps = 8,
): PointTuple[] {
  const pts: PointTuple[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
    const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
    pts.push([x, y]);
  }
  return pts;
}

function insertBehind(scene: Scene, toMove: ElementLike[], anchorElement: ElementLike | undefined): void {
  if (!anchorElement || toMove.length === 0) return;
  const moveSet = new Set(toMove);
  const rest = scene.elements.filter((el) => !moveSet.has(el));
  const idx = rest.indexOf(anchorElement);
  if (idx < 0) return;
  scene.elements = [...rest.slice(0, idx), ...toMove, ...rest.slice(idx)];
}

function shouldShowIcon(node: TreeNodeSpec, depth: number, iconMode: TreeIconMode, defaultShow: boolean): boolean {
  const iconId = node.iconId ?? node.icon_id;
  if (!iconId) return false;
  if (iconMode === "none") return false;
  if (iconMode === "branches") return depth <= 1 || (node.children?.length ?? 0) > 0;
  if (iconMode === "all") return true;
  return defaultShow;
}

// ---------------------------------------------------------------------------
// 1. Compact Horizontal Tree (open-leaf / pill / slim-card)
// ---------------------------------------------------------------------------

interface CompactNode {
  spec: TreeNodeSpec;
  depth: number;
  branchIndex: number;
  isLeaf: boolean;
  width: number;
  height: number;
  x: number;
  y: number;
  subtreeWidth: number;
  subtreeHeight: number;
  children: CompactNode[];
  block?: PlacedBlock;
  dotCenter?: PointTuple;
}

export interface CompactTreeSidecarPlacer {
  placeSidecars: (
    scene: Scene,
    nodes: Record<string, PlacedBlock>,
    specs: SidecarSpec[],
    treeBounds: Bounds,
    options: TreeLayoutOptions,
  ) => { sidecars: Record<string, PlacedBlock>; connectors: ElementLike[] };
  routeSecondaryEdges: (
    scene: Scene,
    diagram: { nodes: Record<string, PlacedBlock>; bounds: Bounds },
    edges: SecondaryEdgeSpec[],
    options: TreeLayoutOptions,
  ) => RoutedEdge[];
  /** Draw a mind-map edge along `points` with native bindings to both blocks. */
  connectBound?: (
    scene: Scene,
    source: PlacedBlock,
    target: PlacedBlock,
    points: PointTuple[],
    paint: { color: string; strokeWidth: number },
  ) => ElementLike;
}

/** A mind map reuses this engine with pills, one outgoing port per parent and semantic node IDs. */
export type CompactTreeProfile = "tree" | "mind-map";

const MIND_MAP_EDGE = "#818cf8";

export function renderCompactHorizontalTree(
  scene: Scene,
  spec: TreeLayoutSpec,
  options: TreeLayoutOptions,
  style: Exclude<TreeNodeStyle, "card">,
  hooks: CompactTreeSidecarPlacer,
  profile: CompactTreeProfile = "tree",
): TreeDiagram {
  const mindMap = profile === "mind-map";
  if (mindMap && (style !== "pill" || !hooks.connectBound)) {
    throw new Error("A mind map draws pills and needs a bound connector.");
  }
  const rawDirection = options.direction ?? "horizontal";
  if (
    mindMap
    && rawDirection !== "horizontal"
    && rawDirection !== "vertical"
    && rawDirection !== "LR"
    && rawDirection !== "TB"
  ) {
    throw new Error(`Unsupported mind map direction: ${String(rawDirection)}. Use "horizontal", "vertical", "LR", or "TB".`);
  }
  const verticalMindMap = mindMap && (rawDirection === "vertical" || rawDirection === "TB");
  const leafStyle: TreeLeafStyle = mindMap ? "pill" : options.leafStyle ?? options.leaf_style ?? (style === "open-leaf" ? "open" : "pill");
  const iconMode: TreeIconMode = options.icons ?? (style === "slim-card" ? "all" : "none");
  const palette = options.branchPalette ?? DEFAULT_BRANCH_PALETTE;
  const originX = options.x ?? 0;
  const originY = options.y ?? 0;
  const cornerRadius = options.cornerRadius ?? options.corner_radius ?? 12;

  const isOpenLeaf = style === "open-leaf" && leafStyle === "open";
  const levelGap = options.levelGap ?? options.level_gap ?? (mindMap ? 64 : style === "open-leaf" ? 72 : style === "slim-card" ? 52 : 58);
  const leafGap = options.leafGap ?? options.leaf_gap ?? (verticalMindMap ? 16 : mindMap ? 12 : isOpenLeaf ? 10 : style === "slim-card" ? 10 : 11);
  const siblingGap = options.siblingGap ?? options.sibling_gap ?? options.rowGap ?? options.row_gap ?? (verticalMindMap ? 24 : mindMap ? 20 : isOpenLeaf ? 24 : style === "slim-card" ? 22 : 26);
  if (mindMap && ![levelGap, leafGap, siblingGap].every((gap) => Number.isFinite(gap) && gap >= 0)) {
    throw new Error("Mind map gaps must be finite and non-negative.");
  }
  // The port button (radius 10) and the start of each curve need room beyond the stem.
  if (mindMap && levelGap < TREE_PORT_OFFSET + 16) {
    throw new Error(`A mind map needs a level gap of at least ${TREE_PORT_OFFSET + 16} for the branch port.`);
  }

  const seenIds = new Set<string>();
  const columnMaxWidths: number[] = [];
  const rowMaxHeights: number[] = [];
  // A mind map fits each pill to the Helvetica title it draws, as the roadmap tree does.
  const measureTitle = (text: string, size: number) => mindMap && scene.style !== "handwritten"
    ? measureText(text, { size, metrics: "helvetica" })
    : measureSingleLine(scene, text, size);

  const titleFontSize = (depth: number): number => {
    if (style === "slim-card") return depth === 0 ? 16.5 : depth === 1 ? 16 : 15.5;
    if (style === "open-leaf") return depth === 0 ? 18 : depth === 1 ? 16.5 : 15.5;
    return depth === 0 ? 17.5 : depth === 1 ? 16 : 15;
  };

  const iconSizeFor = (depth: number): number => {
    if (style === "slim-card") return depth === 0 ? 30 : depth === 1 ? 28 : 26;
    return depth === 0 ? 24 : depth === 1 ? 20 : 18;
  };

  const buildNode = (nodeSpec: TreeNodeSpec, depth: number, branchIndex: number): CompactNode => {
    if (seenIds.has(nodeSpec.id)) {
      throw new Error(`Duplicate tree node id: ${nodeSpec.id}`);
    }
    seenIds.add(nodeSpec.id);
    if (mindMap && (nodeSpec.note || nodeSpec.bullets?.length)) {
      throw new Error(`Mind map node '${nodeSpec.id}' shows a title, icon or status only. Use a task tree for notes or bullets.`);
    }
    const children = (nodeSpec.children ?? []).map((child, idx) =>
      buildNode(child, depth + 1, depth === 0 ? idx : branchIndex),
    );
    const isLeaf = children.length === 0;
    const tSize = titleFontSize(depth);
    const tMeas = measureTitle(nodeSpec.title, tSize);
    const hasIcon = shouldShowIcon(nodeSpec, depth, iconMode, style === "slim-card");
    const iSize = hasIcon ? iconSizeFor(depth) : 0;
    const hasStatusDot = Boolean(nodeSpec.status) && !hasIcon;
    const dotAllowance = hasStatusDot ? 16 : 0;

    let width: number;
    let height: number;

    if (style === "slim-card") {
      const noteText = nodeSpec.note ?? nodeSpec.bullets?.[0] ?? "";
      const noteMeas = noteText ? measureSingleLine(scene, noteText, 12.5) : { width: 0, height: 0 };
      const textColWidth = Math.max(tMeas.width, noteMeas.width) + 6;
      const padLeft = hasIcon ? 14 : 16;
      const padRight = 16;
      const iconGap = hasIcon ? 12 : 0;
      width = Math.ceil(padLeft + iSize + iconGap + dotAllowance + textColWidth + padRight);
      const minH = depth === 0 ? 60 : depth === 1 ? 58 : 56;
      const textStackH = noteText ? tMeas.height + 4 + noteMeas.height : tMeas.height;
      height = Math.max(minH, Math.ceil(Math.max(iSize, textStackH) + 18));
    } else if (isLeaf && isOpenLeaf) {
      // Borderless open leaf: dot (7px) + gap (11px) + optional icon + text
      const iconGap = hasIcon ? 8 : 0;
      width = Math.ceil(7 + 11 + iSize + iconGap + tMeas.width + 6);
      height = Math.max(24, Math.ceil(Math.max(tMeas.height, iSize) + 2));
    } else {
      // Framed pill (root, branch, or pill-mode leaf)
      const padLeft = hasIcon ? 12 : depth === 0 ? 20 : 18;
      const padRight = depth === 0 ? 20 : 18;
      const iconGap = hasIcon ? 10 : 0;
      width = Math.ceil(padLeft + iSize + iconGap + dotAllowance + tMeas.width + 4 + padRight);
      height = depth === 0 ? (hasIcon ? 46 : 44) : depth === 1 ? (hasIcon ? 42 : 40) : (hasIcon ? 42 : 38);
    }

    if (options.nodeWidth && style !== "open-leaf") {
      width = Math.max(width, options.nodeWidth);
    }
    columnMaxWidths[depth] = Math.max(columnMaxWidths[depth] ?? 0, width);
    rowMaxHeights[depth] = Math.max(rowMaxHeights[depth] ?? 0, height);

    return {
      spec: nodeSpec,
      depth,
      branchIndex,
      isLeaf,
      width,
      height,
      x: 0,
      y: 0,
      subtreeWidth: width,
      subtreeHeight: height,
      children,
    };
  };

  const root = buildNode(spec.root, 0, 0);

  // Uniform column width for intermediate branches (and all levels in slim-card) keeps fork stems symmetrical.
  // A mind map keeps each pill at its text width so every port sits just beyond its own label.
  const normalizeWidths = (node: CompactNode) => {
    if (style === "slim-card" || (!mindMap && !node.isLeaf && node.depth > 0)) {
      node.width = columnMaxWidths[node.depth] ?? node.width;
    }
    for (const child of node.children) normalizeWidths(child);
  };
  normalizeWidths(root);

  if (verticalMindMap) {
    const computeWidth = (node: CompactNode): number => {
      if (node.children.length === 0) {
        node.subtreeWidth = node.width;
        return node.subtreeWidth;
      }
      let total = 0;
      for (let i = 0; i < node.children.length; i += 1) {
        const child = node.children[i];
        if (i > 0) {
          const prev = node.children[i - 1];
          total += prev.isLeaf && child.isLeaf ? leafGap : siblingGap;
        }
        total += computeWidth(child);
      }
      node.subtreeWidth = Math.max(node.width, total);
      return node.subtreeWidth;
    };
    computeWidth(root);

    const rowTops: number[] = [];
    let cursorY = originY;
    for (let d = 0; d < rowMaxHeights.length; d += 1) {
      rowTops.push(cursorY);
      cursorY += rowMaxHeights[d] + levelGap;
    }

    const placeVerticalNode = (node: CompactNode, bandLeft: number) => {
      node.x = bandLeft + (node.subtreeWidth - node.width) / 2;
      const rowH = rowMaxHeights[node.depth] ?? node.height;
      node.y = (rowTops[node.depth] ?? originY) + (rowH - node.height) / 2;

      let childrenW = 0;
      for (let i = 0; i < node.children.length; i += 1) {
        if (i > 0) {
          const prev = node.children[i - 1];
          childrenW += prev.isLeaf && node.children[i].isLeaf ? leafGap : siblingGap;
        }
        childrenW += node.children[i].subtreeWidth;
      }
      let childX = bandLeft + Math.max(0, (node.subtreeWidth - childrenW) / 2);
      for (let i = 0; i < node.children.length; i += 1) {
        const child = node.children[i];
        placeVerticalNode(child, childX);
        const next = node.children[i + 1];
        childX += child.subtreeWidth + (next ? (child.isLeaf && next.isLeaf ? leafGap : siblingGap) : 0);
      }
    };
    placeVerticalNode(root, originX);
  } else {
    const computeHeight = (node: CompactNode): number => {
      if (node.children.length === 0) {
        node.subtreeHeight = node.height;
        return node.subtreeHeight;
      }
      let total = 0;
      for (let i = 0; i < node.children.length; i += 1) {
        const child = node.children[i];
        if (i > 0) {
          const prev = node.children[i - 1];
          total += prev.isLeaf && child.isLeaf ? leafGap : siblingGap;
        }
        total += computeHeight(child);
      }
      node.subtreeHeight = Math.max(node.height, total);
      return node.subtreeHeight;
    };
    computeHeight(root);

    const columnLefts: number[] = [];
    let cursorX = originX;
    for (let d = 0; d < columnMaxWidths.length; d += 1) {
      columnLefts.push(cursorX);
      const gap = style === "open-leaf" && d === 0 ? Math.max(levelGap, 80) : levelGap;
      cursorX += columnMaxWidths[d] + gap;
    }

    const placeNode = (node: CompactNode, topY: number) => {
      node.x = columnLefts[node.depth] ?? originX;
      node.y = topY + (node.subtreeHeight - node.height) / 2;

      let childrenH = 0;
      for (let i = 0; i < node.children.length; i += 1) {
        if (i > 0) {
          const prev = node.children[i - 1];
          childrenH += prev.isLeaf && node.children[i].isLeaf ? leafGap : siblingGap;
        }
        childrenH += node.children[i].subtreeHeight;
      }
      let childY = topY + Math.max(0, (node.subtreeHeight - childrenH) / 2);
      for (let i = 0; i < node.children.length; i += 1) {
        const child = node.children[i];
        placeNode(child, childY);
        const next = node.children[i + 1];
        childY += child.subtreeHeight + (next ? (child.isLeaf && next.isLeaf ? leafGap : siblingGap) : 0);
      }
    };
    placeNode(root, originY);
  }

  // Draw all nodes first, then place connectors behind the first node element
  const nodes: Record<string, PlacedBlock> = {};
  let firstNodeEl: ElementLike | undefined;

  const drawNode = (node: CompactNode, parent?: CompactNode) => {
    const els: ElementLike[] = [];
    const branchColor = palette[node.branchIndex % palette.length];
    const tSize = titleFontSize(node.depth);
    const tMeas = measureTitle(node.spec.title, tSize);
    const hasIcon = shouldShowIcon(node.spec, node.depth, iconMode, style === "slim-card");
    const iSize = hasIcon ? iconSizeFor(node.depth) : 0;
    const statusStyle = node.spec.status ? STATUS_STYLE[node.spec.status] : null;
    const fam = textFamily(scene);

    if (node.isLeaf && isOpenLeaf) {
      const dotSize = 7;
      const dotColor = statusStyle ? statusStyle.dot : (node.spec.color ?? branchColor.dot);
      const dotX = node.x;
      const dotY = node.y + (node.height - dotSize) / 2 + 1;
      const dot = scene.ellipse(dotX, dotY, dotSize, dotSize, {
        color: dotColor,
        backgroundColor: dotColor,
        fillStyle: "solid",
        strokeWidth: 1,
        roughness: 0,
      });
      els.push(dot);
      node.dotCenter = [dotX + dotSize / 2, dotY + dotSize / 2];

      let textX = dotX + dotSize + 11;
      if (hasIcon) {
        const iconId = (node.spec.iconId ?? node.spec.icon_id)!;
        els.push(scene.placeAsset(iconId, textX, node.y + (node.height - iSize) / 2, iSize));
        textX += iSize + 8;
      }
      const label = scene.text(textX, node.y + (node.height - tMeas.height) / 2, node.spec.title, {
        size: tSize,
        color: "#0f172a",
        family: fam,
        width: Math.ceil(tMeas.width + 6),
        align: "left",
      });
      els.push(label);
      scene.group(els);
      node.block = new PlacedBlock(els, boundsFor(els)).withBindingTarget(dot);
    } else if (style === "slim-card") {
      const stroke = node.depth === 0 ? "#2563eb" : node.depth === 1 ? "#475569" : "#94a3b8";
      const fill = node.depth === 0 ? "#eff6ff" : node.depth === 1 ? "#f8fafc" : "#ffffff";
      const strokeWidth = node.depth === 0 ? 2 : node.depth === 1 ? 1.5 : 1.25;
      const frame = scene.rect(node.x, node.y, node.width, node.height, {
        color: node.spec.color ?? stroke,
        backgroundColor: fill,
        fillStyle: "solid",
        strokeWidth,
        roughness: scene.style === "handwritten" ? 0.8 : 0,
        cornerRadius: node.depth === 0 ? 11 : 9,
      });
      els.push(frame);

      let contentX = node.x + (hasIcon ? 14 : 16);
      if (hasIcon) {
        const iconId = (node.spec.iconId ?? node.spec.icon_id)!;
        els.push(scene.placeAsset(iconId, contentX, node.y + (node.height - iSize) / 2, iSize));
        contentX += iSize + 12;
      } else if (statusStyle) {
        const d = 8;
        els.push(scene.ellipse(contentX, node.y + (node.height - d) / 2, d, d, {
          color: statusStyle.dot,
          backgroundColor: statusStyle.dot,
          fillStyle: "solid",
          strokeWidth: 1,
          roughness: 0,
        }));
        contentX += d + 8;
      }

      const noteText = node.spec.note ?? node.spec.bullets?.[0] ?? "";
      const noteMeas = noteText ? measureSingleLine(scene, noteText, 12.5) : null;
      const stackH = noteMeas ? tMeas.height + 3 + noteMeas.height : tMeas.height;
      const topOffset = node.y + (node.height - stackH) / 2;
      const availW = Math.max(40, node.x + node.width - contentX - 12);

      els.push(scene.text(contentX, topOffset, node.spec.title, {
        size: tSize,
        color: node.depth === 0 ? "#1e3a8a" : "#0f172a",
        family: fam,
        width: availW,
        align: "left",
        textRole: "title",
      }));
      if (noteText && noteMeas) {
        els.push(scene.text(contentX, topOffset + tMeas.height + 3, noteText, {
          size: 12.5,
          color: "#475569",
          family: fam,
          width: availW,
          align: "left",
        }));
      }
      scene.group(els);
      node.block = new PlacedBlock(els, boundsFor(els)).withBindingTarget(frame);
    } else {
      // Framed pill (root, branch, or pill-mode leaf)
      let stroke: string;
      let fill: string;
      let textColor: string;
      if (mindMap) {
        stroke = node.spec.color ?? (node.depth === 0 ? "#4f46e5" : node.isLeaf ? "#cbd5e1" : "#a5b4fc");
        fill = node.depth === 0 ? "#e0e7ff" : node.isLeaf ? "#f8fafc" : "#eef2ff";
        textColor = node.depth === 0 ? "#1e1b4b" : "#1e293b";
      } else if (style === "open-leaf") {
        if (node.depth === 0) {
          stroke = "#1e293b";
          fill = "#f8fafc";
          textColor = "#0f172a";
        } else if (!node.isLeaf) {
          stroke = node.spec.color ?? branchColor.stroke;
          fill = branchColor.fill;
          textColor = branchColor.text;
        } else {
          stroke = node.spec.color ?? branchColor.stroke;
          fill = "#ffffff";
          textColor = "#0f172a";
        }
      } else {
        stroke = node.depth === 0 ? "#2563eb" : node.depth === 1 ? "#475569" : "#94a3b8";
        fill = node.depth === 0 ? "#dbeafe" : node.depth === 1 ? "#f1f5f9" : "#ffffff";
        textColor = node.depth === 0 ? "#1e3a8a" : "#0f172a";
      }

      const frame = scene.rect(node.x, node.y, node.width, node.height, {
        color: stroke,
        backgroundColor: fill,
        fillStyle: "solid",
        strokeWidth: node.depth === 0 ? 2 : node.depth === 1 ? 1.5 : 1.25,
        roughness: scene.style === "handwritten" ? 0.75 : 0,
        cornerRadius: node.depth === 0 ? 10 : node.depth === 1 ? 9 : 8,
      });
      els.push(frame);

      const pillTextRole = node.isLeaf ? undefined : ("title" as const);
      if (hasIcon) {
        const iconId = (node.spec.iconId ?? node.spec.icon_id)!;
        const iconX = node.x + 12;
        els.push(scene.placeAsset(iconId, iconX, node.y + (node.height - iSize) / 2, iSize));
        const textX = iconX + iSize + 10;
        els.push(scene.text(textX, node.y + (node.height - tMeas.height) / 2, node.spec.title, {
          size: tSize,
          color: textColor,
          family: fam,
          width: Math.max(20, node.x + node.width - textX - 10),
          align: "left",
          textRole: pillTextRole,
        }));
      } else if (statusStyle) {
        const d = 8;
        const dotX = node.x + 14;
        els.push(scene.ellipse(dotX, node.y + (node.height - d) / 2, d, d, {
          color: statusStyle.dot,
          backgroundColor: statusStyle.dot,
          fillStyle: "solid",
          strokeWidth: 1,
          roughness: 0,
        }));
        const textX = dotX + d + 9;
        els.push(scene.text(textX, node.y + (node.height - tMeas.height) / 2, node.spec.title, {
          size: tSize,
          color: textColor,
          family: fam,
          width: Math.max(20, node.x + node.width - textX - 10),
          align: "left",
          textRole: pillTextRole,
        }));
      } else {
        els.push(scene.text(node.x + 10, node.y + (node.height - tMeas.height) / 2, node.spec.title, {
          size: tSize,
          color: textColor,
          family: fam,
          width: node.width - 20,
          align: "center",
          textRole: pillTextRole,
        }));
      }
      scene.group(els);
      node.block = new PlacedBlock(els, boundsFor(els)).withBindingTarget(frame);
    }

    if (!firstNodeEl && els[0]) firstNodeEl = els[0];
    if (mindMap) {
      const rawParentId = parent?.spec.id;
      const parentId = rawParentId !== undefined && /^(?:node|edge|area):/.test(rawParentId)
        ? `node:${rawParentId}`
        : rawParentId;
      node.block.withSemanticId({ kind: "node", id: node.spec.id, title: node.spec.title, parentId });
    }
    nodes[node.spec.id] = node.block;
    for (const child of node.children) drawNode(child, node);
  };
  drawNode(root);

  const primaryEdges: TreePrimaryEdge[] = [];
  const primaryConnectors: ElementLike[] = [];
  const allConnectorEls: ElementLike[] = [];

  const connectNode = (node: CompactNode) => {
    if (node.children.length === 0) return;
    const parentRightX = node.x + node.width;
    const parentMidY = node.y + node.height / 2;

    if (mindMap) {
      // Every child edge leaves through the parent's single port (see geometry/treePort.ts).
      const box = { x: node.x, y: node.y, width: node.width, height: node.height };
      const route = verticalMindMap ? verticalTreePortRoute : treePortRoute;
      for (const child of node.children) {
        const points = route(box, { x: child.x, y: child.y, width: child.width, height: child.height }) as PointTuple[];
        const arrow = hooks.connectBound!(scene, node.block!, child.block!, points, {
          color: MIND_MAP_EDGE,
          strokeWidth: node.depth === 0 ? 1.8 : 1.5,
        });
        primaryEdges.push({ from: node.spec.id, to: child.spec.id, arrow });
        allConnectorEls.push(arrow);
        connectNode(child);
      }
      return;
    }
    if (style === "open-leaf") {
      for (const child of node.children) {
        const branchColor = palette[child.branchIndex % palette.length];
        const stroke = child.spec.color ?? branchColor.stroke;
        const endPt: PointTuple = child.dotCenter
          ? [child.dotCenter[0], child.dotCenter[1]]
          : [child.x + 1, child.y + child.height / 2];
        const startPt: PointTuple = [parentRightX - 1, parentMidY];
        const dx = endPt[0] - startPt[0];
        const strokeWidth = node.depth === 0 ? 1.8 : 1.4;
        let line: ElementLike;
        if (Math.abs(endPt[1] - startPt[1]) < 1.5) {
          line = scene.line([startPt, endPt], { color: stroke, strokeWidth, roughness: 0, roundness: null });
        } else {
          const pts = cubicBezierSamples(
            startPt,
            [startPt[0] + dx * 0.52, startPt[1]],
            [endPt[0] - dx * 0.48, endPt[1]],
            endPt,
            8,
          );
          line = scene.line(pts, { color: stroke, strokeWidth, roughness: 0, roundness: { type: 2 } });
        }
        primaryEdges.push({ from: node.spec.id, to: child.spec.id, arrow: line });
        allConnectorEls.push(line);
        connectNode(child);
      }
      return;
    }

    // Orthogonal soft-rounded forks for pill & slim-card
    const connectorColor = "#64748b";
    if (node.children.length === 1) {
      const child = node.children[0];
      const endPt: PointTuple = [child.x, child.y + child.height / 2];
      const startPt: PointTuple = [parentRightX, parentMidY];
      const midX = (startPt[0] + endPt[0]) / 2;
      const pts = Math.abs(startPt[1] - endPt[1]) < 1.5
        ? [startPt, endPt]
        : roundedOrthogonalPoints([startPt, [midX, startPt[1]], [midX, endPt[1]], endPt], cornerRadius);
      const line = scene.line(pts, { color: connectorColor, strokeWidth: 1.5, roughness: 0, roundness: null });
      primaryEdges.push({ from: node.spec.id, to: child.spec.id, arrow: line });
      allConnectorEls.push(line);
      connectNode(child);
      return;
    }

    const childXs = node.children.map((c) => c.x);
    const minChildX = Math.min(...childXs);
    const trunkX = parentRightX + (minChildX - parentRightX) * 0.48;
    const firstChild = node.children[0];
    const lastChild = node.children[node.children.length - 1];
    const topY = firstChild.y + firstChild.height / 2;
    const botY = lastChild.y + lastChild.height / 2;

    // Parent stub to trunk
    const stem = scene.line([[parentRightX, parentMidY], [trunkX, parentMidY]], {
      color: connectorColor,
      strokeWidth: 1.5,
      roughness: 0,
      roundness: null,
    });
    primaryConnectors.push(stem);
    allConnectorEls.push(stem);

    // Outer U-bracket (continuous rounded polyline)
    const uBracket = scene.line(
      roundedOrthogonalPoints(
        [[firstChild.x, topY], [trunkX, topY], [trunkX, botY], [lastChild.x, botY]],
        cornerRadius,
      ),
      { color: connectorColor, strokeWidth: 1.5, roughness: 0, roundness: null },
    );
    primaryConnectors.push(uBracket);
    allConnectorEls.push(uBracket);

    // Record first & last edges against the bracket and draw intermediate horizontal branches
    for (let i = 0; i < node.children.length; i += 1) {
      const child = node.children[i];
      const cy = child.y + child.height / 2;
      if (i === 0 || i === node.children.length - 1) {
        primaryEdges.push({ from: node.spec.id, to: child.spec.id, arrow: uBracket });
      } else {
        const midLine = scene.line([[trunkX, cy], [child.x, cy]], {
          color: connectorColor,
          strokeWidth: 1.5,
          roughness: 0,
          roundness: null,
        });
        primaryEdges.push({ from: node.spec.id, to: child.spec.id, arrow: midLine });
        allConnectorEls.push(midLine);
      }
      connectNode(child);
    }
  };
  connectNode(root);
  insertBehind(scene, allConnectorEls, firstNodeEl);

  const primaryElements = [
    ...Object.values(nodes).flatMap((b) => b.elements),
    ...allConnectorEls,
  ];
  const primaryBounds = boundsFor(primaryElements);
  const placedSidecars = hooks.placeSidecars(scene, nodes, spec.sidecars ?? [], primaryBounds, options);
  const secondaryEdges = hooks.routeSecondaryEdges(
    scene,
    { nodes, bounds: primaryBounds },
    spec.secondaryEdges ?? spec.secondary_edges ?? [],
    options,
  );

  const allElements = [
    ...primaryElements,
    ...Object.values(placedSidecars.sidecars).flatMap((b) => b.elements),
    ...placedSidecars.connectors,
    ...secondaryEdges.flatMap((e) => (e.label ? [e.arrow, e.label] : [e.arrow])),
  ];

  return {
    nodes,
    primaryEdges,
    primary_edges: primaryEdges,
    primaryConnectors,
    primary_connectors: primaryConnectors,
    secondaryEdges,
    secondary_edges: secondaryEdges,
    sidecars: placedSidecars.sidecars,
    sidecarConnectors: placedSidecars.connectors,
    sidecar_connectors: placedSidecars.connectors,
    bounds: boundsFor(allElements),
  };
}

// ---------------------------------------------------------------------------
// 2. Top-Down WBS Hybrid Tree (Variant D: horizontal branches + hanging leaf spines)
// ---------------------------------------------------------------------------

export interface WbsTreeOptions extends TreeLayoutOptions {
  /** Column width for depth-1 branches (auto-computed from labels if omitted). */
  columnWidth?: number;
  /** Horizontal gap between depth-1 columns (default 52). */
  columnGap?: number;
  /** Left indent of leaf pills relative to their parent branch (default 34). */
  leafIndent?: number;
  /** Vertical gap between stacked leaves under each branch (default 10). */
  leafGap?: number;
  /** Show compact inline status legend when nodes specify status (default true). */
  showLegend?: boolean;
}

export function wbsTree(
  scene: Scene,
  spec: TreeLayoutSpec,
  options: WbsTreeOptions = {},
): TreeDiagram {
  const originX = options.x ?? 0;
  const originY = options.y ?? 0;
  const columnGap = options.columnGap ?? options.siblingGap ?? options.sibling_gap ?? 52;
  const levelGap = options.levelGap ?? options.level_gap ?? 56;
  const leafIndent = options.leafIndent ?? 34;
  const leafGap = options.leafGap ?? options.leaf_gap ?? 10;
  const cornerRadius = options.cornerRadius ?? options.corner_radius ?? 12;
  const fam = textFamily(scene);

  const branches = spec.root.children ?? [];
  const allNodes = collectAllNodes(spec.root);
  const statusesPresent = new Set<TreeTaskStatus>();
  for (const n of allNodes) {
    if (n.status) statusesPresent.add(n.status);
  }

  // Measure column width so every branch pill & leaf pill fits comfortably on one line
  let maxBranchTextW = 140;
  let maxLeafTextW = 140;
  for (const branch of branches) {
    maxBranchTextW = Math.max(maxBranchTextW, measureSingleLine(scene, branch.title, 16).width);
    const flatLeaves = flattenDescendants(branch);
    for (const leaf of flatLeaves) {
      maxLeafTextW = Math.max(maxLeafTextW, measureSingleLine(scene, leaf.title, 14.5).width);
    }
  }
  const hasAnyStatus = statusesPresent.size > 0;
  const minLeafW = Math.ceil(maxLeafTextW + (hasAnyStatus ? 46 : 32));
  const colW = options.columnWidth ?? Math.max(Math.ceil(maxBranchTextW + 44), minLeafW + leafIndent, 230);
  const leafW = colW - leafIndent;

  const rootTextW = measureSingleLine(scene, spec.root.title, 17.5).width;
  const rootW = Math.max(Math.ceil(rootTextW + 56), 196);
  const rootH = 42;
  const branchH = 40;
  const leafH = 38;

  const totalCols = Math.max(1, branches.length);
  const totalWidth = totalCols * colW + Math.max(0, totalCols - 1) * columnGap;
  const rootX = originX + (totalWidth - rootW) / 2;
  const rootY = originY;
  const branchY = rootY + rootH + levelGap;
  const leafStartY = branchY + branchH + 18;

  const nodes: Record<string, PlacedBlock> = {};
  const primaryEdges: TreePrimaryEdge[] = [];
  const primaryConnectors: ElementLike[] = [];
  const allConnectorEls: ElementLike[] = [];

  // Root pill
  const rootFrame = scene.rect(rootX, rootY, rootW, rootH, {
    color: "#2563eb",
    backgroundColor: "#eff6ff",
    fillStyle: "solid",
    strokeWidth: 2,
    roughness: scene.style === "handwritten" ? 0.8 : 0,
    cornerRadius: 10,
  });
  const rootLabelMeas = measureSingleLine(scene, spec.root.title, 17.5);
  const rootLabel = scene.text(rootX + 10, rootY + (rootH - rootLabelMeas.height) / 2, spec.root.title, {
    size: 17.5,
    color: "#1e3a8a",
    family: fam,
    width: rootW - 20,
    align: "center",
    textRole: "title",
  });
  scene.group([rootFrame, rootLabel]);
  nodes[spec.root.id] = new PlacedBlock([rootFrame, rootLabel], boundsFor([rootFrame, rootLabel])).withBindingTarget(rootFrame);

  const branchColMap = new Map<string, number>();
  const branchCentersX: number[] = [];

  for (let colIdx = 0; colIdx < branches.length; colIdx += 1) {
    const branch = branches[colIdx];
    const bx = originX + colIdx * (colW + columnGap);
    branchCentersX.push(bx + colW / 2);
    branchColMap.set(branch.id, colIdx);

    const bFrame = scene.rect(bx, branchY, colW, branchH, {
      color: branch.color ?? "#475569",
      backgroundColor: "#f1f5f9",
      fillStyle: "solid",
      strokeWidth: 1.5,
      roughness: scene.style === "handwritten" ? 0.8 : 0,
      cornerRadius: 9,
    });
    const bMeas = measureSingleLine(scene, branch.title, 16);
    const bLabel = scene.text(bx + 10, branchY + (branchH - bMeas.height) / 2, branch.title, {
      size: 16,
      color: "#0f172a",
      family: fam,
      width: colW - 20,
      align: "center",
      textRole: "title",
    });
    scene.group([bFrame, bLabel]);
    nodes[branch.id] = new PlacedBlock([bFrame, bLabel], boundsFor([bFrame, bLabel])).withBindingTarget(bFrame);

    const leaves = flattenDescendants(branch);
    const spineX = bx + Math.round(leafIndent * 0.5);
    const leafX = bx + leafIndent;

    for (let li = 0; li < leaves.length; li += 1) {
      const leaf = leaves[li];
      branchColMap.set(leaf.id, colIdx);
      const ly = leafStartY + li * (leafH + leafGap);
      const lFrame = scene.rect(leafX, ly, leafW, leafH, {
        color: "#cbd5e1",
        backgroundColor: "#ffffff",
        fillStyle: "solid",
        strokeWidth: 1.25,
        roughness: scene.style === "handwritten" ? 0.75 : 0,
        cornerRadius: 8,
      });
      const els: ElementLike[] = [lFrame];
      let textX = leafX + 14;
      if (leaf.status) {
        const st = STATUS_STYLE[leaf.status];
        const d = 8;
        els.push(scene.ellipse(textX, ly + (leafH - d) / 2, d, d, {
          color: st.dot,
          backgroundColor: st.dot,
          fillStyle: "solid",
          strokeWidth: 1,
          roughness: 0,
        }));
        textX += d + 9;
      }
      const lMeas = measureSingleLine(scene, leaf.title, 14.5);
      els.push(scene.text(textX, ly + (leafH - lMeas.height) / 2, leaf.title, {
        size: 14.5,
        color: "#0f172a",
        family: fam,
        width: Math.max(20, leafX + leafW - textX - 10),
        align: "left",
      }));
      scene.group(els);
      nodes[leaf.id] = new PlacedBlock(els, boundsFor(els)).withBindingTarget(lFrame);

      // Hanging spine elbow into this leaf
      const cy = ly + leafH / 2;
      const isLast = li === leaves.length - 1;
      const elbow = scene.line(
        roundedOrthogonalPoints(
          [[spineX, li === 0 ? branchY + branchH : leafStartY + (li - 1) * (leafH + leafGap) + leafH / 2], [spineX, cy], [leafX, cy]],
          Math.min(10, cornerRadius),
        ),
        { color: "#94a3b8", strokeWidth: 1.4, roughness: 0, roundness: null },
      );
      if (!isLast) {
        // Vertical continuation down to next leaf handled by next iteration's start
      }
      primaryEdges.push({ from: branch.id, to: leaf.id, arrow: elbow });
      allConnectorEls.push(elbow);
    }
  }

  // Root → depth-1 horizontal fork
  if (branches.length === 1) {
    const cx = branchCentersX[0];
    const line = scene.line([[rootX + rootW / 2, rootY + rootH], [cx, branchY]], {
      color: "#94a3b8",
      strokeWidth: 1.5,
      roughness: 0,
      roundness: null,
    });
    primaryEdges.push({ from: spec.root.id, to: branches[0].id, arrow: line });
    allConnectorEls.push(line);
  } else if (branches.length > 1) {
    const midY = rootY + rootH + levelGap * 0.48;
    const rootMidX = rootX + rootW / 2;
    const stem = scene.line([[rootMidX, rootY + rootH], [rootMidX, midY]], {
      color: "#94a3b8",
      strokeWidth: 1.5,
      roughness: 0,
      roundness: null,
    });
    primaryConnectors.push(stem);
    allConnectorEls.push(stem);

    const firstX = branchCentersX[0];
    const lastX = branchCentersX[branchCentersX.length - 1];
    const topArch = scene.line(
      roundedOrthogonalPoints(
        [[firstX, branchY], [firstX, midY], [lastX, midY], [lastX, branchY]],
        cornerRadius,
      ),
      { color: "#94a3b8", strokeWidth: 1.5, roughness: 0, roundness: null },
    );
    primaryConnectors.push(topArch);
    allConnectorEls.push(topArch);

    for (let i = 0; i < branches.length; i += 1) {
      if (i === 0 || i === branches.length - 1) {
        primaryEdges.push({ from: spec.root.id, to: branches[i].id, arrow: topArch });
      } else {
        const drop = scene.line([[branchCentersX[i], midY], [branchCentersX[i], branchY]], {
          color: "#94a3b8",
          strokeWidth: 1.5,
          roughness: 0,
          roundness: null,
        });
        primaryEdges.push({ from: spec.root.id, to: branches[i].id, arrow: drop });
        allConnectorEls.push(drop);
      }
    }
  }

  insertBehind(scene, allConnectorEls, rootFrame);

  const rawSecondary = spec.secondaryEdges ?? spec.secondary_edges ?? [];

  // Optional inline status legend aligned to top-right (falling back past the
  // root node and any secondary connector exiting from the root when narrow).
  const legendElements: ElementLike[] = [];
  if ((options.showLegend ?? true) && statusesPresent.size > 0) {
    const order: TreeTaskStatus[] = ["done", "active", "queued", "blocked"].filter((s) =>
      statusesPresent.has(s as TreeTaskStatus),
    ) as TreeTaskStatus[];
    const legendBlock = legend(
      scene,
      originX + totalWidth,
      rootY,
      order.map((s) => ({
        label: s === "active" ? "In progress" : s.charAt(0).toUpperCase() + s.slice(1),
        color: STATUS_STYLE[s].dot,
      })),
      {
        align: "right",
        fontSize: 12,
        family: fam,
        labelColor: "#475569",
        swatchSize: 7,
        markerGap: 6,
        itemGap: 16,
        frame: {
          color: "#cbd5e1",
          backgroundColor: "#f8fafc",
          cornerRadius: 7,
          paddingX: 12,
          paddingY: 5,
        },
      },
    );
    const hasRootSecondaryExit = rawSecondary.some((e) => e.from === spec.root.id && Boolean(nodes[e.to]));
    const rootExitClearance = hasRootSecondaryExit ? Math.min(26, columnGap * 0.45) + 16 : 16;
    const minLegendLeft = rootX + rootW + rootExitClearance;
    const dx = legendBlock.bounds.left < minLegendLeft ? minLegendLeft - legendBlock.bounds.left : 0;
    const dy = rootY + (rootH - legendBlock.bounds.height) / 2 - legendBlock.bounds.top;
    if (dx !== 0 || dy !== 0) {
      legendBlock.translated(dx, dy);
    }
    legendElements.push(...legendBlock.elements);
  }

  // Secondary cross-branch prerequisite edges routed cleanly along bottom corridor
  const primaryBounds = boundsFor([
    ...Object.values(nodes).flatMap((b) => b.elements),
    ...allConnectorEls,
    ...legendElements,
  ]);
  const secondaryEdges: RoutedEdge[] = [];
  for (let idx = 0; idx < rawSecondary.length; idx += 1) {
    const edge = rawSecondary[idx];
    const src = nodes[edge.from];
    const dst = nodes[edge.to];
    if (!src || !dst) continue;
    const corridorY = primaryBounds.bottom + 36 + idx * 34;
    const srcCol = branchColMap.get(edge.from) ?? 0;
    const dstCol = branchColMap.get(edge.to) ?? 0;
    const exitX = src.bounds.right + Math.min(26, columnGap * 0.45);
    const enterX = dstCol >= srcCol
      ? primaryBounds.right + 28 + idx * 16
      : dst.bounds.left - Math.min(24, columnGap * 0.4);
    const dstTargetX = dstCol >= srcCol ? dst.bounds.right : dst.bounds.left;
    const color = "#d97706";
    const pts = roundedOrthogonalPoints(
      [
        [src.bounds.right, src.bounds.centerY],
        [exitX, src.bounds.centerY],
        [exitX, corridorY],
        [enterX, corridorY],
        [enterX, dst.bounds.centerY],
        [dstTargetX, dst.bounds.centerY],
      ],
      cornerRadius,
    );
    const arrow = scene.arrow(pts, {
      color,
      strokeWidth: 1.6,
      dashed: true,
      roughness: 0,
      roundness: null,
    });
    let label: ElementLike | undefined;
    if (edge.label) {
      const lm = measureSingleLine(scene, edge.label, 12.5);
      const pillW = Math.ceil(lm.width + 20);
      const pillH = 24;
      const midX = (exitX + enterX) / 2 - pillW / 2;
      const pillBg = scene.rect(midX, corridorY - pillH / 2, pillW, pillH, {
        color,
        backgroundColor: "#fffbeb",
        fillStyle: "solid",
        strokeWidth: 1.2,
        roughness: 0,
        cornerRadius: 6,
      });
      label = scene.text(midX + 6, corridorY - lm.height / 2, edge.label, {
        size: 12.5,
        color: "#b45309",
        family: fam,
        width: pillW - 12,
        align: "center",
      });
      scene.group([pillBg, label]);
    }
    secondaryEdges.push({
      from: edge.from,
      to: edge.to,
      kind: edge.kind ?? "secondary",
      arrow,
      label,
      lane: "rightOuter",
    });
  }

  const allElements = [
    ...Object.values(nodes).flatMap((b) => b.elements),
    ...allConnectorEls,
    ...legendElements,
    ...secondaryEdges.flatMap((e) => (e.label ? [e.arrow, e.label] : [e.arrow])),
  ];
  return {
    nodes,
    primaryEdges,
    primary_edges: primaryEdges,
    primaryConnectors,
    primary_connectors: primaryConnectors,
    secondaryEdges,
    secondary_edges: secondaryEdges,
    sidecars: {},
    sidecarConnectors: [],
    sidecar_connectors: [],
    bounds: boundsFor(allElements),
  };
}

function flattenDescendants(branch: TreeNodeSpec): TreeNodeSpec[] {
  const out: TreeNodeSpec[] = [];
  const visit = (node: TreeNodeSpec) => {
    for (const child of node.children ?? []) {
      out.push(child);
      if (child.children?.length) visit(child);
    }
  };
  visit(branch);
  return out;
}

// ---------------------------------------------------------------------------
// 3. Compact Indented Task Tree (Variant E: narrow vertical outliner)
// ---------------------------------------------------------------------------

export interface IndentedTaskTreeOptions extends TreeLayoutOptions {
  /** Outer card width in px (default 612). */
  width?: number;
  /** Per-level horizontal indent in px (default 32). */
  indent?: number;
  /** Show outer rounded card frame (default true). */
  framed?: boolean;
  /** Show right-aligned status chips and branch progress rollups (default true). */
  showStatus?: boolean;
  /** Show bottom summary footer when framed (default true). */
  showFooter?: boolean;
}

interface FlatIndentedRow {
  spec: TreeNodeSpec;
  depth: number;
  parentId: string | null;
  isLeaf: boolean;
  y: number;
  height: number;
  x: number;
  midY: number;
  leafCounts: { done: number; total: number };
}

export function indentedTaskTree(
  scene: Scene,
  spec: TreeLayoutSpec,
  options: IndentedTaskTreeOptions = {},
): TreeDiagram {
  const originX = options.x ?? 0;
  const originY = options.y ?? 0;
  const indent = options.indent ?? 32;
  const framed = options.framed ?? true;
  const showStatus = options.showStatus ?? true;
  const showFooter = options.showFooter ?? framed;
  const cornerRadius = Math.min(options.cornerRadius ?? options.corner_radius ?? 8, 10);
  const fam = textFamily(scene);

  const rows: FlatIndentedRow[] = [];
  const seen = new Set<string>();
  const statusTotals: Record<TreeTaskStatus, number> = { done: 0, active: 0, queued: 0, blocked: 0 };

  const countLeaves = (node: TreeNodeSpec): { done: number; total: number } => {
    const children = node.children ?? [];
    if (children.length === 0) {
      return { done: node.status === "done" ? 1 : 0, total: 1 };
    }
    let done = 0;
    let total = 0;
    for (const c of children) {
      const sub = countLeaves(c);
      done += sub.done;
      total += sub.total;
    }
    return { done, total };
  };

  let maxDepth = 0;
  let maxTextReach = 0;

  const visit = (node: TreeNodeSpec, depth: number, parentId: string | null) => {
    if (seen.has(node.id)) throw new Error(`Duplicate tree node id: ${node.id}`);
    seen.add(node.id);
    maxDepth = Math.max(maxDepth, depth);
    const isLeaf = (node.children?.length ?? 0) === 0;
    if (isLeaf && node.status) statusTotals[node.status] += 1;

    const size = depth === 0 ? 17.5 : depth === 1 ? 16 : 14.5;
    const meas = measureSingleLine(scene, node.title, size);
    const leftOffset = depth * indent + 36;
    maxTextReach = Math.max(maxTextReach, leftOffset + meas.width);

    rows.push({
      spec: node,
      depth,
      parentId,
      isLeaf,
      y: 0,
      height: depth === 0 ? 44 : depth === 1 ? 37 : 34,
      x: 0,
      midY: 0,
      leafCounts: countLeaves(node),
    });
    for (const child of node.children ?? []) {
      visit(child, depth + 1, node.id);
    }
  };
  visit(spec.root, 0, null);

  const anyStatus = statusTotals.done + statusTotals.active + statusTotals.queued + statusTotals.blocked > 0;
  const showChips = showStatus && anyStatus;
  const padX = framed ? 22 : 8;
  const padTop = framed ? 20 : 4;
  const chipColW = showChips ? 72 : 0;
  const cardWidth = options.width ?? Math.max(520, Math.min(700, Math.ceil(padX * 2 + maxTextReach + chipColW + 64)));
  const chipLeftX = originX + cardWidth - padX - chipColW;

  let curY = originY + padTop;
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (i > 0) {
      curY += row.depth === 1 ? 12 : 4;
    }
    row.x = originX + padX + row.depth * indent;
    row.y = curY;
    row.midY = row.y + row.height / 2;
    curY += row.height;
  }

  const contentBottom = curY + 14;
  const footerH = showFooter ? 40 : 0;
  const cardHeight = contentBottom - originY + footerH;

  const chromeElements: ElementLike[] = [];
  if (framed) {
    chromeElements.push(scene.rect(originX, originY, cardWidth, cardHeight, {
      color: "#cbd5e1",
      backgroundColor: "#ffffff",
      fillStyle: "solid",
      strokeWidth: 1.25,
      roughness: 0,
      cornerRadius: 12,
    }));
  }

  const nodes: Record<string, PlacedBlock> = {};
  const primaryEdges: TreePrimaryEdge[] = [];
  const rowById = new Map<string, FlatIndentedRow>();
  for (const r of rows) rowById.set(r.spec.id, r);

  // Draw soft vertical branch elbows behind row elements
  const branchGuides: ElementLike[] = [];
  const childrenByParent = new Map<string, FlatIndentedRow[]>();
  for (const r of rows) {
    if (!r.parentId) continue;
    const list = childrenByParent.get(r.parentId) ?? [];
    list.push(r);
    childrenByParent.set(r.parentId, list);
  }
  for (const [parentId, kids] of childrenByParent.entries()) {
    const parent = rowById.get(parentId);
    if (!parent || kids.length === 0) continue;
    const spineX = parent.x + 14;
    const startY = parent.y + parent.height;
    for (let i = 0; i < kids.length; i += 1) {
      const kid = kids[i];
      const segStartY = i === 0 ? startY : kids[i - 1].midY;
      const elbow = scene.line(
        roundedOrthogonalPoints([[spineX, segStartY], [spineX, kid.midY], [kid.x - 4, kid.midY]], cornerRadius),
        { color: "#94a3b8", strokeWidth: 1.35, roughness: 0, roundness: null },
      );
      branchGuides.push(elbow);
      primaryEdges.push({ from: parentId, to: kid.spec.id, arrow: elbow });
    }
  }

  // Draw rows
  for (const row of rows) {
    const els: ElementLike[] = [];
    if (row.depth === 0) {
      const meas = measureSingleLine(scene, row.spec.title, 17.5);
      const pillW = Math.ceil(14 + 20 + 10 + meas.width + 18);
      const frame = scene.rect(row.x, row.y, pillW, row.height, {
        color: "#2563eb",
        backgroundColor: "#eff6ff",
        fillStyle: "solid",
        strokeWidth: 2,
        roughness: scene.style === "handwritten" ? 0.75 : 0,
        cornerRadius: 10,
      });
      els.push(frame);
      // Native vector checklist glyph (zero raster)
      const gx = row.x + 12;
      const gy = row.y + (row.height - 18) / 2;
      els.push(scene.rect(gx, gy, 18, 18, {
        color: "#2563eb",
        backgroundColor: "#2563eb",
        fillStyle: "solid",
        strokeWidth: 1,
        roughness: 0,
        cornerRadius: 4,
      }));
      els.push(scene.line([[gx + 4, gy + 6], [gx + 14, gy + 6]], { color: "#ffffff", strokeWidth: 1.5, roughness: 0, roundness: null }));
      els.push(scene.line([[gx + 4, gy + 11.5], [gx + 12, gy + 11.5]], { color: "#ffffff", strokeWidth: 1.5, roughness: 0, roundness: null }));
      els.push(scene.text(gx + 26, row.y + (row.height - meas.height) / 2, row.spec.title, {
        size: 17.5,
        color: "#1e3a8a",
        family: fam,
        width: Math.ceil(meas.width + 6),
        align: "left",
        textRole: "title",
      }));
      if (showChips) {
        const summary = `${row.leafCounts.done}/${row.leafCounts.total} done`;
        const sm = measureSingleLine(scene, summary, 12);
        const pw = Math.max(chipColW, Math.ceil(sm.width + 18));
        const px = originX + cardWidth - padX - pw;
        const py = row.y + (row.height - 26) / 2;
        els.push(scene.rect(px, py, pw, 26, {
          color: "#93c5fd",
          backgroundColor: "#eff6ff",
          fillStyle: "solid",
          strokeWidth: 1,
          roughness: 0,
          cornerRadius: 7,
        }));
        els.push(scene.text(px + 4, py + (26 - sm.height) / 2, summary, {
          size: 12,
          color: "#1d4ed8",
          family: fam,
          width: pw - 8,
          align: "center",
        }));
      }
      scene.group(els);
      nodes[row.spec.id] = new PlacedBlock(els, boundsFor(els)).withBindingTarget(frame);
    } else if (!row.isLeaf) {
      const meas = measureSingleLine(scene, row.spec.title, 15.5);
      const pillW = Math.ceil(12 + 8 + 9 + meas.width + 16);
      const frame = scene.rect(row.x, row.y, pillW, row.height, {
        color: "#cbd5e1",
        backgroundColor: "#f8fafc",
        fillStyle: "solid",
        strokeWidth: 1.25,
        roughness: scene.style === "handwritten" ? 0.6 : 0,
        cornerRadius: 8,
      });
      els.push(frame);
      els.push(scene.ellipse(row.x + 12, row.y + (row.height - 8) / 2, 8, 8, {
        color: BLUE,
        backgroundColor: BLUE,
        fillStyle: "solid",
        strokeWidth: 1,
        roughness: 0,
      }));
      els.push(scene.text(row.x + 28, row.y + (row.height - meas.height) / 2, row.spec.title, {
        size: 15.5,
        color: "#0f172a",
        family: fam,
        width: Math.ceil(meas.width + 6),
        align: "left",
        textRole: "title",
      }));
      if (showChips) {
        const countStr = `${row.leafCounts.done}/${row.leafCounts.total}`;
        const cm = measureSingleLine(scene, countStr, 12.5);
        els.push(scene.text(chipLeftX, row.y + (row.height - cm.height) / 2, countStr, {
          size: 12.5,
          color: "#475569",
          family: fam,
          width: chipColW,
          align: "center",
        }));
      }
      scene.group(els);
      nodes[row.spec.id] = new PlacedBlock(els, boundsFor(els)).withBindingTarget(frame);
    } else {
      // Leaf row: native status glyph + title + subtle dashed leader + status chip
      const gx = row.x + 2;
      const gy = row.y + (row.height - 16) / 2;
      const st = row.spec.status ? STATUS_STYLE[row.spec.status] : null;
      const glyph = drawStatusGlyph(scene, gx, gy, row.spec.status);
      els.push(...glyph);

      const meas = measureSingleLine(scene, row.spec.title, 14.5);
      const textX = gx + 24;
      const label = scene.text(textX, row.y + (row.height - meas.height) / 2, row.spec.title, {
        size: 14.5,
        color: "#0f172a",
        family: fam,
        width: Math.ceil(meas.width + 6),
        align: "left",
      });
      els.push(label);

      if (showChips && st) {
        const leaderStart = textX + meas.width + 12;
        const leaderEnd = chipLeftX - 10;
        if (leaderEnd - leaderStart > 20) {
          els.push(scene.line([[leaderStart, row.midY], [leaderEnd, row.midY]], {
            color: "#e2e8f0",
            strokeWidth: 1,
            dashed: true,
            roughness: 0,
            roundness: null,
          }));
        }
        const chipH = 24;
        const chipY = row.y + (row.height - chipH) / 2;
        els.push(scene.rect(chipLeftX, chipY, chipColW, chipH, {
          color: st.border,
          backgroundColor: st.bg,
          fillStyle: "solid",
          strokeWidth: 1,
          roughness: 0,
          cornerRadius: 6,
        }));
        const lm = measureSingleLine(scene, st.label, 11.5);
        els.push(scene.text(chipLeftX + 2, chipY + (chipH - lm.height) / 2, st.label, {
          size: 11.5,
          color: st.text,
          family: fam,
          width: chipColW - 4,
          align: "center",
        }));
      }
      scene.group(els);
      nodes[row.spec.id] = new PlacedBlock(els, boundsFor(els)).withBindingTarget(label);
    }
  }

  // Optional footer strip
  const footerElements: ElementLike[] = [];
  if (showFooter) {
    const divY = contentBottom;
    footerElements.push(scene.line([[originX + 1, divY], [originX + cardWidth - 1, divY]], {
      color: "#e2e8f0",
      strokeWidth: 1,
      roughness: 0,
      roundness: null,
    }));
    const footerMidY = divY + footerH / 2;
    let fx = originX + padX;
    for (const statusKey of ["done", "active", "queued", "blocked"] as TreeTaskStatus[]) {
      const count = statusTotals[statusKey];
      if (count === 0) continue;
      footerElements.push(...drawStatusGlyph(scene, fx, footerMidY - 7, statusKey, 14));
      const txt = `${statusKey} (${count})`;
      const tm = measureSingleLine(scene, txt, 12);
      footerElements.push(scene.text(fx + 20, footerMidY - tm.height / 2, txt, {
        size: 12,
        color: "#475569",
        family: fam,
        width: Math.ceil(tm.width + 6),
        align: "left",
      }));
      fx += 20 + tm.width + 18;
    }
    const rightMeta = `${rows.length} nodes · ${maxDepth + 1} levels`;
    const rm = measureSingleLine(scene, rightMeta, 12);
    footerElements.push(scene.text(originX + cardWidth - padX - rm.width - 4, footerMidY - rm.height / 2, rightMeta, {
      size: 12,
      color: "#64748b",
      family: fam,
      width: Math.ceil(rm.width + 4),
      align: "right",
    }));
  }

  const allElements = [
    ...chromeElements,
    ...branchGuides,
    ...Object.values(nodes).flatMap((b) => b.elements),
    ...footerElements,
  ];
  return {
    nodes,
    primaryEdges,
    primary_edges: primaryEdges,
    primaryConnectors: branchGuides,
    primary_connectors: branchGuides,
    secondaryEdges: [],
    secondary_edges: [],
    sidecars: {},
    sidecarConnectors: [],
    sidecar_connectors: [],
    bounds: boundsFor(allElements),
  };
}

function drawStatusGlyph(
  scene: Scene,
  x: number,
  y: number,
  status: TreeTaskStatus | undefined,
  size = 16,
): ElementLike[] {
  const els: ElementLike[] = [];
  if (status === "done") {
    els.push(scene.ellipse(x, y, size, size, {
      color: "#16a34a",
      backgroundColor: "#ecfdf5",
      fillStyle: "solid",
      strokeWidth: 1.4,
      roughness: 0,
    }));
    els.push(scene.line(
      [[x + size * 0.28, y + size * 0.52], [x + size * 0.45, y + size * 0.7], [x + size * 0.74, y + size * 0.34]],
      { color: "#16a34a", strokeWidth: 1.6, roughness: 0, roundness: null },
    ));
  } else if (status === "active") {
    els.push(scene.ellipse(x, y, size, size, {
      color: "#2563eb",
      backgroundColor: "#eff6ff",
      fillStyle: "solid",
      strokeWidth: 1.5,
      roughness: 0,
    }));
    const inner = Math.round(size * 0.44);
    els.push(scene.ellipse(x + (size - inner) / 2, y + (size - inner) / 2, inner, inner, {
      color: "#2563eb",
      backgroundColor: "#2563eb",
      fillStyle: "solid",
      strokeWidth: 1,
      roughness: 0,
    }));
  } else if (status === "blocked") {
    els.push(scene.ellipse(x, y, size, size, {
      color: "#dc2626",
      backgroundColor: "#fef2f2",
      fillStyle: "solid",
      strokeWidth: 1.4,
      roughness: 0,
    }));
    els.push(scene.line(
      [[x + size * 0.3, y + size * 0.3], [x + size * 0.7, y + size * 0.7]],
      { color: "#dc2626", strokeWidth: 1.5, roughness: 0, roundness: null },
    ));
  } else {
    els.push(scene.ellipse(x, y, size, size, {
      color: GRAY,
      backgroundColor: "#ffffff",
      fillStyle: "solid",
      strokeWidth: 1.3,
      roughness: 0,
    }));
  }
  return els;
}
