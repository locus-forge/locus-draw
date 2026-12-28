---
title: "High-Level"
type: guide
status: active
updated: "2026-12-27T21:54:14Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "How do orders move through a cluster from ingestion to a usable dataset? One data cluster and its boundary."
---

# High-Level

[Diagram examples](../README.md)

How do orders move through a cluster from ingestion to a usable dataset? One data cluster and its boundary.

![High-Level](../../../skills/locus-draw/assets/types/high-level/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/high-level/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/high-level/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/high-level/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-high-level.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/high-level/draw-code.mjs" high-level.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/high-level/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26–27 | Draw the enclosing region first so its contents and edges remain visible. |
| 29–32 | Place the ingestion job and analytics store inside the data cluster. Keep the producer and reader outside. |
| 34–39 | Trace events through daily totals to the final sales report. |
| 41 | Write the editable scene to the requested path. |
