---
title: "Sequence"
type: guide
status: active
updated: "2026-12-30T21:41:05Z"
source_commit: "ed0f93f4d078"
update_event: "user_request"
context: "changes=XL files=47"
description: "Who calls whom and which response returns first? Calls and responses between named participants."
---

# Sequence

[Diagram examples](../README.md)

Who calls whom and which response returns first? Calls and responses between named participants.

![Sequence](../../../skills/locus-draw/assets/types/sequence/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/sequence/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/sequence/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/sequence/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-sequence.md)

Follow the solid calls and dashed replies. Reservation API asks Inventory
to hold the seat, receives the token and sends it back to confirm the hold.
Only Reservation API replies to Client. Check the key on the exported image.
At 500 px wide the example's 15 px message labels display at about 12 px.
At 320 px they fall below 8 px. Link a narrow preview to the original.

The [classic sequence reference](../../../skills/locus-draw/references/diagrams-js/type-sequence.md)
also shows a guarded asynchronous send with an open tip. The
[shared-data exercise](../../../skills/locus-draw/references/diagrams-js/dependency-and-sequence.md)
builds separate confirmation and cancellation scenarios. It rejects a call
that skips Reservation API. For a longer trace, try
[twenty messages on one canvas](../../../skills/locus-draw/references/diagrams-js/dependency-and-sequence.md#twenty-messages-on-one-canvas).

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/sequence/draw-code.mjs" sequence-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/sequence/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports the strict template builder. |
| 3–7 | Selects the classic presentation and names the exchange. The template owns the spacing, print labels, lifelines and key. |
| 8–11 | Declares Client, Reservation API and Inventory in left-to-right order. |
| 12–13 | Starts the sequence with the client request to Reservation API. |
| 14 | Calls Inventory from Reservation API to hold a seat. |
| 15 | Returns the hold token to Reservation API. |
| 16 | Calls Inventory again with that token to confirm the hold. |
| 17 | Returns confirmation to Reservation API. |
| 18 | Returns the reservation number to Client. |
| 19–20 | Ends the ordered trace and closes the spec. |
| 22–23 | Builds with a fixed seed and stops with diagnostics on failure. |
| 24 | Prints any warnings. |
| 25–28 | Spells out API below the generated key using the measured scene bounds, then saves the editable scene. |
