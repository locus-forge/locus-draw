# Branching process in JavaScript

## When to use it

Show a check, a decision with named guards, and the action reached by each
outcome. Trace the retry to the original check.

## Related types

Use a [linear process](type-linear-process.md) without a choice. Use a
[swimlane](type-swimlane.md) when transfers between owners drive the story.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(0, 25, 120, 48);
scene.text(9, 38, "Check address", { size: 16 });
scene.diamond(170, 0, 104, 98);
scene.text(197, 36, "Valid?", { size: 16 });
scene.rect(330, 25, 115, 48);
scene.text(347, 38, "Dispatch", { size: 16 });
scene.rect(166, 150, 144, 48);
scene.text(175, 163, "Request correction", { size: 16 });
scene.arrow([[120, 49], [170, 49]]);
scene.arrow([[274, 49], [330, 49]]);
scene.text(286, 23, "Yes", { size: 14 });
scene.arrow([[222, 98], [222, 150]]);
scene.text(229, 112, "No", { size: 14 });
scene.arrow([[166, 174], [60, 174], [60, 73]], { roundness: { type: 2 } });
scene.write("branching.excalidraw");
```

## Limits

This is manual composition. The custom retry arrow uses fixed points, so
it needs to be rerouted if either connected frame moves in the editor.
`flow.swimlane` requires an acyclic graph. The
[PlantUML pair](../diagrams-plantuml/type-branching-process.md) uses the Activity
repeat construct with a join and automatic positioning.
