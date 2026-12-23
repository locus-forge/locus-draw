import * as assets from "../assets/registry.js";
import { Scene } from "./scene.js";
import { ColorRole, isColorRole, resolveColor } from "./colors.js";
import { Bounds, ElementLike, PlacedBlock, boundsFor } from "./bounds.js";
import { getAssetProvenance, mergeElementMeta, setAssetProvenance, setElementFitOverflow } from "./htmlMeta.js";
import { CardIconLayout, ContentCardRow, fitCard } from "../card/fit.js";

/**
 * `nodeCard` — a real, grouped node primitive: `rect + title + icon + bullets`
 * with shared `groupIds` and named anchors. Replaces hand composition so each
 * generated text lies inside the frame (with padding) by construction. It emits
 * ordinary Excalidraw `rectangle` / `text` / `image` elements (never a
 * flattened SVG) so the card stays editable and moves as one group.
 */

export type NodeSide = "top" | "right" | "bottom" | "left";

export interface NodePortSpec {
  side: NodeSide;
  /** 0..1 position along the side; defaults to 0.5 (centered). */
  slot?: number;
}

export interface NodeCardSpec {
  id: string;
  title: string;
  /** Measured tag rendered inside the card, for example a technology label. */
  badge?: string;
  iconId?: string;
  icon_id?: string;
  /** Optional registry override for renderer-owned fixed icons. */
  iconRegistry?: assets.AssetRegistry | null;
  bullets?: string[];
  /** Measured content rows for callers whose grammar is not a bullet list. */
  rows?: ContentCardRow[];
  x?: number;
  y?: number;
  /** Preferred width (contract: 280–360, hard max ~420). Default 320. */
  width?: number;
  /** Minimum card height in px; content taller than minHeight still expands the card. */
  minHeight?: number;
  min_height?: number;
  color?: ColorRole | string;
  /** Optional card frame fill color (sets solid fillStyle). */
  backgroundColor?: string;
  /** Optional body/row text color when a row does not declare its own color or role. */
  bodyColor?: string;
  /** Optional horizontal text alignment applied to card title and rows. */
  align?: "left" | "center" | "right";
  /** Throw when any text overflows even after shrink to minSize. */
  strict?: boolean;
  padding?: number;
  titleSize?: number;
  titleMinSize?: number;
  titleMaxLines?: number;
  bulletSize?: number;
  bulletMaxLines?: number;
  bulletGap?: number;
  iconSize?: number;
  iconGap?: number;
  icon_gap?: number;
  /** Icon placement mode: beside the title ("header", default) or in a dedicated left column ("left-column"). */
  iconLayout?: CardIconLayout;
  icon_layout?: CardIconLayout;
  /** Named anchor ports in addition to the implicit side/center anchors. */
  ports?: Record<string, NodePortSpec>;
}

export interface PlacedNodeCard {
  id: string;
  block: PlacedBlock;
  bounds: Bounds;
  frame: ElementLike;
  texts: ElementLike[];
  icon: ElementLike | null;
  badge?: { frame: ElementLike; text: ElementLike } | null;
  groupId: string;
  anchors: Record<string, [number, number]>;
  overflowed: boolean;
  warnings: string[];
}

export function nodeCard(scene: Scene, spec: NodeCardSpec): PlacedNodeCard {
  const x = spec.x ?? 0;
  const y = spec.y ?? 0;
  const width = spec.width ?? 320;
  const minHeight = spec.minHeight ?? spec.min_height;
  const padding = spec.padding ?? 16;
  const color = resolveColor(spec.color, undefined);
  const requestedColor = spec.color ?? "default";
  const role = isColorRole(requestedColor) ? requestedColor : undefined;
  const iconId = spec.iconId ?? spec.icon_id;
  const iconLayout = spec.iconLayout ?? spec.icon_layout ?? "header";
  const iconSize = spec.iconSize ?? 36;
  const headerGap = spec.iconGap ?? spec.icon_gap ?? 12;
  const bulletGap = spec.bulletGap ?? 8;
  const cardFit = fitCard({
    metrics: scene.textMetrics === "approximate" ? undefined : scene.textMetrics,
    id: spec.id,
    title: spec.title,
    badge: spec.badge,
    rows: spec.rows ?? (spec.bullets ?? []).map((bullet, index) => ({
      id: `${spec.id}.bullet[${index}]`,
      text: `- ${bullet}`,
      size: spec.bulletSize ?? 13,
      minSize: Math.min(spec.bulletSize ?? 13, 11),
      maxLines: spec.bulletMaxLines ?? 2,
    })),
    width,
    minHeight,
    padding,
    titleSize: spec.titleSize ?? 17,
    titleMinSize: spec.titleMinSize ?? 13,
    titleMaxLines: spec.titleMaxLines ?? 2,
    rowSize: spec.bulletSize ?? 13,
    rowMinSize: Math.min(spec.bulletSize ?? 13, 11),
    rowMaxLines: spec.bulletMaxLines ?? 2,
    rowGap: bulletGap,
    strict: spec.strict,
    iconId,
    iconSize,
    iconGap: headerGap,
    iconLayout,
  });

  const elements: ElementLike[] = [];
  const texts: ElementLike[] = [];
  const frame = scene.rect(x, y, cardFit.width, cardFit.height, { color, strokeWidth: 1 });
  if (cardFit.overflowed) {
    setElementFitOverflow(frame, { id: spec.id, warnings: cardFit.warnings });
  }
  if (spec.backgroundColor !== undefined) {
    frame.backgroundColor = spec.backgroundColor;
    frame.fillStyle = "solid";
  } else if (scene.style === "handwritten") {
    frame.backgroundColor = handwrittenTint(role, color);
    frame.fillStyle = "solid";
  }
  if (scene.style === "handwritten") {
    frame.strokeWidth = 2;
  }
  elements.push(frame);

  let icon: ElementLike | null = null;
  if (iconId && cardFit.icon) {
    icon = scene.placeAsset(iconId, x + cardFit.icon.x, y + cardFit.icon.y, cardFit.icon.size, {
      registry: spec.iconRegistry,
      tintRole: scene.target === "excalidraw" ? undefined : role,
    });
    // Legacy card icons retain their original file bytes but carry a role for HTML.
    const provenance = getAssetProvenance(icon);
    if (provenance && role) setAssetProvenance(icon, { ...provenance, tintRole: role });
    elements.push(icon);
  }
  if (cardFit.title) {
    const titleElement = scene.text(x + cardFit.title.x, y + cardFit.title.y, cardFit.title.fitted.text, {
      size: cardFit.title.fitted.size,
      color: color ?? undefined,
      width: cardFit.title.availableWidth,
      lineHeight: cardFit.title.fitted.lineHeight,
      textRole: "title",
      ...(spec.align ? { align: spec.align } : {}),
    });
    elements.push(titleElement);
    texts.push(titleElement);
  }
  const defaultBodyColor = spec.bodyColor ?? (scene.style === "handwritten" ? "#1e293b" : undefined);
  const rowElements: ElementLike[] = [];
  for (const row of cardFit.rows) {
    const hasExplicitRowColor = row.source.color !== undefined || row.source.role !== undefined;
    const rowColor = hasExplicitRowColor
      ? resolveColor(row.source.color ?? row.source.role, color)
      : (defaultBodyColor ?? color);
    const bulletElement = scene.text(x + row.x, y + row.y, row.fitted.text, {
      size: row.fitted.size,
      color: rowColor ?? undefined,
      width: row.availableWidth,
      family: row.source.family,
      lineHeight: row.fitted.lineHeight,
      ...(spec.align ? { align: spec.align } : {}),
    });
    elements.push(bulletElement);
    texts.push(bulletElement);
    rowElements.push(bulletElement);
  }
  let badge: { frame: ElementLike; text: ElementLike } | null = null;
  if (cardFit.badge) {
    const badgeFrame = scene.rect(
      x + cardFit.badge.x,
      y + cardFit.badge.y,
      cardFit.badge.width,
      cardFit.badge.height,
      { color, strokeWidth: 1 },
    );
    const badgeText = scene.text(
      x + cardFit.badge.textX,
      y + cardFit.badge.textY,
      cardFit.badge.fitted.text,
      {
        size: cardFit.badge.fitted.size,
        color: color ?? undefined,
        width: cardFit.badge.availableWidth,
        lineHeight: cardFit.badge.fitted.lineHeight,
      },
    );
    badge = { frame: badgeFrame, text: badgeText };
    elements.push(badgeFrame, badgeText);
    texts.push(badgeText);
  }

  const groupBlock = scene.group(elements);
  const initialBounds = boundsFor(elements);
  groupBlock.bounds = initialBounds;
  const groupIds = Array.isArray(frame.groupIds) ? (frame.groupIds as string[]) : [];
  const groupId = groupIds[groupIds.length - 1] ?? "";

  const rowElementSet = new Set(rowElements);
  if (role) {
    for (const element of elements) {
      if (!rowElementSet.has(element)) mergeElementMeta(element, { role });
    }
  }
  for (const [index, row] of cardFit.rows.entries()) {
    const rowRole = row.source.color && isColorRole(row.source.color) ? row.source.color : row.source.role;
    const hasExplicitHex = Boolean(row.source.color && !isColorRole(row.source.color));
    if (rowRole) {
      mergeElementMeta(rowElements[index], { role: rowRole });
    } else if (hasExplicitHex) {
      mergeElementMeta(rowElements[index], { preserveColor: true });
    } else if (defaultBodyColor !== undefined) {
      mergeElementMeta(rowElements[index], { role: "default", textRole: "body" });
    } else if (role) {
      mergeElementMeta(rowElements[index], { role });
    }
  }
  mergeElementMeta(frame, { title: spec.title });
  scene.registerBinding({
    target: { kind: "node", id: spec.id },
    title: spec.title,
    elementIds: elements.map((element) => String(element.id)),
    anchorId: String(frame.id),
    role,
  });

  const block = groupBlock.withBindingTarget(frame);
  const portsSnapshot: Record<string, NodePortSpec> | undefined = spec.ports
    ? Object.fromEntries(Object.entries(spec.ports).map(([name, port]) => [name, { ...port }]))
    : undefined;
  let computedAnchorBounds: Bounds | undefined = block.bounds;
  let cachedAnchors = buildAnchors(block.bounds, portsSnapshot);
  let manualAnchors: Record<string, [number, number]> | undefined;
  let manualAnchorBounds: Bounds | undefined;

  return {
    id: spec.id,
    block,
    get bounds(): Bounds {
      return block.bounds;
    },
    set bounds(next: Bounds) {
      block.bounds = next;
      manualAnchors = undefined;
      manualAnchorBounds = undefined;
    },
    frame,
    texts,
    icon,
    badge,
    groupId,
    get anchors(): Record<string, [number, number]> {
      if (manualAnchors !== undefined && manualAnchorBounds === block.bounds) {
        return manualAnchors;
      }
      manualAnchors = undefined;
      manualAnchorBounds = undefined;
      if (computedAnchorBounds !== block.bounds) {
        computedAnchorBounds = block.bounds;
        cachedAnchors = buildAnchors(block.bounds, portsSnapshot);
      }
      return cachedAnchors;
    },
    set anchors(next: Record<string, [number, number]>) {
      manualAnchors = next;
      manualAnchorBounds = block.bounds;
    },
    overflowed: cardFit.overflowed,
    warnings: cardFit.warnings,
  };
}

export const node_card = nodeCard;

const ROLE_TINTS: Readonly<Record<ColorRole, string>> = {
  default: "#eff6ff",
  added: "#f0fdf4",
  changed: "#f5f3ff",
  removed: "#fef2f2",
  risk: "#fffbeb",
  note: "#f8fafc",
  external: "#f8fafc",
};

const HEX_TINTS: Readonly<Record<string, string>> = {
  "#087f3f": "#f0fdf4",
  "#15803d": "#f0fdf4",
  "#047857": "#f0fdf4",
  "#7c3aed": "#f5f3ff",
  "#7e22ce": "#f5f3ff",
  "#6d28d9": "#f5f3ff",
  "#a21caf": "#f5f3ff",
  "#d97706": "#fffbeb",
  "#b45309": "#fffbeb",
  "#92400e": "#fffbeb",
  "#d92027": "#fef2f2",
  "#b91c1c": "#fef2f2",
  "#be123c": "#fef2f2",
  "#475569": "#f8fafc",
  "#64748b": "#f8fafc",
  "#6b7280": "#f8fafc",
  "#4b5563": "#f8fafc",
  "#374151": "#f8fafc",
  "#334155": "#f8fafc",
  "#1f2937": "#f8fafc",
  "#111827": "#f8fafc",
  "#000000": "#f8fafc",
};

function handwrittenTint(role: ColorRole | undefined, strokeColor: string): string {
  if (role !== undefined) {
    return ROLE_TINTS[role];
  }
  const normalized = strokeColor.trim().toLowerCase();
  const known = HEX_TINTS[normalized];
  if (known !== undefined) {
    return known;
  }
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/u.exec(normalized);
  if (!match) {
    return ROLE_TINTS.default;
  }
  const r = parseInt(match[1], 16) / 255;
  const g = parseInt(match[2], 16) / 255;
  const b = parseInt(match[3], 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta < 0.12) {
    return ROLE_TINTS.note;
  }
  let hue = 0;
  if (max === r) {
    hue = ((g - b) / delta) % 6;
  } else if (max === g) {
    hue = (b - r) / delta + 2;
  } else {
    hue = (r - g) / delta + 4;
  }
  hue = ((hue * 60) + 360) % 360;
  if (hue < 18 || hue >= 335) {
    return ROLE_TINTS.removed;
  }
  if (hue < 65) {
    return ROLE_TINTS.risk;
  }
  if (hue < 165) {
    return ROLE_TINTS.added;
  }
  if (hue >= 255 && hue < 335) {
    return ROLE_TINTS.changed;
  }
  return ROLE_TINTS.default;
}

function buildAnchors(bounds: Bounds, ports?: Record<string, NodePortSpec>): Record<string, [number, number]> {
  const anchors: Record<string, [number, number]> = {
    top: [bounds.centerX, bounds.top],
    right: [bounds.right, bounds.centerY],
    bottom: [bounds.centerX, bounds.bottom],
    left: [bounds.left, bounds.centerY],
    center: [bounds.centerX, bounds.centerY],
  };
  if (ports) {
    for (const [name, port] of Object.entries(ports)) {
      anchors[name] = anchorPoint(bounds, port);
    }
  }
  return anchors;
}

function anchorPoint(bounds: Bounds, port: NodePortSpec): [number, number] {
  const slot = Math.min(1, Math.max(0, port.slot ?? 0.5));
  switch (port.side) {
    case "left":
      return [bounds.left, bounds.top + bounds.height * slot];
    case "right":
      return [bounds.right, bounds.top + bounds.height * slot];
    case "top":
      return [bounds.left + bounds.width * slot, bounds.top];
    case "bottom":
      return [bounds.left + bounds.width * slot, bounds.bottom];
  }
}
