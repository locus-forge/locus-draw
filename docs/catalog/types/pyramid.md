---
title: "Pyramid / funnel"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Does tier width stand for rank or a measured drop in volume? PlantUML ranks tiers; JavaScript also computes the quantitative funnel."
---

# Pyramid / funnel

[Diagram examples](../README.md)

Does tier width stand for rank or a measured drop in volume? PlantUML ranks tiers; JavaScript also computes the quantitative funnel.

| PlantUML | JavaScript |
| --- | --- |
| ![Pyramid / funnel from PlantUML](../../../skills/locus-draw/assets/types/pyramid/plantuml.png) | ![Pyramid / funnel from JavaScript](../../../skills/locus-draw/assets/types/pyramid/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/pyramid/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/pyramid/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/pyramid/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-pyramid.md) | [Source](../../../skills/locus-draw/assets/types/pyramid/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/pyramid/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/pyramid/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-pyramid.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-pyramid.md)

### Ranked pyramid build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/pyramid/plantuml.puml" \
  --out-dir out/pyramid-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

The line numbers refer to [plantuml.puml](../../../skills/locus-draw/assets/types/pyramid/plantuml.puml).

| Lines | What they do |
| --- | --- |
| 1–4 | Opens a top-to-bottom DOT graph, places the title and controls the gap between tiers. |
| 5–6 | Sets a common 0.625-inch height and trapezium shape for all tiers. |
| 7–10 | Names the four tiers and increases their widths toward the base. The first tier uses a distinct fill. |
| 11 | Orders the ranks with invisible edges. |
| 12–13 | Closes the graph and PlantUML block. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-pyramid.md)

### Ranked pyramid build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/pyramid/draw-code.mjs" pyramid.excalidraw
```

| Quantitative funnel |
| --- |
| ![Pyramid / funnel from Quantitative funnel](../../../skills/locus-draw/assets/types/pyramid/funnel.png) |
| [Source](../../../skills/locus-draw/assets/types/pyramid/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/pyramid/funnel.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/pyramid/funnel.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-pyramid.md) |

### Quantitative funnel build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/pyramid/draw-code.mjs" --funnel funnel.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [draw-code.mjs](../../../skills/locus-draw/assets/types/pyramid/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1 | Imports Draw's editable scene builder. |
| 3–8 | Lists the PlantUML example's reliability tiers in order with their assigned widths. |
| 9–14 | Declares an independent activation example with measured user counts. |
| 16–24 | Selects the variant and output filename and sets the common grid, text color, and outline. |
| 26–34 | Constructs a centered trapezoid as a closed filled line with separately supplied top and bottom widths. |
| 36–40 | Writes an editable caption and centers it on the supplied position when requested. |
| 42–47 | Validates positive, non-increasing whole user counts for the funnel. |
| 48–50 | Sets a 200-pixel starting width and labels the funnel and its width encoding. |
| 51–59 | Uses the previous count at the top and current count at the bottom. Adjacent tiers share an edge. Each leader starts at the right end of the edge showing its count. |
| 60–68 | Draws the ranked pyramid with equal heights, gaps, widening tiers, and labels in PlantUML order. The rank widths come from the rank list. |
| 70 | Saves only the selected variant as an editable scene. |
