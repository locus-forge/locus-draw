# Venn diagram in PlantUML

## When to use it

Show which items belong to either of two sets and which belong to both. The example puts Build in Engineering, Rollback in Operations and Deploy in their intersection.

## Related types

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

## Walk through the complete example

The line numbers refer to [plantuml.puml](../../assets/types/venn/plantuml.puml).

| Lines | What they do |
| --- | --- |
| 1–4 | Opens a DOT graph. The `neato` layout keeps the chosen positions and permits overlap. The graph title sits above the sets. |
| 5–7 | Creates equal circles 2.4 inches wide. The center positions are 1.24 inches apart. The last two hex digits set the opacity of each fill. |
| 9–12 | Switches to plain text and places the set names above the circles. The exclamation mark pins each position. |
| 13–15 | Places Build inside Engineering, Deploy in the common lens and Rollback inside Operations. |
| 16–17 | Closes the graph and PlantUML block. |

## Limits

The example covers two circles and three labeled membership regions. The circle size and overlap are qualitative. When moving circles, move their separate labels as needed and check that each region label remains inside the intended region.

## Run the example

From a project with [Draw and the transfer tools installed](../transfer.md#run-a-build), choose a fresh output directory and set `CHROMIUM_PATH`.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/venn/plantuml.puml" \
  --out-dir out/venn-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/venn/plantuml.puml) · [Editable scene](../../assets/types/venn/plantuml.excalidraw)

![Engineering and Operations circles with Deploy in their shared region](../../assets/types/venn/plantuml.png)
