---
title: "Scatter plot"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "How does elapsed time vary with batch size? Two numeric axes with a marked coincident observation."
---

# Scatter plot

[Diagram examples](../README.md)

How does elapsed time vary with batch size? Two numeric axes with a marked coincident observation.

| PlantUML | JavaScript |
| --- | --- |
| ![Scatter plot from PlantUML](../../../skills/locus-draw/assets/types/scatter/plantuml.png) | ![Scatter plot from JavaScript](../../../skills/locus-draw/assets/types/scatter/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/scatter/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/scatter/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/scatter/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-scatter.md) | [Source](../../../skills/locus-draw/assets/types/scatter/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/scatter/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/scatter/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-scatter.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-scatter.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/scatter/plantuml.puml" \
  --out-dir out/scatter-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/scatter/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the chart source. |
| 2–4 | Supply explicit numeric ranges for both measurements. |
| 5 | Position each measured pair independently. |
| 6–7 | Mark a repeated coordinate separately and count omitted measurements in the caption. |
| 8 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-scatter.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/scatter/draw-code.mjs" scatter.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/scatter/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–8 | Place short relation or scope labels outside the cards. |
| 10–18 | Calibrate horizontal position to the batch size and vertical position to elapsed seconds. |
| 20–26 | Mark two coincident runs with a square and omit the observation without a batch size. |
| 28 | Write the editable scene to the requested path. |
