# Treemap in JavaScript

## When to use it

What share of the total does each component occupy? Flat shares with short labels.

## Related types

Use a [bar chart](type-bar.md) for precise comparisons or a [unit grid](type-unit-grid.md) for a single percentage.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(0, 0, 180, 120);
scene.rect(180, 0, 220, 120);
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Compute each area from its share and stack the smaller parts in the right column. This layout assumes several positive values. Recalculate label positions if the domain changes.
