---
title: "C4 Component"
type: guide
status: active
updated: "2026-12-27T21:54:13Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Which components handle the request inside the container, and which calls cross its boundary?"
---

# C4 Component

[Diagram examples](../README.md)

Which components handle the request inside the container, and which calls cross its boundary?

![C4 Component](../../../skills/locus-draw/assets/types/c4-component/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/c4-component/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/c4-component/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/c4-component/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-c4-component.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/c4-component/draw-code.mjs" c4-component-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/c4-component/draw-code.mjs) alongside the table. The script composes native shapes and text manually.

| Lines | What they do |
| --- | --- |
| 1–7 | Seed the scene, choose the C4 connector ink and center each editable text line in its allocated width. |
| 9–19 | Name the enclosing system and nest the worker container inside it. Use dashed boundaries and a centered scope label for each. |
| 21–38 | Use the light C4 component palette for the worker internals. Give the external system a slate frame and white text. Bind arrows to each movable group’s frame. |
| 40–44 | Place three components inside the worker. The gateway lies beyond both boundaries. |
| 46–57 | Bind the arrow to the two frames and use a solid triangular tip. Leave space for the boundary crossings before centering the final action and protocol. |
| 59–63 | Preserve the full action labels and attach HTTPS only to the external call. |
| 65–67 | Check the card and connector geometry, validate the native arrow bindings and save the editable scene. |
