# Line chart in JavaScript

## When to use it

How did two queues change over unequal day intervals, including a missing reading? Uneven time intervals and a visible gap.

## Related types

Use [PlantUML for this view](../diagrams-plantuml/type-line.md) when the text notation fits the source. Check [other diagram types](../composition-types/index.md) if the reader’s question changes.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.line([[0, 80], [40, 64]]);
scene.line([[160, 46], [240, 28]]);
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Break the Billing line across the missing observation on day 5. Keep Support continuous. Recalculate label positions if the domain changes.
