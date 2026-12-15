# State machine in JavaScript

## When to use it

Show how one subject changes over its lifetime. Draw each event or guard by its arrow and keep the return transition distinct from the forward path.

## Related types

Use a [branching process](type-branching-process.md) for the order of work across activities. Use [sequence](type-sequence.md) for messages exchanged by several participants.

## Minimal source

```js
import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene();
const draft = scene.rect(0, 0, 116, 48);
const published = scene.rect(350, 0, 116, 48);
const draftLabel = scene.text(12, 13, "Draft", { size: 18 });
const publishedLabel = scene.text(362, 13, "Published", { size: 18 });
const from = scene.group([draft, draftLabel]).withBindingTarget(draft);
const to = scene.group([published, publishedLabel]).withBindingTarget(published);
layout.connect(scene, from, to, {
  from: "right", to: "left", path: "straight", bindings: true,
});
scene.text(125, 0, "Approve [checks passed]", { size: 16 });
scene.write("state-machine.excalidraw");
```

## Limits

This is manual composition for one flat lifecycle. Endpoints stay bound, while transition text has its own position. Move the text if a transition changes. The [PlantUML pair](../diagrams-plantuml/type-state-machine.md) uses native state notation and places Request changes above the line.
