# Medallion in PlantUML

## When to use it

What quality and access rule applies at each data tier? This example answers that question with native PlantUML elements.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-medallion.md)

Use a data flow to show individual payloads and consumers. [Read the related syntax](type-data-flow.md).

## Minimal source

```plantuml
@startuml
database "Bronze: raw" as B
database "Silver: clean" as S
database "Gold: totals" as G
B --> S : validate
S --> G : reconcile
@enduml
```

## Limits

The transition labels state the quality gates. The diagram documents permissions but does not enforce them.
