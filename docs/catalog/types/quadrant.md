---
title: "Quadrant"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which changes combine low effort with high impact? Two numerical thresholds and a boundary case."
---

# Quadrant

[Diagram examples](../README.md)

Which changes combine low effort with high impact? Two numerical thresholds and a boundary case.

| PlantUML | JavaScript |
| --- | --- |
| ![Quadrant from PlantUML](../../../skills/locus-draw/assets/types/quadrant/plantuml.png) | ![Quadrant from JavaScript](../../../skills/locus-draw/assets/types/quadrant/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/quadrant/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/quadrant/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/quadrant/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-quadrant.md) | [Source](../../../skills/locus-draw/assets/types/quadrant/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/quadrant/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/quadrant/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-quadrant.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-quadrant.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/quadrant/plantuml.puml" \
  --out-dir out/quadrant-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/quadrant/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the chart source. |
| 2–4 | Use independent scores on a common zero-to-ten scale. Put the vertical measure in the title to keep text horizontal. |
| 5–6 | Draw the decision thresholds at five on both axes. |
| 7–9 | Place three projects at their scored coordinates and name them in the legend. |
| 10–15 | Label all four regions, and explain the point exactly on the threshold. |
| 16 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-quadrant.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/quadrant/draw-code.mjs" quadrant.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/quadrant/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–8 | Place short relation or scope labels outside the cards. |
| 10–18 | Use the same zero-to-ten domain on both axes. |
| 20–32 | Cross the thresholds at five. Keep the Docs point on the boundary, with Cache and Reindex in the upper quadrants. |
| 34 | Write the editable scene to the requested path. |
