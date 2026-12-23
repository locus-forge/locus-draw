# Linear process in PlantUML

## When to use it

Show a single uninterrupted path from an entry to a result. Give actions
verb-led captions, keep the chain on one reading axis for a short flow, and apply [flowchart and workflow craft](../composition-types/craft-flowchart.md) for step naming and density caps.

## Related types

Use a [branching process](type-branching-process.md) for choices and retries.
Use a [data flow](type-data-flow.md) when the arrows should name payloads
rather than the order of work.

## Minimal source

```plantuml
@startuml
left to right direction
rectangle "Record visitor name" as record_name
rectangle "Allocate a badge" as allocate
record_name --> allocate
@enduml
```

## Limits

The named rectangles can take [placement](layout.md) and
[details](details.md) records. Keep the links in source order even if
you adjust a cell. The [JavaScript pair](../diagrams-js/type-linear-process.md)
uses an oval for the arrival event and explicit spacing between cards.
