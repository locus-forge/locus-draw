# Database schema in JavaScript

## When to use it

Which columns form a composite key and which foreign key points to the account? Composite key, foreign key and index annotations. Apply [data model craft](../composition-types/craft-data-model.md) for type consistency, column budgets, and join-table rules.

## Related types

Use [PlantUML for this view](../diagrams-plantuml/type-db-schema.md) when the text notation fits the source. Check [other diagram types](../composition-types/index.md) if the reader’s question changes.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(0, 0, 208, 88);
scene.text(12, 14, "Account\naccount_id : int · PK\nemail : text · UNIQUE");
scene.rect(300, 0, 208, 88);
scene.text(312, 14, "Purchase\naccount_id : int · PK, FK\npurchase_no : int · PK\nplaced_on : date\nINDEX (placed_on)");
scene.arrow([[208, 44], [300, 44]]);
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. List both parts of the purchase key and keep the index separate from the foreign key. Recheck label space and attachment sides when the content changes. The short syntax shows two shapes. Use bound connections when nodes must move.
