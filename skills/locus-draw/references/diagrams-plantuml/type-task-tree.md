# Task tree in PlantUML

## When to use it

Show how an outcome decomposes into parent tasks and subtasks. Use levels
for depth and a separate arrow style for a real prerequisite.

## Related types

Use a [linear process](type-linear-process.md) for execution order. Use a
[branching process](type-branching-process.md) if a result selects branches.
Sibling order in a tree carries no prerequisite by itself.

## Minimal source

```plantuml
@startuml
rectangle "Release" as release
rectangle "Readiness" as readiness
rectangle "Rollout" as rollout
release -- readiness
release -- rollout
@enduml
```

## Limits

The PlantUML graph layout arranges the hierarchy from these links. Keep
layout hints hidden and distinguish a required dependency from membership.
The [JavaScript pair](../diagrams-js/type-task-tree.md) uses explicit levels and
orthogonal membership lines with the same independent prerequisite.
