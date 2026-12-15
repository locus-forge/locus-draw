# Git graph in PlantUML

## When to use it

Which commits are the parents of a merge and which patch was copied? This example answers that question with a DOT graph laid out by Graphviz.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-git-graph.md)

A task tree handles decomposition. A merge commit has multiple parents. [Read the related syntax](type-task-tree.md).

## Minimal source

```plantuml
@startdot
digraph history {
  A -> B -> M;
  A -> F -> M;
}
@enddot
```

## Limits

Solid arrows point from parent to child. The dashed cherry-pick identifies patch origin. It is not a second parent.
