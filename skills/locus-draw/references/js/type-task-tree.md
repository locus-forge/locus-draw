# Task tree in JavaScript

## When to use it

Show parent and child tasks by levels. Make a cross-branch prerequisite
visually distinct so the reader can distinguish scope from order.

## Related types

Use a [linear process](type-linear-process.md) for work that follows a
single order. Use a [branching process](type-branching-process.md) if a
decision selects a path.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(98, 0, 100, 50);
scene.text(112, 15, "Release");
scene.rect(0, 100, 120, 50);
scene.text(12, 115, "Readiness");
scene.rect(184, 100, 120, 50);
scene.text(207, 115, "Rollout");
scene.arrow([[148, 50], [60, 100]]).endArrowhead = null;
scene.arrow([[148, 50], [244, 100]]).endArrowhead = null;
scene.write("task-tree.excalidraw");
```

## Walk through the complete example

Read [`draw-code.mjs`](../../assets/types/task-tree/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports manual scene construction, routing, and validation tools. |
| 3–10 | Seeds a white scene, sets separate membership and prerequisite colors, and defines column and level spacing and lookup tables. |
| 12 | Adds the title outside the hierarchy. |
| 14–20 | Centers a frame at a column and level. Gives leaves a lighter fill than the main stages. |
| 21–26 | Centers the caption, binds to the frame, and saves the measured block by task ID. |
| 28 | Places Release on the root level. |
| 29–30 | Places Readiness and Rollout between the corresponding leaf columns using half steps. |
| 31–34 | Places Check migration, Review rollback, Publish bundle, and Notify users on the leaf level. |
| 36–40 | Declares the exact parent–child membership independently of coordinates. |
| 42–46 | Runs from parent bottom to child top with native bindings and an orthogonal route. |
| 47–51 | Removes edge heads from membership lines and stores their geometry. |
| 53–61 | Separately binds Review rollback to Publish bundle with a dashed arrow, action label, and stronger color. |
| 62–65 | Records the cross-branch edge and measured label for checks. |
| 67–69 | Checks geometry and bindings and writes the editable scene. |

## Limits

The example uses manual composition to route a short, bound prerequisite
between sibling branches. For computed task hierarchies without manual
coordinates, see [compact trees and single-line labels](../tree-authoring.md):
use `layout.horizontalTree(..., { nodeStyle: "open-leaf" })` for general
branching trees, `layout.wbsTree(...)` for top-down groups with hanging leaf
spines and bottom-corridor `secondaryEdges`, `layout.indentedTaskTree(...)` for
narrow status-tracked checklists, or `nodeStyle: "slim-card"` when every node
carries a genuinely non-redundant `note`. Put dependencies in `secondaryEdges`
so they leave the hierarchy intact. The [PlantUML pair](../plantuml/type-task-tree.md)
uses the same hierarchy and prerequisite with an explicit legend beneath the
tree.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run the script.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/task-tree/draw-code.mjs" task-tree-js.excalidraw
```

Open `task-tree-js.excalidraw` in Excalidraw and export it as PNG.

[Source](../../assets/types/task-tree/draw-code.mjs) · [Excalidraw scene](../../assets/types/task-tree/draw-code.excalidraw)

![Task tree example](../../assets/types/task-tree/draw-code.png)
