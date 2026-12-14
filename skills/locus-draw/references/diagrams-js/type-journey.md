# User journey in JavaScript

## When to use it

At which stage does a customer need reassurance? Actions and qualitative sentiment by stage.

## Related types

Use [PlantUML for this view](../diagrams-plantuml/type-journey.md) when the text notation fits the source. Check [other diagram types](../composition-types/index.md) if the reader’s question changes.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
const rows = [["Stage", "Discover", "Reserve", "Arrive"], ["Action", "Compare visits", "Enter details", "Find desk"]];
rows.forEach((row, y) => row.forEach((text, x) => {
  scene.rect(x * 236, y * 76, 234, 74);
  scene.text(x * 236 + 10, y * 76 + 14, text);
}));
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Keep quotations aligned with their stages. Wrap long entries explicitly and resize the cells before adding more text.
