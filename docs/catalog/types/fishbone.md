---
title: "Fishbone"
type: guide
status: active
updated: "2026-12-27T21:54:14Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Which groups of causes could explain slow check-in? Two cause groups for one observed effect."
---

# Fishbone

[Diagram examples](../README.md)

Which groups of causes could explain slow check-in? Two cause groups for one observed effect.

![Fishbone](../../../skills/locus-draw/assets/types/fishbone/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/fishbone/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/fishbone/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/fishbone/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-fishbone.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/fishbone/draw-code.mjs" fishbone.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/fishbone/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–18 | Keep the two possible causes in distinct groups and place the effect at the right. |
| 20–22 | Join both ribs to the same point on the spine and direct the spine toward the observed effect. |
| 24 | Write the editable scene to the requested path. |
