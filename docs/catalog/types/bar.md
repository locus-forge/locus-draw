---
title: "Bar chart"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "How do resolved tickets compare across queues on a common count scale? Nonnegative counts on a zero baseline."
---

# Bar chart

[Diagram examples](../README.md)

How do resolved tickets compare across queues on a common count scale? Nonnegative counts on a zero baseline.

| PlantUML | JavaScript |
| --- | --- |
| ![Bar chart from PlantUML](../../../skills/locus-draw/assets/types/bar/plantuml.png) | ![Bar chart from JavaScript](../../../skills/locus-draw/assets/types/bar/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/bar/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/bar/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/bar/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-bar.md) | [Source](../../../skills/locus-draw/assets/types/bar/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/bar/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/bar/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-bar.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-bar.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/bar/plantuml.puml" \
  --out-dir out/bar-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/bar/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the chart source. |
| 2–4 | Label the category axis and set a count scale starting at zero. |
| 5 | Encode the three counts as bars and label their exact values. |
| 6 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-bar.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/bar/draw-code.mjs" bar.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/bar/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–8 | Place short relation or scope labels outside the cards. |
| 10–15 | Start the count scale at zero and draw ten-ticket intervals up to fifty. |
| 17–25 | Scale bar heights from the same baseline and keep each value with its bar. |
| 27 | Write the editable scene to the requested path. |
