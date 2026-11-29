# Entity relationship diagram in PlantUML

## When to use it

Show entities, their fields and the number of instances that can participate at each end of a relationship. Mark identifying and foreign keys wherever they help the reader follow the join.

## Related types

Use [data flow](type-data-flow.md) for payloads moving between processes and stores. Use [C4 containers](type-c4-container.md) for the running services and data stores that implement the model.

## Minimal source

```plantuml
@startuml
entity Member
entity Loan
Member ||--o{ Loan : borrows
@enduml
```

## Walk through the complete example

Read [`plantuml.puml`](../../assets/types/entity-relationship/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–5 | Opens and titles the diagram, puts entities left to right and leaves more space for the relation label. |
| 7–11 | Declares Member with one primary key and a required name. The separator divides the key from other fields. |
| 12–17 | Declares Loan with its own primary key, a foreign key to Member and a due date. An asterisk marks each required field. |
| 19–20 | Reads as exactly one Member per Loan and zero or more Loans per Member, then closes the diagram. |

## Limits

The tested transfer keeps the cardinality visible. Some endpoint strokes are separate editable lines, so select them with the relationship when moving it. The [JavaScript pair](../js/type-entity-relationship.md) writes cardinalities as text.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw) and the [transfer tools](../transfer.md#run-a-build),
use a fresh output directory and set `CHROMIUM_PATH` to the browser executable.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/entity-relationship/plantuml.puml" \
  --out-dir out/entity-relationship-plantuml --chromium "$CHROMIUM_PATH"
```

Open the generated scene in Excalidraw. The build writes the PNG beside it.
For native rendering, use the [PlantUML PNG command](../transfer.md#native-png).

[Source](../../assets/types/entity-relationship/plantuml.puml) · [Excalidraw scene](../../assets/types/entity-relationship/plantuml.excalidraw)

![Entity relationship diagram example](../../assets/types/entity-relationship/plantuml.png)
