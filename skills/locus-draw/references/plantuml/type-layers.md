# Layer stack in PlantUML

## When to use it

Which layer owns each component and which calls cross those layers? This example answers that question with native PlantUML elements.

## Related types

Use C4 components to inspect collaboration inside one runtime. [View the related example](type-c4-component.md).

## Minimal source

```plantuml
@startuml
package Application {
  component API
}
package Persistence {
  database Store
}
API -down-> Store : query
@enduml
```

## Walk through the complete example

Read the [complete source](../../assets/types/layers/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2 | Lay the runtime stack out from top to bottom. |
| 3–8 | Place the UI and request handler in their respective layers. |
| 9–11 | Put the index behind its persistence boundary. |
| 12–13 | Name the contract at each layer crossing. |
| 14 | Close the source. |

## Limits

The packages represent abstraction levels. Their vertical separation has no quantitative scale.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/layers/plantuml.puml" \
  --out-dir out/layers-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/layers/plantuml.puml) · [Editable scene](../../assets/types/layers/plantuml.excalidraw)

![Layer stack example](../../assets/types/layers/plantuml.png)
