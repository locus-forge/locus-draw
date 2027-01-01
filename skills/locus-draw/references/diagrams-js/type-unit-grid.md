# Unit Grid in JavaScript

## When to use it

How much of one hundred audited tickets met their response target? One hundred equally sized units.

## Related types

Use a [treemap](type-treemap.md) to compare several shares, a [bar chart](type-bar.md) for independent counts, or [countable set overlap](grouped-sums-and-set-overlap.md#compare-two-rates-that-share-a-numerator) when each unit may belong to one or two overlapping populations.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
for (let i = 0; i < 100; i++) scene.rect(i % 10 * 24, Math.floor(i / 10) * 24, 20, 20, { backgroundColor: i < 37 ? "#5888b5" : "#e5eaf0" });
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Fill ten cells per row in reading order. Each square represents one percentage point. Recalculate label positions if the domain changes.
