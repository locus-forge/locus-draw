# Architecture delta in PlantUML

## When to use it

Which service and connection change when the indexer is replaced? This example answers that question with native PlantUML elements.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-architecture-delta.md)

Use C4 components to inspect one snapshot inside a running unit. [Read the related syntax](type-c4-component.md).

## Minimal source

```plantuml
@startuml
package Before {
  [API] as before
  before --> [Legacy] : batch
}
package After {
  [API] as after
  after --> [Search] : stream
}
@enduml
```

## Limits

The bracketed keys match logical services between snapshots. Scene elements in the two snapshots have distinct identities.
