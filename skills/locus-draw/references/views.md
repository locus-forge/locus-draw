# Choose a view and its visual grammar

For an open request, [choose the explanation](explanations.md) first.
Use the [type catalog](diagram-types.md) for a named notation and this page
for visual conventions. Profile and placement recipes fill open choices only.
Inspect the view at its intended scale before proposing an overview and a detail.

A structural overview shows persistent responsibilities and dependencies.
For “How does this system work?”, also show who owns the state, what changes,
which rule affects the outcome and where the result returns. Keep a requested
level intact and add a trace in a separate view when permitted.

Reuse entity IDs across views. Give each dependency one identity and each
message its own place in the exchange. Position alone says nothing about
execution order or ownership. Name the meaning of each boundary.
The [reservation exercise](explanations.md#one-dependency-two-calls) shows
how two calls traverse one dependency. A static overview and a detail can
also form a [composite diagram](visual-forms.md#composite-diagram).

The layout and typography advice applies to PlantUML and
[JavaScript or TypeScript](javascript-authoring.md). The named
`LM_Profile` presets, macros and tags on this page belong to the
[legacy dialect](plantuml.md). For ordinary PlantUML use
[source styling](style.md) and [transfer details](details.md).

The table shows illustrative legacy recipes; use [card presentation](presentation-profiles.md)
for current defaults and the requested profile.

| Legacy view | Example profile |
| --- | --- |
| C4 context, containers or components | `c4-reference-v1` |
| Story strip or workflow graph | `editorial-v2` |
| Data flow | `c4-reference-v1` for store shapes, `editorial-v2` for a story strip |
| Task tree | `editorial-v2` for short labels, `task-card-v1` for full task cards |

## C4: composition and ownership

Use `Person` for a human role, `System` for the context's focus, `System_Ext`
for an outside system, `Container` for a separately running unit and `Component`
for a part within one container. The `Db` variants represent stores. The legacy dialect does not support queue macros; do not invent a queue shape or conceal a queue's actual role.

- Context uses `<C4/C4_Context>` and shows the system and its neighbours.
- Containers uses `<C4/C4_Container>` and lists runtime units and stores in `System_Boundary`.
- Components uses `<C4/C4_Component>` and `Container_Boundary` for one container. Libraries and owned files stay
  inside; a separately running database or payment service stays outside that process.
- Do not turn folders into boundaries or every class into a container.

For a C4-PlantUML appearance in JS, use manual placement with clean strokes and
square corners. Preserve the original palette when given. Otherwise use dark blue
people with a centered silhouette, blue systems and containers, light blue
components and slate external systems. Keep stores cylindrical. Avoid adding
a second symbol for a role already expressed by shape. Enclose ownership in
dashed rectangles, center each boundary name and put its scope on the next line.
Connect the actual entities across boundaries. The strict JS `c4.container`
template uses its own card grid. Choose it when that grid is requested or
appropriate for the data. Schema-v1 profiles keep their own rendering rules.

Center the card text. Show a type tag, a plain name, the known technology in
square brackets, and one responsibility phrase.
`LM_Tag(node, "")` suppresses a redundant tag; do not suppress distinctions the
reader needs. Keep `$descr` concise; move only supporting text to `LM_Details`, never content requested on the canvas.
`$tags="wide"` can enlarge a C4 card, but it cannot fix a diagram with too much text.

Label relations with actions such as "reserves stock". Place the label centered
just above its line and put a known protocol on the next line in square brackets,
such as `[HTTPS]`. Leave enough room between cards to keep the label by its
line. A guard that changes the visible story belongs in the label or a note as
well as `LM_Condition`.

Use a dashed boundary per real ownership or runtime limit. Name what it encloses,
for example "Shop backend · one Node.js process". Place the entry top or left,
the core centrally, stores under their writers and external services right or below.

## Editorial: one story and one core

The following recipe illustrates `LM_Profile("editorial-v2")`; it is not the default for every new editorial diagram. Its muted tag, prominent
title and secondary technical identifier keep the reading hierarchy clear.
Keep `editorial-v1` when continuing an existing v1 document without a deliberate
regeneration; the packaged editorial example remains a v1 compatibility example.
Use `$tags="accent"` to emphasize one idea when needed. In an editorial-v2 results diagram the opening question can stay neutral. Use `LM_Tone(id, "negative")` on each deterioration and label the outcome in words. Use `LM_Tag` for short role names such as ENTRY,
CHECK or ORDER STATE in the requested output language. Use labels for recognisable
names, technology for exact identifiers and details for the long explanation.
For a two-column story, use `$tags="extra-wide"` on each 420-unit card in `editorial-v2`.
Use `$tags="accent+extra-wide"` on the accent card. Titles stay at 20 units and bodies
at 14. Longer copy wraps and increases the height. Normal and `wide` cards are 232 units.

- Read the main path in its declared direction, from entry through the core to the effect.
- Use a straight main path for a simple strip. For LR, put helpers above
  and records below it; for TB, put helpers left and records right.
- Within the strip, an empty relation label is fine when position already says "next".
  Label lines leaving the strip with short meaningful words, such as PRICE or EVENTS.
- `$tags="api"` marks an external call; `async` or `dashed` marks a callback,
  return or startup-only path. State the actual meaning in the legend.
- For a data flow, label every relation with the data being moved.

Use `header` as a short uppercase eyebrow, `title` as the topic and `LM_Question`
as the question answered. Keep page notes concise when wording is open, preserving requested notes within the
schema limit (16). A footer identifies the source revision and deliberate omissions.

### Linear process

Use action cards and declare the start-to-result order with `LM_MainPath`. Choose
LR or TB for the intended scale. Read the complete path from the image.

### Workflow

Keep each decision distinct from the action that produces its input. Give each
branch a visible condition and destination. For ownership handoffs, start
with owner columns and top-down progression. Use owner rows when the reader
follows ordered stages across the page. Trace both the
successful path and the action reached after a return. Route returns outside
the main spine if crossing it hides the next step.

### Data flow

Give sources, transformations, stores and consumers distinct roles. Verify that
the reader can name the data at every transition and locate the durable store.
Use a recognizable store shape where the view calls for it. The legacy
`c4-reference-v1` profile renders a cylinder for stores. Its editorial profile
uses rectangular cards, so give the store an explicit role label there.

### Sequence

Keep participants visible as ordered lifelines and place each message,
self-message, or phase divider on its own time row. Prefer a sequence over a
sparse lane-by-stage grid for ordered end-to-end handoffs and gates. Distinguish
calls from returns with the line style, and verify actual message and note label
scale at the intended viewing width. Draw message text in crisp black (`#000000`),
use balanced gray for arrows and dashed lifelines, keep `[tag]` phrases unbroken
on their line, and leave enough horizontal column margin that handwritten labels
stay clear of lifelines. Use the [PlantUML sequence example](plantuml/type-sequence.md)
for native notation (or `!include <C4/C4_Sequence>` with `draw-style.iuml` for
C4 container/component lifelines) or the [JavaScript sequence example](js/type-sequence.md)
for the Draw template. The legacy graph model has no lifelines.

## Task cards: canonical work items and expected results

Use `editorial-v2` for a compact hierarchy of short labels. Select
`LM_Profile("task-card-v1")` (or JSON `"profile": "task-card-v1"`) for task cards. Keep the full canonical title in the node
label, source identifier in `LM_Tag`, source status in technology, a concise
source-grounded summary in the description and the optional expected result in
`LM_Outcome`. The header, title, description and outcome are separate measured
tiers. This profile permits wrapped full titles rather than short aliases.
Use `size: "compact"` (`420` units; `$tags="compact"`) or explicit `node.width` / `layout.cardWidthPolicy` (`240..640`) for multi-column stream boards alongside `800`-unit single-column strips, and optional semantic `tone` (`negative`, `caution`, `positive`) for blocker, ready, or attention accents.

Use `Component` as a card primitive; it does not establish software ownership.
Show parent/subtask hierarchy separately from explicit prerequisites. Display
order never creates a dependency. Source status is independent of claim status;
an expected-result row is not evidence that the work has been completed.

## Legend and visual restraint

Prefer a declared legend when line styles carry domain meaning or the diagram is
not in English: the existing automatic legend uses generic English names.
`LM_LegendItem` samples a real element, so the example must match the intended
style and silhouette (`cylinder`, `hexagon`, `document`, dashed frames). Enable optional `page.legend.cardAnatomy` (or `LM_Legend(..., $cardAnatomy="true")`) when viewers need a key to card slots. Cover each meaningful line style and omit styles not used. Do not use
colour alone to distinguish concepts; names, tags and shapes must help too.
