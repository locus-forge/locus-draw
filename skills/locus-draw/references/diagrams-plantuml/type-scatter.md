# Scatter plot in PlantUML

## When to use it

How does elapsed time vary with batch size? This example answers that question with a numeric PlantUML chart.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-scatter.md)

Use a bar chart for one measure grouped into named categories. [Read the related syntax](type-bar.md).

## Minimal source

```plantuml
@startchart
x-axis 0 --> 10
y-axis 0 --> 10
scatter "Runs" [(2,3),(8,6)]
@endchart
```

## Limits

A repeated point shares its position; the second series names it explicitly. Missing measurements have no coordinates. Bubble, beeswarm and box plot have different encodings. Put the vertical unit in the heading to keep it editable. Marker shapes distinguish the repeated coordinate at this PlantUML version.
