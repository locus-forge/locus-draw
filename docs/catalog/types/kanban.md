---
title: "Kanban"
type: guide
status: active
updated: "2026-12-27T21:54:14Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Which work is blocked or at the work-in-progress limit? Dated snapshot with WIP limits and a blocker."
---

# Kanban

[Diagram examples](../README.md)

Which work is blocked or at the work-in-progress limit? Dated snapshot with WIP limits and a blocker.

![Kanban](../../../skills/locus-draw/assets/types/kanban/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/kanban/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/kanban/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/kanban/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-kanban.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/kanban/draw-code.mjs" kanban.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/kanban/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–10 | Record current work and capacity in the column headings. Leave the vacant review slot blank. |
| 12–23 | Map rows and columns to a regular grid. Center each value and group it with its background so cells remain editable. |
| 25 | Write the editable scene to the requested path. |
