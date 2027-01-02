import type { PlacedBlock } from "../bounds.js";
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
