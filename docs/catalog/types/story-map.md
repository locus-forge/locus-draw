---
title: "Story map"
type: guide
status: active
updated: "2026-12-27T21:54:16Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Which stories complete the first release of a booking journey? Activities with a first-release cut."
---

# Story map

[Diagram examples](../README.md)

Which stories complete the first release of a booking journey? Activities with a first-release cut.

![Story map](../../../skills/locus-draw/assets/types/story-map/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/story-map/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/story-map/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/story-map/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-story-map.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/story-map/draw-code.mjs" story-map.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/story-map/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–11 | Keep the first release above the highlighted cut and align deferred stories with their activities. |
| 13–24 | Map rows and columns to a regular grid. Center each value and group it with its background so cells remain editable. |
| 26 | Write the editable scene to the requested path. |
