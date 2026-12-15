---
title: "Wardley map"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Where is each dependency on the value chain, and which capability is evolving? Four evolution stages and one planned move."
---

# Wardley map

[Diagram examples](../README.md)

Where is each dependency on the value chain, and which capability is evolving? Four evolution stages and one planned move.

| PlantUML | JavaScript |
| --- | --- |
| ![Wardley map from PlantUML](../../../skills/locus-draw/assets/types/wardley/plantuml.png) | ![Wardley map from JavaScript](../../../skills/locus-draw/assets/types/wardley/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/wardley/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/wardley/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/wardley/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-wardley.md) | [Source](../../../skills/locus-draw/assets/types/wardley/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/wardley/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/wardley/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-wardley.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-wardley.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/wardley/plantuml.puml" \
  --out-dir out/wardley-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

The line numbers refer to [plantuml.puml](../../../skills/locus-draw/assets/types/wardley/plantuml.puml).

| Lines | What they do |
| --- | --- |
| 1–5 | Opens a fixed-position DOT graph. The background draws the visibility axis, the evolution axis and three stage separators. |
| 6–14 | Places the title, the two visibility labels, the four band names and the movement key. |
| 16–17 | Sets the size and appearance of the editable component dots. |
| 18–24 | Defines a helper that takes a component position in points and places its label 23 points above the dot. |
| 25–28 | Places the four components in the chosen bands and in decreasing order of visibility. Ranking uses an accent. |
| 29–32 | Adds the movement target and the three plain dependency lines. The dashed arrow marks the plan to move Ranking into Product. |
| 33–34 | Closes the graph and PlantUML block. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-wardley.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/wardley/draw-code.mjs" wardley.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/wardley/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–8 | Place short relation or scope labels outside the cards. |
| 10–18 | Divide the evolution axis into four stages. Place the most visible user need at the top. |
| 20–28 | Connect the four dependencies and distinguish the planned move of Ranking with a dashed arrow. Positions are qualitative. |
| 30 | Write the editable scene to the requested path. |
