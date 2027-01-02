import type { ElementLike } from "./bounds.js";
import type { ColorRole } from "./colors.js";
import type { HtmlObjectContent } from "../html/types.js";

export type SceneTarget = "excalidraw" | "html" | "t3-html";

export type ElementTextRole = "title" | "body" | "note" | "code";

export interface ElementSemanticMeta {
  role?: ColorRole;
  /** When true, adaptive HTML adapts the element's authored paint instead of inheriting the binding role color. */
  preserveColor?: boolean;
  semanticId?: string;
  kind?: "node" | "edge" | "area";
  title?: string;
  textRole?: ElementTextRole;
  sequenceText?: "message" | "note" | "key";
  sequenceContact?: true;
  /** Render small solid marks as foreground ink rather than a tinted card surface. */
  solidFill?: true;
  secondaryEdge?: true;
}

export interface AssetProvenanceMeta {
  assetId?: string;
  rawSvg?: string;
  mimeType: string;
  tint?: string;
  tintRole?: ColorRole;
}

export interface PlacedBlockSemanticMeta {
  kind: "node" | "edge" | "area";
  id: string;
  /** Include labels that sit outside a small native connector target. */
  hitArea?: "anchor" | "block";
  title?: string;
  role?: ColorRole;
  parentId?: string;
  breadcrumb?: readonly string[];
  kindLabel?: string;
  statusLabel?: string;
  content?: HtmlObjectContent;
}

export interface ElementFitOverflowMeta {
  id: string;
  warnings: string[];
}

const elementMetaMap = new WeakMap<ElementLike, ElementSemanticMeta>();
const assetProvenanceMap = new WeakMap<ElementLike, AssetProvenanceMeta>();
const blockSemanticMetaMap = new WeakMap<object, PlacedBlockSemanticMeta>();
const blockSemanticOrderMap = new WeakMap<object, { key: string; order: number }>();
const sceneBindingOrdersMap = new WeakMap<object, number[]>();
const elementFitOverflowMap = new WeakMap<ElementLike, ElementFitOverflowMeta>();
let nextBindingOrder = 0;

export function recordSceneBindingOrder(scene: object): void {
  const order = ++nextBindingOrder;
  let orders = sceneBindingOrdersMap.get(scene);
  if (!orders) {
    orders = [];
    sceneBindingOrdersMap.set(scene, orders);
  }
  orders.push(order);
}

export function getSceneBindingOrders(scene: object): readonly number[] | undefined {
  return sceneBindingOrdersMap.get(scene);
}

export function getBlockSemanticOrder(block: object): number | undefined {
  return blockSemanticOrderMap.get(block)?.order;
}

export function setElementMeta(element: ElementLike, meta: ElementSemanticMeta): void {
  elementMetaMap.set(element, { ...meta });
}

export function getElementMeta(element: ElementLike): ElementSemanticMeta | undefined {
  return elementMetaMap.get(element);
}

export function mergeElementMeta(element: ElementLike, patch: Partial<ElementSemanticMeta>): void {
  const existing = elementMetaMap.get(element);
  elementMetaMap.set(element, existing ? { ...existing, ...patch } : { ...patch });
}

export function setAssetProvenance(element: ElementLike, meta: AssetProvenanceMeta): void {
  assetProvenanceMap.set(element, { ...meta });
}

export function getAssetProvenance(element: ElementLike): AssetProvenanceMeta | undefined {
  return assetProvenanceMap.get(element);
}

export function setBlockSemanticMeta(block: object, meta: PlacedBlockSemanticMeta): void {
  blockSemanticMetaMap.set(block, { ...meta });
  const key = `${meta.kind}:${meta.id}`;
  const existing = blockSemanticOrderMap.get(block);
  if (!existing || existing.key !== key) {
    blockSemanticOrderMap.set(block, { key, order: ++nextBindingOrder });
  }
}

export function getBlockSemanticMeta(block: object): PlacedBlockSemanticMeta | undefined {
  return blockSemanticMetaMap.get(block);
}

export function setElementFitOverflow(element: ElementLike, meta: ElementFitOverflowMeta): void {
  elementFitOverflowMap.set(element, { id: meta.id, warnings: [...meta.warnings] });
}

export function getElementFitOverflow(element: ElementLike): ElementFitOverflowMeta | undefined {
  return elementFitOverflowMap.get(element);
}

export interface NodeCardRoleTarget {
  frame: ElementLike;
  texts: ElementLike[];
  icon: ElementLike | null;
  badge?: { frame: ElementLike; text: ElementLike } | null;
}

export function applyCardRoleMeta(card: NodeCardRoleTarget, role: ColorRole): void {
  mergeElementMeta(card.frame, { role });
  if (card.icon) {
    mergeElementMeta(card.icon, { role });
    const provenance = getAssetProvenance(card.icon);
    if (provenance) {
      setAssetProvenance(card.icon, { ...provenance, tintRole: role });
    }
  }
  if (card.badge) {
    mergeElementMeta(card.badge.frame, { role });
    mergeElementMeta(card.badge.text, { role });
  }
  for (const textElement of card.texts) {
    if (textElement === card.badge?.text) {
      continue;
    }
    if (getElementMeta(textElement)?.textRole === "title") {
      mergeElementMeta(textElement, { role });
    } else {
      mergeElementMeta(textElement, { role: "default", textRole: "body" });
    }
  }
}
