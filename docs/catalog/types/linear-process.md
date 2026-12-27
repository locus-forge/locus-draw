---
title: "Linear process"
type: guide
status: active
updated: "2026-12-27T21:54:15Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Who handles an item at each stage and what do they hand over? Linear or staged handoff with a named payload."
---

# Linear process

[Diagram examples](../README.md)

Who handles an item at each stage and what do they hand over? Linear or staged handoff with a named payload.

![Linear process](../../../skills/locus-draw/assets/types/linear-process/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/linear-process/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/linear-process/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/linear-process/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-linear-process.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/linear-process/draw-code.mjs" linear-process-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/linear-process/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports scene composition, route helpers, and the geometry and binding checks. |
| 3–9 | Selects the output, repeatable seed, palette, and horizontal spacing on a common centerline. |
| 11 | Writes the badge-registration title. |
| 13–18 | Declares the arrival followed by recording the name, allocating a badge, registering its number, and handing it over. |
| 19–22 | Maps array order to grid columns and computes centered frame bounds from the per-action width. |
| 23–29 | Uses an oval for arrival and emphasizes the result. Gives every frame a stable ID and clean strokes. |
| 30–36 | Places a centered label in each frame with room for its explicit line break. |
| 37–39 | Groups the label with its frame and uses that frame for connector binding. |
| 41–42 | Walks the actions after the first and finds each previous action. |
| 43–49 | Joins the previous card's right port to the current card's left port with a straight bound arrow. |
| 50–52 | Sets a clean line and records the edge's checked geometry. |
| 53–55 | Checks the route and card fit, validates bindings, and saves the scene. |
