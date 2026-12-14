# Kanban in JavaScript

## When to use it

Which work is blocked or at the work-in-progress limit? Dated snapshot with WIP limits and a blocker.

## Related types

Use [PlantUML for this view](../diagrams-plantuml/type-kanban.md) when the text notation fits the source. Check [other diagram types](../composition-types/index.md) if the reader’s question changes.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
const rows = [["Ready (2)", "Active (2 / 2)", "Review (1 / 2)"], ["Export log", "Update parser", "Confirm totals"]];
rows.forEach((row, y) => row.forEach((text, x) => {
  scene.rect(x * 236, y * 76, 234, 74);
  scene.text(x * 236 + 10, y * 76 + 14, text);
}));
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Blocked work counts toward the active limit. Wrap long entries explicitly and resize the cells before adding more text.
