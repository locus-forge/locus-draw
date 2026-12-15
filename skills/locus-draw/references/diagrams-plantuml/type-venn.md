# Venn diagram in PlantUML

## When to use it

Show which items belong to either of two sets and which belong to both. The example puts Build in Engineering, Rollback in Operations and Deploy in their intersection.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-venn.md)

Use a matrix to compare many sets against the same list of items. Use a nested diagram to show containment.

## Minimal source

```plantuml
@startdot
graph Access {
  graph [layout=neato, overlap=true, label="Release access", labelloc=t,
    fontname="Helvetica", fontsize=20, pad=0.2]
  node [shape=circle, fixedsize=true, width=2.4, label="", style=filled, penwidth=1.5]
  engineering [pos="-0.62,0!", color="#345981", fillcolor="#91BEF05C"]
  operations  [pos="0.62,0!", color="#88612F", fillcolor="#ECC4875C"]

  node [shape=plaintext, fixedsize=false, width=0, height=0, style="",
    fontname="Helvetica", fontsize=14, fontcolor="#192B3D"]
  engineering_name [label="Engineering", pos="-0.87,1.40!"]
  operations_name  [label="Operations", pos="0.87,1.40!"]
  engineering_only [label="Build", pos="-1.16,0!"]
  both             [label="Deploy", pos="0,0!", fontcolor="#8B392D"]
  operations_only  [label="Rollback", pos="1.16,0!"]
}
@enddot
```

## Limits

The example covers two circles and three labeled membership regions. The circle size and overlap are qualitative. When moving circles, move their separate labels as needed and check that each region label remains inside the intended region.
