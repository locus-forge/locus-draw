# Treemap in PlantUML

## When to use it

Compare the shares of a whole. The four tiles in this example show how 100 MB of a software bundle is divided.

## Related types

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

## Walk through the complete example

The line numbers refer to [plantuml.puml](../../assets/types/treemap/plantuml.puml).

| Lines | What they do |
| --- | --- |
| 1–4 | Opens a DOT graph and selects the Graphviz `patchwork` layout. The title names the quantity and unit. |
| 5–6 | Sets a common outline and label style for the tiles. |
| 7–10 | Gives each tile a name, a printed quantity and an `area` weight. Graphviz partitions the available square in proportion to those weights. |
| 11–12 | Closes the graph and PlantUML block. |

## Limits

The checked example is a flat set of positive quantities with short labels. Keep each printed quantity in sync with its area weight. A small tile may only have room for an abbreviation. In the nested comparison, Graphviz drew the group boundary and omitted its caption. Check label placement if sizes change.

## Run the example

From a project with [Draw and the transfer tools installed](../transfer.md#run-a-build), choose a fresh output directory and set `CHROMIUM_PATH`.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/treemap/plantuml.puml" \
  --out-dir out/treemap-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/treemap/plantuml.puml) · [Editable scene](../../assets/types/treemap/plantuml.excalidraw)

![Editable treemap with Runtime 45 MB, UI 25 MB, Media 20 MB and Fonts 10 MB](../../assets/types/treemap/plantuml.png)
