---
title: "Schedule network"
type: guide
status: active
updated: "2026-12-27T21:54:16Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Which dependency path sets the finish time and how much slack remains? Two paths with stated durations and slack."
---

# Schedule network

[Diagram examples](../README.md)

Which dependency path sets the finish time and how much slack remains? Two paths with stated durations and slack.

![Schedule network](../../../skills/locus-draw/assets/types/schedule-network/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/schedule-network/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/schedule-network/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/schedule-network/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-schedule-network.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/schedule-network/draw-code.mjs" schedule-network.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/schedule-network/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26–30 | Show the stated durations and slack for the two parallel tasks before verification. |
| 32–38 | Emphasize the five-day critical path and retain the three-day alternative. |
| 40 | Write the editable scene to the requested path. |
