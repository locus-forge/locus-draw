# Polar chart in JavaScript

## When to use it

Show one measurement per category when the clockwise order matters, as with
time windows across a day. Each category has its own angle. The ray from
the center to the measurement's marker shows the value on a common scale.

## Related types

Use a [radar chart](type-radar.md) to compare several profiles across shared
dimensions. Use a [line chart](../plantuml/type-line.md) for a sequence where
the beginning and end are separate.

## Minimal source

Save as `polar.mjs` in a project with Draw installed.

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
const categories = [["North", 0], ["East", 4], ["South", 10], ["West", null]];
const center = [130, 130];
const radius = 75;
scene.ellipse(55, 55, 150, 150, { color: "#aeb9c8" });
categories.forEach(([label, value], i) => {
  const angle = -Math.PI / 2 + 2 * Math.PI * i / categories.length;
  const point = (r) => [center[0] + r * Math.cos(angle), center[1] + r * Math.sin(angle)];
  scene.line([center, point(radius)], { color: "#aeb9c8" });
  if (value !== null && value > 0) {
    scene.line([center, point(radius * value / 10)]);
  }
  const [x, y] = point(radius + 28);
  scene.text(x - 45, y - 9, `${label} ${value ?? "No data"}`, { size: 14, width: 90, align: "center" });
});
scene.write("polar.excalidraw");
```

```sh
node polar.mjs
```

## Walk through the complete example

Read [`draw-code.mjs`](../../assets/types/polar/draw-code.mjs). Demand is
expressed as a percentage of the daily peak, with zero at the center and
100 on the outer circle.

| Lines | What they do |
| --- | --- |
| 1 | Imports the public `Scene` composer from the installed package. |
| 3–8 | Defines the UTC windows in clockwise order. The data includes a measured zero, a positive value, the peak and an unavailable measurement. |
| 9–13 | Sets the shared maximum, ring count, outer radius and center coordinates. |
| 14–16 | Projects a radius and angle into canvas coordinates, computes tick values and scales measurements linearly to radii. |
| 18–25 | Creates a scene with repeatable element timestamps, defines styles and draws markers as fixed-size filled editable ellipses. |
| 26–27 | Centers the title and unit above the chart. |
| 29–32 | Draws one circle per positive tick with a smooth outline. |
| 33–40 | Spaces category angles evenly clockwise from the top and draws each full-radius spoke. A positive measurement adds a ray and endpoint marker. |
| 42–50 | Projects the category label beyond the outer circle and chooses its text anchor. The second line shows the measured value, including zero, or `No data`. |
| 52–59 | Draws the side ruler and places its numbered ticks with the same conversion used for the circles and rays. |
| 61–66 | Draws a sample ray and marker beside the legend label, then writes the scene to the requested path or the default file. |

## Limits

This example manually composes one series with Draw's editable circles, lines
and text. The shared scale starts at zero. Supply a finite value from 0 through
100 or `null` for missing data. Zero and missing data both leave the category
spoke visible. Their labels distinguish the two states. The spacing is sized
for four short window labels. The PlantUML `polar` series probe failed to
parse. The fixed-position DOT probe preserved the rays with manually computed
endpoints.

## Run the example

Run the script from a project with [Draw installed](../runtime.md#install-draw).

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/polar/draw-code.mjs" polar-js.excalidraw
```

Open `polar-js.excalidraw` in Excalidraw and export it as PNG. To change the
measurements or window order, copy the source into the consuming project,
edit it and run it again. This route requires Node.js and uses Excalidraw
for PNG export.

[Source](../../assets/types/polar/draw-code.mjs) · [Excalidraw scene](../../assets/types/polar/draw-code.excalidraw)

![Polar chart of demand by UTC window](../../assets/types/polar/draw-code.png)
