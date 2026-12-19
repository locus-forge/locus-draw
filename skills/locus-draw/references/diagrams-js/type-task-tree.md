# Task tree in JavaScript

## When to use it

Show parent and child tasks by levels. Make a cross-branch prerequisite
visually distinct so the reader can distinguish scope from order.

## Related types

Start with a [roadmap tree](type-roadmap-tree.md) for a compact overview
with independent branches on both sides of one topic.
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

## Limits

The example uses manual composition to route a short, bound prerequisite
between sibling branches. For computed task hierarchies without manual
coordinates, see [compact trees and single-line labels](tree-authoring.md):
use `layout.horizontalTree(..., { nodeStyle: "open-leaf" })` for general
branching trees, `layout.wbsTree(...)` for top-down groups with hanging leaf
spines and bottom-corridor `secondaryEdges`, `layout.indentedTaskTree(...)` for
narrow status-tracked checklists, or `nodeStyle: "slim-card"` when every node
carries a genuinely non-redundant `note`. Put dependencies in `secondaryEdges`
so they leave the hierarchy intact. The [PlantUML pair](../diagrams-plantuml/type-task-tree.md)
uses the same hierarchy and prerequisite with an explicit legend beneath the
tree.
