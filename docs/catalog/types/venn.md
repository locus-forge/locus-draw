---
title: "Venn"
type: guide
status: active
updated: "2026-12-27T21:54:17Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Which items belong to one set, the other set, or both? Two sets with qualitative overlap."
---

# Venn

[Diagram examples](../README.md)

Which items belong to one set, the other set, or both? Two sets with qualitative overlap.

![Venn](../../../skills/locus-draw/assets/types/venn/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/venn/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/venn/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/venn/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-venn.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/venn/draw-code.mjs" venn.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/venn/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–8 | Place short relation or scope labels outside the cards. |
| 10–15 | Overlap two translucent circles so the shared region remains visible. |
| 17–21 | Place Deploy in the intersection, with Build and Rollback exclusive to their teams. Areas are qualitative. |
| 23 | Write the editable scene to the requested path. |
