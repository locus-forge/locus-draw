# Quadrant in JavaScript

## When to use it

Which changes combine low effort with high impact? Two numerical thresholds and a boundary case.

## Related types

Use [PlantUML for this view](../diagrams-plantuml/type-quadrant.md) when the text notation fits the source. Check [other diagram types](../composition-types/index.md) if the reader’s question changes.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.line([[0, 120], [240, 120]]);
scene.line([[120, 0], [120, 240]]);
scene.ellipse(113, 160, 14, 14);
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Cross the thresholds at five. Keep the Docs point on the boundary, with Cache and Reindex in the upper quadrants. Recalculate label positions if the domain changes.
