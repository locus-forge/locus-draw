# Sankey in JavaScript

## When to use it

Show where a measured quantity goes when it splits and merges. The thickness
of each ribbon uses the same scale as the bars it joins. Read the stages from
left to right.

## Related types

Use a [waterfall](type-waterfall.md) for sequential signed changes to a single
balance or a [data flow](type-data-flow.md) to name payloads and destinations.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
const amounts = [30, 10];
const total = amounts.reduce((sum, amount) => sum + amount, 0);
const bar = (x, y, height) => {
  const node = scene.rect(x, y, 12, height);
  Object.assign(node, { roughness: 0, roundness: null, backgroundColor: "#20384d" });
};
bar(0, 0, 2 * total);
let y = 0;
for (const [index, amount] of amounts.entries()) {
  const target = y + index * 30;
  const h = 2 * amount;
  const band = scene.line([[12, y], [165, target], [165, target + h], [12, y + h], [12, y]]);
  Object.assign(band, { roughness: 0, strokeColor: "#b5d0e5", backgroundColor: "#b5d0e5" });
  bar(165, target, h);
  scene.text(190, target, `${amount} min`);
  y += h;
}
scene.write("sankey.excalidraw");
```

## Limits

The script composes three columns manually for one split, a small list of
parallel branches with distinct IDs, and one merge. Use positive whole
minutes and short labels. Re-run the source after changing values. Shapes
and captions remain individually editable in Excalidraw.

The PlantUML DOT probe transferred filled ribbons with hand-authored paths.
The JavaScript route calculates their thickness and positions from the data.
