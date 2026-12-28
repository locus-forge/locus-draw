---
title: "IT current-state"
type: guide
status: active
updated: "2026-12-27T21:54:14Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Which team still owns a live legacy service, and what shared dependency would a migration affect? A live estate shared across two owners."
---

# IT current-state

[Diagram examples](../README.md)

Which team still owns a live legacy service, and what shared dependency would a migration affect? A live estate shared across two owners.

![IT current-state](../../../skills/locus-draw/assets/types/it-state/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/it-state/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/it-state/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/it-state/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-it-state.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/it-state/draw-code.mjs" it-state.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/it-state/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–14 | Center the lines in a colored frame. Group each label with its frame and use the frame as the binding target. |
| 16–20 | Bind both ends of each connection. Allow individual links to override sides, color or dash style. |
| 22–24 | Place short relation or scope labels outside the cards. |
| 26–28 | Put each active owner with its job and keep the shared warehouse separate. |
| 30–33 | Route both loads to the warehouse and label their different schedules. |
| 35 | Write the editable scene to the requested path. |
