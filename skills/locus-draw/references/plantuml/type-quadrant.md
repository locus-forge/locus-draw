# Quadrant in PlantUML

## When to use it

Which changes combine low effort with high impact? This example answers that question with a numeric PlantUML chart.

## Related types

Use scatter when observing two variables without decision thresholds. [View the related example](type-scatter.md).

## Minimal source

```plantuml
@startchart
x-axis 0 --> 10
y-axis 0 --> 10
line [(5,0),(5,10)]
line [(0,5),(10,5)]
scatter [(2,7)]
@endchart
```

## Walk through the complete example

Read the [complete source](../../assets/types/quadrant/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the chart source. |
| 2–4 | Use independent scores on a common zero-to-ten scale. Put the vertical measure in the title to keep text horizontal. |
| 5–6 | Draw the decision thresholds at five on both axes. |
| 7–9 | Place three projects at their scored coordinates and name them in the legend. |
| 10–15 | Label all four regions, and explain the point exactly on the threshold. |
| 16 | Close the source. |

## Limits

Each point encodes two independent scores. A point on a threshold has no unique side unless you specify a tie rule.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/quadrant/plantuml.puml" \
  --out-dir out/quadrant-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/quadrant/plantuml.puml) · [Editable scene](../../assets/types/quadrant/plantuml.excalidraw)

![Quadrant example](../../assets/types/quadrant/plantuml.png)
