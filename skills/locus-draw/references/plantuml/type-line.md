# Line chart in PlantUML

## When to use it

How did two queues change over unequal day intervals, including a missing reading? This example answers that question with a numeric PlantUML chart.

## Related types

Use scatter for independent observations with no continuity between them. [View the related example](type-scatter.md).

## Minimal source

```plantuml
@startchart
x-axis 0 --> 12
y-axis 0 --> 40
line "Queue" [(0,8),(2,14),(12,24)]
@endchart
```

## Walk through the complete example

Read the [complete source](../../assets/types/line/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the chart source. |
| 2–4 | Put elapsed days on a numeric axis and keep the count axis horizontal in the heading. |
| 5–6 | Draw the first series only over observed intervals. Split at the missing reading on day five. |
| 7 | Use a second color for the continuous comparison series. |
| 8 | Map each color to its queue and explain why the blue line breaks. |
| 9 | Close the source. |

## Limits

The horizontal axis uses elapsed days. Do not connect across a missing reading. Slopegraphs, ridgelines and bump charts require different encodings.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/line/plantuml.puml" \
  --out-dir out/line-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/line/plantuml.puml) · [Editable scene](../../assets/types/line/plantuml.excalidraw)

![Line chart example](../../assets/types/line/plantuml.png)
