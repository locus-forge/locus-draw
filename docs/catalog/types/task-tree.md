---
title: "Tree"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "What belongs under each parent, and which leaf is an independent prerequisite? Task hierarchy with one independent prerequisite."
---

# Tree

[Diagram examples](../README.md)

What belongs under each parent, and which leaf is an independent prerequisite? Task hierarchy with one independent prerequisite.

| PlantUML | JavaScript |
| --- | --- |
| ![Tree from PlantUML](../../../skills/locus-draw/assets/types/task-tree/plantuml.png) | ![Tree from JavaScript](../../../skills/locus-draw/assets/types/task-tree/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/task-tree/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/task-tree/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/task-tree/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-task-tree.md) | [Source](../../../skills/locus-draw/assets/types/task-tree/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/task-tree/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/task-tree/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-task-tree.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-task-tree.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/task-tree/plantuml.puml" \
  --out-dir out/task-tree-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read [`plantuml.puml`](../../../skills/locus-draw/assets/types/task-tree/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–2 | Opens the UML diagram and titles the scope under discussion. |
| 4–7 | Removes shadows and chooses a consistent font, size and edge color. |
| 8–9 | Sets sibling spacing via `nodesep` and separation between levels with `ranksep`. |
| 10–15 | Defines one rounded card style for the tree. |
| 17 | Declares Release and accentuates the root. |
| 18–19 | Declares Readiness and Rollout as the two middle-level cards with the same fill. |
| 20–23 | Declares Check migration, Review rollback, Publish bundle and Notify users as the leaves. |
| 25–26 | Connects Release to both branches with arrowless membership lines. |
| 27–28 | Makes migration and rollback review children of Readiness. |
| 29–30 | Makes publishing and notification children of Rollout. |
| 31–32 | Orders siblings within each branch with invisible links. These are layout hints. |
| 33 | Adds the actual cross-branch prerequisite: Review rollback must finish before Publish bundle. |
| 35–38 | Places a legend below the tree and explains each visible line style. |
| 39 | Closes the diagram. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-task-tree.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/task-tree/draw-code.mjs" task-tree-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/task-tree/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports manual scene construction, routing, and validation tools. |
| 3–10 | Seeds a white scene, sets separate membership and prerequisite colors, and defines column and level spacing and lookup tables. |
| 12 | Adds the title outside the hierarchy. |
| 14–20 | Centers a frame at a column and level. Gives leaves a lighter fill than the main stages. |
| 21–26 | Centers the caption, binds to the frame, and saves the measured block by task ID. |
| 28 | Places Release on the root level. |
| 29–30 | Places Readiness and Rollout between the corresponding leaf columns using half steps. |
| 31–34 | Places Check migration, Review rollback, Publish bundle, and Notify users on the leaf level. |
| 36–40 | Declares the exact parent–child membership independently of coordinates. |
| 42–46 | Runs from parent bottom to child top with native bindings and an orthogonal route. |
| 47–51 | Removes edge heads from membership lines and stores their geometry. |
| 53–61 | Separately binds Review rollback to Publish bundle with a dashed arrow, action label, and stronger color. |
| 62–65 | Records the cross-branch edge and measured label for checks. |
| 67–69 | Checks geometry and bindings and writes the editable scene. |
