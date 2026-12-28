# Org chart in JavaScript

## When to use it

Who manages the support teams, and where should an incident be escalated? Direct reports and a separate escalation link.

## Related types

Use a [task tree](type-task-tree.md) for work breakdown or a [swimlane](type-swimlane.md) for responsibility at each step.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(0, 0, 208, 88);
scene.text(12, 14, "Operations director");
scene.rect(300, 0, 208, 88);
scene.text(312, 14, "Customer support");
scene.arrow([[208, 44], [300, 44]]);
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Place the director above the two reporting teams. Recheck label space and attachment sides when the content changes. The short syntax shows two shapes. Use bound connections when nodes must move.
