# Wardley map in PlantUML

## When to use it

Map a value chain against stages of evolution. The example shows a search strategy and highlights the planned movement of Ranking toward Product.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-wardley.md)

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

## Limits

This example has four qualitative stages and an ordinal visibility axis. Choose coordinates for the component positions inside these stages. DOT routes the dependencies from the points. In Excalidraw the three dependency lines stay attached to both dots. The dashed movement arrow is bound to Ranking at its start. Its tip is free, and text labels are separate editable elements. Rebuild from source to recompute the label positions after moving a point.
