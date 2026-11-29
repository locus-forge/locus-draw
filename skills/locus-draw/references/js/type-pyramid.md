# Pyramid and funnel in JavaScript

## When to use it

Use a ranked pyramid for ordered tiers with the foundation at the broad base.
Use a funnel for decreasing quantities. Read the funnel's count at the bottom
edge of each tier, where the leader meets the corresponding width.

## Related types

The [PlantUML pyramid](../plantuml/type-pyramid.md) shows the same reliability
ranks. Use a [Sankey](type-sankey.md) if the quantity splits and merges.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
const stages = [["Opened", 50], ["Started", 30], ["Activated", 15]];
let previous = stages[0][1];
for (const [index, [name, count]] of stages.entries()) {
  const y = index * 48;
  const top = [100 - previous, y];
  const tier = scene.line([
    top, [100 + previous, y], [100 + count, y + 48], [100 - count, y + 48], top,
  ]);
  Object.assign(tier, { roughness: 0, backgroundColor: "#dce8f1" });
  scene.line([[100 + count, y + 48], [170, y + 48]]).roughness = 0;
  scene.text(180, y + 38, `${name} · ${count}`, { family: 2, size: 16 });
  previous = count;
}
scene.write("funnel.excalidraw");
```

## Walk through the complete example

Read [draw-code.mjs](../../assets/types/pyramid/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1 | Imports Draw's editable scene builder. |
| 3–8 | Lists the PlantUML example's reliability tiers in order with their assigned widths. |
| 9–14 | Declares an independent activation example with measured user counts. |
| 16–24 | Selects the variant and output filename and sets the common grid, text color, and outline. |
| 26–34 | Constructs a centered trapezoid as a closed filled line with separately supplied top and bottom widths. |
| 36–40 | Writes an editable caption and centers it on the supplied position when requested. |
| 42–47 | Validates positive, non-increasing whole user counts for the funnel. |
| 48–50 | Sets a 200-pixel starting width and labels the funnel and its width encoding. |
| 51–59 | Uses the previous count at the top and current count at the bottom. Adjacent tiers share an edge. Each leader starts at the right end of the edge showing its count. |
| 60–68 | Draws the ranked pyramid with equal heights, gaps, widening tiers, and labels in PlantUML order. The rank widths come from the rank list. |
| 70 | Saves only the selected variant as an editable scene. |

## Limits

The script composes polygons, rules, and text manually. The pyramid's width
expresses rank. For the funnel, widths are proportional to positive whole
user counts in stage order. Equal counts keep the same width. Both variants
use a fixed tier height and work best with a few short labels. Re-run the
script after changing the data.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run:

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/pyramid/draw-code.mjs" pyramid.excalidraw
node "$skill_dir/assets/types/pyramid/draw-code.mjs" --funnel funnel.excalidraw
```

Open either scene in Excalidraw and export it as PNG.

[Source](../../assets/types/pyramid/draw-code.mjs) · [Ranked pyramid scene](../../assets/types/pyramid/draw-code.excalidraw)

![Reliability pyramid with tiers from Recovery to Prevention](../../assets/types/pyramid/draw-code.png)

[Quantitative funnel scene](../../assets/types/pyramid/funnel.excalidraw)

![Activation funnel from 100 users to 25](../../assets/types/pyramid/funnel.png)
