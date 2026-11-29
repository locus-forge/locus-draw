# Database schema in PlantUML

## When to use it

Which columns form a composite key and which foreign key points to the account? This example answers that question with native PlantUML elements.

## Related types

Use ER for logical entities and cardinality. The physical schema adds concrete columns and indexes. [View the related example](type-entity-relationship.md).

## Minimal source

```plantuml
@startuml
entity Account {
  * id : int <<PK>>
}
entity Purchase {
  * account_id : int <<PK,FK>>
  * item_no : int <<PK>>
}
Account ||--o{ Purchase
@enduml
```

## Walk through the complete example

Read the [complete source](../../assets/types/db-schema/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2–3 | Keep the parent table on the left. |
| 4–8 | Account exposes a primary key and a uniqueness constraint. |
| 9–15 | The two marked columns form one composite primary key. The account key is also a foreign key. |
| 16 | A purchase belongs to one account. State the exact join columns. |
| 17 | Close the source. |

## Limits

Keys and indexes are diagram annotations. The example does not generate a database migration. The transferred crow’s-foot strokes remain separate from the connector when you move an endpoint.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/db-schema/plantuml.puml" \
  --out-dir out/db-schema-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/db-schema/plantuml.puml) · [Editable scene](../../assets/types/db-schema/plantuml.excalidraw)

![Database schema example](../../assets/types/db-schema/plantuml.png)
