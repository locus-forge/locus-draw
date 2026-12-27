# Axonometric plan in JavaScript

## When to use it

Show where rooms or work areas sit on one floor and what stands in them.
Project the whole floor at the same angle. Flat color distinguishes adjacent
zones, and shaded sides show the height of furniture.

## Related types

Use an [exploded axonometric](type-exploded.md) to separate assembly parts
along an axis. Use a [nested diagram](type-nested.md) to show
containment without specifying positions on a floor.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
const project = (x, y, z) => [x - y, (x + y) / 2 - z];
for (const [name, x, fill] of [["Packing", 0, "#f1f5f9"], ["Intake", 96, "#dcfce7"]]) {
  const corners = [[x, 0], [x + 96, 0], [x + 96, 72], [x, 72]]
    .map(([px, py]) => project(px, py, 0));
  const floor = scene.line([...corners, corners[0]]);
  floor.backgroundColor = fill;
  floor.roughness = 0;
  const label = scene.text(...project(x + 24, 36, 0), name, { size: 14 });
  scene.group([floor, label]);
}
scene.write("axonometric-plan-minimal.excalidraw");
```

## Limits

The manual projection above draws two adjacent zones of equal depth.
If a width changes, recalculate the adjacent origin so the shared edge stays
aligned. Add furniture as separate projected faces. Check that each object
fits inside its zone and draw overlapping objects in depth order. Walls,
doors and multiple floors require additional geometry.
