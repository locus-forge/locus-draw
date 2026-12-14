# Axonometric plan in JavaScript

## When to use it

Show where rooms or work areas sit on one floor and what stands in them.
Project the whole floor at the same angle. Flat color distinguishes adjacent
zones, and shaded sides show the height of furniture.

## Related types

Use an [exploded axonometric](type-exploded.md) to separate assembly parts
along an axis. Use a [nested diagram](../diagrams-plantuml/type-nested.md) to show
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

This example manually composes adjacent rectangular zones of equal depth and
a rectangular bench on one slab. Use positive dimensions and place tags where
they fit. The example checks zone containment and draws objects in source
order. Multiple objects with overlapping projections need an explicit depth
order. Walls, doors, and multiple floors require additional geometry.

The PlantUML DOT probe transferred the two zones and the bench faces from
explicit polygons. Here, changing a zone width recalculates the shared edge
and carries the bench with its zone on the next run.
