# Data flow in PlantUML

## When to use it

Show where data originates, changes, persists, and is consumed. Label every
edge with the payload. Give durable storage a recognizable shape.

## Related types

Use a [linear process](type-linear-process.md) for the order of work, or
[sequence](type-sequence.md) for an exchange ordered by message time.

## Minimal source

```plantuml
@startuml
rectangle "Sensor Hub" as sensor
rectangle "Normalizer" as normalize
database "Reading Store" as store
sensor -right-> normalize : Raw samples
normalize -right-> store : Calibrated readings
@enduml
```

## Limits

The direction hints influence PlantUML's layout. To move a named shape
after transfer, use the [grid sidecar](layout.md). The
[JavaScript pair](../diagrams-js/type-data-flow.md) uses a labeled storage card
and places the directly fed Alert Service below the chain.
