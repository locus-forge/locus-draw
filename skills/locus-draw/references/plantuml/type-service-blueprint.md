# Service blueprint in PlantUML

## When to use it

What does a customer see during booking and which hidden work supplies the result? This example answers that question with a DOT graph laid out by Graphviz.

## Related types

A swimlane assigns actions to owners. A blueprint adds the boundary of customer visibility. [View the related example](type-swimlane.md).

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

## Walk through the complete example

Read the [complete source](../../assets/types/service-blueprint/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the Graphviz DOT source. |
| 2–5 | Build one stage grid and leave room outside it for a handoff. |
| 6 | Define the shared request and confirmation stages. |
| 7–8 | Align the customer and visible service actions. Name the last frontstage cell as a port. |
| 9 | The full-width band marks the boundary between visible and hidden service actions. |
| 10–12 | Keep backstage and support actions aligned; name the created reference as a second port. |
| 13–14 | Route the confirmation reference around the outer edge from the hidden service to its visible consumer. |
| 15 | Close the source. |

## Limits

The cross-boundary arrow follows the confirmation reference. Stage columns express sequence, not duration. The arrow is bound to the table object; moving an individual cell label does not reroute the handoff.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/service-blueprint/plantuml.puml" \
  --out-dir out/service-blueprint-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/service-blueprint/plantuml.puml) · [Editable scene](../../assets/types/service-blueprint/plantuml.excalidraw)

![Service blueprint example](../../assets/types/service-blueprint/plantuml.png)
