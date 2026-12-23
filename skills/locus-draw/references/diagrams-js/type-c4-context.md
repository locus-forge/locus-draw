# C4 system context in JavaScript

## When to use it

Show a system in scope with its users and outside collaborators. Read from
the initiator through the system to the services it contacts. Apply [architecture craft](../composition-types/craft-architecture.md) for level choice, external-system disambiguation, and edge budgets.

## Related types

Use [C4 container](type-c4-container.md) to look inside the system. Use
[sequence](type-sequence.md) to trace calls and returns over time.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
const card = { roughness: 0, roundness: null };
const type = { family: 2, align: "center", size: 15, color: "#FFFFFF" };
scene.rect(0, 0, 126, 114, { ...card, backgroundColor: "#08427B" });
scene.text(0, 7, "«person»", { ...type, width: 126 });
scene.ellipse(54, 32, 18, 18, { color: "#FFFFFF", backgroundColor: "#FFFFFF", roughness: 0 });
scene.rect(44, 54, 38, 20, { backgroundColor: "#FFFFFF", color: "#FFFFFF", roughness: 0 });
scene.text(0, 82, "Visitor", { ...type, width: 126 });
scene.rect(330, 0, 208, 114, { ...card, backgroundColor: "#1168BD" });
scene.text(330, 32, "«system»\nPermit Portal", { ...type, width: 208 });
scene.arrow([[126, 57], [330, 57]], { color: "#52647A", endArrowhead: "triangle" });
scene.text(133, 29, "Submits visitor details", { ...type, width: 190, color: "#111111" });
scene.write("context.excalidraw");
```

## Limits

This example uses manual composition. The `c4.container` template only
models internal containers. New entities need measured widths, a free cell,
and routes and labels that clear their neighbors. The
[PlantUML pair](../diagrams-plantuml/type-c4-context.md) uses C4-PlantUML's built-in
person glyph and automatic layout.
