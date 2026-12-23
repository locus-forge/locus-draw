# Entity relationship diagram in JavaScript

## When to use it

Show field names, keys and cardinalities for a small data model. Place cardinality text close to the corresponding entity for an unambiguous reading, and apply [data model craft](../composition-types/craft-data-model.md) for key badges, column budgets, and identifying versus optional links.

## Related types

Use [data flow](type-data-flow.md) for payloads moving between processes and stores. Use [C4 containers](type-c4-container.md) for the running services and data stores that implement the model.

## Minimal source

```js
import { MONOSPACE, Scene, layout, nodeCard } from "@locus-forge/locus-draw";

const scene = new Scene({ style: "handwritten", seed: 13 });
const member = nodeCard(scene, {
  id: "member", title: "Member", x: 24, y: 36, width: 230,
  rows: [
    { text: "* id: UUID [PK]", family: MONOSPACE, size: 13 },
    { text: "* name: Text", family: MONOSPACE, size: 13 },
  ],
});
const loan = nodeCard(scene, {
  id: "loan", title: "Loan", x: 404, y: 24, width: 250,
  rows: [
    { text: "* id: UUID [PK]", family: MONOSPACE, size: 13 },
    { text: "* member_id: UUID [FK]", family: MONOSPACE, size: 13 },
    { text: "due_on: Date", family: MONOSPACE, size: 13 },
  ],
});
const rel = layout.connectRouted(scene, member.block, loan.block, {
  from: "right", to: "left", label: "borrows", labelWidth: 72, labelOnLine: true, bindings: true,
});
rel.arrow.endArrowhead = null;
scene.text(member.bounds.right + 10, rel.points[0][1] + 8, "1", { size: 15 });
scene.text(loan.bounds.left - 36, rel.points.at(-1)[1] + 8, "0..*", { size: 15 });
scene.write("entity-relationship.excalidraw");
```

## Limits

This is manual composition with measured entity cards, a bound arrowhead-free connector, and textual cardinality. Reposition the separate cardinality labels if you move an entity in the editor. The [PlantUML pair](../diagrams-plantuml/type-entity-relationship.md) lays out entities automatically with crow’s-foot notation.
