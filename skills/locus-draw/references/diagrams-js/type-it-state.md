# IT current-state in JavaScript

## When to use it

Which team still owns a live legacy service, and what shared dependency would a migration affect? A live estate shared across two owners.

## Related types

Use an [architecture delta](type-architecture-delta.md) to separate the current estate from a proposed change.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(0, 0, 208, 88);
scene.text(12, 14, "Finance IT · active\nLedger batch");
scene.rect(300, 0, 208, 88);
scene.text(312, 14, "Shared warehouse");
scene.arrow([[208, 44], [300, 44]]);
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Put each active owner with its job and keep the shared warehouse separate. Recheck label space and attachment sides when the content changes. The short syntax shows two shapes. Use bound connections when nodes must move.
