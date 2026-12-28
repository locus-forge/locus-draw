# Architecture delta in JavaScript

## When to use it

Which service and connection change when the indexer is replaced? Two snapshots with explicit stable keys and a change ledger.

## Related types

Use an [IT landscape](type-it-state.md) for one snapshot with ownership and migration status.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(0, 0, 208, 88);
scene.text(12, 14, "Before\nAPI [api]");
scene.rect(300, 0, 208, 88);
scene.text(312, 14, "− Old index [old]");
scene.arrow([[208, 44], [300, 44]]);
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Keep the API identity stable across the two snapshots and mark the retired and added targets. Recheck label space and attachment sides when the content changes. The short syntax shows two shapes. Use bound connections when nodes must move.
