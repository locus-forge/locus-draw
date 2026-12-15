# Steps in PlantUML

## When to use it

How does a new editor publish a verified change? This example answers that question with native PlantUML elements.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-steps.md)

Use a linear process for an operational path with explicit entry and exit. [Read the related syntax](type-linear-process.md).

## Minimal source

```plantuml
@startuml
rectangle "1. Draft" as D
rectangle "2. Verify" as V
D -right-> V
@enduml
```

## Limits

Numbers encode order. The equal spacing carries no duration.
