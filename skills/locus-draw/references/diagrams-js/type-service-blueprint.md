# Service blueprint in JavaScript

## When to use it

What does a customer see during booking and which hidden work supplies the result? One visible-to-hidden boundary and handoff.

## Related types

Use [PlantUML for this view](../diagrams-plantuml/type-service-blueprint.md) when the text notation fits the source. Check [other diagram types](../composition-types/index.md) if the reader’s question changes.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
const rows = [["Layer", "Request", "Confirm"], ["Customer", "Choose visit", "Read confirmation"]];
rows.forEach((row, y) => row.forEach((text, x) => {
  scene.rect(x * 236, y * 76, 234, 74);
  scene.text(x * 236 + 10, y * 76 + 14, text);
}));
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Show how a backstage reference reaches the frontstage confirmation. Wrap long entries explicitly and resize the cells before adding more text.
