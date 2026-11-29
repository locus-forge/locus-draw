# Kanban in PlantUML

## When to use it

Which work is blocked or at the work-in-progress limit? This example answers that question with a Salt grid with shared row and column headings.

## Related types

A swimlane shows handoffs between responsible actors over time. [View the related example](type-swimlane.md).

## Minimal source

```plantuml
@startsalt
{#
Ready | Active (1/1)
Review draft | BLOCKED: account setup
}
@endsalt
```

## Walk through the complete example

Read the [complete source](../../assets/types/kanban/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the Salt source. |
| 2–3 | Use a bordered table to hold the state of the board at noon. |
| 4 | Name the states and show occupancy against each work limit. |
| 5–6 | List the tickets under their current state and identify the blocker in words. |
| 7 | Close the board. The empty position is only a layout cell. |
| 8 | Close the source. |

## Limits

The board is a dated snapshot. WIP counts exclude the heading and the empty positions.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/kanban/plantuml.puml" \
  --out-dir out/kanban-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/kanban/plantuml.puml) · [Editable scene](../../assets/types/kanban/plantuml.excalidraw)

![Kanban example](../../assets/types/kanban/plantuml.png)
