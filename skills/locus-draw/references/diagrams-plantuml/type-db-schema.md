# Database schema in PlantUML

## When to use it

Which columns form a composite key and which foreign key points to the account? This example answers that question with native PlantUML elements. Apply [data model craft](../composition-types/craft-data-model.md) for type consistency, column budgets, and crow's-foot cardinality rules.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-db-schema.md)

Use ER for logical entities and cardinality. The physical schema adds concrete columns and indexes. [Read the related syntax](type-entity-relationship.md).

## Minimal source

```plantuml
@startuml
entity Account {
  * id : int <<PK>>
}
entity Purchase {
  * account_id : int <<PK,FK>>
  * item_no : int <<PK>>
}
Account ||--o{ Purchase
@enduml
```

## Limits

Keys and indexes are diagram annotations. The example does not generate a database migration. The transferred crow’s-foot strokes remain separate from the connector when you move an endpoint.
