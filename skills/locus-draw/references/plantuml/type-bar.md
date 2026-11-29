# Bar chart in PlantUML

## When to use it

How do resolved tickets compare across queues on a common count scale? This example answers that question with a numeric PlantUML chart.

## Related types

Use Gantt for bars whose position and length describe work on a calendar. [View the related example](type-gantt.md).

## Minimal source

```plantuml
@startchart
x-axis [Help, Setup]
y-axis 0 --> 20
bar "Resolved" [5, 15] labels
@endchart
```

## Walk through the complete example

Read the [complete source](../../assets/types/bar/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the chart source. |
| 2–4 | Label the category axis and set a count scale starting at zero. |
| 5 | Encode the three counts as bars and label their exact values. |
| 6 | Close the source. |

## Limits

This example uses nonnegative counts and a zero baseline. Bar length carries the value. Keep the count unit in a horizontal title. A rotated vertical-axis label is rejected by the transfer.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/bar/plantuml.puml" \
  --out-dir out/bar-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/bar/plantuml.puml) · [Editable scene](../../assets/types/bar/plantuml.excalidraw)

![Bar chart example](../../assets/types/bar/plantuml.png)
