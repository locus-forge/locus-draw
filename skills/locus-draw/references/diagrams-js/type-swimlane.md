# Swimlane workflow in JavaScript

## When to use it

Give each owner a vertical column and read the work from top to bottom.
Place decisions in the column of the person making them. Label each outgoing
arrow so the reader can follow the handoff to the owner of that outcome, and apply [flowchart and workflow craft](../composition-types/craft-flowchart.md) for card sizing and branch rules.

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

## Limits

The [`flow.swimlane` template](semantic-templates.md#flowswimlane-bounded-owner-handoff-dag)
draws owner rows and advances horizontally. Use it when that reading direction is
wanted. For owner columns, use the manual composition above. If an activity changes
size or moves to another column, recheck the positions of the branch labels.
The [PlantUML pair](../diagrams-plantuml/type-swimlane.md) uses the same columns and
shows termination with activity stop symbols.
