# Gantt chart in PlantUML

## When to use it

Show when tasks run, how long they take, and which tasks depend on earlier work. Use a milestone for a dated event with no duration, and apply [schedule and Gantt craft](../composition-types/craft-schedule.md) for coherent timeframes, dependency-driven starts, and sectioning.

## Related types

Use a [task tree](type-task-tree.md) when the reader needs a hierarchy of work. Use a [staged process](type-staged-process.md) when the sequence of handoffs and ownership matter more than calendar dates.

## Minimal source

```plantuml
@startgantt
Project starts 2026-05-04
[Draft] lasts 2 days
[Review] lasts 2 days
[Review] starts at [Draft]'s end
@endgantt
```

## Limits

PlantUML calculates the bars from the source dates and dependency. The transferred scene contains editable drawing elements. Update and rebuild the source to recalculate the schedule. The [JavaScript pair](../diagrams-js/type-gantt.md) renders the same dates and durations from a fixed daily grid.
