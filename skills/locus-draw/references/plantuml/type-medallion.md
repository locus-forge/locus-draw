# Medallion in PlantUML

## When to use it

What quality and access rule applies at each data tier? This example answers that question with native PlantUML elements.

## Related types

Use a data flow to show individual payloads and consumers. [View the related example](type-data-flow.md).

## Minimal source

```plantuml
@startuml
database "Bronze: raw" as B
database "Silver: clean" as S
database "Gold: totals" as G
B --> S : validate
S --> G : reconcile
@enduml
```

## Walk through the complete example

Read the [complete source](../../assets/types/medallion/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2 | Keep the storage tiers in data-flow order. |
| 3–5 | Make purpose and reader permissions explicit in the tier labels. |
| 6–7 | Give each transition the quality condition required before publication. |
| 8 | Close the source. |

## Limits

The transition labels state the quality gates. The diagram documents permissions but does not enforce them.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/medallion/plantuml.puml" \
  --out-dir out/medallion-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/medallion/plantuml.puml) · [Editable scene](../../assets/types/medallion/plantuml.excalidraw)

![Medallion example](../../assets/types/medallion/plantuml.png)
