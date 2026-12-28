# Visual forms

Choose what the reader sees in the whole drawing or one part of it.
A diagram type supplies specific conventions. Preserve a named type and
consult its [example and limits](../composition-types/index.md). Compose other forms
manually with [JavaScript](../diagrams-js/authoring.md). These prompts add no API types.
[Return to the guide](index.md).

- [UI wireframe](#ui-wireframe)
- [System schematic](#system-schematic)
- [Technical drawing](#technical-drawing)
- [Illustration](#illustration)
- [Composite diagram](#composite-diagram)
- [Flowchart](#flowchart)
- [Sequence diagram](#sequence-diagram)
- [C4 context diagram](#c4-context-diagram)

## UI wireframe

Use this when screen layout and state matter. Show the hierarchy of
controls, the active state, feedback and the next available action.
Use [callouts and leader lines](../diagrams-js/callouts.md#callouts-and-leader-lines)
to explain a specific control or state without obscuring the screen.

**Title pattern** — [screen] in the [state] State

```text
Sketch a wireframe of [screen] for [user]. Place [control groups] in reading order. Distinguish [states]. Mark [primary action] and show the feedback it produces.
```

**Example** — Seat Picker with A3 Selected

```text
Sketch a seat picker for a visitor. Place the floor selector above the seat grid and the summary below. Distinguish available, selected and taken seats. Show Request seat beside A3 and the pending message after the request.
```

**Check** — Can readers find the action and distinguish current and resulting
states? The controls in a static sketch have no live behavior.

## System schematic

Use this when connections matter more than physical placement. Identify
the endpoints, direction and content of each transfer. Define unfamiliar symbols.

**Title pattern** — How [signal] Travels Through [system]

```text
Draw a schematic of [system]. Label [components] and both endpoints of [transfers]. Show direction and distinguish [cases]. Explain any nonstandard symbols.
```

**Example** — How a Seat Request Reaches Inventory

```text
Draw the kiosk, booking service and inventory. Trace the A3 request from the kiosk to the service, the hold attempt to inventory and each reply back. Label granted and refused holds separately.
```

**Check** — Can a reader follow each connection in the correct direction?
Placement alone establishes neither scale nor timing.

## Technical drawing

Use this for size, fit or position. Give the view, orientation, reference
points, dimensions, units and measurement source. Never invent a missing
dimension. Ask for it when the answer depends on it.

**Title pattern** — [object] — [view] and [critical dimension]

```text
Draw the [view] of [object] in [units] using only [supplied measurements and source]. Dimension [critical fit] from named reference points. Show orientation, flag missing values and label [assumptions and intended use].
```

**Example** — Kiosk Front Elevation and Display Opening

```text
Draw a front elevation in millimetres. For this illustrative review assume a supplied 320 × 240 mm panel with a centered 260 × 160 mm opening. Mark the top edge and dimension both rectangles from their corners. Flag the unspecified depth. Label the view illustrative.
```

**Check** — Can the reader recover every stated dimension without measuring
pixels? Draw provides illustrative geometry. CAD precision, tolerances and
fabrication approval require their own tools and evidence.

## Illustration

Use recognizable objects when a concrete scene makes an idea easier to
grasp. A free composition can convey the relationship without a named diagram.

**Title pattern** — How [object] Reveals [relationship]

```text
Illustrate [subject] with [recognizable objects]. Convey [relationship] through placement, emphasis and a few labels. Respect [constraint].
```

**Example** — Why a Highlighted Seat Can Be Taken

```text
Illustrate A3 with a highlighted seat on a kiosk screen beside the physical desk carrying another visitor's hold slip. Match the seat numbers. Show that the local highlight can persist after inventory grants the other hold.
```

**Check** — Can readers infer the relationship from the objects themselves?
An illustration alone establishes no technical dimensions.

## Composite diagram

Use this when a second view supplies information the first cannot show.
The whole composition is one diagram. Its parts can be diagrams in their
own right, each with its own conventions. Two static views can suffice.

**Title pattern** — How [first view] Relates to [second view]

```text
Compose a diagram of [subject] from [constituent views]. Keep [shared identities] consistent. Show [relationship between views]. Mark where to start and how to find the same subject in the other view.
```

**Example** — Where the Reservation API Fits in the Booking System

```text
Compose a C4 system context and a separate static container detail. Start with the booking system among its users and neighbors. Match the system's name and ID to the boundary in the detail. Show the Reservation API inside it.
```

**Check** — Can readers match the same subject and say what each part
adds? Preserve each requested level. Add a trace only when change matters.

## Flowchart

Use a [flowchart](../composition-types/index.md#flowchart) to make branch logic visible.
Distinguish actions, decisions and outcomes with directed paths.

**Title pattern** — What Happens When [condition] Holds

```text
Draw a flowchart of [process]. Start at [entry]. Label each outcome of [decision]. Follow the branches to [end states]. Mark any return to an earlier step.
```

**Example** — What Happens When a Seat Is Taken

```text
Draw a seat request flowchart. Start at selection. At “Hold granted?” send Yes to confirmation and No back to selection. Show the reservation number at the successful end.
```

**Check** — Can readers follow a single outcome at each fork? Keep a
retry distinct from the next step on the successful path.

## Sequence diagram

Use a [sequence diagram](../composition-types/index.md#sequence) for a named exchange
or a question about message order. Give each participant one lifeline.

**Title pattern** — How [participants] Complete [exchange]

```text
Draw a sequence diagram for [scenario]. Put [participants] on lifelines. Trace [messages] in order with directed arrows. Keep each repeated call distinct and label each reply.
```

**Example** — How the Kiosk Receives a Refusal

```text
Draw a sequence diagram for a refused hold. Put the kiosk, service and inventory on lifelines. Show the kiosk asking the service for A3, the service requesting a hold, inventory refusing it and the service returning “Seat taken” to the kiosk.
```

**Check** — Can readers identify each sender, receiver and repeated occurrence?
A visual ordering alone cannot verify the facts behind the exchange.

## C4 context diagram

Use this for an explicit C4 context request or to show a software system
in its environment. Follow the [C4 conventions](../composition-types/view-conventions.md#c4-composition-and-ownership)
and [type limits](../composition-types/index.md#architecture).

**Title pattern** — [system] in Its Environment

```text
Draw a C4 system context diagram of [system]. Show [people] and [external systems]. Label the direction and purpose of each relationship. Keep internal detail outside this view.
```

**Example** — The Reservation System in Its Environment

```text
Draw a C4 context diagram of the reservation system. Show visitors requesting seats from the system and the system checking membership with an external directory. Keep the internal API out of the context view.
```

**Check** — Does each relationship cross the intended boundary at the
requested level? An internal trace needs another view and permission to
extend the scope.
