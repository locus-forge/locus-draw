# C4 component in PlantUML

## When to use it

Show how components divide responsibility inside a container and how that
container sits inside its system. Put outside dependencies beyond the
system boundary, and apply [architecture craft](../composition-types/craft-architecture.md) for boundary and edge hygiene.

## Related types

Use [C4 container](type-c4-container.md) for separate deployments. Use
[sequence](type-sequence.md) when the reader needs the timing or repeated
messages between the parts.

## Minimal source

```plantuml
@startuml
!include <C4/C4_Component>
System_Boundary(notifications, "Notification Service") {
  Container_Boundary(worker, "Notification Worker") {
    Component(adapter, "Delivery Adapter", "", "Sends content")
  }
}
System_Ext(gateway, "SMS Gateway")
Rel(adapter, gateway, "Sends content", "HTTPS")
@enduml
```

## Limits

Only include technology you can name accurately. For placement, use the
individual aliases from the [grid sidecar](layout.md). These are C4
responsibility boundaries. The [JavaScript pair](../diagrams-js/type-c4-component.md) composes the nested dashed frames manually and keeps the same actions and protocol.
