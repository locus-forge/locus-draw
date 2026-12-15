# Loop in PlantUML

## When to use it

How does feedback from each release change the next hypothesis? This example answers that question with native PlantUML elements.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-loop.md)

Use a state machine for the events that change one subject’s state. [Read the related syntax](type-state-machine.md).

## Minimal source

```plantuml
@startuml
rectangle Propose
rectangle Release
rectangle Observe
Propose --> Release
Release --> Observe
Observe --> Propose : refine
@enduml
```

## Limits

The feedback arrow closes the loop. Dashed links explain the accumulating state and do not add stages.
