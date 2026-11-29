# IT current-state in PlantUML

## When to use it

Which team still owns a live legacy service, and what shared dependency would a migration affect? This example answers that question with native PlantUML elements.

## Related types

Use a C4 context view to focus on system users and neighbors. [View the related example](type-c4-context.md).

## Minimal source

```plantuml
@startuml
package "Finance · active" {
  component Ledger
}
database Warehouse
Ledger --> Warehouse : balances
@enduml
```

## Walk through the complete example

Read the [complete source](../../assets/types/it-state/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2 | Arrange the existing landscape from left to right. |
| 3–5 | Name the owning team and mark its production dependency as still active. |
| 6–8 | Identify the second team and the job it operates. |
| 9–11 | Draw the shared dependency once and label both existing interfaces. |
| 12 | Close the source. |

## Limits

This is one current-state inventory. Ownership is stated in the boundary label. It does not imply a migration sequence.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/it-state/plantuml.puml" \
  --out-dir out/it-state-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/it-state/plantuml.puml) · [Editable scene](../../assets/types/it-state/plantuml.excalidraw)

![IT current-state example](../../assets/types/it-state/plantuml.png)
