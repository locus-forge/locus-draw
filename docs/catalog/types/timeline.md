---
title: "Timeline"
type: guide
status: active
updated: "2026-12-27T21:54:16Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Which releases share a date, and how long separates the next event? Calendar milestones, including simultaneous events."
---

# Timeline

[Diagram examples](../README.md)

Which releases share a date, and how long separates the next event? Calendar milestones, including simultaneous events.

![Timeline](../../../skills/locus-draw/assets/types/timeline/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/timeline/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/timeline/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/timeline/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-timeline.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/timeline/draw-code.mjs" timeline.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/timeline/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–8 | Use March 2 as the origin and scale distances in days, including the week between the two dates. |
| 10–18 | Place simultaneous events on opposite sides at the same date. Label every day and align the review with March 10. |
| 20 | Write the editable scene to the requested path. |
