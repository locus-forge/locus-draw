# C4 system context in JavaScript

## When to use it

Show [one system](../composition-types/c4-review.md) with its people and outside collaborators. Leave protocols and implementation details out. Read from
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
scene.text(0, -46, "Permit Portal · C4 system context", { ...type, size: 20, width: 572, color: "#111111" });
scene.rect(0, 0, 156, 136, { ...card, backgroundColor: "#08427B" });
scene.text(0, 7, "«person»", { ...type, width: 156 });
scene.ellipse(69, 32, 18, 18, { color: "#FFFFFF", backgroundColor: "#FFFFFF", roughness: 0 });
scene.rect(59, 54, 38, 20, { backgroundColor: "#FFFFFF", color: "#FFFFFF", roughness: 0 });
scene.text(0, 82, "Visitor\nRequests a permit", { ...type, width: 156 });
scene.rect(364, 0, 208, 136, { ...card, backgroundColor: "#1168BD" });
scene.text(364, 38, "«system»\nPermit Portal\nProcesses requests", { ...type, width: 208 });
scene.arrow([[156, 68], [364, 68]], { ...card, color: "#52647A", endArrowhead: "triangle" });
scene.text(165, 40, "Submits visitor details", { ...type, width: 190, color: "#111111" });
scene.text(0, 154, "Key · Dark blue = person · Bright blue = system · Arrow = request",
  { ...type, width: 572, color: "#111111", size: 14 });
scene.write("context.excalidraw");
```

## Limits

This example uses manual composition with an unbound arrow. Group each card and bind the arrow if the cards need to move. The `c4.container` template only
models internal containers. New entities need measured widths, a free cell,
and routes and labels that clear their neighbors.
