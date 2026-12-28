# Loop in JavaScript

## When to use it

How does feedback from each release change the next hypothesis? One closed cycle and an evidence store.

## Related types

Use a [branching process](type-branching-process.md) for a decision and retry or a [state machine](type-state-machine.md) for repeated state changes.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(0, 0, 208, 88);
scene.text(12, 14, "Propose");
scene.rect(300, 0, 208, 88);
scene.text(312, 14, "Release");
scene.arrow([[208, 44], [300, 44]]);
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Place the evidence log off the main three-step loop. Recheck label space and attachment sides when the content changes. The short syntax shows two shapes. Use bound connections when nodes must move.
