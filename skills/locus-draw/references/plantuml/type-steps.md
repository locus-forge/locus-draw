# Steps in PlantUML

## When to use it

How does a new editor publish a verified change? This example answers that question with native PlantUML elements.

## Related types

Use a linear process for an operational path with explicit entry and exit. [View the related example](type-linear-process.md).

## Minimal source

```plantuml
@startuml
rectangle "1. Draft" as D
rectangle "2. Verify" as V
D -right-> V
@enduml
```

## Walk through the complete example

Read the [complete source](../../assets/types/steps/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2–3 | Lay the numbered cards out in reading order. |
| 4 | A file icon identifies the editable starting point. |
| 5–6 | The list icon identifies the review, and the check marks the delivery step. |
| 7–8 | Connect the three actions into one unbranched sequence. |
| 9 | Close the source. |

## Limits

Numbers encode order. The equal spacing carries no duration.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/steps/plantuml.puml" \
  --out-dir out/steps-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/steps/plantuml.puml) · [Editable scene](../../assets/types/steps/plantuml.excalidraw)

![Steps example](../../assets/types/steps/plantuml.png)
