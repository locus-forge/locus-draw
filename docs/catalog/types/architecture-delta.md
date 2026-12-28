---
title: "Architecture delta"
type: guide
status: active
updated: "2026-12-27T21:54:12Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Which service and connection change when the indexer is replaced? Two snapshots with explicit stable keys and a change ledger."
---

# Architecture delta

[Diagram examples](../README.md)

Which service and connection change when the indexer is replaced? Two snapshots with explicit stable keys and a change ledger.

![Architecture delta](../../../skills/locus-draw/assets/types/architecture-delta/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/architecture-delta/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/architecture-delta/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/architecture-delta/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-architecture-delta.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/architecture-delta/draw-code.mjs" architecture-delta.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/architecture-delta/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26–29 | Keep the API identity stable across the two snapshots and mark the retired and added targets. |
| 31–35 | Show the switch from batch to stream and summarize the changes below the snapshots. |
| 37 | Write the editable scene to the requested path. |
