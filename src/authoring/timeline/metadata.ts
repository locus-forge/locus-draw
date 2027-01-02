import { semanticBlocksFor, type PlacedBlock } from "../bounds.js";
import { getBlockSemanticMeta } from "../htmlMeta.js";
import type { Scene } from "../scene.js";
import type { DotNodeOptions } from "./types.js";

export function bindTimelineNode(block: PlacedBlock, opts: DotNodeOptions): void {
  if (!opts.id) return;
  block.withSemanticId({
    kind: "node",
    id: opts.id,
    hitArea: "block",
    title: opts.title ?? opts.label ?? opts.id,
    kindLabel: opts.kind,
    statusLabel: opts.status ?? "done",
    breadcrumb: opts.branch ? [opts.branch] : undefined,
    content: {
      code: opts.code,
      summary: opts.summary,
      details: opts.details,
      detailsFormat: opts.details ? "commonmark-v1" : undefined,
      tags: opts.tags,
      links: opts.links,
    },
  });
}

export interface SceneSemanticIds {
  nodes: Set<string>;
  edges: Set<string>;
}

/** Collect active scene-binding and block semantic IDs in one pass without caching on `Scene`. */
export function collectSceneSemanticIds(scene: Scene, includeNodes = false): SceneSemanticIds {
  const nodes = new Set<string>();
  const edges = new Set<string>();
  for (const binding of scene.getBindings()) {
    const { kind, id } = binding.target;
    if (kind === "edge") edges.add(id);
    else if (includeNodes && kind === "node") nodes.add(id);
  }
  for (const element of scene.elements) {
    for (const block of semanticBlocksFor(element)) {
      const meta = getBlockSemanticMeta(block);
      if (meta?.kind === "edge") edges.add(meta.id);
      else if (includeNodes && meta?.kind === "node") nodes.add(meta.id);
    }
  }
  return { nodes, edges };
}

export function occupiedEdgeIds(scene: Scene): Set<string> {
  return collectSceneSemanticIds(scene, false).edges;
}
