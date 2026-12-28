---
title: "Layer stack"
type: guide
status: active
updated: "2026-12-27T21:54:15Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Which layer owns each component and which calls cross those layers? Three abstraction levels."
---

# Layer stack

[Diagram examples](../README.md)

Which layer owns each component and which calls cross those layers? Three abstraction levels.

![Layer stack](../../../skills/locus-draw/assets/types/layers/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/layers/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/layers/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/layers/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-layers.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/layers/draw-code.mjs" layers.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/layers/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26–28 | Stack the three layers in request order and show the component responsible at each level. |
| 30–33 | Attach calls down the central axis and place their actions beside it. |
| 35 | Write the editable scene to the requested path. |
