# Org chart in PlantUML

## When to use it

Who manages the support teams, and where should an incident be escalated? This example answers that question with native PlantUML elements.

## Related types

Use a task tree for decomposing work into subtasks. [View the related example](type-task-tree.md).

## Minimal source

```plantuml
@startuml
rectangle Director
rectangle Support
rectangle Platform
Director -- Support
Director -- Platform
Support ..> Platform : escalate
@enduml
```

## Walk through the complete example

Read the [complete source](../../assets/types/org-chart/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2 | Set the direction of formal reporting. |
| 3–5 | Name the director and two reporting teams. |
| 6–7 | Use solid links for direct reports. |
| 8 | A distinct horizontal dashed arrow routes incidents between teams. |
| 9 | Close the source. |

## Limits

Lines describe direct reporting. The labeled dashed arrow is operational escalation and changes no reporting relationship.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/org-chart/plantuml.puml" \
  --out-dir out/org-chart-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/org-chart/plantuml.puml) · [Editable scene](../../assets/types/org-chart/plantuml.excalidraw)

![Org chart example](../../assets/types/org-chart/plantuml.png)
