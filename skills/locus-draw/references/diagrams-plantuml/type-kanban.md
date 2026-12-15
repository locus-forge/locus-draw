# Kanban in PlantUML

## When to use it

Which work is blocked or at the work-in-progress limit? This example answers that question with a Salt grid with shared row and column headings.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-kanban.md)

A swimlane shows handoffs between responsible actors over time. [Read the related syntax](type-swimlane.md).

## Minimal source

```plantuml
@startsalt
{#
Ready | Active (1/1)
Review draft | BLOCKED: account setup
}
@endsalt
```

## Limits

The board is a dated snapshot. WIP counts exclude the heading and the empty positions.
