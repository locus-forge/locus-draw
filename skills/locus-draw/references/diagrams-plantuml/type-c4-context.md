# C4 system context in PlantUML

## When to use it

Show who uses one system and which outside systems it depends on. Put the
system in focus between the person who starts the work and the external
services it calls. Use action labels to make those calls readable, and apply [architecture craft](../composition-types/craft-architecture.md) for level choice and external boundaries.

## Related types

Use [C4 container](type-c4-container.md) to open the system and show its
running units. Use [sequence](type-sequence.md) when the order of interactions
matters to the reader.

## Minimal source

```plantuml
@startuml
!include <C4/C4_Context>
Person(visitor, "Visitor")
System(portal, "Permit Portal")
Rel(visitor, portal, "Submits details")
@enduml
```

## Limits

The C4 library owns the person glyph and card sizing. Check the
[grid](layout.md) for transferred aliases before moving a card.
The [JavaScript pair](../diagrams-js/type-c4-context.md) composes a centered person silhouette and uses separate ports for the two external calls.
