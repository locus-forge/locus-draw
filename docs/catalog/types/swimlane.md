---
title: "Swimlane"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Who owns the next step after each decision? Owner columns with a cross-lane branch."
---

# Swimlane

[Diagram examples](../README.md)

Who owns the next step after each decision? Owner columns with a cross-lane branch.

| PlantUML | JavaScript |
| --- | --- |
| ![Swimlane from PlantUML](../../../skills/locus-draw/assets/types/swimlane/plantuml.png) | ![Swimlane from JavaScript](../../../skills/locus-draw/assets/types/swimlane/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/swimlane/plantuml.puml) · [Scene](../../../skills/locus-draw/assets/types/swimlane/plantuml.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/swimlane/plantuml.png) · [Reference](../../../skills/locus-draw/references/diagrams-plantuml/type-swimlane.md) | [Source](../../../skills/locus-draw/assets/types/swimlane/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/swimlane/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/swimlane/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-swimlane.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). For PlantUML, [set up transfer](../../../skills/locus-draw/references/diagrams-plantuml/authoring.md#run-a-build), set `CHROMIUM_PATH` and use a new output directory. The preview shows the editable Draw result.

## PlantUML

[Syntax and limits](../../../skills/locus-draw/references/diagrams-plantuml/type-swimlane.md)

### PlantUML build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/swimlane/plantuml.puml" \
  --out-dir out/swimlane-plantuml --chromium "$CHROMIUM_PATH"
```

### Walk through the source

Read [`plantuml.puml`](../../../skills/locus-draw/assets/types/swimlane/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–2 | Starts and titles the approval workflow. |
| 4–7 | Sets flat styling and common font and arrow color. |
| 8–12 | Gives each lane a border and a consistent title strip. |
| 13–16 | Sets the fill, outline and lettering for action cards. |
| 17–21 | Distinguishes decision shapes and styles start and end nodes. |
| 23–25 | Declares the columns in Employee, Manager, Finance order. |
| 26–28 | Selects Employee again, starts there, and submits the claim. |
| 29–30 | Hands work to Manager to review the claim. |
| 31 | Tests the review outcome. The first branch carries the Declined guard. |
| 32–34 | Switches to Employee for the decline notification and ends that branch there. |
| 35–38 | Starts the Approved branch, switches to Finance, records reimbursement, and ends. |
| 39–40 | Closes the conditional and the diagram. |

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-swimlane.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/swimlane/draw-code.mjs" swimlane-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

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
