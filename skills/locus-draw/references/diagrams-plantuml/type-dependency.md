# Dependency graph in PlantUML

## When to use it

Which libraries share a dependency and where is the build cycle? This example answers that question with native PlantUML elements.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-dependency.md)

Use a task tree for a hierarchy of ownership or decomposition. [Read the related syntax](type-task-tree.md).

## Minimal source

```plantuml
@startuml
component App
component Tests
component Parser
component Schema
App --> Parser
Tests --> Parser
Parser --> Schema
Schema ..> Parser
@enduml
```

## Limits

This example covers a directed dependency graph with fan-in and a cycle. It does not implement the arc-diagram variant.
