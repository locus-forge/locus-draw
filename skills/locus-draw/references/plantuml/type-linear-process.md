# Linear process in PlantUML

## When to use it

Show a single uninterrupted path from an entry to a result. Give actions
verb-led captions and keep the chain on one reading axis for a short flow.

## Related types

Use a [branching process](type-branching-process.md) for choices and retries.
Use a [data flow](type-data-flow.md) when the arrows should name payloads
rather than the order of work.

## Minimal source

```plantuml
@startuml
left to right direction
rectangle "Record visitor name" as record_name
rectangle "Allocate a badge" as allocate
record_name --> allocate
@enduml
```

## Walk through the complete example

Read [`plantuml.puml`](../../assets/types/linear-process/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–3 | Opens the diagram, gives the badge-registration path a title, and makes the reading axis left to right. |
| 5–8 | Removes shadows and sets the common font, size, and arrow color. |
| 9–14 | Sets default card fill, border, text and rounded corners. |
| 16 | Declares the arrival event. A literal `\n` wraps the caption while `arrival` stays the alias. |
| 17 | Records the visitor name. |
| 18 | Allocates the badge as a distinct action. |
| 19 | Registers the allocated badge number. |
| 20 | Gives the handover result a different fill while preserving its shape. |
| 22 | Connects arrival to the first action. |
| 23 | Continues from recording to allocation. |
| 24 | Continues from allocation to number registration. |
| 25 | Ends at handover after registration. |
| 26 | Closes the diagram. |

## Limits

The named rectangles can take [placement](../placement.md) and
[details](../details.md) records. Keep the links in source order even if
you adjust a cell. The [JavaScript pair](../js/type-linear-process.md)
uses an oval for the arrival event and explicit spacing between cards.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw) and the [transfer tools](../transfer.md#run-a-build),
use a fresh output directory and set `CHROMIUM_PATH` to the browser executable.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/linear-process/plantuml.puml" \
  --out-dir out/linear-process-plantuml --chromium "$CHROMIUM_PATH"
```

Open the generated scene in Excalidraw. The build writes the PNG beside it.
To render it with PlantUML itself, follow [native PNG](../transfer.md#native-png) using a copy of the same source.

[Source](../../assets/types/linear-process/plantuml.puml) · [Excalidraw scene](../../assets/types/linear-process/plantuml.excalidraw)

![Linear process example](../../assets/types/linear-process/plantuml.png)
