# Staged process in PlantUML

## When to use it

Show which owner acts during each successive stage. Use one axis for time
or stage order and the other for ownership. Name the artifact on a handoff
arrow, give feedback a visible guard and a route back to the earlier stage, and apply [flowchart and workflow craft](../composition-types/craft-flowchart.md) for density and split triggers.

## Related types

Use a [swimlane](type-swimlane.md) if flow alone supplies enough order
and the reader does not need stage columns. Use [sequence](type-sequence.md)
when messages and their temporal order are the main story.

## Minimal source

```plantuml
@startdot
digraph staged {
  graph [rankdir=LR, newrank=true]
  subgraph cluster_intake { label="Intake"; receive; intake_gap [style=invis]; }
  subgraph cluster_repair { label="Repair"; repair_gap [style=invis]; diagnose; }
  { rank=same; receive; repair_gap; }
  { rank=same; intake_gap; diagnose; }
  receive -> diagnose [label="Return ticket"];
}
@enddot
```

## Limits

DOT needs Graphviz and uses DOT attributes for styling. A Draw PlantUML
style include is invalid here. Transfer can use Graphviz node names for
[placement](layout.md); a populated owner cluster cannot be moved as
a unit. DOT uses implicit stage columns and a compact bottom return. The
[JavaScript pair](../diagrams-js/type-staged-process.md) uses numbered stages and
template geometry.
