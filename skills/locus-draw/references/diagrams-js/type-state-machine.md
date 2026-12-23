# State machine in JavaScript

## When to use it

Show how one subject changes over its lifetime. Draw each event or guard by its arrow, keep the return transition distinct from the forward path, and apply [state machine craft](../composition-types/craft-state-machine.md) for noun-state naming, composite states, and fan-in rules.

## Related types

Use a [branching process](type-branching-process.md) for the order of work across activities. Use [sequence](type-sequence.md) for messages exchanged by several participants.

## Minimal source

```js
import { Scene, layout, nodeCard } from "@locus-forge/locus-draw";

const scene = new Scene({ style: "handwritten", seed: 19 });
const dot = scene.ellipse(24, 46, 20, 20, {
  color: "#1e293b", backgroundColor: "#1e293b", fillStyle: "solid",
});
const start = scene.group([dot]).withBindingTarget(dot);
const draft = nodeCard(scene, {
  id: "draft", title: "Draft", x: 104, y: 24, width: 156, align: "center",
});
const published = nodeCard(scene, {
  id: "published", title: "Published", color: "added", x: 468, y: 24, width: 168, align: "center",
});

layout.connectRouted(scene, start, draft.block, { from: "right", to: "left", bindings: true });
layout.connectRouted(scene, draft.block, published.block, {
  from: "right", to: "left", label: "Approve [checks passed]", bindings: true,
});
layout.connectRouted(scene, published.block, draft.block, {
  from: "bottom", to: "bottom", path: "outer", outerSide: "bottom",
  dashed: true, label: "Reopen", bindings: true,
});
scene.write("state-machine.excalidraw");
```

## Limits

This is manual composition for one flat lifecycle. Endpoints stay bound, while transition labels remain separate text elements—adjust label positions if a transition moves in the editor. The [PlantUML pair](../diagrams-plantuml/type-state-machine.md) uses native state notation and lays out composite states automatically.
