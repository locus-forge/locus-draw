# Scatter plot in JavaScript

## When to use it

How does elapsed time vary with batch size? Two numeric axes with a marked coincident observation.

## Related types

Use [PlantUML for this view](../diagrams-plantuml/type-scatter.md) when the text notation fits the source. Check [other diagram types](../composition-types/index.md) if the reader’s question changes.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
for (const [x, y] of [[10, 8], [20, 12], [60, 22]]) scene.ellipse(x * 4, 150 - y * 5, 10, 10);
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Mark two coincident runs with a square and omit the observation without a batch size. Recalculate label positions if the domain changes.
