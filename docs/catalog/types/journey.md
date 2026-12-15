---
title: "User journey"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "At which stage does a customer need reassurance? Actions and qualitative sentiment by stage."
---

# User journey

[Diagram examples](../README.md)

At which stage does a customer need reassurance? Actions and qualitative sentiment by stage.

| PlantUML | JavaScript |
| --- | --- |
| ![User journey from PlantUML](../../../skills/locus-draw/assets/types/journey/plantuml.png) | ![User journey from JavaScript](../../../skills/locus-draw/assets/types/journey/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/journey/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/journey/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/journey/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-journey.md) | [Source](../../../skills/locus-draw/assets/types/journey/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/journey/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/journey/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-journey.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-journey.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/journey/plantuml.puml" \
  --out-dir out/journey-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/journey/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the Salt source. |
| 2–3 | Give the stages and reader perspective a title. |
| 4 | Keep one vertical column for each stage in narrative order. |
| 5–6 | Align actions and corresponding feelings in the same column. |
| 7–8 | Name the evidence behind the moment of uncertainty. |
| 9 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-journey.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/journey/draw-code.mjs" journey.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/journey/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–11 | Pair each customer action with its stated reaction and quotation. |
| 13–24 | Map rows and columns to a regular grid. Center each value and group it with its background so cells remain editable. |
| 26 | Write the editable scene to the requested path. |
