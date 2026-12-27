---
title: "Quadrant"
type: guide
status: active
updated: "2026-12-27T21:54:15Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Which changes combine low effort with high impact? Two numerical thresholds and a boundary case."
---

# Quadrant

[Diagram examples](../README.md)

Which changes combine low effort with high impact? Two numerical thresholds and a boundary case.

![Quadrant](../../../skills/locus-draw/assets/types/quadrant/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/quadrant/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/quadrant/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/quadrant/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-quadrant.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/quadrant/draw-code.mjs" quadrant.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/quadrant/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1–4 | Create a repeatable editable scene and name the view. |
| 6–8 | Place short relation or scope labels outside the cards. |
| 10–18 | Use the same zero-to-ten domain on both axes. |
| 20–32 | Cross the thresholds at five. Keep the Docs point on the boundary, with Cache and Reindex in the upper quadrants. |
| 34 | Write the editable scene to the requested path. |
