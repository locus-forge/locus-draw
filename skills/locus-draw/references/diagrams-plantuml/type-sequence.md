# Sequence in PlantUML

## When to use it

Show which participant sends each call or return, and what the next
message is. Give each participant a lifeline and each message its own row.
This is the catalog's **Sequence** type—use it for both plain PlantUML
sequences and C4 runtime sequences (`!include <C4/C4_Sequence>`, the sequence
form of a C4 Dynamic view).

In plain PlantUML, put `autonumber` before the first message to number
calls and replies. Use `Agent -> Agent : Check both files` for the local
action. Put `note right: PNG and editable drawing` immediately after it
to explain the action. A `loop` fragment would mean repetition.

Keep participant names to 1–2 readable words, write forward calls as a short
imperative with the operation or endpoint (`POST /reservations`, `Hold seat`),
and write returns as a short noun phrase with the status or payload
(`201 Reservation number`, `HoldToken`), reserving open-tip `->>` arrows for
genuinely asynchronous messages. Cap one trace at roughly `15–18` messages,
splitting longer exchanges across views by phase, outcome (happy path versus
error recovery), or actor cluster ([sequence conventions](../composition-types/view-conventions.md#processes-and-flows)).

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

## Limits

Sequence lifelines and message rows come from PlantUML. Participants can
appear under `notOnGrid`; they cannot be moved with a [placement record](layout.md).
In the exported scene, each participant's heading and lifeline share a
group. The six message arrows bind to the lifelines, and their captions
are separate text elements. Reposition those captions if you move the rows
in Excalidraw.
When using `!include <C4/C4_Sequence>`, C4-PlantUML defaults to `#666666` gray
labels, narrow `150`px message wrapping, `1:` colons, and unnumbered `Rel_Back`
arrows. Include [`draw-style.iuml`](style.md) after
`!include <C4/C4_Sequence>` (or set `UpdateRelStyle("#000000", "#52647A")`,
`skinparam wrapWidth 185`, `skinparam maxMessageSize 185`, and horizontal
participant margin `Margin 0 36`) so message text renders in crisp black,
arrows and dashed lifelines stay balanced gray, `[techn]` stays on its own
unbroken line without touching lifelines, and every `SHOW_INDEX()` step
(including `Rel_Back`) uses circled step numbers (`①`, `②`, …).
The [JavaScript pair](../diagrams-js/type-sequence.md) uses fixed template columns and
unbound message arrows for the same six messages.
