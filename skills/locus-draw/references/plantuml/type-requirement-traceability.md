# Requirement traceability in PlantUML

## When to use it

Which requirements have implementation and verification evidence? This example answers that question with native PlantUML elements.

## Related types

A task tree shows how work breaks down. Traceability follows evidence across different kinds of records. [View the related example](type-task-tree.md).

## Minimal source

```plantuml
@startuml
rectangle R1
rectangle Decision
rectangle Test
R1 --> Decision
Decision --> Test
rectangle "R2: no evidence" as R2
@enduml
```

## Walk through the complete example

Read the [complete source](../../assets/types/requirement-traceability/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2 | Arrange requirements, decisions and tests in reading order. |
| 3–6 | List two stable requirement IDs and name the observed gap at its source. |
| 7–9 | Separate the design decision from its passing verification. |
| 10–12 | Trace the supported chain; a dashed link identifies missing evidence. |
| 13 | Close the source. |

## Limits

An explicit gap means evidence is absent in this snapshot. It is not a failing test.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/requirement-traceability/plantuml.puml" \
  --out-dir out/requirement-traceability-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/requirement-traceability/plantuml.puml) · [Editable scene](../../assets/types/requirement-traceability/plantuml.excalidraw)

![Requirement traceability example](../../assets/types/requirement-traceability/plantuml.png)
