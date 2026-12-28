---
title: "Swimlane"
type: guide
status: active
updated: "2026-12-27T21:54:16Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Who owns the next step after each decision? Owner columns with a cross-lane branch."
---

# Swimlane

[Diagram examples](../README.md)

Who owns the next step after each decision? Owner columns with a cross-lane branch.

![Swimlane](../../../skills/locus-draw/assets/types/swimlane/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/swimlane/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/swimlane/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/swimlane/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-swimlane.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/swimlane/draw-code.mjs" swimlane-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/swimlane/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports the scene, bound connector and verification APIs for manual composition. |
| 3–7 | Sets a repeatable scene and converts an owner index into the horizontal center of its column. |
| 9–11 | Centers labels within the width assigned to a lane or activity. |
| 13–21 | Writes the title and draws three vertical columns with aligned headers for Employee, Manager and Finance. |
| 23–30 | Centers an activity in its owner's column at the given height. The review outcome gets a diamond. |
| 31–38 | Groups the label with its frame, adds “Case ends” to the decline endpoint, and makes the frame the target for native arrow bindings. |
| 40–42 | Places submission first, then the Manager's review and decision at successive heights. |
| 43–44 | Places the two outcomes at the same height: Employee receives the decline and Finance records an approved reimbursement. |
| 46–51 | Connects two frames at the specified sides, with bindings at both ends. Keeps the routed points for the geometry check. |
| 52–59 | Places a guard above its own branch using the midpoint of its endpoints. Returns the edge and label bounds. |
| 61–66 | Draws the two incoming steps and the Declined and Approved branches from the decision. |
| 67–69 | Checks the activity, label and arrow geometry and both ends of each connector, then writes the editable scene. |
