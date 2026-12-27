# Adjust individual positions after transfer

Keep the source composition on transfer. For a new directed view, follow the
[reading direction](../composition-types/view-conventions.md#choose-the-reading-axis)
in the source. The coordinates below are optional corrections to individual
positions. They do not define the arrangement of a new diagram.

Build the [unmodified source](authoring.md) first and inspect the page's
`<stem>.grid.json`. Add a record only for an element that should move.
Use the element's `name`, typically a PlantUML alias or qualified name,
or the Graphviz node name in DOT. A unique last segment is enough.
Wrap names that contain spaces in double quotes.

Put each directive on a line by itself in the relevant diagram or page.

```plantuml
@startuml
rectangle "Draft" as draft
rectangle "Publish" as publish
draft --> publish
'draw: grid step (140, 95)
'draw: place publish at (1.5, 1)
@enduml
```

- The top-left element center is the grid origin. Coordinates grow right
  and down. Cells allow integer and half-step coordinates.
- Without an explicit step, Draw measures the median gap between rows and
  between columns of element centers, excluding boundaries and clusters.
  An axis with only one row or column can use the other axis's step.
- The shape and its grouped text or icon move together. Other elements
  keep their positions. Links on a moved shape are rerouted and labels
  repositioned. The canvas grows when the moved content needs more room.
- The sidecar records the origin, step and its source, named centers,
  exact and nearest addressable cells, and the move's `placed.from` and
  `placed.to`. Sequence participants can appear in `notOnGrid`. Placement
  does not move sequence participants, unnamed Activity steps, or a
  boundary whose contents would stay behind.

In a single-page build, all records apply to that page. In a multipage
build, keep records with their page after `@start…` or `newpage`. If
preprocessing can hide or introduce page boundaries, split the relevant
diagram into its own source. Native PlantUML ignores these comments.

| Code | Repair |
| --- | --- |
| `DRAW_COMMAND_UNKNOWN`, `DRAW_COMMAND_INVALID`, `DRAW_CELL_INVALID` | Check the directive name, syntax, one step per page and one placement per element. Use a positive step and a cell in multiples of 0.5. |
| `DRAW_NAME_UNKNOWN`, `DRAW_NAME_AMBIGUOUS`, `DRAW_PLACE_UNSUPPORTED` | Check the page's named shapes, qualify an ambiguous name, or choose an element with a placeable shape |
| `DRAW_GRID_UNDEFINED` | Supply `grid step` if there are too few named elements to measure a step |
| `DRAW_RECORD_PAGE` | Use a source whose page boundaries Draw can associate with the records |
| `DRAW_PLACE_OVERLAP`, `DRAW_LINK_CROSSING` | The build succeeds. Inspect the new cell, links and labels, and adjust when the warning affects readability. |
