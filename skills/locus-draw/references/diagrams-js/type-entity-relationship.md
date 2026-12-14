# Entity relationship diagram in JavaScript

## When to use it

Show field names, keys and cardinalities for a small data model. Place cardinality text close to the corresponding entity for an unambiguous reading.

## Related types

Use [data flow](type-data-flow.md) for payloads moving between processes and stores. Use [C4 containers](type-c4-container.md) for the running services and data stores that implement the model.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.rect(0, 0, 108, 48);
scene.rect(292, 0, 108, 48);
scene.text(10, 12, "Member", { size: 18 });
scene.text(302, 12, "Loan", { size: 18 });
scene.line([[108, 24], [292, 24]]);
scene.text(120, 28, "1", { size: 16 });
scene.text(250, 28, "0..*", { size: 16 });
scene.write("entity-relationship.excalidraw");
```

## Limits

This is manual composition with textual cardinality. Move the line and its cardinality labels when repositioning an entity. The [PlantUML pair](../diagrams-plantuml/type-entity-relationship.md) uses crow’s-foot notation.
