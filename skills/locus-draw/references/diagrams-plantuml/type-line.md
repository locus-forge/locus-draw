# Line chart in PlantUML

## When to use it

How did two queues change over unequal day intervals, including a missing reading? This example answers that question with a numeric PlantUML chart.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-line.md)

Use scatter for independent observations with no continuity between them. [Read the related syntax](type-scatter.md).

## Minimal source

```plantuml
@startchart
x-axis 0 --> 12
y-axis 0 --> 40
line "Queue" [(0,8),(2,14),(12,24)]
@endchart
```

## Limits

The horizontal axis uses elapsed days. Do not connect across a missing reading. Slopegraphs, ridgelines and bump charts require different encodings.
