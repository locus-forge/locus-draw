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

## Walk through the complete example

Read [`draw-code.mjs`](../../assets/types/nested/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports `Scene`, `SCENE_EPOCH`, native binding validation, and the `layout` helpers. |
| 3–5 | Creates a deterministic handwritten scene on a white canvas and sets text colors. |
| 7–8 | Places the title and subtitle above the ownership containers. |
| 10–28 | Defines `serviceCard`, grouping a crisp rounded frame with its centered label and exposing the frame as the native binding target. |
| 30–45 | Creates `Checkout worker` and wraps it in the inner `Billing` section with `group: false` so the service card stays directly selectable. |
| 47–61 | Wraps `Billing` inside the outer `Commerce` boundary; `layout.section` automatically updates nested child bounds as the outer container shifts into place. |
| 63–79 | Creates `Tax service` inside the external `Partner` boundary to the right of `Commerce`. |
| 81–83 | Aligns `Partner` vertically so the request line from `Checkout worker` to `Tax service` runs strictly horizontal. |
| 85–95 | Connects `Checkout worker` to `Tax service` across both boundaries with native bindings (`bindings: true`) and an inline `"tax quote"` label. |
| 97–98 | Validates all native Excalidraw arrow bindings and writes the editable scene. |

## Limits

Containment is spatial: setting `group: false` on enclosing `layout.section` frames keeps leaf service cards 1-click draggable in Excalidraw with live rubber-banding arrows, while moving an outer boundary box requires marquee-selecting it together with its nested children. The [PlantUML pair](../plantuml/type-nested.md) expresses the exact same `Commerce` / `Billing` / `Checkout worker` → `Partner` / `Tax service` ownership facts using native PlantUML packages.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run the script.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/nested/draw-code.mjs" nested-js.excalidraw
```

Open `nested-js.excalidraw` in Excalidraw or export a PNG with `await scene.export(outDir, { overwrite: true })`.

[Source](../../assets/types/nested/draw-code.mjs) · [Excalidraw scene](../../assets/types/nested/draw-code.excalidraw)

![Nested example](../../assets/types/nested/draw-code.png)
