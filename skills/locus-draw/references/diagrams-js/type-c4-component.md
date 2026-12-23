# C4 component in JavaScript

## When to use it

Show how components collaborate within a running container and where that
container sits in its system. Give each component a short responsibility,
place external dependencies beyond the system boundary, and apply [architecture craft](../composition-types/craft-architecture.md) for boundary and edge hygiene.

## Related types

Use [C4 container](type-c4-container.md) for runtime units of a system. Use
[sequence](type-sequence.md) when successive messages or returns carry the
meaning.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
const frame = { dashed: true, roughness: 0, roundness: null, color: "#444444" };
const type = { family: 2, align: "center", size: 15, color: "#111111" };
scene.rect(0, 0, 304, 236, frame);
scene.text(0, 12, "Notification Service\n[system]", { ...type, width: 304 });
scene.rect(18, 64, 268, 154, frame);
scene.text(18, 74, "Notification Worker\n[container]", { ...type, width: 268 });
scene.rect(42, 130, 220, 68, { ...frame, dashed: false, backgroundColor: "#85BBF0" });
scene.text(42, 144, "«component»\nDelivery Adapter", { ...type, width: 220 });
scene.rect(518, 130, 172, 68, { ...frame, dashed: false, backgroundColor: "#576B7D" });
scene.text(518, 144, "«external_system»\nSMS Gateway", { ...type, color: "#FFFFFF", width: 172 });
scene.arrow([[262, 164], [518, 164]], { color: "#52647A", endArrowhead: "triangle" });
scene.text(310, 118, "Sends content\n[HTTPS]", { ...type, width: 202 });
scene.write("components.excalidraw");
```

## Limits

Manual composition requires clearance for both dashed boundaries. Keep the protocol and action clear of their edges. Group the component labels with the frame when binding arrows. The [PlantUML route](../diagrams-plantuml/type-c4-component.md) calculates the boundary geometry.
