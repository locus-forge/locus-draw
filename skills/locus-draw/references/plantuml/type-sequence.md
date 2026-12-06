# Sequence in PlantUML

## When to use it

Show which participant sends each call or return, and what the next
message is. Give each participant a lifeline and each message its own row.
This is the catalog's **Sequence** type—use it for both plain PlantUML
sequences and C4 runtime sequences (`!include <C4/C4_Sequence>`, the sequence
form of a C4 Dynamic view).

## Related types

Use a [data flow](type-data-flow.md) when the reader cares about payload
transformation or persistence rather than time. Use a
[swimlane](type-swimlane.md) to explain responsibility for process activities.

## Minimal source

```plantuml
@startuml
participant Client
participant API
Client -> API : Reserve seat
API --> Client : Reservation number
@enduml
```

## Walk through the complete example

Read [`plantuml.puml`](../../assets/types/sequence/plantuml.puml) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1–2 | Opens and titles the exchange. |
| 4–6 | Uses flat fills and sets the shared font and size. |
| 7–13 | Styles message arrows, lifelines, and the participant boxes and their text. |
| 14 | Hides repeated boxes below the lifelines. |
| 15 | Adds a counter to each message so order is visible even across repeated participants. |
| 17 | Puts Client first and gives it the alias used in messages. |
| 18 | Puts Reservation API second, between Client and Inventory. |
| 19 | Puts Inventory third. |
| 21 | Client starts by asking Reservation API to reserve a seat. |
| 22 | Reservation API asks Inventory to hold the seat. |
| 23 | Inventory returns a hold token to Reservation API with a dashed message. |
| 24 | Reservation API uses the token in its second call to Inventory. |
| 25 | Inventory confirms to Reservation API. |
| 26 | Reservation API returns the reservation number to Client. |
| 27 | Closes the diagram. |

## Limits

Sequence lifelines and message rows come from PlantUML. Participants can
appear under `notOnGrid`; they cannot be moved with a [placement record](../placement.md).
In the exported scene, each participant's heading and lifeline share a
group. The six message arrows bind to the lifelines, and their captions
are separate text elements. Reposition those captions if you move the rows
in Excalidraw.
When using `!include <C4/C4_Sequence>`, C4-PlantUML defaults to `#666666` gray
labels, narrow `150`px message wrapping, `1:` colons, and unnumbered `Rel_Back`
arrows. Include [`draw-style.iuml`](../style.md) after
`!include <C4/C4_Sequence>` (or set `UpdateRelStyle("#000000", "#52647A")`,
`skinparam wrapWidth 185`, `skinparam maxMessageSize 185`, and horizontal
participant margin `Margin 0 36`) so message text renders in crisp black,
arrows and dashed lifelines stay balanced gray, `[techn]` stays on its own
unbroken line without touching lifelines, and every `SHOW_INDEX()` step
(including `Rel_Back`) uses circled step numbers (`①`, `②`, …).
The [JavaScript pair](../js/type-sequence.md) uses fixed template columns and
unbound message arrows for the same six messages.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw) and the [transfer tools](../transfer.md#run-a-build),
use a fresh output directory and set `CHROMIUM_PATH` to the browser executable.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --source "$skill_dir/assets/types/sequence/plantuml.puml" \
  --out-dir out/sequence-plantuml --chromium "$CHROMIUM_PATH"
```

Open the generated scene in Excalidraw. The build writes the PNG beside it.
To render it with PlantUML itself, follow [native PNG](../transfer.md#native-png) using a copy of the same source.

[Source](../../assets/types/sequence/plantuml.puml) · [Excalidraw scene](../../assets/types/sequence/plantuml.excalidraw)

![Sequence example](../../assets/types/sequence/plantuml.png)
