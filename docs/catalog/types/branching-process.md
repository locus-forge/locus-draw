---
title: "Flowchart"
type: guide
status: active
updated: "2026-12-27T21:54:13Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Which outcome sends a request back for another attempt? One decision and retry loop."
---

# Flowchart

[Diagram examples](../README.md)

Which outcome sends a request back for another attempt? One decision and retry loop.

![Flowchart](../../../skills/locus-draw/assets/types/branching-process/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/branching-process/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/branching-process/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/branching-process/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-branching-process.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/branching-process/draw-code.mjs" branching-process-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/branching-process/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports scene composition, routing, and checks. |
| 3–11 | Sets the destination, repeatable seed and palette. Maps cell coordinates to the scene. |
| 13 | Writes the title above the grid. |
| 15–18 | Computes activity bounds around a cell center and detects when the frame is a decision. |
| 19–25 | Creates the selected shape, using a stronger frame and distinct fill for the decision. |
| 26–35 | Fits the text inside the shape, groups it with the frame, and exposes the frame as a binding target. |
| 37–40 | Puts the scan, check, validity decision, and Dispatch on the main path. |
| 41 | Puts the sender-correction branch half a row below the decision. |
| 43–46 | Writes a guard label and returns its bounds so it participates in geometry checks. |
| 48–54 | Draws the straight links with native bindings and returns their start, end, points and guard geometry. |
| 56–64 | Draws the return with one rounded turn below the check. Converts the resulting points to canvas coordinates for validation. |
| 65–69 | Builds the main path and the Invalid branch. Each guard sits next to the branch it describes. |
| 70–77 | Includes the custom return in geometry checks and labels the condition for resuming the check. |
| 78–80 | Checks the blocks, registered edges and installed bindings, and saves the scene. |
