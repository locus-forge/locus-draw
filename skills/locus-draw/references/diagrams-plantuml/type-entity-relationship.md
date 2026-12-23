# Entity relationship diagram in PlantUML

## When to use it

Show entities, their fields and the number of instances that can participate at each end of a relationship. Mark identifying and foreign keys wherever they help the reader follow the join, and apply [data model craft](../composition-types/craft-data-model.md) for crow's-foot reading rules, column caps, and bounded-context splits.

## Related types

Use [data flow](type-data-flow.md) for payloads moving between processes and stores. Use [C4 containers](type-c4-container.md) for the running services and data stores that implement the model.

## Minimal source

```plantuml
@startuml
entity Member
entity Loan
Member ||--o{ Loan : borrows
@enduml
```

## Limits

The tested transfer keeps the cardinality visible. Some endpoint strokes are separate editable lines, so select them with the relationship when moving it. The [JavaScript pair](../diagrams-js/type-entity-relationship.md) writes cardinalities as text.
