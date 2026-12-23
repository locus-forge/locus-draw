# Staged process in JavaScript

## When to use it

Default end-to-end linear processes, handoffs, and quality gates to
[sequence](type-sequence.md) (`sequence.interaction` or PlantUML `sequence`).
Use `flow.band` only for a genuinely dense matrix where distinct concurrent
owners act across ordered stages, stage and lane assignments are explicit input
data, and a feedback path returns to an earlier stage. Name the artifact passed
to another owner in the edge label, and apply [flowchart and workflow craft](../composition-types/craft-flowchart.md) for step cards and split triggers.

**Hard stop conditions — do NOT choose `flow.band` when any of these applies:**

1. Matrix cell occupancy is `< 45–50%` (sparse diagonal staircase).
2. `> 50%` of stages have only `1` active lane (sequential chain disguised as a matrix).
3. Lanes are internal subsystems or ADRs of a single service rather than genuinely
   distinct concurrent owners or actors.

## Related types

[Same diagram in PlantUML](../diagrams-plantuml/type-staged-process.md)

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

## Limits

The [template](semantic-templates.md#flowband-banded-process-ribbon)
owns card widths, wrap placement, and ports. A single seven-stage band can trigger `ASPECT_RATIO` and leave sparse rows. For a handoff with one lane per stage, choose
[sequence](type-sequence.md) instead. Inspect wide images at full size, or use
wrapped bands / [manual composition](layout.md) for narrower
surfaces.
