# Timeline in PlantUML

## When to use it

Which releases share a date, and how long separates the next event? This example answers that question with dated milestones on a daily Gantt axis.

## Related types

Use Gantt when activities occupy intervals or depend on one another. [View the related example](type-gantt.md).

## Minimal source

```plantuml
@startgantt
Project starts 2026-03-02
[Pilot] happens 2026-03-03
[Review] happens 2026-03-10
@endgantt
```

## Walk through the complete example

Read the [complete source](../../assets/types/timeline/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the Gantt source. |
| 2–3 | Anchor the timeline and daily scale in March. |
| 4–6 | Give two distinct events the same date, and a later event a different one. |
| 7 | Close the source. |

## Limits

Each milestone occupies its own row. Its horizontal location is proportional to calendar days.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/timeline/plantuml.puml" \
  --out-dir out/timeline-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/timeline/plantuml.puml) · [Editable scene](../../assets/types/timeline/plantuml.excalidraw)

![Timeline example](../../assets/types/timeline/plantuml.png)
