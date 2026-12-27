# Compose one view or several

[Choose the explanation](../explanations/index.md) for an open question or
[look up a named diagram](index.md). Keep the requested level, reading direction
and boundaries. Give each view one question a reader can answer from the drawing.

- Keep stable IDs across views. Reuse the same node for a shared responsibility.
- For a directed view, [place the path first](#reading-direction).
- **Family modeling guides:** pair cross-view composition below with [architecture craft](craft-architecture.md), [flowchart and workflow craft](craft-flowchart.md), [data model craft](craft-data-model.md), [state machine craft](craft-state-machine.md), and [schedule craft](craft-schedule.md).

## Reading direction

1. Find the initiator and the effect. Start at the top and advance down the page.
   Use left to right for a clearer path or when requested. Respect a supplied
   composition and the axes of the notation.
2. Keep the next handoff ahead of the current one. Put each branch next to its
   decision or join. Draw replies and retries back to their actual recipients.
   Keep independent starts separate. A helper sits beside its caller.
3. Size the canvas from measured content, even when it extends past the
   screen. Leave space for labels and returns.

Use rows and columns where they encode information, such as owners and dates,
or when explicitly requested. Static inventories need no invented sequence.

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
(for example, label a CLI call `build`, showing `legacyBuild()` only when
internal route implementation is requested). Use a dashed boundary for a real
ownership or runtime limit (`Shop backend · one Node.js process`), keep stores
cylindrical near their writers, center
role/name/known technology/responsibility on each card, and label calls with
actions and known protocols while keeping outcome-changing guards visible.
See [architecture craft](craft-architecture.md) for the deployability test,
infrastructure disambiguation, and service I/O audit, plus
[C4 in JavaScript](../diagrams-js/type-c4-container.md) or
[C4 in PlantUML](../diagrams-plantuml/type-c4-container.md) for route syntax.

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
