# Story map in JavaScript

## When to use it

Which stories complete the first release of a booking journey? Activities with a first-release cut.

## Related types

Use [PlantUML for this view](../diagrams-plantuml/type-story-map.md) when the text notation fits the source. Check [other diagram types](../composition-types/index.md) if the reader’s question changes.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
const rows = [["Release / activity", "Find", "Book", "Confirm"], ["First release", "Search by date", "Book one place", "Receive email"]];
rows.forEach((row, y) => row.forEach((text, x) => {
  scene.rect(x * 236, y * 76, 234, 74);
  scene.text(x * 236 + 10, y * 76 + 14, text);
}));
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. The release cut is a boundary across all activities. Wrap long entries explicitly and resize the cells before adding more text.
