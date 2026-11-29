# Dependency graph in PlantUML

## When to use it

Which libraries share a dependency and where is the build cycle? This example answers that question with native PlantUML elements.

## Related types

Use a task tree for a hierarchy of ownership or decomposition. [View the related example](type-task-tree.md).

## Minimal source

```plantuml
@startuml
component App
component Tests
component Parser
component Schema
App --> Parser
Tests --> Parser
Parser --> Schema
Schema ..> Parser
@enduml
```

## Walk through the complete example

Read the [complete source](../../assets/types/dependency/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2 | Order the build graph left to right. |
| 3–6 | Declare each independently editable module once. |
| 7–8 | Point from dependent to dependency; both clients use Parser. |
| 9–10 | These opposing dependencies form a real cycle. |
| 11 | Close the source. |

## Limits

This example covers a directed dependency graph with fan-in and a cycle. It does not implement the arc-diagram variant.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/dependency/plantuml.puml" \
  --out-dir out/dependency-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/dependency/plantuml.puml) · [Editable scene](../../assets/types/dependency/plantuml.excalidraw)

![Dependency graph example](../../assets/types/dependency/plantuml.png)
