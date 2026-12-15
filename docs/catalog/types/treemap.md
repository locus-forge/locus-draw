---
title: "Treemap"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "What share of the total does each component occupy? Flat shares with short labels."
---

# Treemap

[Diagram examples](../README.md)

What share of the total does each component occupy? Flat shares with short labels.

| PlantUML | JavaScript |
| --- | --- |
| ![Treemap from PlantUML](../../../skills/locus-draw/assets/types/treemap/plantuml.png) | ![Treemap from JavaScript](../../../skills/locus-draw/assets/types/treemap/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/treemap/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/treemap/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/treemap/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-treemap.md) | [Source](../../../skills/locus-draw/assets/types/treemap/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/treemap/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/treemap/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-treemap.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-treemap.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/treemap/plantuml.puml" \
  --out-dir out/treemap-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

The line numbers refer to [plantuml.puml](../../../skills/locus-draw/assets/types/treemap/plantuml.puml).

| Lines | What they do |
| --- | --- |
| 1–4 | Opens a DOT graph and selects the Graphviz `patchwork` layout. The title names the quantity and unit. |
| 5–6 | Sets a common outline and label style for the tiles. |
| 7–10 | Gives each tile a name, a printed quantity and an `area` weight. Graphviz partitions the available square in proportion to those weights. |
| 11–12 | Closes the graph and PlantUML block. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-treemap.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/treemap/draw-code.mjs" treemap.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/treemap/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–8 | Place short relation or scope labels outside the cards. |
| 10–16 | Sum the sizes and reserve the full-height left region for Runtime. |
| 18–26 | Compute each area from its share and stack the smaller parts in the right column. This layout assumes several positive values. |
| 28 | Write the editable scene to the requested path. |
