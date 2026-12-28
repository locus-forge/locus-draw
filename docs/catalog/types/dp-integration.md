---
title: "DP integration"
type: guide
status: active
updated: "2026-12-27T21:54:13Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "How do two producers reach two consumers through the data platform? Two incoming and two outgoing feeds."
---

# DP integration

[Diagram examples](../README.md)

How do two producers reach two consumers through the data platform? Two incoming and two outgoing feeds.

![DP integration](../../../skills/locus-draw/assets/types/dp-integration/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/dp-integration/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/dp-integration/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/dp-integration/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-dp-integration.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/dp-integration/draw-code.mjs" dp-integration.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/dp-integration/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26–27 | Draw the enclosing region first so its contents and edges remain visible. |
| 29–34 | Place both sources on the left and both consumers on the right of the two-stage platform. |
| 36–45 | Identify the payload on each interface and the validated rows passed inside the platform. |
| 47 | Write the editable scene to the requested path. |
