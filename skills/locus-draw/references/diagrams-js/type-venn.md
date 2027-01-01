# Venn in JavaScript

## When to use it

Which items belong to one set, the other set, or both? Two sets with qualitative overlap.

## Related types

Use a [nested diagram](type-nested.md) for strict containment, an [access matrix](type-dp-security-matrix.md) for many overlapping permissions, or [countable set overlap](grouped-sums-and-set-overlap.md#compare-two-rates-that-share-a-numerator) when two rates share a numerator across small countable populations.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.ellipse(0, 0, 200, 200);
scene.ellipse(100, 0, 200, 200, { backgroundColor: "transparent" });
scene.text(122, 88, "Deploy");
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Place Deploy in the intersection, with Build and Rollback exclusive to their teams. Areas are qualitative. Recalculate label positions if the domain changes.
