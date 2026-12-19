# Compose one view or several

[Choose the explanation](../explanations/index.md) for an open question or
[look up a named diagram](index.md). Keep the requested level, reading direction
and boundaries. Give each view one question a reader can answer from the drawing.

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
- **Container** shows runtime units and stores within one system.
- **Component** opens one container. Keep owned libraries inside it and
  separately running databases and services outside it.

Keep participants, operations and implementation details at the right level.
For example, an agent calls the `locus-draw` CLI. Label the call with the
`build` subcommand. Show an internal function such as `legacyBuild()` only
when the reader needs the implementation of that route.

Use a dashed boundary for a real ownership or runtime limit. Name what it
encloses, for example “Shop backend · one Node.js process”. Keep stores
cylindrical. Put the entry at the top or left and stores near their writers.
Center the role, name, known technology and one responsibility on each card.
Label calls with actions and known protocols. Keep each guard that changes
the outcome visible beside the line or in a note.

See [C4 in JavaScript](../diagrams-js/type-c4-container.md) or
[C4 in PlantUML](../diagrams-plantuml/type-c4-container.md) for the source conventions.

## Processes and flows

- **Linear process** — put the entry, main actions and outcome in order. Place helpers
  and records near the step they support. Label links leaving the main path.
- **Workflow** — separate each decision from the action that produces its input.
  Give each branch a visible condition and destination. Trace success and returns.
  Group by owner for handoffs or by stage for work progressing across several lanes.
- **Data flow** — distinguish sources, transformations, stores and consumers.
  Name the payload at every transition and identify the durable store.
- **Sequence** — keep lifelines visible. Give each message, self-message or phase
  divider its own row. Distinguish calls from returns and keep labels clear of lifelines.
  In new JavaScript scenes use a filled dot for one contact, a bold stroke for
  a known activity span and a short open tip on each message. Preserve explicit
  notation and keep separate events apart.
  When a participant acts locally, draw a self-message back to its own lifeline.
  Attach explanatory notes to the message or participant they describe.
  For a walkthrough, number the messages in reading order, including self-messages
  and replies. Leave notes outside the count.
  Use the [sequence guides](index.md#sequence) for message order and template limits.

## Task hierarchies

Separate parent and subtask links from prerequisites. Display order alone conveys
neither dependency nor status. Keep a required canonical title intact. Distinguish
an expected result from evidence of completion.

## Legends

Match the legend to the shapes and line styles actually used. Label the difference
between a callback, a return and a startup-only path when it affects the answer.
Pair color with a name, shape or other visible cue.
