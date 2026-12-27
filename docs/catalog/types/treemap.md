---
title: "Treemap"
type: guide
status: active
updated: "2026-12-27T21:54:17Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "What share of the total does each component occupy? Flat shares with short labels."
---

# Treemap

[Diagram examples](../README.md)

What share of the total does each component occupy? Flat shares with short labels.

![Treemap](../../../skills/locus-draw/assets/types/treemap/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/treemap/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/treemap/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/treemap/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-treemap.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/treemap/draw-code.mjs" treemap.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/treemap/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–8 | Place short relation or scope labels outside the cards. |
| 10–16 | Sum the sizes and reserve the full-height left region for Runtime. |
| 18–26 | Compute each area from its share and stack the smaller parts in the right column. This layout assumes several positive values. |
| 28 | Write the editable scene to the requested path. |
