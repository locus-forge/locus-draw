---
title: "Tree"
type: guide
status: active
updated: "2026-12-27T21:54:16Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "What belongs under each parent, and which leaf is an independent prerequisite? Task hierarchy with one independent prerequisite."
---

# Tree

[Diagram examples](../README.md)

What belongs under each parent, and which leaf is an independent prerequisite? Task hierarchy with one independent prerequisite.

![Tree](../../../skills/locus-draw/assets/types/task-tree/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/task-tree/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/task-tree/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/task-tree/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-task-tree.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/task-tree/draw-code.mjs" task-tree-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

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
