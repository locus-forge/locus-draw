# Steps in JavaScript

## When to use it

How does a new editor publish a verified change? Three numbered actions with icons.

## Related types

Use a [branching process](type-branching-process.md) when the next action depends on a decision.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(0, 0, 208, 88);
scene.text(12, 14, "1. Draft\nWrite the change");
scene.rect(300, 0, 208, 88);
scene.text(312, 14, "2. Check\nRead the preview");
scene.arrow([[208, 44], [300, 44]]);
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Number the steps and keep each action together with its instruction. Recheck label space and attachment sides when the content changes. The short syntax shows two shapes. Use bound connections when nodes must move.
