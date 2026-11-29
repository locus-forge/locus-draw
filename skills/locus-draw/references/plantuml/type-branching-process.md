# Branching process in PlantUML

## When to use it

Show the action that produces a decision input, the decision itself, the
labelled outcomes, and the exact step a retry returns to.

## Related types

Use a [linear process](type-linear-process.md) for a single path with no
decision. Use a [swimlane](type-swimlane.md) when handoffs between owners
are central.

## Minimal source

```plantuml
@startuml
start
repeat
  :Check address;
backward :Request correction;
repeat while (Address valid?) is (Invalid) not (Valid)
:Dispatch parcel;
stop
@enduml
```

## Walk through the complete example

Read [`plantuml.puml`](../../assets/types/branching-process/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–2 | Starts and titles the activity diagram. |
| 4–7 | Sets flat strokes, common text and arrow color. |
| 8–11 | Styles ordinary action cards with a shared fill, border, and text color. |
| 12–15 | Gives decision diamonds distinct colors and styles the start and stop nodes. |
| 16 | Closes the activity style block. |
| 18–19 | Starts the flow and records the parcel scan before the loop. |
| 20 | Opens the repeat region so the scan is outside the retry. |
| 21 | Checks the delivery address on every pass. |
| 22 | Puts the request and wait on the back edge using `backward`. |
| 23 | Tests the address. Invalid takes the correction branch and returns to the check. Valid exits the loop. |
| 24–26 | Sends the parcel to Dispatch, terminates, and closes the diagram. |

## Limits

These Activity steps have no transferable aliases for [placement](../placement.md)
or [details](../details.md). PlantUML places the loop and uses an explicit join.
The [JavaScript pair](../js/type-branching-process.md) represents the same retry
with a separate correction card and a rounded return into the check.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw) and the [transfer tools](../transfer.md#run-a-build),
use a fresh output directory and set `CHROMIUM_PATH` to the browser executable.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/branching-process/plantuml.puml" \
  --out-dir out/branching-process-plantuml --chromium "$CHROMIUM_PATH"
```

Open the generated scene in Excalidraw. The build writes the PNG beside it.
To render it with PlantUML itself, follow [native PNG](../transfer.md#native-png) using a copy of the same source.

[Source](../../assets/types/branching-process/plantuml.puml) · [Excalidraw scene](../../assets/types/branching-process/plantuml.excalidraw)

![Branching process example](../../assets/types/branching-process/plantuml.png)
