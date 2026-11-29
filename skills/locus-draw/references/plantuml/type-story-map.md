# Story map in PlantUML

## When to use it

Which stories complete the first release of a booking journey? This example answers that question with a Salt grid with shared row and column headings.

## Related types

Use a staged process for how work flows through a single scenario. [View the related example](type-staged-process.md).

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

## Walk through the complete example

Read the [complete source](../../assets/types/story-map/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the Salt source. |
| 2–3 | Divide the map into narrative steps and release rows. |
| 4 | Read the activities across the top. |
| 5 | A first-release slice includes a basic story for every activity. |
| 6–8 | Label the release cut and put later stories below it. |
| 9 | Close the source. |

## Limits

Rows describe release scope. Reading down a column changes release priority, not journey stage.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/story-map/plantuml.puml" \
  --out-dir out/story-map-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/story-map/plantuml.puml) · [Editable scene](../../assets/types/story-map/plantuml.excalidraw)

![Story map example](../../assets/types/story-map/plantuml.png)
