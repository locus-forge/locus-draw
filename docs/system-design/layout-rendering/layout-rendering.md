---
title: Diagram layout and appearance
type: system-design
status: active
updated: "2026-12-27T23:21:10Z"
source_commit: "854f4ed3a0b1"
update_event: "user_request"
context: "changes=XL files=41"
description: "Explains how layout, port choice and label placement affect diagram readability."
---

# Diagram layout and appearance

Draw measures cards, places them and routes their connectors. The author
chooses a view that answers the reader's question. Locus Map owns its own
view selection and document workflow. See the
[library boundary](../../guides/javascript-authoring.md#library-and-application-ownership).

## Choose a layout family

| Shape of the information | Layout |
| --- | --- |
| One topic with groups that branch out on both sides | `roadmap-tree` |
| Compact top-down hierarchy | `tree` |
| Deep hierarchy with longer text | `wide-tree` |
| Hierarchy read by depth from left to right | `horizontal-tree` |
| Explicitly requested alternating rows | `process-flow` |
| Explicit owner lanes and ordered stages | `flow.swimlane` or `flow.band`, within their respective contract |

`layout.planTreeLayout(spec, options, "auto")` uses depth and breadth to choose
a top-down tree. Alternating rows require an explicit `process-flow` choice. Put secondary routes beside the primary flow
and test that the flow can be followed without tracing them. The
[authoring guide](../../guides/javascript-authoring.md#tree-layout-and-data-only-specs)
has a runnable tree spec.

## Follow the main path

Start at the top and move down through the handoffs. Use left to right when
it better matches the requested view. Measure each card, leave room for its
outgoing label and place the next card beyond that gap. Let the canvas grow.

In the [delivery example](../../../skills/locus-draw/assets/common-cases/delivery-receipt.mjs),
follow Scheduler → Dispatcher → Gateway. The retry worker enters at the
dispatcher. The receipt returns on the left. The dispatcher logs it on the
right. These branches need different amounts of space.

![Delivery path with a side input, a receipt and a ledger](../../../skills/locus-draw/assets/common-cases/delivery-receipt.png)

[Editable scene](../../../skills/locus-draw/assets/common-cases/delivery-receipt.excalidraw) ·
[JavaScript placement](../../../skills/locus-draw/references/diagrams-js/layout.md#custom-composition)

## Connector routing and labels

| Case | Route to check |
| --- | --- |
| Aligned ports | A straight segment |
| Offset ports | A diagonal or shallow curve between the same endpoints |
| Reserved bypass | A rounded elbow within the corridor |

The [routing illustration](../../../skills/locus-draw/assets/common-cases/offset-routing.mjs) uses the same
center ports in each comparison. The shallow curve preserves horizontal
approaches. The elbow follows an orthogonal corridor.

![Diagonal, curve and elbow between identical ports](../../../skills/locus-draw/assets/common-cases/offset-routing.png)

Center the action and optional technology near the arrow in the gap between
cards. Reserve space for the longest line. Inspect the actual text bounds
when the card width or relationship label changes. See the
[JavaScript routing controls](../../../skills/locus-draw/references/diagrams-js/layout.md#connections-and-routing).

## Card types and title alignment

Use `Person` for a human role, `System` for a system boundary, `Container` for
a deployable unit and `ContainerDb` for its persistent store. Give each card
a stable identifier. Show the role, title, technology and short responsibility
in separate fields. Keep supporting details in the source model.

For choice of title alignment, font and stroke, see
[JS/TS appearance](../../guides/javascript-authoring.md#choose-the-appearance).
The [C4 container example](../../../skills/locus-draw/references/diagrams-js/type-c4-container.md)
shows the system boundary and the database cylinder.

## Check a change

Render from the source and read at the intended scale. Compare the direction,
ports, labels, clearances and reading order against the same source facts.
Open and edit a copy of the scene when evaluating native editing behavior.
