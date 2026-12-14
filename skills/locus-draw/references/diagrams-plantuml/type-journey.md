# User journey in PlantUML

## When to use it

At which stage does a customer need reassurance? This example answers that question with a Salt grid with shared row and column headings.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-journey.md)

A staged process emphasizes the actors doing the work at each stage. [Read the related syntax](type-staged-process.md).

## Minimal source

```plantuml
@startsalt
{#
Stage | Reserve | Arrive
Action | Book | Check in
Feeling | Unsure | Reassured
}
@endsalt
```

## Limits

The sentiment row is qualitative. Column widths do not measure time or feeling.
