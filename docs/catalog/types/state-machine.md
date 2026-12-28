---
title: "State machine"
type: guide
status: active
updated: "2026-12-27T21:54:16Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Which event and guard allow a transition? One guarded state machine."
---

# State machine

[Diagram examples](../README.md)

Which event and guard allow a transition? One guarded state machine.

![State machine](../../../skills/locus-draw/assets/types/state-machine/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/state-machine/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/state-machine/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/state-machine/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-state-machine.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/state-machine/draw-code.mjs" state-machine-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/state-machine/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports the scene, routing and binding check APIs. |
| 3–6 | Sets the scene, text color and shared state centerline, then writes the title. |
| 8–15 | Uses a filled circle for entry and a ring with a center dot for completion. Binds to the outer circle. |
| 17–23 | Groups a frame and its label by state. The frame is the binding target and carries the state ID. |
| 25–30 | Places the initial marker, three states and final marker on one row with room for labels. |
| 32–34 | Joins the entry and forward chain with four straight bound arrows. |
| 35–38 | Routes Request changes from In review back to Draft below both states, using bottom ports. |
| 40–42 | Places the two forward labels above their lines and the return label below the return. |
| 43–44 | Checks native bindings and saves the scene. |
