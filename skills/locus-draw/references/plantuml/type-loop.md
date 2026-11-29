# Loop in PlantUML

## When to use it

How does feedback from each release change the next hypothesis? This example answers that question with native PlantUML elements.

## Related types

Use a state machine for the events that change one subject’s state. [View the related example](type-state-machine.md).

## Minimal source

```plantuml
@startuml
rectangle Propose
rectangle Release
rectangle Observe
Propose --> Release
Release --> Observe
Observe --> Propose : refine
@enduml
```

## Walk through the complete example

Read the [complete source](../../assets/types/loop/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2–5 | Name three stages and the store that accumulates observations. |
| 6–8 | Close the cycle by routing observations back to the next proposal. |
| 9–10 | Separate evidence accumulation from the sequence with a dashed arrow. |
| 11 | Close the source. |

## Limits

The feedback arrow closes the loop. Dashed links explain the accumulating state and do not add stages.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/loop/plantuml.puml" \
  --out-dir out/loop-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/loop/plantuml.puml) · [Editable scene](../../assets/types/loop/plantuml.excalidraw)

![Loop example](../../assets/types/loop/plantuml.png)
