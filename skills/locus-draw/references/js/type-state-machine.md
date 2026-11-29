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

## Walk through the complete example

Read [`draw-code.mjs`](../../assets/types/state-machine/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports the scene, routing and binding check APIs. |
| 3–6 | Sets the scene, text color and shared state centerline, then writes the title. |
| 8–15 | Uses a filled circle for entry and a ring with a center dot for completion. Binds to the outer circle. |
| 17–23 | Groups a frame and its label by state. The frame is the binding target and carries the state ID. |
| 25–30 | Places the initial marker, three states and final marker on one row with room for labels. |
| 32–34 | Joins the entry and forward chain with four straight bound arrows. |
| 35–38 | Routes Request changes from In review back to Draft below both states, using bottom ports. |
| 40–42 | Places the two forward labels above their lines and the return label below the return. |
| 43–44 | Checks native bindings and saves the scene. |

## Limits

This is manual composition for one flat lifecycle. Endpoints stay bound, while transition text has its own position. Move the text if a transition changes. The [PlantUML pair](../plantuml/type-state-machine.md) uses native state notation and places Request changes above the line.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run the script.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/state-machine/draw-code.mjs" state-machine-js.excalidraw
```

Open `state-machine-js.excalidraw` in Excalidraw and export it as PNG.

[Source](../../assets/types/state-machine/draw-code.mjs) · [Excalidraw scene](../../assets/types/state-machine/draw-code.excalidraw)

![State machine example](../../assets/types/state-machine/draw-code.png)
