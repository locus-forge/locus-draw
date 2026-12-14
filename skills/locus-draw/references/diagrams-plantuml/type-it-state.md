# IT current-state in PlantUML

## When to use it

Which team still owns a live legacy service, and what shared dependency would a migration affect? This example answers that question with native PlantUML elements.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-it-state.md)

Use a C4 context view to focus on system users and neighbors. [Read the related syntax](type-c4-context.md).

## Minimal source

```plantuml
@startuml
package "Finance · active" {
  component Ledger
}
database Warehouse
Ledger --> Warehouse : balances
@enduml
```

## Limits

This is one current-state inventory. Ownership is stated in the boundary label. It does not imply a migration sequence.
