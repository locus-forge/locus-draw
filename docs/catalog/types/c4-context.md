---
title: "C4 Context"
type: guide
status: active
updated: "2026-12-27T21:54:13Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Who uses the permit portal? Follow the visitor’s submission and both outgoing requests."
---

# C4 Context

[Diagram examples](../README.md)

Who uses the permit portal? Follow the visitor’s submission and both outgoing requests.

![C4 Context](../../../skills/locus-draw/assets/types/c4-context/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/c4-context/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/c4-context/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/c4-context/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-c4-context.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/c4-context/draw-code.mjs" c4-context-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/c4-context/draw-code.mjs) alongside the table. The script composes native shapes and text manually.

| Lines | What they do |
| --- | --- |
| 1–7 | Seed the scene, choose the C4 connector ink and center each editable text line in its allocated width. |
| 9 | Center the title above the system and its collaborators. |
| 11–26 | Keep the C4 person glyph editable. Draw a white head and a closed shoulder silhouette against the dark person card. |
| 28–44 | Put the role above the name. Reserve vertical space for the person or the system responsibility. Keep each card movable with its label. |
| 46–50 | Align the visitor and portal, then put the two external systems above and below the main axis. The role colors distinguish the portal from its collaborators. |
| 52–63 | Bind the arrow to the two frames and use a solid triangular tip. Place each action above the midpoint of its sloping branch. |
| 65–69 | Keep the submission straight and separate the two requests at the portal’s right edge. |
| 71–73 | Check the card and connector geometry, validate the native arrow bindings and save the editable scene. |
