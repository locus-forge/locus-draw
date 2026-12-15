# Schedule network in PlantUML

## When to use it

Which dependency path sets the finish time and how much slack remains? This example answers that question with native PlantUML elements.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-schedule-network.md)

Use Gantt when calendar dates and time-scaled bars matter. [Read the related syntax](type-gantt.md).

## Minimal source

```plantuml
@startuml
rectangle "Build: 4 days" as A
rectangle "Copy: 2 days" as B
rectangle "Verify: 1 day" as V
A --> V
B --> V
@enduml
```

## Limits

Durations and slack are stated in working days with a common start and no resource limits. Recalculate them after changing activities.
