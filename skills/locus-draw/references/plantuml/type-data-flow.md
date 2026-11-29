# Data flow in PlantUML

## When to use it

Show where data originates, changes, persists, and is consumed. Label every
edge with the payload. Give durable storage a recognizable shape.

## Related types

Use a [linear process](type-linear-process.md) for the order of work, or
[sequence](type-sequence.md) for an exchange ordered by message time.

## Minimal source

```plantuml
@startuml
rectangle "Sensor Hub" as sensor
rectangle "Normalizer" as normalize
database "Reading Store" as store
sensor -right-> normalize : Raw samples
normalize -right-> store : Calibrated readings
@enduml
```

## Walk through the complete example

Read [`plantuml.puml`](../../assets/types/data-flow/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–2 | Opens and titles the data flow. |
| 4–7 | Defines the shared flat appearance, font, and arrow color. |
| 8–13 | Gives source, transformation, and consumers a common rectangular style. |
| 14–18 | Gives the store its own fill and outline while keeping the same text color. |
| 20 | Declares Sensor Hub as the source. |
| 21 | Declares Normalizer and wraps its transformation below its name. |
| 22 | Uses `database` to show that calibrated readings persist in a store. |
| 23–24 | Defines the Dashboard and Alert Service as separate consumers. |
| 26 | Raw samples go from Sensor Hub to Normalizer. |
| 27 | Calibrated readings go from Normalizer to Reading Store. |
| 28 | The Dashboard reads stored readings from Reading Store. The arrow points in the direction the data travels. |
| 29 | Threshold events go directly from Normalizer to Alert Service. The upward direction puts this branch off the main chain. |
| 30 | Closes the diagram. |

## Limits

The direction hints influence PlantUML's layout. To move a named shape
after transfer, use the [grid sidecar](../placement.md). The
[JavaScript pair](../js/type-data-flow.md) uses a labeled storage card
and places the directly fed Alert Service below the chain.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw) and the [transfer tools](../transfer.md#run-a-build),
use a fresh output directory and set `CHROMIUM_PATH` to the browser executable.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/data-flow/plantuml.puml" \
  --out-dir out/data-flow-plantuml --chromium "$CHROMIUM_PATH"
```

Open the generated scene in Excalidraw. The build writes the PNG beside it.
To render it with PlantUML itself, follow [native PNG](../transfer.md#native-png) using a copy of the same source.

[Source](../../assets/types/data-flow/plantuml.puml) · [Excalidraw scene](../../assets/types/data-flow/plantuml.excalidraw)

![Data flow example](../../assets/types/data-flow/plantuml.png)
