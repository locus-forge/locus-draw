# DP security matrix in JavaScript

## When to use it

Which role may access each component and where is a rule missing? Allow, deny and missing policy entries.

## Related types

Use [PlantUML for this view](../diagrams-plantuml/type-dp-security-matrix.md) when the text notation fits the source. Check [other diagram types](../composition-types/index.md) if the reader’s question changes.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
const rows = [["Role / component", "Ledger", "Dashboard"], ["Analyst", "DENY", "ALLOW"]];
rows.forEach((row, y) => row.forEach((text, x) => {
  scene.rect(x * 236, y * 76, 234, 74);
  scene.text(x * 236 + 10, y * 76 + 14, text);
}));
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. An absent rule is distinct from a denial. Wrap long entries explicitly and resize the cells before adding more text.
