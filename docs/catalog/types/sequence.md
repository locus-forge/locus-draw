---
title: "Sequence"
type: guide
status: active
updated: "2026-12-27T21:54:16Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Who calls whom and which response returns first? Calls and responses between named participants."
---

# Sequence

[Diagram examples](../README.md)

Who calls whom and which response returns first? Calls and responses between named participants.

![Sequence](../../../skills/locus-draw/assets/types/sequence/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/sequence/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/sequence/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/sequence/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-sequence.md)

Follow the short open tips to Inventory. The hold and confirmation
exchanges have separate strokes on its lifeline. Each dashed reply leads
back to Reservation API.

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
| 3–6 | Opens a sequence spec with its template, title, and participant list. |
| 7–10 | Declares Client, Reservation API and Inventory in the required left-to-right order. |
| 11–12 | Starts the chronological list with the client request to Reservation API. |
| 13 | Adds the call from Reservation API to Inventory to hold a seat. |
| 14 | Returns the hold token from Inventory to Reservation API. |
| 15 | Calls Inventory again with the token to confirm the hold. |
| 16 | Returns confirmation to Reservation API. |
| 17 | Returns the reservation number to the original Client. |
| 18–19 | Ends the ordered trace and closes the spec. |
| 21–22 | Builds with a fixed seed and stops with the returned diagnostics if the spec fails. |
| 23–24 | Prints any diagnostics from a successful build and saves the scene. |
