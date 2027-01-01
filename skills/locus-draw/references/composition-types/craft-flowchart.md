# Flowchart and workflow craft

Use this guide for [flowcharts](index.md#flowchart), linear or staged processes, and [swimlanes](index.md#swimlane). Default ordered message handoffs and quality gates to [sequence](index.md#sequence) (`sequence.interaction`). Use [`flow.band`](../diagrams-js/semantic-templates.md#flowband-banded-process-ribbon) only when a multi-owner × multi-stage matrix passes all three density stop conditions (`≥ 45–50%` cell occupancy, `≤ 50%` single-lane stages, distinct concurrent owners).

## Hard and structural rules

- [Choose one reading axis](view-conventions.md#choose-the-reading-axis) before placing cards. For successive checks keep the main path going down and show conditions on side exits. Label retries. Respect explicit axes. Never reverse a stage to fill a row.
- **Separate decisions from the action producing their input:** draw the check or action first (`Check delivery address`), then the decision (`Address valid?`), and label every outgoing branch with its condition and destination.
- **Measure card height strictly from content (JS):** use `nodeCard` or `fitCard`/`fitText` so each card grows to fit its wrapped lines. Never equalize step heights across a column or hardcode uniform pixel boxes.
- **Preserve 1:1 node identity:** never duplicate a shared service or sink under the same semantic ID (which triggers `HTML_DUPLICATE_BINDING`) or under fake distinct IDs (`aLog`, `bLog`, which misrepresent topology and split Inspector ownership).

## Ordinary workflow cards

Start with the reader and the question. Keep the conventions of a requested notation; for a plain workflow, start simple:

- **One complete run:** show the trigger and input, who chooses the route and why, and where each outcome goes. For a cycle, show one turn and its repeat condition. Preserve independent triggers; start/end symbols are optional unless the notation requires them. Keep a static process explanation in one file; open [recorded workflow routes](../diagrams-js/recorded-workflow-routes.md) only when the question tracks actual visits, retries, decision reasons, or whether a selected next step has started.
- **Card copy (never apply a 1–4 word cap to rich workflow cards):** give each step an `action + object` title in the reader's language and **1–2 short bullets** for what matters at that step. Put the actor once above the group when ownership matters. Omit extra headers, repeated roles, commands, and code jargon unless requested.
- **Transition labels:** label each branch or handoff arrow with the result passed on or the guard condition (1–4 words, omitting obvious unbranched links where card titles already state the step). Put an optional setting with the input carrying it and show where it takes effect.
- **Clean spatial growth:** prefer wide rectangular cards with longest bullets measured in the active font; skip heavy decorative phase boxes around linear steps; let branching workflows grow along their natural vertical or pannable axis at reading scale instead of squashing forks onto one fixed screen.

For example, **Check the delivery package** tells the reader what to do; *"Confirm that the model and settings are present"* and *"Stop if a file is missing"* explain the check; and the success arrow carries *"Complete package"* to **Publish the package**.

## Grouping, density, and decluttering

- **Shape carries the label (avoid shape soup):** write `PostgreSQL` inside a cylinder and `Address valid?` inside a diamond—never `Database: PostgreSQL` or `Decision: Valid?`. Default to rectangles; every non-rectangle must earn its distinctness.
- **Container thresholds:** group only **3+ related nodes** sharing a real ownership or runtime boundary (**never box a single node or a pair**) and keep container nesting **≤ 2 levels** with soft receding fills.
- **Density caps & split axes:** `≤ 20` nodes need no subgraphs; `20–30` nodes benefit from 2–4 real owner/phase groups; **`30+` nodes should split** into focused views by **(1) non-interacting phase**, **(2) audience** (user vs ops), or **(3) scenario** (happy path vs exception recovery).
- **4-step Draw-native declutter ladder:** (1) Split an overloaded view → (2) **Demote high-fan-in cross-cutting utilities** (`Logger`, `Metrics`, `Audit` with `6+` inbound arrows) to `sidecars` or outer-lane `secondaryEdges` on tree/process-flow specs ([connections and routing](../diagrams-js/layout.md#connections-and-routing)), or to `path: "outer"` (`connectRouted`) / a single cross-cutting margin or footer note on custom `Scene` flowcharts, instead of drawing 6+ crossing wires → (3) Cluster 3+ steps into a boundary → (4) Flip `LR` ↔ `TD`.

| Avoid | Prefer | Why |
| --- | --- | --- |
| Diamond labeled `Decision: Is address valid?` | Diamond labeled `Address valid?` | The diamond shape already signals a decision. |
| Wrapping 2 linear cards in a tinted `Phase 1` box | Bare cards on one spine *(group only 3+ owned nodes)* | Eliminates decorative container clutter. |
| 7 crossing arrows into `Logger` *(or fake `log1`..`log7` boxes)* | Cross-cutting margin/footer note *(or tree `sidecars`)*: *"Every step emits structured audit events"* | Keeps 1:1 semantic identity without an arrow hairball. |
| Equalizing all workflow cards to `height: 140` | `nodeCard(scene, { id, title, bullets })` | Fits each card tightly to its real measured text. |

## Pre-build checklist

1. **Trigger to outcome:** every path traces cleanly from a real trigger/entry to a terminal outcome or explicit retry target (returning to the action, not the diamond output).
2. **No dead-end steps:** every intermediate process card has at least one incoming and one outgoing connection, and every decision has `2+` labeled outcomes.
3. **Shape & label audit:** zero `Type: Name` prefixes inside cylinders/diamonds, and rich workflow cards use `action + object` titles without redundant title-repeating bullets.
4. **Container & nesting audit:** every group encloses `3+` nodes, nesting is `≤ 2` levels, and linear steps have no decorative phase wrappers.
5. **Cross-cutting fan-in check:** utilities with `6+` callers use outer-lane `secondaryEdges` or a `sidecar`/caption rather than crossing the main trunk or duplicating IDs.
6. **Density check:** canvas holds `≤ ~25–30` nodes at comfortable reading scale (or splits cleanly by phase, audience, or scenario).
