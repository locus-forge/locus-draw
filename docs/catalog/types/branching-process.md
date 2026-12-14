---
title: "Flowchart"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which outcome sends a request back for another attempt? One decision and retry loop."
---

# Flowchart

[Diagram examples](../README.md)

Which outcome sends a request back for another attempt? One decision and retry loop.

| PlantUML | JavaScript |
| --- | --- |
| ![Flowchart from PlantUML](../../../skills/locus-draw/assets/types/branching-process/plantuml.png) | ![Flowchart from JavaScript](../../../skills/locus-draw/assets/types/branching-process/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/branching-process/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/branching-process/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/branching-process/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-branching-process.md) | [Source](../../../skills/locus-draw/assets/types/branching-process/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/branching-process/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/branching-process/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-branching-process.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-branching-process.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/branching-process/plantuml.puml" \
  --out-dir out/branching-process-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read [`plantuml.puml`](../../../skills/locus-draw/assets/types/branching-process/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–2 | Starts and titles the activity diagram. |
| 4–7 | Sets flat strokes, common text and arrow color. |
| 8–11 | Styles ordinary action cards with a shared fill, border, and text color. |
| 12–15 | Gives decision diamonds distinct colors and styles the start and stop nodes. |
| 16 | Closes the activity style block. |
| 18–19 | Starts the flow and records the parcel scan before the loop. |
| 20 | Opens the repeat region so the scan is outside the retry. |
| 21 | Checks the delivery address on every pass. |
| 22 | Puts the request and wait on the back edge using `backward`. |
| 23 | Tests the address. Invalid takes the correction branch and returns to the check. Valid exits the loop. |
| 24–26 | Sends the parcel to Dispatch, terminates, and closes the diagram. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-branching-process.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/branching-process/draw-code.mjs" branching-process-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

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
| 56–64 | Takes the return outside the main path, through a point below the check, then turns into the check's bottom edge. The explicit points give a soft bend. |
| 65–69 | Builds the main path and the Invalid branch. Each guard sits next to the branch it describes. |
| 70–77 | Includes the custom return in geometry checks and labels the condition for resuming the check. |
| 78–80 | Checks the blocks, registered edges and installed bindings, and saves the scene. |
