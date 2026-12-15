# Unit Grid in PlantUML

## When to use it

How much of one hundred audited tickets met their response target? This example answers that question with native PlantUML elements.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-unit-grid.md)

Use a bar chart to compare values across several categories. [Read the related syntax](type-bar.md).

## Minimal source

```plantuml
@startuml
legend
  2 of 4 units met target
  |<#5888B5> · |<#5888B5> · |
  |<#E5EAF0> · |<#E5EAF0> · |
endlegend
@enduml
```

## Limits

Each of the 100 equally sized cells represents one percentage point. The input denominator must be positive. Change the counts in the source and rebuild to refresh the fill and title together.
