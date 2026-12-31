# C4 component in JavaScript

## When to use it

Show who works inside one container. Give each component a short
responsibility and technology. Mark unknowns. Keep other runtimes outside the container and place external systems beyond
the system boundary. For changes, [trace the affected routes](../composition-types/craft-architecture.md#component-changes)
and [place the changed route first](layout.md#custom-composition). Give all
components [one measured frame size](style.md#standard-c4-cards).

## Related types

Return to [containers](type-c4-container.md) for runtime boundaries.
For [C4 Code](type-uml-class.md), open only Message Formatter.
For [C4 Dynamic](type-sequence.md), reuse the worker components in one scenario.
[Choose the level and check the series](../composition-types/c4-review.md).

## Minimal source

```js
import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene();
const frame = { dashed: true, roughness: 0, roundness: null, color: "#444444" };
const type = { family: 2, align: "center", size: 15, color: "#111111" };
scene.text(0, -40, "Notification Worker · C4 components", { ...type, width: 360, size: 19 });
scene.rect(0, 0, 360, 618, frame);
scene.text(0, 12, "Notification Service\n[system]", { ...type, width: 360 });
scene.rect(18, 64, 324, 536, frame);
scene.text(18, 74, "Notification Worker\n[container]", { ...type, width: 324 });

function component(id, y, title, responsibility) {
  const box = scene.rect(64, y, 232, 100, { ...frame, dashed: false, backgroundColor: "#85BBF0" });
  box.id = id;
  const label = scene.text(64, y + 14, "«component»\n" + title + "\n[Technology unconfirmed]\n" + responsibility, { ...type, width: 232 });
  return scene.group([box, label]).withBindingTarget(box);
}
const job = component("job-input", 134, "Job Input", "Receives the message");
const formatter = component("message-formatter", job.bounds.bottom + 70, "Message Formatter", "Prepares content");
const adapter = component("delivery-adapter", formatter.bounds.bottom + 70, "Delivery Adapter", "Sends content");
const box = scene.rect(84, 704, 192, 86, { ...frame, dashed: false, backgroundColor: "#576B7D" });
box.id = "sms-gateway";
const label = scene.text(84, 719, "«external_system»\nSMS Gateway\nDelivers text messages",
  { ...type, color: "#FFFFFF", width: 192 });
const gateway = scene.group([box, label]).withBindingTarget(box);
const down = { from: "bottom", to: "top", bindings: true, color: "#52647A" };
for (const [from, to] of [[job, formatter], [formatter, adapter], [adapter, gateway]]) {
  const { arrow } = layout.connectRouted(scene, from, to, down);
  arrow.endArrowhead = "triangle";
  arrow.roughness = 0;
}
scene.text(188, 260, "Passes message", { ...type, width: 132 });
scene.text(188, 430, "Passes content", { ...type, width: 132 });
scene.text(188, 642, "Sends content\n[HTTPS]", { ...type, width: 132 });
const path = [job, formatter, adapter, gateway];
for (const [i, step] of path.entries()) {
  if (i && step.bounds.top <= path[i - 1].bounds.bottom) throw new Error("Check delivery order");
}
scene.text(0, 810, "Key · Dashes = scope · Blue = component\nGrey = external system · Arrow = handoff\nSMS = short message service · HTTPS = secure web protocol",
  { ...type, width: 360, size: 14 });
scene.write("components.excalidraw");
```

## Limits

Manual composition requires clearance for both dashed boundaries. Keep the protocol and action clear of their edges. Group the component labels with the frame when binding arrows.
