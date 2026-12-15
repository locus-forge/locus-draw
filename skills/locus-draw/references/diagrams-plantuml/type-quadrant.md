# Quadrant in PlantUML

## When to use it

Which changes combine low effort with high impact? This example answers that question with a numeric PlantUML chart.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-quadrant.md)

Use scatter when observing two variables without decision thresholds. [Read the related syntax](type-scatter.md).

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

## Limits

Each point encodes two independent scores. A point on a threshold has no unique side unless you specify a tie rule.
