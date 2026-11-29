# User journey in PlantUML

## When to use it

At which stage does a customer need reassurance? This example answers that question with a Salt grid with shared row and column headings.

## Related types

A staged process emphasizes the actors doing the work at each stage. [View the related example](type-staged-process.md).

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

## Walk through the complete example

Read the [complete source](../../assets/types/journey/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the Salt source. |
| 2–3 | Give the stages and reader perspective a title. |
| 4 | Keep one vertical column for each stage in narrative order. |
| 5–6 | Align actions and corresponding feelings in the same column. |
| 7–8 | Name the evidence behind the moment of uncertainty. |
| 9 | Close the source. |

## Limits

The sentiment row is qualitative. Column widths do not measure time or feeling.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/journey/plantuml.puml" \
  --out-dir out/journey-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/journey/plantuml.puml) · [Editable scene](../../assets/types/journey/plantuml.excalidraw)

![User journey example](../../assets/types/journey/plantuml.png)
