# Service blueprint in PlantUML

## When to use it

What does a customer see during booking and which hidden work supplies the result? This example answers that question with a DOT graph laid out by Graphviz.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-service-blueprint.md)

A swimlane assigns actions to owners. A blueprint adds the boundary of customer visibility. [Read the related syntax](type-swimlane.md).

## Minimal source

```plantuml
@startdot
digraph booking {
  node [shape=box];
  subgraph cluster_visible {label="Visible"; confirm;}
  subgraph cluster_hidden {label="Backstage"; reserve;}
  reserve -> confirm [label="reference"];
}
@enddot
```

## Limits

The cross-boundary arrow follows the confirmation reference. Stage columns express sequence, not duration. The arrow is bound to the table object; moving an individual cell label does not reroute the handoff.
