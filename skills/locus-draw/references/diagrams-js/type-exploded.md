# Exploded axonometric in JavaScript

## When to use it

Show how the parts of one assembly fit together. Separate the parts along a
single axis and use parallel guides to show how they align. Shaded faces
show thickness, and a horizontal leader names each part.

## Related types

Use a [layer stack](type-layers.md) for logical tiers. Use an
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

## Limits

The example uses manual composition for two rectangular slabs. Each part
groups three faces and a label. After editing dimensions, recalculate the
shared corners and check label positions. Rounded corners, cavities and
assembly animation require additional geometry.
