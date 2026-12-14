# UML class diagram in PlantUML

## When to use it

Show the static structure of an object model. Use separate compartments for
the class name, attributes and operations. Read the relationship type from the
line style and endpoint marker, and the multiplicity from the label at each end.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-uml-class.md)

Use an [entity relationship diagram](type-entity-relationship.md) for data keys
and cardinality. Use a [sequence diagram](type-sequence.md) for calls and
returns ordered in time.

## Minimal source

```plantuml
@startuml
skinparam classAttributeIconSize 0
skinparam nodesep 110
hide empty members
hide circle

class Order {
  - id: String
  + total(): Money
}
class ExpressOrder
class LineItem

Order <|-- ExpressOrder
Order "1\n" *-right- "1..*" LineItem
@enduml
```

## Limits

With PlantUML 1.2026.6, the six relationships in this example stay distinguishable
by endpoint and line style. Transfer uses filled arrowheads for this example's
association and dependency. Italic interface text becomes regular editable text.
The explicit `«interface»` label and dashed realization link retain the interface
meaning. Class boxes, dividers, member text and connectors remain editable.
Multiplicity labels are separate text elements grouped with their relationship.
Check their placement after moving a class or changing the layout.
