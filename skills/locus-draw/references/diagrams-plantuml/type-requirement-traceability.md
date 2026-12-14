# Requirement traceability in PlantUML

## When to use it

Which requirements have implementation and verification evidence? This example answers that question with native PlantUML elements.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-requirement-traceability.md)

A task tree shows how work breaks down. Traceability follows evidence across different kinds of records. [Read the related syntax](type-task-tree.md).

## Minimal source

```plantuml
@startuml
rectangle R1
rectangle Decision
rectangle Test
R1 --> Decision
Decision --> Test
rectangle "R2: no evidence" as R2
@enduml
```

## Limits

An explicit gap means evidence is absent in this snapshot. It is not a failing test.
