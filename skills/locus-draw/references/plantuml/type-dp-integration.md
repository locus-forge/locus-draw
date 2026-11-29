# DP integration in PlantUML

## When to use it

How do two producers reach two consumers through the data platform? This example answers that question with native PlantUML elements.

## Related types

Use a data flow to trace a particular dataset through processing steps. [View the related example](type-data-flow.md).

## Minimal source

```plantuml
@startuml
package Platform {
  component Core
}
Orders --> Core
Invoices --> Core
Core --> Finance
Core --> Operations
@enduml
```

## Walk through the complete example

Read the [complete source](../../assets/types/dp-integration/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2 | Read upstream producers on the left and downstream consumers on the right. |
| 3–6 | Declare both source feeds and both consumers. |
| 7–11 | Keep ingestion and publication inside the platform boundary. |
| 12–15 | Label each feed and output so shared endpoints remain unambiguous. |
| 16 | Close the source. |

## Limits

The arrows identify integration interfaces. Their widths do not encode throughput.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/dp-integration/plantuml.puml" \
  --out-dir out/dp-integration-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/dp-integration/plantuml.puml) · [Editable scene](../../assets/types/dp-integration/plantuml.excalidraw)

![DP integration example](../../assets/types/dp-integration/plantuml.png)
