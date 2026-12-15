# Event modeling in PlantUML

## When to use it

How does a user command become a stored event and a read model? This example answers that question with native PlantUML elements.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-event-modeling.md)

Use sequence for calls and replies without the command, event and read-model roles. [Read the related syntax](type-sequence.md).

## Minimal source

```plantuml
@startuml
actor Editor
Editor -> Handler : Rename
Handler -> Journal : Renamed
Journal -> View : project event
@enduml
```

## Limits

This slice follows a single command through one event to one read model. Vertical order denotes causality, not elapsed time.
