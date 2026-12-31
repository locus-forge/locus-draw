---
title: "C4 Component"
type: guide
status: active
updated: "2026-12-30T21:41:06Z"
source_commit: "ed0f93f4d078"
update_event: "user_request"
context: "changes=XL files=47"
description: "Which components handle the request inside the container, and which calls cross its boundary?"
---

# C4 Component

[Diagram examples](../README.md)

Which components handle the request inside the container, and which calls cross its boundary?

Follow the message from Job Input down to Delivery Adapter. All three
components share one rectangle size within each drawing. The call to the
external SMS Gateway crosses both boundaries. Its destination has a separate
role and can be smaller. The component technologies are unconfirmed.

For an implementation question, open [Message Formatter in a proposed Code view](../../../skills/locus-draw/references/diagrams-js/type-uml-class.md#minimal-source).
To follow one successful submission, use the [proposed Dynamic sequence](../../../skills/locus-draw/references/diagrams-js/type-sequence.md#minimal-source).
Both examples illustrate possible details of this worker. The static dependencies
alone cannot establish which operations run or whether a sender waits.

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
| 1–8 | Seed the scene, choose one component size and center editable text in its allocated width. |
| 10–19 | Name the enclosing system and nest the worker container inside it. Use dashed boundaries and a centered scope label for each. |
| 21–38 | Give each component its responsibility and flag its missing implementation detail. Use a separate role and color for the gateway. |
| 40–46 | Position each component below the previous one. Size the boundaries around the path and place the gateway beyond both. |
| 48–57 | Bind each arrow from bottom to top with a solid triangular tip. Place its label beside the line and clear of the boundaries. |
| 59–63 | Preserve the full action labels and attach HTTPS only to the external call. |
| 65–67 | Explain the boundaries, colors, handoffs and abbreviations below the gateway. |
| 68–70 | Check geometry and both ends of every arrow, then save the scene. |
