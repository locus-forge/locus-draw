# Timeline in PlantUML

## When to use it

Which releases share a date, and how long separates the next event? This example answers that question with dated milestones on a daily Gantt axis. Apply [schedule and Gantt craft](../composition-types/craft-schedule.md) for timeframe coherence and milestone naming.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-timeline.md)

Use Gantt when activities occupy intervals or depend on one another. [Read the related syntax](type-gantt.md).

## Minimal source

```plantuml
@startgantt
Project starts 2026-03-02
[Pilot] happens 2026-03-03
[Review] happens 2026-03-10
@endgantt
```

## Limits

Each milestone occupies its own row. Its horizontal location is proportional to calendar days.
