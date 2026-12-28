---
title: "User journey"
type: guide
status: active
updated: "2026-12-27T21:54:14Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "At which stage does a customer need reassurance? Actions and qualitative sentiment by stage."
---

# User journey

[Diagram examples](../README.md)

At which stage does a customer need reassurance? Actions and qualitative sentiment by stage.

![User journey](../../../skills/locus-draw/assets/types/journey/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/journey/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/journey/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/journey/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-journey.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/journey/draw-code.mjs" journey.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/journey/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–11 | Pair each customer action with its stated reaction and quotation. |
| 13–24 | Map rows and columns to a regular grid. Center each value and group it with its background so cells remain editable. |
| 26 | Write the editable scene to the requested path. |
