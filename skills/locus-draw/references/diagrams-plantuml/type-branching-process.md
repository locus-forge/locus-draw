# Branching process in PlantUML

## When to use it

Show the action that produces a decision input, the decision itself, the
labelled outcomes, and the exact step a retry returns to. Apply [flowchart and workflow craft](../composition-types/craft-flowchart.md) for decision separation, grouping thresholds, and density caps.

## Related types

Use a [linear process](type-linear-process.md) for a single path with no
decision. Use a [swimlane](type-swimlane.md) when handoffs between owners
are central.

## Minimal source

```plantuml
@startuml
start
repeat
  :Check address;
backward :Request correction;
repeat while (Address valid?) is (Invalid) not (Valid)
:Dispatch parcel;
stop
@enduml
```

## Limits

These Activity steps have no transferable aliases for [placement](layout.md)
or [details](details.md). PlantUML places the loop and uses an explicit join.
The [JavaScript pair](../diagrams-js/type-branching-process.md) represents the same retry
with a separate correction card and a rounded return into the check.
