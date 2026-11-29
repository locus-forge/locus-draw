# Fishbone in PlantUML

## When to use it

Which groups of causes could explain slow check-in? This example answers that question with a DOT graph laid out by Graphviz.

## Related types

A task tree breaks down work. A fishbone organizes possible contributors to an effect. [View the related example](type-task-tree.md).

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

## Walk through the complete example

Read the [complete source](../../assets/types/fishbone/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the Graphviz DOT source. |
| 2–4 | Keep a horizontal spine, straight branches and simple text nodes. |
| 5–8 | The spine begins at a small point and ends at the boxed observed effect. |
| 9–11 | Place one labeled cause group above the spine and a second below it. |
| 12–13 | Both ribs meet the spine before the effect. |
| 14 | Close the source. |

## Limits

Each rib carries its group and specific cause. The example records hypotheses; the geometry does not measure causal weight.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/fishbone/plantuml.puml" \
  --out-dir out/fishbone-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/fishbone/plantuml.puml) · [Editable scene](../../assets/types/fishbone/plantuml.excalidraw)

![Fishbone example](../../assets/types/fishbone/plantuml.png)
