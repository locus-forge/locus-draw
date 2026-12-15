# Org chart in PlantUML

## When to use it

Who manages the support teams, and where should an incident be escalated? This example answers that question with native PlantUML elements.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-org-chart.md)

Use a task tree for decomposing work into subtasks. [Read the related syntax](type-task-tree.md).

## Minimal source

```plantuml
@startuml
rectangle Director
rectangle Support
rectangle Platform
Director -- Support
Director -- Platform
Support ..> Platform : escalate
@enduml
```

## Limits

Lines describe direct reporting. The labeled dashed arrow is operational escalation and changes no reporting relationship.
