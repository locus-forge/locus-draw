# Scatter plot in PlantUML

## When to use it

How does elapsed time vary with batch size? This example answers that question with a numeric PlantUML chart.

## Related types

Use a bar chart for one measure grouped into named categories. [View the related example](type-bar.md).

## Minimal source

```plantuml
@startchart
x-axis 0 --> 10
y-axis 0 --> 10
scatter "Runs" [(2,3),(8,6)]
@endchart
```

## Walk through the complete example

Read the [complete source](../../assets/types/scatter/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the chart source. |
| 2–4 | Supply explicit numeric ranges for both measurements. |
| 5 | Position each measured pair independently. |
| 6–7 | Mark a repeated coordinate separately and count omitted measurements in the caption. |
| 8 | Close the source. |

## Limits

A repeated point shares its position; the second series names it explicitly. Missing measurements have no coordinates. Bubble, beeswarm and box plot have different encodings. Put the vertical unit in the heading to keep it editable. Marker shapes distinguish the repeated coordinate at this PlantUML version.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/scatter/plantuml.puml" \
  --out-dir out/scatter-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/scatter/plantuml.puml) · [Editable scene](../../assets/types/scatter/plantuml.excalidraw)

![Scatter plot example](../../assets/types/scatter/plantuml.png)
