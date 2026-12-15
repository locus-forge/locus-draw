# DP integration in JavaScript

## When to use it

How do two producers reach two consumers through the data platform? Two incoming and two outgoing feeds.

## Related types

Use [PlantUML for this view](../diagrams-plantuml/type-dp-integration.md) when the text notation fits the source. Check [other diagram types](../composition-types/index.md) if the reader’s question changes.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(0, 0, 208, 88);
scene.text(12, 14, "Orders");
scene.rect(300, 0, 208, 88);
scene.text(312, 14, "Ingest");
scene.arrow([[208, 44], [300, 44]]);
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Place both sources on the left and both consumers on the right of the two-stage platform. Recheck label space and attachment sides when the content changes. The short syntax shows two shapes. Use bound connections when nodes must move.
