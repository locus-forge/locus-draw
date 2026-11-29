# Linear process in JavaScript

## When to use it

Show a fixed order of actions. Use one row or column for an uninterrupted
short path and make the entry and result easy to distinguish.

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

## Walk through the complete example

Read [`draw-code.mjs`](../../assets/types/linear-process/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports scene composition, route helpers, and the geometry and binding checks. |
| 3–9 | Selects the output, repeatable seed, palette, and horizontal spacing on a common centerline. |
| 11 | Writes the badge-registration title. |
| 13–18 | Declares the arrival followed by recording the name, allocating a badge, registering its number, and handing it over. |
| 19–22 | Maps array order to grid columns and computes centered frame bounds from the per-action width. |
| 23–29 | Uses an oval for arrival and emphasizes the result. Gives every frame a stable ID and clean strokes. |
| 30–36 | Places a centered label in each frame with room for its explicit line break. |
| 37–39 | Groups the label with its frame and uses that frame for connector binding. |
| 41–42 | Walks the actions after the first and finds each previous action. |
| 43–49 | Joins the previous card's right port to the current card's left port with a straight bound arrow. |
| 50–52 | Sets a clean line and records the edge's checked geometry. |
| 53–55 | Checks the route and card fit, validates bindings, and saves the scene. |

## Limits

The example manually composes one row. Keep enough spacing for the
next card or shorten a caption before adding width. For longer data-driven
flows, see [tree and process layout](../javascript-layout.md#tree-layout-and-data-only-specs).
The [PlantUML pair](../plantuml/type-linear-process.md) lets PlantUML size the
rectangles and uses a rectangular arrival node.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run the script.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/linear-process/draw-code.mjs" linear-process-js.excalidraw
```

Open `linear-process-js.excalidraw` in Excalidraw and export it as PNG.

[Source](../../assets/types/linear-process/draw-code.mjs) · [Excalidraw scene](../../assets/types/linear-process/draw-code.excalidraw)

![Linear process example](../../assets/types/linear-process/draw-code.png)
