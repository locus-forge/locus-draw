---
title: "Bar chart"
type: guide
status: active
updated: "2026-12-27T21:54:13Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "How do resolved tickets compare across queues on a common count scale? Nonnegative counts on a zero baseline."
---

# Bar chart

[Diagram examples](../README.md)

How do resolved tickets compare across queues on a common count scale? Nonnegative counts on a zero baseline.

![Bar chart](../../../skills/locus-draw/assets/types/bar/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/bar/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/bar/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/bar/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-bar.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/bar/draw-code.mjs" bar.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/bar/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–8 | Place short relation or scope labels outside the cards. |
| 10–15 | Start the count scale at zero and draw ten-ticket intervals up to fifty. |
| 17–25 | Scale bar heights from the same baseline and keep each value with its bar. |
| 27 | Write the editable scene to the requested path. |
