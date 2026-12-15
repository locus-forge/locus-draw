# Layer stack in PlantUML

## When to use it

Which layer owns each component and which calls cross those layers? This example answers that question with native PlantUML elements.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-layers.md)

Use C4 components to inspect collaboration inside one runtime. [Read the related syntax](type-c4-component.md).

## Minimal source

```plantuml
@startuml
package Application {
  component API
}
package Persistence {
  database Store
}
API -down-> Store : query
@enduml
```

## Limits

The packages represent abstraction levels. Their vertical separation has no quantitative scale.
