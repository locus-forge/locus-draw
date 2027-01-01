# Show recorded workflow steps, decisions and retries

Use this optional pattern when a reader asks which path an actual run took, why a decision returned to an earlier step, how many times a check ran, or whether a chosen next step has actually started.

- **Static process ("Sketch three approval steps"):** keep one ordinary [flowchart](../composition-types/craft-flowchart.md) in a single `.mjs` file with no run record, visit numbers, or status badges.
- **Present-status checklist:** when order and retries do not matter, a small snapshot object suffices.
- **Recorded run or retry history:** keep one fixed workflow graph and project an ordered run record onto the cards, branch captions, and optional HTML details in a single pass.

## Declare the stable workflow graph

Declare each step and each directed transition once. Keep planned step numbers (`Step 6`), actual visit order (`Visit 2`, `Visit 5`), and per-step attempt counts (`Attempt 1`, `Attempt 2`) distinct so a retry returns to the same step card instead of inventing `Step 6b`.

```js
export const WORKFLOW_GRAPH = Object.freeze({
  steps: Object.freeze([
    { id: "figures", label: "Step 4 · Prepare figures" },
    { id: "notes", label: "Step 5 · Draft method notes" },
    { id: "check", label: "Step 6 · Check the report", join: "all", decision: "exclusive" },
    { id: "edit", label: "Revise the report" },
    { id: "diagnose", label: "Inspect source figures" },
    { id: "reviewer", label: "Step 7 · Review the result" },
  ]),
  edges: Object.freeze([
    { id: "figures_ready", from: "figures", to: "check", condition: "Figures ready" },
    { id: "notes_ready", from: "notes", to: "check", condition: "Notes ready" },
    { id: "revise", from: "check", to: "edit", condition: "Units or wording missing" },
    { id: "investigate", from: "check", to: "diagnose", condition: "Figures disagree" },
    { id: "review", from: "check", to: "reviewer", condition: "Figures confirmed" },
    { id: "recheck", from: "edit", to: "check", condition: "Revised report ready", isReturn: true },
  ]),
});
```

- **Decision placement:** keep a separate decision diamond when the procedure defines one ([flowchart craft](../composition-types/craft-flowchart.md#hard-and-structural-rules)); in a compact run trace where a named check owns the choice, that check card may own its outgoing guarded exits directly.
- **Parallel branches and joins:** parallel branches have no implied global order. When two or more non-return edges (`!edge.isReturn`) enter one step, declare `join: "all"` (every prerequisite input required) or `join: "any"` (one valid branch suffices, so a rejected alternative does not block the merge). If the host does not specify a join rule, display `Join rule unstated` rather than guessing from card position or incoming arrow count. Mark loop-back edges with `isReturn: true` so a return (`recheck`) is treated as a later visit to an earlier step, never as an extra prerequisite for the first visit.

## Project a sequential run without inventing state

Read the host's existing run log or decision records directly when available. Show JSON only as a data shape—never maintain a second hand-edited status table beside the host record.

```json
[
  {"step": "figures", "status": "done"},
  {"edge": "figures_ready"},
  {"step": "notes", "status": "done"},
  {"edge": "notes_ready"},
  {"step": "check", "attempt": 1, "status": "done", "result": "needs_changes"},
  {"edge": "revise", "reason": "The units are missing"},
  {"step": "edit", "status": "done"},
  {"edge": "recheck", "reason": "The revised report is ready"},
  {"step": "check", "attempt": 2, "status": "done", "result": "confirmed"},
  {"edge": "review", "reason": "The figures now agree"}
]
```

Derive every card badge, visit row, arrow caption, and HTML inspector detail from one projection pass:

1. **Distinguish outcome, choice, and confirmed start:**
   - Finishing `check` with `result: "needs_changes"` and no outgoing edge record leaves all exits `Possible`—a negative result alone never picks `revise`.
   - Recording `{"edge": "review", "reason": "The figures now agree"}` marks `review` as `Selected` and `Step 7 · Review the result` as **`Next`**.
   - Only a subsequent start record (`{"step": "reviewer", "status": "in_progress"}`) promotes `Step 7` from **`Next`** to **`In progress`** and `review` from `Selected` to `Traversed`.
2. **Keep all five branch states legible without color:**
   - `Possible` — unvisited exit, or a completed check before any choice is recorded; keep future outcomes neutral instead of pre-coloring success or stop arrows.
   - `Selected (#k)` — latest chosen exit whose destination has not started yet; show the condition and short cue in text.
   - `Traversed (#k)` — transition followed by a recorded destination visit; list every occurrence (`Traversed (#1, #3)`) so one retry and two retries over the same edge IDs produce visibly different histories.
   - `Unused (visit N)` — unchosen exits of a resolved `exclusive` decision **for that visit only**; another visit or another predecessor can still reach that exit or a shared downstream step.
   - `Unknown` — steps or edges omitted in an incomplete record (`partial: true`); never fabricate an incoming transition to fill a gap.
3. **Reject contradictions and stale active labels:**
   - Refuse or flag any unknown edge ID or any edge whose `from` step does not match the deciding step rather than highlighting an invented route.
   - Recomputing arrow captions from the same projection clears earlier active cues automatically when `Next` advances to a new step.

```js
import { Scene, assertNativeBindings, layout, nodeCard } from "@locus-forge/locus-draw";

export function renderProjectedStep(scene, stepView, x, y, width = 264) {
  return nodeCard(scene, {
    id: stepView.id,
    title: stepView.label,
    bullets: [
      `Status: ${stepView.badge}`,
      ...stepView.visitLines,
      ...(stepView.joinNote ? [stepView.joinNote] : []),
    ],
    x,
    y,
    width,
    titleSize: 18,
    bulletSize: 13.5,
  });
}

export function connectProjectedEdge(scene, fromBlock, toBlock, edgeView, routeOpts) {
  const dashed = edgeView.state === "unused" || edgeView.state === "possible" || edgeView.state === "unknown";
  const strokeWidth = edgeView.state === "selected" || edgeView.state === "traversed" ? 2.4 : 1.5;
  return layout.connectRouted(scene, fromBlock, toBlock, {
    ...routeOpts,
    bindings: true,
    dashed,
    strokeWidth,
    label: `${edgeView.condition}\n[${edgeView.caption}]`,
    labelSize: 13,
  });
}
```

Check the exported PNG with details closed and without relying on color: a fresh reader should recover the parallel inputs, both visits to `Step 6`, why `revise` ran, which exit stayed unused, and why `Step 7` is **`Next`** rather than **`In progress`**. Attach full decision reasons and record paths through `details` when exporting [interactive HTML](authoring.md#export-self-contained-html); call `assertNativeBindings(scene.elements, { requireBoundArrows: true })` before `scene.export(...)`.

## Host integration handoffs

- **Locus Map:** for a single changing workflow, add one conditional pointer in `skills/locus-map/references/scene-and-profiles.md` resolving `references/diagrams-js/recorded-workflow-routes.md` through `drawSkillPath`, and update the moved `#processes-and-repeated-runs` target in `docs/DIAGRAM-SOURCE.md` when Map bumps its pinned Draw version. Reuse `library-and-series.md` and `docs/LOCAL-DOCUMENT.md` for packaging, rebuilding, and optional per-run files. Keep step identity, attempt history, and guard text visible on the canvas with Inspector closed; use relation bindings, `details`, and `sources` so clicking a card or arrow explains the decision and its record. Never repurpose Map claim status for workflow execution status.
- **Executable roadmaps (`locus-roadmap`):** when an acyclic `locus-roadmap` DAG already owns execution, read its step status, `gates[gateId].chosenEdgeId`, decision author, and summary directly. Do not duplicate those fields in a second JSON file or impose acyclic dependency rules on a diagram that depicts a retry loop.
- **Experiment series and queue sync (Prediction):** keep domain decisions in `prediction-research-manager` and `prediction-ml-experiment`, maintaining one shared workflow template and one series map. When adopting recorded routes in `step-8-roadmap-sync.md` and `CARD-STANDARD.md`, project step badges, entry descriptions, edge captions, and details together from the queue and experiment outcome files (separating gitignored local run data from clean-checkout sources) so an earlier arrow caption never stays `"Active"` after the `Next` badge moves to the next experiment.
