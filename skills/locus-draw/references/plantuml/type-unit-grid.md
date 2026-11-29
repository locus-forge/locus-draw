# Unit Grid in PlantUML

## When to use it

How much of one hundred audited tickets met their response target? This example answers that question with native PlantUML elements.

## Related types

Use a bar chart to compare values across several categories. [View the related example](type-bar.md).

## Minimal source

```plantuml
@startuml
legend
  2 of 4 units met target
  |<#5888B5> · |<#5888B5> · |
  |<#E5EAF0> · |<#E5EAF0> · |
endlegend
@enduml
```

## Walk through the complete example

Read the [complete source](../../assets/types/unit-grid/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2–4 | Declare the count. Round half up to whole percent before replacing it for another sample. |
| 5–7 | Explain the denominator and the two colors. |
| 8–12 | Build ten rows of ten equal cells, traversing left to right within each row. |
| 13–19 | Select the color by the linear index; equal cell contents preserve equal dimensions. |
| 20–23 | Emit the table row at the start of the line so PlantUML parses its cells, then advance to the next row. |
| 24 | Close the source. |

## Limits

Each of the 100 equally sized cells represents one percentage point. The input denominator must be positive. Change the counts in the source and rebuild to refresh the fill and title together.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/unit-grid/plantuml.puml" \
  --out-dir out/unit-grid-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/unit-grid/plantuml.puml) · [Editable scene](../../assets/types/unit-grid/plantuml.excalidraw)

![Unit Grid example](../../assets/types/unit-grid/plantuml.png)
