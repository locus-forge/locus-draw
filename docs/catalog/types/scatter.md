---
title: "Scatter plot"
type: guide
status: active
updated: "2026-12-27T21:54:16Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "How does elapsed time vary with batch size? Two numeric axes with a marked coincident observation."
---

# Scatter plot

[Diagram examples](../README.md)

How does elapsed time vary with batch size? Two numeric axes with a marked coincident observation.

![Scatter plot](../../../skills/locus-draw/assets/types/scatter/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/scatter/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/scatter/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/scatter/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-scatter.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/scatter/draw-code.mjs" scatter.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/scatter/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–8 | Place short relation or scope labels outside the cards. |
| 10–18 | Calibrate horizontal position to the batch size and vertical position to elapsed seconds. |
| 20–26 | Mark two coincident runs with a square and omit the observation without a batch size. |
| 28 | Write the editable scene to the requested path. |
