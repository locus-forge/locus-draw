# Story map in PlantUML

## When to use it

Which stories complete the first release of a booking journey? This example answers that question with a Salt grid with shared row and column headings.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-story-map.md)

Use a staged process for how work flows through a single scenario. [Read the related syntax](type-staged-process.md).

## Minimal source

```plantuml
@startsalt
{#
Release | Find | Book
First | Search | One seat
RELEASE CUT | --- | ---
Later | Saved search | Group booking
}
@endsalt
```

## Limits

Rows describe release scope. Reading down a column changes release priority, not journey stage.
