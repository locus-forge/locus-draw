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

## Walk through the complete example

Read [`draw-code.mjs`](../../assets/types/branching-process/draw-code.mjs) with these line numbers.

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

## Limits

This is manual composition. The custom retry arrow uses fixed points, so
it needs to be rerouted if either connected frame moves in the editor.
`flow.swimlane` requires an acyclic graph. The
[PlantUML pair](../plantuml/type-branching-process.md) uses the Activity
repeat construct with a join and automatic positioning.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run the script.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/branching-process/draw-code.mjs" branching-process-js.excalidraw
```

Open `branching-process-js.excalidraw` in Excalidraw and export it as PNG.

[Source](../../assets/types/branching-process/draw-code.mjs) · [Excalidraw scene](../../assets/types/branching-process/draw-code.excalidraw)

![Branching process example](../../assets/types/branching-process/draw-code.png)
