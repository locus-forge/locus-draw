---
title: "Kanban"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which work is blocked or at the work-in-progress limit? Dated snapshot with WIP limits and a blocker."
---

# Kanban

[Diagram examples](../README.md)

Which work is blocked or at the work-in-progress limit? Dated snapshot with WIP limits and a blocker.

| PlantUML | JavaScript |
| --- | --- |
| ![Kanban from PlantUML](../../../skills/locus-draw/assets/types/kanban/plantuml.png) | ![Kanban from JavaScript](../../../skills/locus-draw/assets/types/kanban/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/kanban/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/kanban/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/kanban/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-kanban.md) | [Source](../../../skills/locus-draw/assets/types/kanban/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/kanban/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/kanban/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-kanban.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-kanban.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/kanban/plantuml.puml" \
  --out-dir out/kanban-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read the [complete source](../../../skills/locus-draw/assets/types/kanban/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the Salt source. |
| 2–3 | Use a bordered table to hold the state of the board at noon. |
| 4 | Name the states and show occupancy against each work limit. |
| 5–6 | List the tickets under their current state and identify the blocker in words. |
| 7 | Close the board. The empty position is only a layout cell. |
| 8 | Close the source. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-kanban.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/kanban/draw-code.mjs" kanban.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/kanban/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–10 | Record current work and capacity in the column headings. Leave the vacant review slot blank. |
| 12–23 | Map rows and columns to a regular grid. Center each value and group it with its background so cells remain editable. |
| 25 | Write the editable scene to the requested path. |
