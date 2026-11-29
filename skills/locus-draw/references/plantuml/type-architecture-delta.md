# Architecture delta in PlantUML

## When to use it

Which service and connection change when the indexer is replaced? This example answers that question with native PlantUML elements.

## Related types

Use C4 components to inspect one snapshot inside a running unit. [View the related example](type-c4-component.md).

## Minimal source

```plantuml
@startuml
package Before {
  [API] as before
  before --> [Legacy] : batch
}
package After {
  [API] as after
  after --> [Search] : stream
}
@enduml
```

## Walk through the complete example

Read the [complete source](../../assets/types/architecture-delta/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Open the UML source. |
| 2–3 | Use paired snapshots of the same path. |
| 4–8 | In the first snapshot API submits work to the legacy indexer. |
| 9–13 | Repeat the stable API identity and show the new streaming destination. |
| 14–18 | Keep the snapshots ordered and spell out the three changes. |
| 19 | Close the source. |

## Limits

The bracketed keys match logical services between snapshots. Scene elements in the two snapshots have distinct identities.

## Run the example

Install the [transfer tools](../transfer.md#run-a-build), set `CHROMIUM_PATH`, and use a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/architecture-delta/plantuml.puml" \
  --out-dir out/architecture-delta-plantuml --chromium "$CHROMIUM_PATH"
```

[Source](../../assets/types/architecture-delta/plantuml.puml) · [Editable scene](../../assets/types/architecture-delta/plantuml.excalidraw)

![Architecture delta example](../../assets/types/architecture-delta/plantuml.png)
