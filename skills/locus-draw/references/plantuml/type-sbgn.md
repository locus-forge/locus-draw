# SBGN in PlantUML

## When to use it

Which pool is consumed, what is produced, and which factor modulates this step? This example answers that question with a DOT graph laid out by Graphviz.

## Related types

A data flow follows records, transformations and storage. [View the related example](type-data-flow.md).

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

## Walk through the complete example

Read the [complete source](../../assets/types/sbgn/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the Graphviz DOT source. |
| 2–5 | Use a left-to-right process-description fragment inside one compartment. |
| 6–8 | Give abstract species rounded glyphs and the process a small square. |
| 9–11 | The process consumes A and produces B. The open diamond marks modulation. |
| 12–13 | Close the compartment and graph. |
| 14 | Close the source. |

## Limits

This teaching fragment covers a compartment, abstract species, one process and three arc roles. The open diamond transfers as an editable arrowhead bound to the process.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/sbgn/plantuml.puml" \
  --out-dir out/sbgn-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/sbgn/plantuml.puml) · [Editable scene](../../assets/types/sbgn/plantuml.excalidraw)

![SBGN example](../../assets/types/sbgn/plantuml.png)
