# Polar chart in JavaScript

## When to use it

Show one measurement per category when the clockwise order matters, as with
time windows across a day. Each category has its own angle. The ray from
the center to the measurement's marker shows the value on a common scale.

## Related types

Use a [radar chart](type-radar.md) to compare several profiles across shared
dimensions. Use a [line chart](../diagrams-plantuml/type-line.md) for a sequence where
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

## Limits

This example manually composes one series with Draw's editable circles, lines
and text. The shared scale starts at zero. Supply a finite value from 0 through
100 or `null` for missing data. Zero and missing data both leave the category
spoke visible. Their labels distinguish the two states. The spacing is sized
for four short window labels. The PlantUML `polar` series probe failed to
parse. The fixed-position DOT probe preserved the rays with manually computed
endpoints.
