# Radar / Spider in JavaScript

## When to use it

Compare the profiles of several options across quantitative dimensions on a
common scale. Each spoke represents one dimension. Distance from the center
represents the score, and a closed line connects the scores for each option.

## Related types

Use a [polar chart](type-polar.md) to show independent measurements at angular
categories. Use a [bar chart](../plantuml/type-bar.md) when precise comparison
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

## Walk through the complete example

Read [`draw-code.mjs`](../../assets/types/radar/draw-code.mjs). Atlas and Birch
share the same 0–10 score scale. Their scores are keyed by dimension name so
the axis order can change independently.

| Lines | What they do |
| --- | --- |
| 1 | Imports the public `Scene` composer from the installed package. |
| 3–7 | Lists the clockwise dimensions and each series' name, color and scores. |
| 8–12 | Sets the shared scale limit, ring count, outer radius and center coordinates. |
| 13–17 | Spaces angles evenly clockwise from the top, projects radii into canvas coordinates, closes a path by repeating its first point, and computes tick values and score radii. |
| 19–23 | Creates a scene with repeatable element timestamps, defines grid and text styles, and centers the title. |
| 25–27 | Projects each nonzero tick along all axes and joins the points into a closed reference ring. |
| 28–36 | Draws each spoke and projects its label beyond the outer ring. The top label is centered and the side labels extend away from the plot. |
| 38–41 | Selects a solid or dashed stroke and places each series vertex by looking up the score for its current spoke. Closes the series path. |
| 42–46 | Spaces the legend entries below the plot and draws a sample of each stroke beside the series name. |
| 48–55 | Draws a reference ruler beside the plot. The ruler shares the first spoke’s top and center heights. Each labeled tick uses the same conversion as its ring. |
| 56 | Writes the editable scene to the requested path or the default file. |

## Limits

This example uses manual composition with Draw's editable line and
text primitives. Supply one finite score in the 0–10 range per dimension for
each series. The label and legend spacing are sized for the five dimensions
and two series shown. Reorder `dimensions` and rerun to move both series'
vertices with their labels. The PlantUML `line` series uses Cartesian axes.
The fixed-position DOT probe required recalculating polygon coordinates in
the source when the axes moved.

## Run the example

Run the script from a project with [Draw installed](../runtime.md#install-draw).

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/radar/draw-code.mjs" radar-js.excalidraw
```

Open `radar-js.excalidraw` in Excalidraw and export it as PNG. To change the
scores or their order, copy the source into the consuming project, edit it
and run it again. This route requires Node.js and uses Excalidraw for PNG export.

[Source](../../assets/types/radar/draw-code.mjs) · [Excalidraw scene](../../assets/types/radar/draw-code.excalidraw)

![Radar chart comparing Atlas and Birch](../../assets/types/radar/draw-code.png)
