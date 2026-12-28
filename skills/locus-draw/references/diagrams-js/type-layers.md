# Layer stack in JavaScript

## When to use it

Which layer owns each component and which calls cross those layers? Three abstraction levels.

## Related types

Use [nested boundaries](type-nested.md) for ownership or a [deployment diagram](type-deployment.md) for physical placement.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(0, 0, 208, 88);
scene.text(12, 14, "Presentation\nWeb UI");
scene.rect(300, 0, 208, 88);
scene.text(312, 14, "Application\nCatalog API");
scene.arrow([[208, 44], [300, 44]]);
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Stack the three layers in request order and show the component responsible at each level. Recheck label space and attachment sides when the content changes. The short syntax shows two shapes. Use bound connections when nodes must move.
