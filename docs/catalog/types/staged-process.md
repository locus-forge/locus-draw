---
title: "Staged process"
type: guide
status: active
updated: "2026-12-27T22:02:28Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=656"
description: "Who handles an item at each stage and what do they hand over? Linear or staged handoff with a named payload."
---

# Staged process

[Diagram examples](../README.md)

Who handles an item at each stage and what do they hand over? Linear or staged handoff with a named payload.

![Staged process](../../../skills/locus-draw/assets/types/staged-process/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/staged-process/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/staged-process/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/staged-process/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-staged-process.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/staged-process/draw-code.mjs" staged-process-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

For an HTML inspector, pass a `details` entry with
`target: { kind: "node", id: "inspect" }` to `result.scene.renderHtml()`.
The Inspect diamond and its label already share that binding.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/staged-process/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports the strict builder. |
| 3–5 | Starts with Receive and Register in the Intake lane. Array order defines stage order. |
| 6–7 | Assigns Diagnose and Repair to the repair team in the next two stages. |
| 8 | Adds Inspect as a decision owned by Quality. |
| 9–11 | Returns to the repair team for Pack, then to Quality for the final Release. |
| 13–17 | Selects the band template and title, hides its legend, and supplies a width budget that retains one seven-stage band. |
| 18–22 | Declares the three owner lanes. Their order governs the rows. |
| 23 | Derives a numbered stage and stable stage ID from each array row. |
| 24–26 | Gives each node its own ID, lane and stage. Uses `step` unless a node specifies another type. |
| 27–31 | Connects the intake stages, hands the Return ticket to Repair, and sends the repaired item to inspection. |
| 32 | Labels the forward path from Inspect to Pack with Pass. |
| 33 | Sends the packed item to Release. |
| 34–36 | Labels the failure path and marks it as `feedback` back to Diagnose. Closes the spec. |
| 38–41 | Builds with a repeatable seed, refuses to write a failed result, reports diagnostics, and writes the scene. |
