# Requirement traceability in JavaScript

## When to use it

Which requirements have implementation and verification evidence? One verified requirement and one coverage gap.

## Related types

Use a [dependency graph](type-dependency.md) for technical dependencies or a [task tree](type-task-tree.md) for work breakdown.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(0, 0, 208, 88);
scene.text(12, 14, "R1 · save revisions");
scene.rect(300, 0, 208, 88);
scene.text(312, 14, "D1 · revision store");
scene.arrow([[208, 44], [300, 44]]);
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Keep the verified requirement separate from the requirement with missing evidence. Recheck label space and attachment sides when the content changes. The short syntax shows two shapes. Use bound connections when nodes must move.
