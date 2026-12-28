# Radar / Spider in JavaScript

## When to use it

Compare the profiles of several options across quantitative dimensions on a
common scale. Each spoke represents one dimension. Distance from the center
represents the score, and a closed line connects the scores for each option.

## Related types

Use a [polar chart](type-polar.md) to show independent measurements at angular
categories. Use a [bar chart](type-bar.md) when precise comparison
of individual values matters more than the overall profile.

## Minimal source

Save as `radar.mjs` in a project with Draw installed.

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
const dimensions = ["Speed", "Quality", "Capacity"];
const scores = [8, 5, 7];
const point = (index, value) => {
  const angle = -Math.PI / 2 + 2 * Math.PI * index / dimensions.length;
  const distance = 10 * value;
  return [120 + distance * Math.cos(angle), 140 + distance * Math.sin(angle)];
};
const outer = dimensions.map((_, i) => point(i, 10));
scene.line([...outer, outer[0]], { color: "#aeb9c8" });
dimensions.forEach((dimension, i) => {
  scene.line([[120, 140], outer[i]], { color: "#aeb9c8" });
  const [x, y] = point(i, 12);
  scene.text(x - 44, y - 10, dimension, { width: 88, align: "center" });
});
const vertices = scores.map((value, i) => point(i, value));
scene.line([...vertices, vertices[0]]);
scene.write("radar.excalidraw");
```

```sh
node radar.mjs
```

## Limits

The example manually composes one series with three dimensions. Supply
one finite score from 0 to 10 per dimension. Keep scores in the same order
as `dimensions`. Check the spacing of labels and the legend when adding
dimensions or another series.
