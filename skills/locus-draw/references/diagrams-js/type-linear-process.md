# Linear process in JavaScript

## When to use it

Show a fixed order of actions. Use one row or column for an uninterrupted
short path, make the entry and result easy to distinguish, and apply [flowchart and workflow craft](../composition-types/craft-flowchart.md) for rich workflow cards and grouping restraint.

## Related types

Use a [branching process](type-branching-process.md) for outcome-dependent
work. Use a [staged process](type-staged-process.md) for a stage axis shared
by several owners.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
const actions = ["Record name", "Allocate badge", "Hand badge over"];
actions.forEach((title, index) => {
  const x = 180 * index;
  scene.rect(x, 0, 148, 52);
  scene.text(x + 10, 16, title);
  if (index > 0) scene.arrow([[x - 32, 26], [x, 26]]);
});
scene.write("linear.excalidraw");
```

## Limits

The example manually composes one row. Keep enough spacing for the
next card or shorten a caption before adding width. For longer data-driven
flows, see [tree and process layout](layout.md#tree-layout-and-data-only-specs).
The [PlantUML pair](../diagrams-plantuml/type-linear-process.md) lets PlantUML size the
rectangles and uses a rectangular arrival node.
