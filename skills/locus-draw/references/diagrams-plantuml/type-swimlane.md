# Swimlane workflow in PlantUML

## When to use it

Show who acts at each step and where work crosses ownership boundaries.
Owner columns suit a top-down flow, especially when a branch returns work to
an earlier owner. Apply [flowchart and workflow craft](../composition-types/craft-flowchart.md) for decision separation and density caps.

## Related types

Use a [branching process](type-branching-process.md) if ownership is
irrelevant. Use a [staged process](type-staged-process.md) when both ownership
and a separate stage axis must be visible.

## Minimal source

```plantuml
@startuml
|Employee|
start
:Submit claim;
|Manager|
:Review claim;
stop
@enduml
```

## Limits

The lane and Activity nodes in this source have no editable position
records. Keep geometry decisions in the PlantUML source. The
[JavaScript pair](../diagrams-js/type-swimlane.md) also uses vertical owner columns and
shows end states as terminal activities.
