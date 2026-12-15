# Fishbone in PlantUML

## When to use it

Which groups of causes could explain slow check-in? This example answers that question with a DOT graph laid out by Graphviz.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-fishbone.md)

A task tree breaks down work. A fishbone organizes possible contributors to an effect. [Read the related syntax](type-task-tree.md).

## Minimal source

```plantuml
@startdot
digraph causes {
  rankdir=LR;
  joint [shape=point];
  Staffing -> joint [arrowhead=none];
  Systems -> joint [arrowhead=none];
  joint -> Delay;
}
@enddot
```

## Limits

Each rib carries its group and specific cause. The example records hypotheses; the geometry does not measure causal weight.
