---
title: "Event modeling"
type: guide
status: active
updated: "2026-12-27T21:54:14Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "How does a user command become a stored event and a read model? One command, event and read model."
---

# Event modeling

[Diagram examples](../README.md)

How does a user command become a stored event and a read model? One command, event and read model.

![Event modeling](../../../skills/locus-draw/assets/types/event-modeling/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/event-modeling/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/event-modeling/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/event-modeling/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-event-modeling.md)

The dots mark separate contacts. The final update goes from the read model
to the editor. It does not pair either of the journal's messages with a reply.

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/event-modeling/draw-code.mjs" event-modeling.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/event-modeling/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–11 | Select the interaction template and declare the editor, command handler, journal and read model in display order. |
| 13–19 | Trace the command, durable event, projection and update returned to the editor. |
| 21–22 | Stop on invalid input and save the successful result. |
