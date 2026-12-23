# High-Level in JavaScript

## When to use it

How do orders move through a cluster from ingestion to a usable dataset? One data cluster and its boundary. Apply [architecture craft](../composition-types/craft-architecture.md) for component granularity, mediation checks, and edge budgets.

## Related types

Use [PlantUML for this view](../diagrams-plantuml/type-high-level.md) when the text notation fits the source. Check [other diagram types](../composition-types/index.md) if the reader’s question changes.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(0, 0, 208, 88);
scene.text(12, 14, "Order service");
scene.rect(300, 0, 208, 88);
scene.text(312, 14, "Ingest job");
scene.arrow([[208, 44], [300, 44]]);
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Place the ingestion job and analytics store inside the data cluster. Keep the producer and reader outside. Recheck label space and attachment sides when the content changes. The short syntax shows two shapes. Use bound connections when nodes must move.
