# Event modeling in PlantUML

## When to use it

How does a user command become a stored event and a read model? This example answers that question with native PlantUML elements.

## Related types

Use sequence for calls and replies without the command, event and read-model roles. [View the related example](type-sequence.md).

## Minimal source

```plantuml
@startuml
actor Editor
Editor -> Handler : Rename
Handler -> Journal : Renamed
Journal -> View : project event
@enduml
```

## Walk through the complete example

Read the [complete source](../../assets/types/event-modeling/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2–5 | Use one lane per role in an interaction. |
| 6–9 | Follow a rename command to its persisted fact and projection. |
| 10 | Close the source. |

## Limits

This slice follows a single command through one event to one read model. Vertical order denotes causality, not elapsed time.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/event-modeling/plantuml.puml" \
  --out-dir out/event-modeling-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/event-modeling/plantuml.puml) · [Editable scene](../../assets/types/event-modeling/plantuml.excalidraw)

![Event modeling example](../../assets/types/event-modeling/plantuml.png)
