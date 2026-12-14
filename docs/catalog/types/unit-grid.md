---
title: "Unit Grid"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "How much of one hundred audited tickets met their response target? One hundred equally sized units."
---

# Unit Grid

[Diagram examples](../README.md)

How much of one hundred audited tickets met their response target? One hundred equally sized units.

| PlantUML | JavaScript |
| --- | --- |
| ![Unit Grid from PlantUML](../../../skills/locus-draw/assets/types/unit-grid/plantuml.png) | ![Unit Grid from JavaScript](../../../skills/locus-draw/assets/types/unit-grid/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/unit-grid/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/unit-grid/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/unit-grid/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-unit-grid.md) | [Source](../../../skills/locus-draw/assets/types/unit-grid/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/unit-grid/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/unit-grid/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-unit-grid.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-unit-grid.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/unit-grid/plantuml.puml" \
  --out-dir out/unit-grid-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/unit-grid/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2–4 | Declare the count. Round half up to whole percent before replacing it for another sample. |
| 5–7 | Explain the denominator and the two colors. |
| 8–12 | Build ten rows of ten equal cells, traversing left to right within each row. |
| 13–19 | Select the color by the linear index; equal cell contents preserve equal dimensions. |
| 20–23 | Emit the table row at the start of the line so PlantUML parses its cells, then advance to the next row. |
| 24 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-unit-grid.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/unit-grid/draw-code.mjs" unit-grid.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/unit-grid/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–8 | Place short relation or scope labels outside the cards. |
| 10–13 | Round the observed share to a whole percent and show its denominator. |
| 15–20 | Fill ten cells per row in reading order. Each square represents one percentage point. |
| 22 | Write the editable scene to the requested path. |
