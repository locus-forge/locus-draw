# Staged process in JavaScript

## When to use it

Default end-to-end linear processes, handoffs, and quality gates to
[sequence](type-sequence.md) (`sequence.interaction` or PlantUML `sequence`).
Use `flow.band` only for a genuinely dense matrix where distinct concurrent
owners act across ordered stages, stage and lane assignments are explicit input
data, and a feedback path returns to an earlier stage. Name the artifact passed
to another owner in the edge label.

**Hard stop conditions — do NOT choose `flow.band` when any of these applies:**

1. Matrix cell occupancy is `< 45–50%` (sparse diagonal staircase).
2. `> 50%` of stages have only `1` active lane (sequential chain disguised as a matrix).
3. Lanes are internal subsystems or ADRs of a single service rather than genuinely
   distinct concurrent owners or actors.

## Related types

Default to [sequence](type-sequence.md) for end-to-end processes, handoffs, and
quality gates where interaction order is the main axis. Use a
[swimlane](type-swimlane.md) for bounded acyclic owner handoffs when transition
order alone determines the timeline.

## Minimal source

```js
import { buildDiagramSpec } from "@locus-forge/locus-draw";

const result = buildDiagramSpec({
  template: "flow.band",
  title: "Return repair",
  lanes: [{ id: "intake", label: "Intake" }, { id: "team", label: "Repair" }],
  stages: [{ id: "triage", label: "1. Triage" }, { id: "resolve", label: "2. Resolve" }],
  nodes: [
    { id: "receive", lane: "intake", stage: "triage", type: "step", title: "Receive item" },
    { id: "precheck", lane: "team", stage: "triage", type: "decision", title: "Parts check" },
    { id: "notify", lane: "intake", stage: "resolve", type: "step", title: "Update customer" },
    { id: "repair", lane: "team", stage: "resolve", type: "step", title: "Repair & test" },
  ],
  edges: [
    { from: "receive", to: "precheck", label: "Return ticket" },
    { from: "precheck", to: "repair", label: "In stock" },
    { from: "precheck", to: "notify", label: "ETA" },
    { from: "repair", to: "precheck", kind: "feedback", label: "Re-check" },
  ],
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
owns card widths, wrap placement, and ports. The complete example above keeps
fact parity with its [PlantUML pair](../plantuml/type-staged-process.md) and
deliberately retains one seven-stage band (so it is sparse as a matrix and
reports `ASPECT_RATIO`); when authoring a similar single-lane-per-stage handoff
from scratch without PlantUML parity constraints, choose
[sequence](type-sequence.md) instead. Inspect wide images at full size, or use
wrapped bands / [manual composition](../javascript-layout.md) for narrower
surfaces.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run the script.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/staged-process/draw-code.mjs" staged-process-js.excalidraw
```

Open `staged-process-js.excalidraw` in Excalidraw and export it as PNG.

[Source](../../assets/types/staged-process/draw-code.mjs) · [Excalidraw scene](../../assets/types/staged-process/draw-code.excalidraw)

![Staged process example](../../assets/types/staged-process/draw-code.png)
