import type { ElementLike } from "./bounds.js";
import type { ColorRole } from "./colors.js";

export type SceneTarget = "excalidraw" | "html" | "t3-html";

export type ElementTextRole = "title" | "body" | "note" | "code";

export interface ElementSemanticMeta {
  role?: ColorRole;
  semanticId?: string;
  kind?: "node" | "edge" | "area";
  title?: string;
  textRole?: ElementTextRole;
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
  title?: string;
  role?: ColorRole;
  parentId?: string;
  breadcrumb?: readonly string[];
  kindLabel?: string;
  statusLabel?: string;
}

export interface ElementFitOverflowMeta {
  id: string;
  warnings: string[];
}

const elementMetaMap = new WeakMap<ElementLike, ElementSemanticMeta>();
const assetProvenanceMap = new WeakMap<ElementLike, AssetProvenanceMeta>();
const blockSemanticMetaMap = new WeakMap<object, PlacedBlockSemanticMeta>();
const elementFitOverflowMap = new WeakMap<ElementLike, ElementFitOverflowMeta>();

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
