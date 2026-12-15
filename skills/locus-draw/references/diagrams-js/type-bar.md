# Bar chart in JavaScript

## When to use it

How do resolved tickets compare across queues on a common count scale? Nonnegative counts on a zero baseline.

## Related types

Use [PlantUML for this view](../diagrams-plantuml/type-bar.md) when the text notation fits the source. Check [other diagram types](../composition-types/index.md) if the reader’s question changes.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
[12, 24, 36].forEach((n, i) => scene.rect(80 * i, 200 - n * 5, 52, n * 5));
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Scale bar heights from the same baseline and keep each value with its bar. Recalculate label positions if the domain changes.
