---
title: "C4 Context"
type: guide
status: active
updated: "2026-12-30T21:41:05Z"
source_commit: "ed0f93f4d078"
update_event: "user_request"
context: "changes=XL files=47"
description: "Who uses the permit portal? Follow the visitor’s submission and both outgoing requests."
---

# C4 Context

[Diagram examples](../README.md)

Who uses the permit portal? Follow the visitor’s submission and both outgoing requests.

![C4 Context](../../../skills/locus-draw/assets/types/c4-context/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/c4-context/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/c4-context/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/c4-context/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-c4-context.md)

Start at the person symbol. Permit Portal asks Identity Registry to check
the visitor and Mail Relay to deliver the permit. The arrows describe the
requests. This context view gives no timing or transport guarantees.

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
| 28–42 | Group each role, name and responsibility with its frame. Keep the person symbol above the visitor's name. |
| 44–52 | Place the portal between the visitor and two external systems. Each collaborator has its own job. |
| 54–65 | Bind each arrow to two entity frames. Keep the action above the line and the filled tip at the recipient. |
| 67–71 | Separate the two requests at the portal's right edge. |
| 73 | Explain the role colors, symbol and direction on the canvas. |
| 74–76 | Check geometry and both ends of every arrow, then save the scene. |
