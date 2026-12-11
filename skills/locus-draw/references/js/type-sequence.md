# Sequence in JavaScript

## When to use it

Give each participant a lifeline and place ordered calls, returns, self-messages,
and optional phase dividers in successive time rows. Use `sequence.interaction`
for bounded traces and ordered end-to-end handoffs without drawing a sparse grid.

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

## Walk through the complete example

Read [`draw-code.mjs`](../../assets/types/sequence/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports the strict template builder. |
| 3–6 | Opens a sequence spec with its template, title, and participant list. |
| 7–10 | Declares Client, Reservation API and Inventory in the required left-to-right order. |
| 11–12 | Starts the chronological list with the client request to Reservation API. |
| 13 | Adds the call from Reservation API to Inventory to hold a seat. |
| 14 | Returns the hold token from Inventory to Reservation API. |
| 15 | Calls Inventory again with the token to confirm the hold. |
| 16 | Returns confirmation to Reservation API. |
| 17 | Returns the reservation number to the original Client. |
| 18–19 | Ends the ordered trace and closes the spec. |
| 21–22 | Builds with a fixed seed and stops with the returned diagnostics if the spec fails. |
| 23–24 | Prints any diagnostics from a successful build and saves the scene. |

## Limits

The [template](../semantic-templates.md#sequenceinteraction-ordered-calls-and-returns)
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
the [PlantUML route](../plantuml/type-sequence.md) for richer sequence notation
such as alternatives and loops, subject to transfer support.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run the script.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/sequence/draw-code.mjs" sequence-js.excalidraw
```

Open `sequence-js.excalidraw` in Excalidraw and export it as PNG.

[Source](../../assets/types/sequence/draw-code.mjs) · [Excalidraw scene](../../assets/types/sequence/draw-code.excalidraw)

![Sequence example](../../assets/types/sequence/draw-code.png)
