# Branching process in JavaScript

## When to use it

Show a check, a decision with named guards, and the action reached by each
outcome. Trace the retry to the original check. Apply [flowchart and workflow craft](../composition-types/craft-flowchart.md) for card sizing, decision separation, and density limits.

## Related types

Use a [linear process](type-linear-process.md) without a choice. Use a
[swimlane](type-swimlane.md) when transfers between owners drive the story.
Use [recorded workflow routes](recorded-workflow-routes.md) when a changing run must show visit order, retry attempts, decision reasons, and whether the chosen next step has started.

## Minimal source

```js
import { Scene, layout, nodeCard } from "@locus-forge/locus-draw";

const scene = new Scene({ style: "handwritten", seed: 7 });
const check = nodeCard(scene, {
  id: "check", title: "Check address", bullets: ["Verify street and postal code"],
  x: 24, y: 36, width: 220,
});
const cy = Math.round(check.bounds.centerY);
const diamond = scene.diamond(304, cy - 48, 136, 96, { backgroundColor: "#eff6ff" });
const question = scene.text(324, cy - 12, "Valid?", { width: 96, align: "center", size: 17 });
const valid = scene.group([diamond, question]).withBindingTarget(diamond);
const dispatch = nodeCard(scene, { id: "dispatch", title: "Dispatch parcel", x: 528, y: cy - 26, width: 196 });
const fix = nodeCard(scene, { id: "fix", title: "Request correction", x: 262, y: cy + 104, width: 220 });

layout.connectRouted(scene, check.block, valid, { from: "right", to: "left", bindings: true });
layout.connectRouted(scene, valid, dispatch.block, {
  from: "right", to: "left", label: "Yes", labelWidth: 48, labelOnLine: true, bindings: true,
});
layout.connectRouted(scene, valid, fix.block, {
  from: "bottom", to: "top", label: "No", labelWidth: 48, labelOnLine: true, bindings: true,
});
layout.connectRouted(scene, fix.block, check.block, {
  from: "bottom", to: "bottom", path: "outer", outerSide: "bottom",
  label: "Retry", labelWidth: 64, labelOnLine: true, bindings: true,
});
scene.write("branching.excalidraw");
```

## Limits

This is manual composition with content-measured `nodeCard` steps and bound `layout.connectRouted` connectors (any custom fixed-point retry `scene.arrow` must be rerun from source if connected frames move).
`flow.swimlane` requires an acyclic graph.
