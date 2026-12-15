# Data flow in JavaScript

## When to use it

Show a payload leaving a source, changing at a transform, and reaching
storage or another consumer. Keep deliveries from the transform visibly
distinct from reads from the store.

## Related types

Use a [linear process](type-linear-process.md) for a series of actions,
or [sequence](type-sequence.md) for the timing of a protocol exchange.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
const nodes = ["Sensor Hub", "Normalizer", "Reading Store"];
nodes.forEach((title, index) => {
  const x = index * 252;
  scene.rect(x, 0, 130, 60, { color: index === 2 ? "#1e40af" : "#475569" });
  scene.text(x + 9, 12, title, { size: 16 });
});
scene.text(513, 34, "Persistent storage", { size: 13 });
scene.arrow([[130, 30], [252, 30]]);
scene.text(142, 9, "Raw samples", { size: 14 });
scene.arrow([[382, 30], [504, 30]]);
scene.text(388, 9, "Calibrated readings", { size: 13 });
scene.write("data-flow.excalidraw");
```

## Limits

This is manual composition with a labeled rectangular storage card. The
[PlantUML pair](../diagrams-plantuml/type-data-flow.md) uses a cylinder and places the
alert branch above the chain. Keep the payload labels and edge direction
when moving a node or extending a route.
