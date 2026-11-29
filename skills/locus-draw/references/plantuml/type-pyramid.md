# Ranked pyramid in PlantUML

## When to use it

Show four priorities as equal-height tiers. The broad base contains the foundational priority and the narrow top contains the highest tier.

## Related types

Use the [JavaScript funnel](../js/type-pyramid.md) when widths need to encode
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

## Walk through the complete example

The line numbers refer to [plantuml.puml](../../assets/types/pyramid/plantuml.puml).

| Lines | What they do |
| --- | --- |
| 1–4 | Opens a top-to-bottom DOT graph, places the title and controls the gap between tiers. |
| 5–6 | Sets a common 0.625-inch height and trapezium shape for all tiers. |
| 7–10 | Names the four tiers and increases their widths toward the base. The first tier uses a distinct fill. |
| 11 | Orders the ranks with invisible edges. |
| 12–13 | Closes the graph and PlantUML block. |

## Limits

Width expresses rank. The tiers have deliberate gaps. The verified dimensions transfer as four closed, editable outlines. Rebuild after changing widths or heights. An earlier set of DOT dimensions caused the installed Draw to reject a resize during Excalidraw restore.

## Run the example

From a project with [Draw and the transfer tools installed](../transfer.md#run-a-build), choose a fresh output directory and set `CHROMIUM_PATH`.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/pyramid/plantuml.puml" \
  --out-dir out/pyramid-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/pyramid/plantuml.puml) · [Editable scene](../../assets/types/pyramid/plantuml.excalidraw)

![Four widening tiers from Recovery at the top to Prevention at the base](../../assets/types/pyramid/plantuml.png)
