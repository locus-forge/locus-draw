# Output formats

Start here if the user names the deliverable. Keep the [reader's question](reader-questions.md)
and any requested [visual forms](visual-forms.md) when changing the format.
A file type is a separate constraint. Agree on any substitution before
building. [Return to the guide](index.md).

- [Open canvas](#open-canvas)
- [Annotated slide](#annotated-slide)
- [Slide deck](#slide-deck)
- [Single image](#single-image)
- [Storyboard](#storyboard)

## Open canvas

Use a continuous surface when readers can pan and zoom. Give them a clear
entry and landmarks. Let content determine the extent in both directions.

**Title pattern** — How [parts] Work Together

```text
Arrange [subject] on one open canvas for [audience]. Start at [entry]. Keep [connections] traceable across regions. Check orientation at overview size and details at reading zoom.
```

**Example** — How the Kiosk and Inventory Work Together

```text
Arrange seat booking on one open canvas for librarians. Start at the visitor's selection. Follow the request through the booking service to inventory and the reply back to the kiosk. Keep the three regions identifiable when zoomed out.
```

**Check** — Can readers follow a line across regions and find its endpoint?
A canvas that requires zooming cannot satisfy a fixed-page constraint.

## Annotated slide

Use one fixed page for one claim supported by a central visual. Use
[callouts and leader lines](../diagrams-js/callouts.md#callouts-and-leader-lines)
to connect each short explanation to its feature.

**Title pattern** — Why [feature] Matters for [result]

```text
Create one [aspect ratio] slide about [subject]. Lead with [claim]. Point callouts at [features]. Keep labels, arrowheads and callout endpoints clear at [viewing size].
```

**Example** — Why a Highlighted Seat Still Needs Confirmation

```text
Create one 16:9 kiosk slide. Explain that the visitor has selected A3 and still needs a hold. Point to the highlighted seat and the pending status. Keep all labels and endpoints readable at 1600 × 900 pixels.
```

**Check** — Inspect the complete frame at presentation size. Is the aspect
ratio correct? Do all labels fit and all leaders reach the right targets
without clipping? Move supporting detail off the slide only if scope allows.

## Slide deck

Use several slides when the audience needs an argument in stages. Outline
the claims and conclusion first. Pick each slide's visual independently.

**Title pattern** — From [starting point] to [conclusion]

```text
Plan [slide count] slides for [audience] about [subject]. Open with [starting point], develop [argument] and conclude [takeaway]. Give each slide one claim, a supporting visual and a transition to the next where applicable. Keep recurring objects consistent. Deliver [agreed files].
```

**Example** — From the Kiosk Screen to a Confirmed Seat

```text
Prepare three slides for a kiosk design review. First locate the screen in a dimensioned front view using the supplied panel measurements. Then show A3 selected in a wireframe. Finally trace the request in a service schematic. Conclude that only inventory can grant the hold. Deliver the agreed three numbered slide images.
```

**Check** — Can the audience retell the argument in order and explain how
the last slide answers the first? A native presentation file requires a
separate slide tool. Draw can supply the individual visuals.

## Single image

Use one still for embedding, sharing or printing. Include the evidence
needed to understand it without notes or interaction.

**Title pattern** — How [subject] Affects [outcome]

```text
Deliver one [file type] image of [subject] for [audience]. Show [essential relationship] in the picture itself. Include [required labels or key]. Check it at [reading size].
```

**Example** — Why a Selection Can Still Fail

```text
Deliver one PNG of the seat picker for a library handout. Show A3 selected locally while another visitor holds it in inventory. Label both states. Check the embedded image at 800 pixels wide.
```

**Check** — Can readers answer the question from the exported image alone?
Hidden details and hover text are unavailable in a still.

## Storyboard

Use a sequence of static frames when the reader needs to follow visible
changes or plan a future video. Keep recurring objects recognizable.

**Title pattern** — What Changes When [event] Happens

```text
Create a static storyboard of [subject] in [frame count] frames. Carry [object] from [initial state] to [final state]. Show what causes each transition. Add one narration cue per frame.
```

**Example** — How Another Visitor Changes the Result

```text
Create a static storyboard of two visitors in three frames. Show A3 selected on the first kiosk, a second visitor obtaining the hold, then the first kiosk receiving a refusal. Add a narration cue explaining the cause of each change.
```

**Check** — Can readers tell what persists, what changed and why?
Label the deliverable as a static storyboard. Motion and video files
require a separate production step.
