# Schedule network in PlantUML

## When to use it

Which dependency path sets the finish time and how much slack remains? This example answers that question with native PlantUML elements.

## Related types

Use Gantt when calendar dates and time-scaled bars matter. [View the related example](type-gantt.md).

## Minimal source

```plantuml
@startuml
rectangle "Build: 4 days" as A
rectangle "Copy: 2 days" as B
rectangle "Verify: 1 day" as V
A --> V
B --> V
@enduml
```

## Walk through the complete example

Read the [complete source](../../assets/types/schedule-network/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2 | Read the network from the start milestone to completion. |
| 3–7 | Declare durations for both parallel paths and the shared final activity. |
| 8–10 | Highlight the controlling path: four days plus one equals five. |
| 11–16 | Copy can finish two days later without delaying verification. |
| 17 | Close the source. |

## Limits

Durations and slack are stated in working days with a common start and no resource limits. Recalculate them after changing activities.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/schedule-network/plantuml.puml" \
  --out-dir out/schedule-network-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/schedule-network/plantuml.puml) · [Editable scene](../../assets/types/schedule-network/plantuml.excalidraw)

![Schedule network example](../../assets/types/schedule-network/plantuml.png)
