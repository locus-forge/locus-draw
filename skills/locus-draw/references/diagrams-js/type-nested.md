# Nested in JavaScript

## When to use it

Show which team and system own each service, and where a request leaves those nested boundaries. Compose inner containers first with `layout.section(...)`, wrap them in their outer boundary, and connect services across boundaries with natively bound arrows via `layout.connectRouted(...)`.

## Related types

Use a [C4 container diagram](type-c4-container.md) to explain execution technologies and external actors across a system, or a [file tree](type-file-tree.md) when the hierarchy represents folders and files on disk rather than ownership boundaries.

## Minimal source

```js
import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ style: "handwritten", seed: 7 });
const box = (x, y, text) => {
  const frame = scene.rect(x, y, 140, 48, { color: "#2563eb", backgroundColor: "#ffffff", fillStyle: "solid" });
  return scene.group([frame, scene.text(x + 10, y + 14, text, { width: 120, size: 15, align: "center" })]).withBindingTarget(frame);
};
const worker = box(0, 0, "Worker");
const billing = layout.section(scene, { title: "Billing", x: 0, y: 0, group: false, children: [worker] });
const commerce = layout.section(scene, { title: "Commerce", x: 24, y: 24, group: false, children: [billing] });
const partner = box(commerce.bounds.right + 120, worker.bounds.top, "Partner");
layout.connectRouted(scene, worker, partner, { from: "right", to: "left", bindings: true });
scene.write("nested.excalidraw");
```

## Limits

Containment is spatial: setting `group: false` on enclosing `layout.section` frames keeps leaf service cards 1-click draggable in Excalidraw with live rubber-banding arrows, while moving an outer boundary box requires marquee-selecting it together with its nested children. The [PlantUML pair](../diagrams-plantuml/type-nested.md) expresses the exact same `Commerce` / `Billing` / `Checkout worker` → `Partner` / `Tax service` ownership facts using native PlantUML packages.
