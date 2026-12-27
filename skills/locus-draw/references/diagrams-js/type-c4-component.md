# C4 component in JavaScript

## When to use it

Show how components collaborate within a running container and where that
container sits in its system. Give each component a short responsibility,
keep other runtimes outside the container and place external systems beyond
the system boundary. For changes, [trace the affected routes](../composition-types/craft-architecture.md#component-changes)
and [place the changed route first](layout.md#custom-composition). Give all
components [one measured frame size](style.md#standard-c4-cards).

## Related types

Use [C4 container](type-c4-container.md) for runtime units of a system. Use
[sequence](type-sequence.md) when successive messages or returns carry the
meaning.

## Minimal source

```js
import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene();
const frame = { dashed: true, roughness: 0, roundness: null, color: "#444444" };
const type = { family: 2, align: "center", size: 15, color: "#111111" };
scene.rect(0, 0, 360, 430, frame);
scene.text(0, 12, "Notification Service\n[system]", { ...type, width: 360 });
scene.rect(18, 64, 324, 346, frame);
scene.text(18, 74, "Notification Worker\n[container]", { ...type, width: 324 });

function component(y, title, responsibility) {
  const box = scene.rect(64, y, 232, 90, { ...frame, dashed: false, backgroundColor: "#85BBF0" });
  const label = scene.text(64, y + 14, "«component»\n" + title + "\n" + responsibility, { ...type, width: 232 });
  return scene.group([box, label]).withBindingTarget(box);
}
const formatter = component(134, "Message Formatter", "Prepares content");
const adapter = component(formatter.bounds.bottom + 70, "Delivery Adapter", "Sends content");
const box = scene.rect(94, 516, 172, 68, { ...frame, dashed: false, backgroundColor: "#576B7D" });
const label = scene.text(94, 530, "«external_system»\nSMS Gateway", { ...type, color: "#FFFFFF", width: 172 });
const gateway = scene.group([box, label]).withBindingTarget(box);
const down = { from: "bottom", to: "top", bindings: true, color: "#52647A" };
layout.connectRouted(scene, formatter, adapter, down).arrow.endArrowhead = "triangle";
layout.connectRouted(scene, adapter, gateway, down).arrow.endArrowhead = "triangle";
scene.text(188, 248, "Passes content", { ...type, width: 132 });
scene.text(188, 450, "Sends content\n[HTTPS]", { ...type, width: 132 });
const path = [formatter, adapter, gateway];
for (const [i, step] of path.entries()) {
  if (i && step.bounds.top <= path[i - 1].bounds.bottom) throw new Error("Check delivery order");
}
scene.write("components.excalidraw");
```

## Limits

Manual composition requires clearance for both dashed boundaries. Keep the protocol and action clear of their edges. Group the component labels with the frame when binding arrows. The [PlantUML route](../diagrams-plantuml/type-c4-component.md) calculates the boundary geometry.
