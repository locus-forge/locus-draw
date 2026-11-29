# Swimlane workflow in JavaScript

## When to use it

Give each owner a vertical column and read the work from top to bottom.
Place decisions in the column of the person making them. Label each outgoing
arrow so the reader can follow the handoff to the owner of that outcome.

## Related types

Use a [branching process](type-branching-process.md) when owner lanes add
little information. Use a [staged process](type-staged-process.md) when
independent stages and feedback determine the layout.

## Minimal source

```js
import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 9 });
function lane(left, owner, top, action) {
  scene.rect(left, 0, 190, 206);
  scene.text(left, 12, owner, { width: 190, align: "center", size: 18 });
  const frame = scene.rect(left + 20, top, 150, 50);
  const label = scene.text(left + 20, top + 12, action, { width: 150, align: "center", size: 16 });
  return scene.group([frame, label]).withBindingTarget(frame);
}
const submit = lane(0, "Employee", 62, "Submit claim");
const review = lane(190, "Manager", 138, "Review claim");
layout.connectRouted(scene, submit, review, { from: "bottom", to: "left", path: "straight", bindings: true });
scene.write("swimlane.excalidraw");
```

## Walk through the complete example

Read [`draw-code.mjs`](../../assets/types/swimlane/draw-code.mjs) with these line numbers.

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

## Limits

The [`flow.swimlane` template](../semantic-templates.md#flowswimlane-bounded-owner-handoff-dag)
draws owner rows and advances horizontally. Use it when that reading direction is
wanted. For owner columns, use the manual composition above. If an activity changes
size or moves to another column, recheck the positions of the branch labels.
The [PlantUML pair](../plantuml/type-swimlane.md) uses the same columns and
shows termination with activity stop symbols.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run the script.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/swimlane/draw-code.mjs" swimlane-js.excalidraw
```

Open `swimlane-js.excalidraw` in Excalidraw and export it as PNG.

[Source](../../assets/types/swimlane/draw-code.mjs) · [Excalidraw scene](../../assets/types/swimlane/draw-code.excalidraw)

![Swimlane workflow example](../../assets/types/swimlane/draw-code.png)
