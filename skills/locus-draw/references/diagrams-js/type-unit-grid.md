# Unit Grid in JavaScript

## When to use it

How much of one hundred audited tickets met their response target? One hundred equally sized units.

## Related types

Use [PlantUML for this view](../diagrams-plantuml/type-unit-grid.md) when the text notation fits the source. Check [other diagram types](../composition-types/index.md) if the reader’s question changes.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
for (let i = 0; i < 100; i++) scene.rect(i % 10 * 24, Math.floor(i / 10) * 24, 20, 20, { backgroundColor: i < 37 ? "#5888b5" : "#e5eaf0" });
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Fill ten cells per row in reading order. Each square represents one percentage point. Recalculate label positions if the domain changes.
