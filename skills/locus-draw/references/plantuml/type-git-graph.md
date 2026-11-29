# Git graph in PlantUML

## When to use it

Which commits are the parents of a merge and which patch was copied? This example answers that question with a DOT graph laid out by Graphviz.

## Related types

A task tree handles decomposition. A merge commit has multiple parents. [View the related example](type-task-tree.md).

## Minimal source

```plantuml
@startdot
digraph history {
  A -> B -> M;
  A -> F -> M;
}
@enddot
```

## Walk through the complete example

Read the [complete source](../../assets/types/git-graph/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the Graphviz DOT source. |
| 2–4 | Use a left-to-right commit graph with compact labeled nodes. |
| 5–6 | Record the common root, diverging feature, and both parents of the merge. |
| 7–8 | Create a maintenance branch commit and distinguish patch provenance from parentage. |
| 9–11 | Align commits at the branch point and close the graph. |
| 12 | Close the source. |

## Limits

Solid arrows point from parent to child. The dashed cherry-pick identifies patch origin. It is not a second parent.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/git-graph/plantuml.puml" \
  --out-dir out/git-graph-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/git-graph/plantuml.puml) · [Editable scene](../../assets/types/git-graph/plantuml.excalidraw)

![Git graph example](../../assets/types/git-graph/plantuml.png)
