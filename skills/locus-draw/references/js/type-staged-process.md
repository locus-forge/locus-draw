# Staged process in JavaScript

## When to use it

Show the owners acting at ordered stages and a feedback path to an earlier
stage. Use `flow.band` when the stage and lane assignments are input data.
Name the artifact passed to another owner in the edge label.

## Related types

Use a [swimlane](type-swimlane.md) for bounded owner handoffs when transition
order alone determines the timeline. Use [sequence](type-sequence.md) when
the axis expresses message order.

## Minimal source

```js
import { buildDiagramSpec } from "@locus-forge/locus-draw";

const result = buildDiagramSpec({
  template: "flow.band",
  title: "Return repair",
  lanes: [{ id: "intake", label: "Intake" }, { id: "team", label: "Repair" }],
  stages: [{ id: "first", label: "1" }, { id: "second", label: "2" }],
  nodes: [
    { id: "receive", lane: "intake", stage: "first", type: "step", title: "Receive" },
    { id: "diagnose", lane: "team", stage: "second", type: "step", title: "Diagnose" },
  ],
  edges: [{ from: "receive", to: "diagnose", label: "Return ticket" }],
});
if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
result.scene.write("staged.excalidraw");
```

## Walk through the complete example

Read [`draw-code.mjs`](../../assets/types/staged-process/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports the strict builder. |
| 3–5 | Starts with Receive and Register in the Intake lane. Array order defines stage order. |
| 6–7 | Assigns Diagnose and Repair to the repair team in the next two stages. |
| 8 | Adds Inspect as a decision owned by Quality. |
| 9–11 | Returns to the repair team for Pack, then to Quality for the final Release. |
| 13–17 | Selects the band template and title, hides its legend, and supplies a width budget that retains one seven-stage band. |
| 18–22 | Declares the three owner lanes. Their order governs the rows. |
| 23 | Derives a numbered stage and stable stage ID from each array row. |
| 24–26 | Gives each node its own ID, lane and stage. Uses `step` unless a node specifies another type. |
| 27–31 | Connects the intake stages, hands the Return ticket to Repair, and sends the repaired item to inspection. |
| 32 | Labels the forward path from Inspect to Pack with Pass. |
| 33 | Sends the packed item to Release. |
| 34–36 | Labels the failure path and marks it as `feedback` back to Diagnose. Closes the spec. |
| 38–41 | Builds with a repeatable seed, refuses to write a failed result, reports diagnostics, and writes the scene. |

## Limits

The [template](../semantic-templates.md#flowband-banded-process-ribbon)
owns card widths, wrap placement, and ports. This example deliberately
keeps all stages on one band, so the PNG is wide and reports `ASPECT_RATIO`.
Inspect the image at full size. If it must fit a smaller surface, test the
wrapped geometry or use [manual composition](../javascript-layout.md).
The [PlantUML pair](../plantuml/type-staged-process.md) uses compact DOT cells
and a bottom return while preserving the same stage order and owners.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run the script.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/staged-process/draw-code.mjs" staged-process-js.excalidraw
```

Open `staged-process-js.excalidraw` in Excalidraw and export it as PNG.

[Source](../../assets/types/staged-process/draw-code.mjs) · [Excalidraw scene](../../assets/types/staged-process/draw-code.excalidraw)

![Staged process example](../../assets/types/staged-process/draw-code.png)
