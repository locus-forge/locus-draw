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

## Walk through the complete example

Read [draw-code.mjs](../../assets/types/sankey/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1 | Imports Draw's editable scene builder. |
| 3–8 | Declares the expected total and each branch's incoming and outgoing minutes. The sum function totals either side. |
| 10–14 | Requires each quantity to be a positive safe integer. |
| 15–23 | Checks the split, the merge, and every branch. Each error names the imbalance and its quantities. |
| 25–33 | Sets the seed, the common scale, and the three columns. The branch stack gets room for captions above its bars. |
| 35–44 | Samples the top edge of a cubic Bézier whose two controls share the horizontal midpoint. The curve approaches both bars horizontally. |
| 45–48 | Offsets the lower edge by the scaled amount and reverses it to close one filled, editable line. |
| 50–59 | Measures and aligns captions and builds the solid, square-cornered node bars. |
| 61–72 | Stacks the ribbons in branch order at both ends. The offsets reserve exactly the height each ribbon uses. Rejects bands thinner than four pixels and records placements for the branch bars. |
| 74–85 | Adds the title, stage labels, bars, and captions with the values in minutes. |
| 87 | Writes the scene to the supplied path or the default filename. |

## Limits

The script composes three columns manually for one split, a small list of
parallel branches with distinct IDs, and one merge. Use positive whole
minutes and short labels. Re-run the source after changing values. Shapes
and captions remain individually editable in Excalidraw.

The PlantUML DOT probe transferred filled ribbons with hand-authored paths.
The JavaScript route calculates their thickness and positions from the data.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run:

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/sankey/draw-code.mjs" sankey.excalidraw
```

Open `sankey.excalidraw` in Excalidraw and export it as PNG.

[Source](../../assets/types/sankey/draw-code.mjs) · [Excalidraw scene](../../assets/types/sankey/draw-code.excalidraw)

![Sankey example](../../assets/types/sankey/draw-code.png)
