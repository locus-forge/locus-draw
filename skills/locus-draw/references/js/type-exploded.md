# Exploded axonometric in JavaScript

## When to use it

Show how the parts of one assembly fit together. Separate the parts along a
single axis and use parallel guides to show how they align. Shaded faces
show thickness, and a horizontal leader names each part.

## Related types

Use a [layer stack](../plantuml/type-layers.md) for logical tiers. Use an
[axonometric plan](type-axonometric-plan.md) to show the placement of objects
in a space.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
const project = (x, y, z) => [x - y, (x + y) / 2 - z];
for (const [name, base] of [["Base", 0], ["Cover", 70]]) {
  const top = base + 10;
  const face = (fill, points) => {
    const corners = points.map(([x, y, z]) => project(x, y, z));
    const shape = scene.line([...corners, corners[0]]);
    shape.backgroundColor = fill;
    shape.roughness = 0;
    return shape;
  };
  const left = face("#dbe4ed", [[0, 36, top], [60, 36, top], [60, 36, base], [0, 36, base]]);
  const right = face("#bfcbd9", [[60, 36, top], [60, 0, top], [60, 0, base], [60, 36, base]]);
  const surface = face("#f1f5f9", [[0, 0, top], [60, 0, top], [60, 36, top], [0, 36, top]]);
  const label = scene.text(76, 12 - base, name, { size: 16 });
  scene.group([left, right, surface, label]);
}
scene.write("exploded-minimal.excalidraw");
```

## Walk through the complete example

Read [the sensor enclosure source](../../assets/types/exploded/draw-code.mjs)
with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports the public scene builder. |
| 3–8 | Lists parts from tray to lid. Each row gives a centered rectangular footprint, a thickness and the top, left and right fills. Green singles out the sensor board. |
| 10–15 | Sets reproducible scene IDs and colors. Projects model points with a horizontal difference, half the horizontal sum, and an upward height offset. Uses the largest projected footprint height plus 20 units between layers so the front of one part clears the back of the next. |
| 17–22 | Accumulates each part's base and top elevations. The next base sits one gap above the current top. |
| 24–33 | Takes the half-dimensions of the common footprint and projects opposite lateral corners at the tray top and lid base. The two dashed guides paint behind the parts. |
| 35–40 | Closes a line through its first point, fills it, and uses straight strokes to make an editable face. |
| 42–49 | Projects the four top corners and the three visible bottom corners of each part from its half-dimensions and elevations. |
| 50–54 | Builds the sides and top from shared vertices. Different fills show which way each face points. |
| 56–62 | Anchors a horizontal leader at mid-thickness on the right edge. Places the label in a common column and groups it with the part's faces and leader. |
| 64–67 | Places the title above the tallest part and writes the scene to the requested filename. |

## Limits

This example manually composes shapes for centered rectangular slabs, one per
level, with a vertical explosion. The tray is a solid slab in this illustration.
Rounded corners, cavities, and assembly animation require additional geometry.
After editing part dimensions, run the source to recalculate shared edges,
guides, and leaders. Excalidraw stores the resulting lines and text as a group
per part.

The PlantUML DOT probe transferred nine editable faces, but required explicit
vertices and leader endpoints. The JavaScript example derives those positions
from part dimensions and order.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run the
bundled source.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/exploded/draw-code.mjs" exploded.excalidraw
```

Open `exploded.excalidraw` in Excalidraw and choose **Export image → PNG**.

[Source](../../assets/types/exploded/draw-code.mjs) · [Excalidraw scene](../../assets/types/exploded/draw-code.excalidraw)

![Exploded sensor enclosure](../../assets/types/exploded/draw-code.png)
