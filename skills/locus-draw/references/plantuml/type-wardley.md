# Wardley map in PlantUML

## When to use it

Map a value chain against stages of evolution. The example shows a search strategy and highlights the planned movement of Ranking toward Product.

## Related types

Use a dependency diagram when position carries no strategic meaning. Use a quadrant when two independent axes matter and the value chain is outside the question.

## Minimal source

```plantuml
@startdot
digraph SearchStrategy {
  graph [layout=nop2, splines=line, outputorder=edgesfirst, _background="
    c 7 -#596D83 L 3 66 206 66 39 466 39
    c 7 -#C7D2DF L 2 166 39 166 206 L 2 266 39 266 206 L 2 366 39 366 206"]
  node [shape=plaintext, fontname="Helvetica", fontsize=13, fontcolor="#263B51"]
  title [label="Search strategy", pos="266,227!", fontsize=19]
  visible [label="Visible", pos="32,200!"]
  hidden [label="Invisible", pos="32,43!"]
  genesis [label="Genesis", pos="116,22!"]
  custom [label="Custom-built", pos="216,22!"]
  product [label="Product", pos="316,22!"]
  commodity [label="Commodity", pos="416,22!"]
  moveLegend [label="Dashed arrow · planned evolution", pos="331,6!", fontcolor="#8B4639"]

  node [shape=circle, fixedsize=true, width=0.15, label="", style=filled,
    fillcolor=white, color="#344B61"]
!procedure $component($id, $name, $x, $y, $fill="white", $ink="#344B61")
  !$caption = $id + "_caption"
  !$labelY = $y + 23
  $id [pos="$x,$y!", fillcolor="$fill", color="$ink"]
  $caption [label="$name", pos="$x,$labelY!", shape=plaintext, fixedsize=false,
    width=0, height=0, style="", fontcolor="#263B51"]
!endprocedure
$component("need", "Find products", 115, 181)
$component("ranking", "Ranking", 223, 131, "#F6D8D0", "#9E4C3B")
$component("index", "Search index", 333, 91)
$component("hosting", "Hosting", 425, 59)
  next [pos="306,131!", style=invis]
  edge [dir=none, color="#687D92"]
  need -> ranking -> index -> hosting
  ranking -> next [dir=forward, color="#9E4C3B", style=dashed, arrowsize=0.65]
}
@enddot
```

## Walk through the complete example

The line numbers refer to [plantuml.puml](../../assets/types/wardley/plantuml.puml).

| Lines | What they do |
| --- | --- |
| 1–5 | Opens a fixed-position DOT graph. The background draws the visibility axis, the evolution axis and three stage separators. |
| 6–14 | Places the title, the two visibility labels, the four band names and the movement key. |
| 16–17 | Sets the size and appearance of the editable component dots. |
| 18–24 | Defines a helper that takes a component position in points and places its label 23 points above the dot. |
| 25–28 | Places the four components in the chosen bands and in decreasing order of visibility. Ranking uses an accent. |
| 29–32 | Adds the movement target and the three plain dependency lines. The dashed arrow marks the plan to move Ranking into Product. |
| 33–34 | Closes the graph and PlantUML block. |

## Limits

This example has four qualitative stages and an ordinal visibility axis. Choose coordinates for the component positions inside these stages. DOT routes the dependencies from the points. In Excalidraw the three dependency lines stay attached to both dots. The dashed movement arrow is bound to Ranking at its start. Its tip is free, and text labels are separate editable elements. Rebuild from source to recompute the label positions after moving a point.

## Run the example

From a project with [Draw and the transfer tools installed](../transfer.md#run-a-build), choose a fresh output directory and set `CHROMIUM_PATH`.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/wardley/plantuml.puml" \
  --out-dir out/wardley-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/wardley/plantuml.puml) · [Editable scene](../../assets/types/wardley/plantuml.excalidraw)

![Search value chain across four stages with a dashed movement arrow into Product](../../assets/types/wardley/plantuml.png)
