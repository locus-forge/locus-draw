# DP integration in PlantUML

## When to use it

How do two producers reach two consumers through the data platform? This example answers that question with native PlantUML elements.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-dp-integration.md)

Use a data flow to trace a particular dataset through processing steps. [Read the related syntax](type-data-flow.md).

## Minimal source

```plantuml
@startuml
package Platform {
  component Core
}
Orders --> Core
Invoices --> Core
Core --> Finance
Core --> Operations
@enduml
```

## Limits

The arrows identify integration interfaces. Their widths do not encode throughput.
