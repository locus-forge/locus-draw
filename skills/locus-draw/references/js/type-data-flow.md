# Data flow in JavaScript

## When to use it

Show a payload leaving a source, changing at a transform, and reaching
storage or another consumer. Keep deliveries from the transform visibly
distinct from reads from the store.

## Related types

Use a [linear process](type-linear-process.md) for a series of actions,
or [sequence](type-sequence.md) for the timing of a protocol exchange.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
const nodes = ["Sensor Hub", "Normalizer", "Reading Store"];
nodes.forEach((title, index) => {
  const x = index * 252;
  scene.rect(x, 0, 130, 60, { color: index === 2 ? "#1e40af" : "#475569" });
  scene.text(x + 9, 12, title, { size: 16 });
});
scene.text(513, 34, "Persistent storage", { size: 13 });
scene.arrow([[130, 30], [252, 30]]);
scene.text(142, 9, "Raw samples", { size: 14 });
scene.arrow([[382, 30], [504, 30]]);
scene.text(388, 9, "Calibrated readings", { size: 13 });
scene.write("data-flow.excalidraw");
```

## Walk through the complete example

Read [`draw-code.mjs`](../../assets/types/data-flow/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports scene, route, and verification APIs for manual composition. |
| 3–11 | Defines a repeatable white scene, text and role colors, grid spacing, and collections for cards and transfers. |
| 13 | Writes the air monitoring title. |
| 15–21 | Makes a fixed-height frame centered in its column and row. The optional colors distinguish different data roles. |
| 22–30 | Centers the name and, when supplied, adds a measured second line explaining the role. |
| 31–33 | Groups frame and text, binds to the frame, and registers the block and its bounds by ID. |
| 35–36 | Places the Sensor Hub and the calibrating Normalizer. |
| 37–39 | Names Reading Store as persistent storage and uses a separate border and fill for it. |
| 40–41 | Places Dashboard on the main row and offsets Alert Service by half a column on the next row. |
| 43–55 | Connects two cards by ID with bound endpoints, explicit payload labels, and caller-supplied ports, path and label width. Saves arrow points and label bounds for checks. |
| 57–59 | Sends Raw samples from Sensor Hub to Normalizer. |
| 60–62 | Sends Calibrated readings from Normalizer to Reading Store. |
| 63–65 | Labels Dashboard as the reader of stored readings. The arrow follows the data from Reading Store to Dashboard. |
| 66–68 | Routes Threshold events from Normalizer to Alert Service with an elbow. The branch never goes through the store. |
| 70–72 | Checks card and edge geometry and valid bindings, then writes to the passed or default path. |

## Limits

This is manual composition with a labeled rectangular storage card. The
[PlantUML pair](../plantuml/type-data-flow.md) uses a cylinder and places the
alert branch above the chain. Keep the payload labels and edge direction
when moving a node or extending a route.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run the script.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/data-flow/draw-code.mjs" data-flow-js.excalidraw
```

Open `data-flow-js.excalidraw` in Excalidraw and export it as PNG.

[Source](../../assets/types/data-flow/draw-code.mjs) · [Excalidraw scene](../../assets/types/data-flow/draw-code.excalidraw)

![Data flow example](../../assets/types/data-flow/draw-code.png)
