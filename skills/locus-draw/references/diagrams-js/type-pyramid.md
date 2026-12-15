# Pyramid and funnel in JavaScript

## When to use it

Use a ranked pyramid for ordered tiers with the foundation at the broad base.
Use a funnel for decreasing quantities. Read the funnel's count at the bottom
edge of each tier, where the leader meets the corresponding width.

## Related types

The [PlantUML pyramid](../diagrams-plantuml/type-pyramid.md) shows the same reliability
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

## Limits

The script composes polygons, rules, and text manually. The pyramid's width
expresses rank. For the funnel, widths are proportional to positive whole
user counts in stage order. Equal counts keep the same width. Both variants
use a fixed tier height and work best with a few short labels. Re-run the
script after changing the data.
