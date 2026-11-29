# Nested in PlantUML

## When to use it

Which team and system own each service, and where does a request leave that boundary? This example answers that question with native PlantUML elements.

## Related types

Use C4 containers to explain execution and deployment responsibilities. [View the related example](type-c4-container.md).

## Minimal source

```plantuml
@startuml
package Service {
  package Billing {
    rectangle Worker
  }
}
Worker --> Partner
@enduml
```

## Walk through the complete example

Read the [complete source](../../assets/types/nested/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2 | Read outward from the checkout worker to the tax provider. |
| 3–7 | Put the worker inside Billing, itself inside Commerce. |
| 8–10 | Give the tax provider its own external boundary. |
| 11 | The request crosses both the billing and commerce boundaries. |
| 12 | Close the source. |

## Limits

Containment is spatial. Move the enclosing shapes and their contents together when editing the scene.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/nested/plantuml.puml" \
  --out-dir out/nested-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/nested/plantuml.puml) · [Editable scene](../../assets/types/nested/plantuml.excalidraw)

![Nested example](../../assets/types/nested/plantuml.png)
