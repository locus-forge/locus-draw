---
title: "Service blueprint"
type: guide
status: active
updated: "2026-12-27T21:54:16Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "What does a customer see during booking and which hidden work supplies the result? One visible-to-hidden boundary and handoff."
---

# Service blueprint

[Diagram examples](../README.md)

What does a customer see during booking and which hidden work supplies the result? One visible-to-hidden boundary and handoff.

![Service blueprint](../../../skills/locus-draw/assets/types/service-blueprint/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/service-blueprint/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/service-blueprint/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/service-blueprint/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-service-blueprint.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/service-blueprint/draw-code.mjs" service-blueprint.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/service-blueprint/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–13 | Order the layers around the line of visibility and keep requests separate from confirmations. |
| 15–26 | Map rows and columns to a regular grid. Center each value and group it with its background so cells remain editable. |
| 28–29 | Connect the right edges of the two cells. The arrow travels up the outside of the table and points into Show reference. |
| 31 | Write the editable scene to the requested path. |
