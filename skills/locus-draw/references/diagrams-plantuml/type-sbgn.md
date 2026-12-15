# SBGN in PlantUML

## When to use it

Which pool is consumed, what is produced, and which factor modulates this step? This example answers that question with a DOT graph laid out by Graphviz.

## Related types

[Same diagram in JavaScript](../diagrams-js/type-sbgn.md)

A data flow follows records, transformations and storage. [Read the related syntax](type-data-flow.md).

## Minimal source

```plantuml
@startdot
digraph model {
  rankdir=LR;
  step [label="", shape=square, width=0.25];
  A -> step [arrowhead=none]; step -> B;
  M -> step [arrowhead=odiamond];
}
@enddot
```

## Limits

This teaching fragment covers a compartment, abstract species, one process and three arc roles. The open diamond transfers as an editable arrowhead bound to the process.
