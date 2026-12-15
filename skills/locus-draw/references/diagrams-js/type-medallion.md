# Medallion in JavaScript

## When to use it

What quality and access rule applies at each data tier? Bronze, silver and gold with named permissions.

## Related types

Use [PlantUML for this view](../diagrams-plantuml/type-medallion.md) when the text notation fits the source. Check [other diagram types](../composition-types/index.md) if the reader’s question changes.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(0, 0, 208, 88);
scene.text(12, 14, "Bronze\nRaw events\nIngest team only");
scene.rect(300, 0, 208, 88);
scene.text(312, 14, "Silver\nValidated orders\nData engineers");
scene.arrow([[208, 44], [300, 44]]);
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Read each tier as a data product with its own access rule. Recheck label space and attachment sides when the content changes. The short syntax shows two shapes. Use bound connections when nodes must move.
