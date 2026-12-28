---
title: "Pyramid / funnel"
type: guide
status: active
updated: "2026-12-27T21:54:15Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Does tier width stand for rank or a measured drop in volume? Compare the ranked pyramid with a funnel scaled by user counts."
---

# Pyramid / funnel

[Diagram examples](../README.md)

Does tier width stand for rank or a measured drop in volume? Compare the ranked pyramid with a funnel scaled by user counts.

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

## Ranked pyramid build

![Ranked pyramid](../../../skills/locus-draw/assets/types/pyramid/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/pyramid/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/pyramid/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/pyramid/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-pyramid.md)

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/pyramid/draw-code.mjs" pyramid.excalidraw
```

## Quantitative funnel build

![Quantitative funnel](../../../skills/locus-draw/assets/types/pyramid/funnel.png)

[Source](../../../skills/locus-draw/assets/types/pyramid/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/pyramid/funnel.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/pyramid/funnel.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-pyramid.md)

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/pyramid/draw-code.mjs" --funnel funnel.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [draw-code.mjs](../../../skills/locus-draw/assets/types/pyramid/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1 | Imports Draw's editable scene builder. |
| 3–8 | Lists the reliability tiers in order with their assigned widths. |
| 9–14 | Declares an independent activation example with measured user counts. |
| 16–24 | Selects the variant and output filename and sets the common grid, text color, and outline. |
| 26–34 | Constructs a centered trapezoid as a closed filled line with separately supplied top and bottom widths. |
| 36–40 | Writes an editable caption and centers it on the supplied position when requested. |
| 42–47 | Validates positive, non-increasing whole user counts for the funnel. |
| 48–50 | Sets a 200-pixel starting width and labels the funnel and its width encoding. |
| 51–59 | Uses the previous count at the top and current count at the bottom. Adjacent tiers share an edge. Each leader starts at the right end of the edge showing its count. |
| 60–68 | Draws the ranked pyramid with equal heights, gaps, widening tiers, and labels in rank order. |
| 70 | Saves only the selected variant as an editable scene. |
