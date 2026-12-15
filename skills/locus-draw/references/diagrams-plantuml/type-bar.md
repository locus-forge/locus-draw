# Bar chart in PlantUML

## When to use it

How do resolved tickets compare across queues on a common count scale? This example answers that question with a numeric PlantUML chart.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-bar.md)

Use Gantt for bars whose position and length describe work on a calendar. [Read the related syntax](type-gantt.md).

## Minimal source

```plantuml
@startchart
x-axis [Help, Setup]
y-axis 0 --> 20
bar "Resolved" [5, 15] labels
@endchart
```

## Limits

This example uses nonnegative counts and a zero baseline. Bar length carries the value. Keep the count unit in a horizontal title. A rotated vertical-axis label is rejected by the transfer.
