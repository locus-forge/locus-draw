# Radar / Spider in JavaScript

## When to use it

Compare the profiles of several options across quantitative dimensions on a
common scale. Each spoke represents one dimension. Distance from the center
represents the score, and a closed line connects the scores for each option.

## Related types

Use a [polar chart](type-polar.md) to show independent measurements at angular
categories. Use a [bar chart](../diagrams-plantuml/type-bar.md) when precise comparison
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

This example uses manual composition with Draw's editable line and
text primitives. Supply one finite score in the 0–10 range per dimension for
each series. The label and legend spacing are sized for the five dimensions
and two series shown. Reorder `dimensions` and rerun to move both series'
vertices with their labels. The PlantUML `line` series uses Cartesian axes.
The fixed-position DOT probe required recalculating polygon coordinates in
the source when the axes moved.
