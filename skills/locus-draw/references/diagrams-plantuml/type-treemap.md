# Treemap in PlantUML

## When to use it

Compare the shares of a whole. The four tiles in this example show how 100 MB of a software bundle is divided.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-treemap.md)

Use a bar chart when precise comparisons are more important than the whole. Use a nested diagram when the boundaries describe scope without a quantity.

## Minimal source

```plantuml
@startdot
graph Bundle {
  graph [layout=patchwork, label="Bundle size (MB)", labelloc=t,
    fontname="Helvetica", fontsize=20, pad=0.25]
  node [style=filled, color="#53677B", fontname="Helvetica", fontsize=13,
    fontcolor="#162B41"]
  runtime [label="Runtime\n45 MB", area=45, fillcolor="#BCD2E8"]
  ui      [label="UI\n25 MB", area=25, fillcolor="#D2E1EF"]
  media   [label="Media\n20 MB", area=20, fillcolor="#DFEAF3"]
  fonts   [label="Fonts\n10 MB", area=10, fillcolor="#F0F5FA"]
}
@enddot
```

## Limits

The checked example is a flat set of positive quantities with short labels. Keep each printed quantity in sync with its area weight. A small tile may only have room for an abbreviation. In the nested comparison, Graphviz drew the group boundary and omitted its caption. Check label placement if sizes change.
