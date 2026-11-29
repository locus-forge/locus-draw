# Axonometric plan in JavaScript

## When to use it

Show where rooms or work areas sit on one floor and what stands in them.
Project the whole floor at the same angle. Flat color distinguishes adjacent
zones, and shaded sides show the height of furniture.

## Related types

Use an [exploded axonometric](type-exploded.md) to separate assembly parts
along an axis. Use a [nested diagram](../plantuml/type-nested.md) to show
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

## Walk through the complete example

Read [the fulfillment floor source](../../assets/types/axonometric-plan/draw-code.mjs)
with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports the public scene builder. |
| 3–10 | Declares two strips of equal depth and their widths. Intake owns a bench with coordinates measured from the zone origin. |
| 12–14 | Sets reproducible scene IDs and uses the same 2:1 projection as the exploded example. Height moves a point upward without changing its screen x coordinate. |
| 16–19 | Projects four corners of a rectangle at a given elevation. |
| 21–26 | Closes and fills an editable line with straight edges. |
| 28–36 | Reuses the outline at the top and base to build three faces. The top shares an edge with each side, and the two sides share one vertical edge. |
| 38–43 | Centers horizontal text on a projected anchor using its measured width and height. |
| 45–46 | Sums the zone widths and builds the floor slab with its walkable surface at height zero. |
| 48–51 | Projects each zone onto the slab. Starts its edit group with the floor shape. |
| 52–56 | Rejects an object whose footprint extends beyond its zone. |
| 57–63 | Translates the local object x to a floor coordinate, builds the object from floor to roof, and centers its tag on the roof. Puts the object group inside the zone group. |
| 64–67 | Places the zone tag over open floor and groups the zone. Advances by this zone's width, so the next zone starts at the shared edge. |
| 69–70 | Adds the floor title and writes the scene to the requested filename. |

## Limits

This example manually composes adjacent rectangular zones of equal depth and
a rectangular bench on one slab. Use positive dimensions and place tags where
they fit. The example checks zone containment and draws objects in source
order. Multiple objects with overlapping projections need an explicit depth
order. Walls, doors, and multiple floors require additional geometry.

The PlantUML DOT probe transferred the two zones and the bench faces from
explicit polygons. Here, changing a zone width recalculates the shared edge
and carries the bench with its zone on the next run.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run the
bundled source.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/axonometric-plan/draw-code.mjs" axonometric-plan.excalidraw
```

Open `axonometric-plan.excalidraw` in Excalidraw and choose **Export image → PNG**.

[Source](../../assets/types/axonometric-plan/draw-code.mjs) · [Excalidraw scene](../../assets/types/axonometric-plan/draw-code.excalidraw)

![Axonometric fulfillment floor](../../assets/types/axonometric-plan/draw-code.png)
