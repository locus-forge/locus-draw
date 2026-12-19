# Sequence in JavaScript

## When to use it

Give each participant a lifeline and place ordered calls, returns, self-messages,
and optional phase dividers in successive time rows. Use `sequence.interaction`
for bounded traces and ordered end-to-end handoffs without drawing a sparse grid.

Use filled dots for individual contacts and a solid stroke on the lifeline
for one exchange. Keep open arrowheads short so the tip and the contact
remain distinct. The [template defaults](semantic-templates.md#sequenceinteraction-ordered-calls-and-returns)
apply when building a new scene.

For a step such as “Check both files”, give the message the same `from`
and `to` participant. Put the filenames in a note whose `message` is that
step’s ID. The template numbers calls and replies automatically, including
self-messages. A note explains a step without adding another number.

In a custom scene, `layoutSequence` supplies the path. Pass every point
in `edgeGeometry` to the arrow, offset by the path origin. Keeping only the
endpoints loses the bend and can hide a self-message on the lifeline.
The caller draws the numbers, notes and contact marks. For a custom straight
message longer than 64 units, add a point 32 units from each end on the
same line. Set `roundness: null` and `endArrowhead: "arrow"`. The final segment
limits the open tip to 16 units in Excalidraw 0.18.1. The matching first
segment keeps the caption centered if the arrow later receives bound text.
Keep the middle point of an offset caption and all corners of a self-message.

## Related types

Use a [swimlane](type-swimlane.md) for activities and ownership rather than
ordered messages. Use a [staged process](type-staged-process.md) only when
distinct owners act across a dense multi-lane matrix rather than a linear handoff
trace. Use a [data flow](type-data-flow.md) to emphasize transformation and
storage.

## Minimal source

```js
import { buildDiagramSpec } from "@locus-forge/locus-draw";

const result = buildDiagramSpec({
  template: "sequence.interaction",
  title: "Reservation exchange",
  participants: [{ id: "client", name: "Client" }, { id: "api", name: "Reservation API" }],
  messages: [
    { id: "reserve", from: "client", to: "api", label: "Reserve seat", kind: "call" },
    { id: "number", from: "api", to: "client", label: "Reservation number", kind: "return" },
  ],
});
if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
result.scene.write("sequence.excalidraw");
```

## Limits

The [template](semantic-templates.md#sequenceinteraction-ordered-calls-and-returns)
allows 2–6 participants, 1–18 messages (including self-messages), 0–12 right-rail
notes, and 0–8 `phases` dividers. It arranges lifelines, phase bands, and line
styles from participant order, message order, and `kind`. `buildDiagramSpec`
emits a `LOW_READABILITY_SCALE` warning when authored `13 px` message labels or
`12 px` notes scale below `9.5 px` at `1280 px` against the fitted HTML/SVG
frame (including default export padding); call
`inspectSceneQuality(result.scene, { targetDisplayWidth })` on the built scene
(or its `toObject()` / `toSnapshot()` copy) to verify fitted message and note
readability at any intended viewing width (such as `728 px` or `1280 px`). Raw
reloaded `.excalidraw` JSON omits in-memory metadata and falls back to the
generic content-bounds check. The message arrows are editable and unbound. Use
the [PlantUML route](../diagrams-plantuml/type-sequence.md) for richer sequence notation
such as alternatives and loops, subject to transfer support.
