# Nested in PlantUML

## When to use it

Which team and system own each service, and where does a request leave that boundary? This example answers that question with native PlantUML elements.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-nested.md)

Use C4 containers to explain execution and deployment responsibilities. [Read the related syntax](type-c4-container.md).

## Minimal source

```plantuml
@startuml
package Service {
  package Billing {
    rectangle Worker
  }
}
Worker --> Partner
@enduml
```

## Limits

Containment is spatial. Move the enclosing shapes and their contents together when editing the scene.
