# High-Level in PlantUML

## When to use it

How do orders move through a cluster from ingestion to a usable dataset? This example answers that question with native PlantUML elements.

## Related types

Use a data flow for the contents of individual transfers. [View the related example](type-data-flow.md).

## Minimal source

```plantuml
@startuml
node Cluster {
  component Ingest
  database Store
}
Orders --> Ingest
Ingest --> Store
Store --> Reports
@enduml
```

## Walk through the complete example

Read the [complete source](../../assets/types/high-level/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2 | Follow the dataset from the producer to its consumer. |
| 3–4 | Keep the source and reader outside the cluster. |
| 5–8 | Name the execution and storage units inside the data cluster. |
| 9–11 | Show the dataset at each handoff. |
| 12 | Close the source. |

## Limits

This overview shows a single cluster boundary and one processing path. It does not enumerate replicas or physical hosts.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/high-level/plantuml.puml" \
  --out-dir out/high-level-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/high-level/plantuml.puml) · [Editable scene](../../assets/types/high-level/plantuml.excalidraw)

![High-Level example](../../assets/types/high-level/plantuml.png)
