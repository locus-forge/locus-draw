# Compose one view or several

[Choose the explanation](../explanations/index.md) for an open question or
[look up a named diagram](index.md). Keep the requested level, reading direction
and boundaries. Give each view one question a reader can answer from the drawing.

[Composition](#plan-the-composition) · [Reading axis](#choose-the-reading-axis) · [Combined views](#combine-views) · [C4](#c4-composition-and-ownership) · [Processes](#processes-and-flows) · [Tasks](#task-hierarchies) · [Legends](#legends)

- Keep one identity per participant across views. Never invent aliases to avoid crossings. Choose the reading axis from the relationship and keep it consistent.
- **Family modeling guides:** pair cross-view composition below with [architecture craft](craft-architecture.md), [flowchart and workflow craft](craft-flowchart.md), [data model craft](craft-data-model.md), [state machine craft](craft-state-machine.md), and [schedule craft](craft-schedule.md).

## Plan the composition

Before choosing coordinates, sketch the reading path in words. What should
readers recognize at first glance? Where do they need to look closer?
Keep each comparison, condition or explanation with the thing it clarifies.
Try removing a label. If two meanings now fit, restore the distinction
before sizing the drawing.

| What the reader needs | How to show it |
| --- | --- |
| See one relationship or compare items side by side | Keep one view when the evidence reads together at a comfortable size. A simple answer needs no extra panels. |
| Follow one path through several detailed steps | Let one [open canvas](../explanations/output-formats.md#open-canvas) grow along the path. Give each region an entry and a visible handoff to the next. Leave room for local explanations. |
| Switch questions or levels of detail | [Link views](#combine-views) when each adds something the other cannot show clearly. Repeat the name of the object or event where the reader leaves one view and enters the next. |

Assume readers can zoom and scroll the saved original, even for a single
PNG in a README. Let the canvas grow to keep explanations legible. Use
the preview to show the route and point to the details in the original.
For [presentation slides](../explanations/output-formats.md#presentation-slide)
fit each slide into its frame. Respect explicit print sizes, inline-only
requests and view counts. Agree on any change to those constraints first.

For example, to explain how JavaScript produces a PNG, follow the module
through the render call to the image. If readers also need to choose an
output, branch at the export choice and explain what each file provides.
An HTML viewer tour answers a separate question.

For a Locus Map project, put “where the maps live” beside `folder`
and “where code references start” beside `source_root`. Keep those settings
together. Let the path continue through the build to the saved map and
then to the browser. If the browser gets its own view, show the same map
name at both ends.

## Choose the reading axis

Identify each path’s initiator and effect before layout. Static inventories need no sequence.
If you remove a title or subtitle, keep essential roles beside their actions.
Lead with the path that answers the question. Keep independent starts separate.
Use left to right when clearer. Respect the requested direction, notation and redraw constraints.

| What the reader follows | What position means |
| --- | --- |
| Successive checks or transformations | Start at the top. Continue down through the main stages. A right-hand worker can take a job and return a result to the requesting stage. Put an alternative outcome beside its decision. |
| A horizontal progression or a timeline | Move right when the reader follows ordered phases or time on the horizontal axis. Keep the next phase on that axis. |
| Messages between participants | Use a sequence. Time runs down, participants occupy distinct lifelines and messages cross them. |
| Several inputs, shared owners and feedback | Let inputs converge where the decision is made. Group peer branches around that owner. Return results to their real consumers. Preserve cycles without inventing a serial order. |
| Repeated comparisons | Use a matrix when the reader can name both axes and compare like cells. Repeated marks can also represent equal quantities. |

**Anti-pattern — repeated tiles that hide distinct roles.** If a worker, a decision and a store look interchangeable and the path turns just to fill the next cell, redraw it.
For example, five successive stages plus four supporting roles do not imply three rows of three.
Align related edges, ports and labels locally. Allow space for returns.
Size the canvas around the drawing, even when it extends beyond the screen.
Recheck with one more stage. It should extend the relevant path without redistributing unrelated branches just to keep a rectangle.

## Combine views

A structural overview shows persistent responsibilities and dependencies.
For “How does this system work?”, also show who owns the state, what changes,
which rule affects the outcome and where the result returns. Add a trace in
a separate view when permitted.

Choose each view for the question it answers. For a drawing tool, show stable
dependencies in a structural view, one request and its replies in a sequence,
and the conditions for each export in a branching workflow. The presence of
several export options does not rule out a sequence for one selected request.

Reuse entity IDs across views. Give each dependency one identity and each
message its own place in the exchange. The [reservation exercise](../diagrams-js/dependency-and-sequence.md#one-dependency-two-calls)
shows two calls across one dependency. A static overview and a detail can
also form a [composite diagram](../explanations/visual-forms.md#composite-diagram).
Identify the part that the detail expands.

## C4 composition and ownership

- **Context** shows the system, its users and neighboring systems.
- **Container** shows independently deployable runtime units and stores within one system.
- **Component** opens one container. Keep owned libraries inside it and
  separately running databases and services outside it.

For new C4 component views, use the same rectangular shape, width and height
for all peer components, including proposed ones. Fit the longest necessary
label before placing them. Give branches their own space. Never stretch a card
to span its connections. Keep people, external systems, stores and boundaries
in their own notation. Preserve a supplied layout on a faithful transfer.

Keep participants, operations and implementation details at the right level
(for example, label a CLI call `settings`, showing `settingsMain()` only when
internal route implementation is requested). Use a dashed boundary when it distinguishes ownership or runtime scopes.
Omit an outer box that only repeats the name of the one system shown. Keep stores
cylindrical near their writers. Center the role, name, known technology and
responsibility on each card. Label calls with
actions and known protocols while keeping outcome-changing guards visible.
See [architecture craft](craft-architecture.md) for the deployability test,
infrastructure roles and handoff checks. See
[C4 in JavaScript](../diagrams-js/type-c4-container.md) for a minimal source.

## Processes and flows

- **Linear process & workflows** — put entry, main actions, and outcome in order; separate each decision from the action producing its input; give every branch a visible condition and destination; group by owner for handoffs or by stage for work across lanes. Follow [flowchart and workflow craft](craft-flowchart.md) for rich card sizing, container thresholds, and decluttering.
- **Data flow** — distinguish sources, transformations, stores and consumers. Name the payload at every transition and identify the durable store.
- **Sequence** — keep 1–2 word participant names and lifelines visible, giving each message, self-message, or phase divider its own row clear of lifelines.
  - **Message label grammar:** write forward calls as a **short imperative + operation/endpoint** (`POST /loans`, `validateToken`, `hold seat`) and returns as a **short noun phrase + status/type** (`200 OK`, `HoldToken`, `Loan{id}`), in 1–5 words without repeating participant names. Reserve async open-arrow styles for genuinely fire-and-forget or callback messages.
  - **Visual marks & numbering:** in JS scenes use a filled dot for single contacts, a bold stroke for known activity spans, a short open tip on messages, and right-side U-loops for local self-messages. Attach notes to the message or participant they explain; number messages in reading order (including self-messages and replies) while leaving notes outside the count.
  - **Complexity cap (~15–18 messages):** split longer traces across views by **(1) phase**, **(2) outcome** (happy path vs error/cancel trace rather than deep nested `alt` walls), or **(3) actor cluster**. Use the [sequence guides](index.md#sequence) for template limits.
- **Kanban capacity and unblocking** — on a [Kanban board](index.md#kanban), show the snapshot timestamp and active counts against known WIP limits (counting blocked items toward the active limit). When unblocking work on that board, show each blocked item, its concrete blocker, known owner, and next action.

| Avoid | Prefer | Why |
| --- | --- | --- |
| Packing dependencies + 20-step trace + retries into one box graph | Static C4 overview + focused sequence trace sharing entity IDs | Each view answers one question cleanly without arrow tangle. |
| Sequence call `"API to Auth: token"` and reply `"Auth to API: ok"` | Call `"validateToken(jwt)"` and dashed return `"200 Claims{sub}"` | Imperative call vs noun return carries real protocol payload. |
| Kanban snapshot excluding blocked cards from column WIP | Count blocked items inside active WIP and name blocker + owner | Reflects real capacity consumption and next unblocking action. |

## Task hierarchies

Separate parent and subtask links from prerequisites. Display order alone conveys
neither dependency nor status. Keep a required canonical title intact. Distinguish
an expected result from evidence of completion.

## Legends

Match the legend to the shapes and line styles actually used (omit a color legend when group headers already state the meaning, unless requested). Label the difference between a callback, a return and a startup-only path when it affects the answer. Pair color with a name, shape or other visible cue, and follow [callout scaling](../diagrams-js/callouts.md) (`1–2` direct leader lines vs `3+` numbered pins and a side legend).
