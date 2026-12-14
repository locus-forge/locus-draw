# Ranked pyramid in PlantUML

## When to use it

Show four priorities as equal-height tiers. The broad base contains the foundational priority and the narrow top contains the highest tier.

## Related types

Use the [JavaScript funnel](../diagrams-js/type-pyramid.md) when widths need to encode
counts across stages. Use a layered architecture diagram to show technical
responsibilities and dependencies.

## Minimal source

```plantuml
@startdot
digraph Priorities {
  graph [rankdir=TB, ranksep=0.125, label="Reliability priorities",
    labelloc=t, fontname="Helvetica", fontsize=20, pad=0.25]
  node [shape=trapezium, fixedsize=true, height=0.625, style=filled,
    color="#65778B", fillcolor="#E6EDF4", fontname="Helvetica", fontsize=14]
  recovery   [label="Recovery", width=1.5, fillcolor="#D8E7F5"]
  containment [label="Containment", width=2.125]
  detection  [label="Detection", width=2.875]
  prevention [label="Prevention", width=4]
  recovery -> containment -> detection -> prevention [style=invis]
}
@enddot
```

## Limits

Width expresses rank. The tiers have deliberate gaps. The verified dimensions transfer as four closed, editable outlines. Rebuild after changing widths or heights. An earlier set of DOT dimensions caused the installed Draw to reject a resize during Excalidraw restore.
