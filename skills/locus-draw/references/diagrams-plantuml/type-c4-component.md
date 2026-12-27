# C4 component in PlantUML

## When to use it

Show how components divide responsibility inside a container and how that
container sits inside its system. Keep other runtimes outside the container
and external systems beyond the system boundary. For changes,
[trace existing routes](../composition-types/craft-architecture.md#component-changes)
before choosing the [reading direction](../composition-types/view-conventions.md#choose-the-reading-axis).

## Related types

Use [C4 container](type-c4-container.md) for separate deployments. Use
[sequence](type-sequence.md) when the reader needs the timing or repeated
messages between the parts.

## Minimal source

```plantuml
@startuml
!include <C4/C4_Component>
UpdateRelStyle("#000000", "#52647A")
UpdateElementStyle("external_system", $bgColor="#576B7D")
<style>
.component {
  MinimumWidth 212
}
</style>
System_Boundary(notifications, "Notification Service") {
  Container_Boundary(worker, "Notification Worker") {
    Component(formatter, "Message Formatter", "", "Prepares content")
    Component(adapter, "Delivery Adapter", "", "Sends content")
  }
}
System_Ext(gateway, "SMS Gateway")
Rel(formatter, adapter, "Passes content")
Rel(adapter, gateway, "Sends content", "HTTPS")
@enduml
```

## Limits

Only include technology you can name accurately. For new components, match
the number of label lines and use a shared minimum width. Check the rendered
sizes because longer labels can still expand. Keep a supplied source intact
on transfer. The [JavaScript pair](../diagrams-js/type-c4-component.md) composes the nested dashed frames manually and keeps the same actions and protocol.
