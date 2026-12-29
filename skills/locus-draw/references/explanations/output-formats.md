# Output formats

Start here if the user names the deliverable. Keep the [reader's question](reader-questions.md)
and any requested [visual forms](visual-forms.md) when changing the format.
A file type is a separate constraint. Agree on any substitution before
building. [Return to the guide](index.md).

Save the full-size original of every image. By default readers can open,
zoom and scroll it. A single PNG or SVG can extend well beyond the
screen. A presentation slide has a fixed frame even when the request
gives no pixel dimensions.

- [Open canvas](#open-canvas) for charts and diagrams by default
- [Presentation slide](#presentation-slide) for one fixed frame
- [Slide deck](#slide-deck) for a series of fixed frames
- [Single image](#single-image) for one still, including a large diagram
- [Storyboard](#storyboard)

## Open canvas

Use a continuous surface for a connected explanation. Give readers a clear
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

<a id="annotated-slide"></a>

## Presentation slide

Use one fixed frame for one claim. Follow the presentation's aspect ratio
and available space. If the material is too dense, move a complete point
to another slide when allowed. Keep the conditions that make the claim
true on the same slide. For an annotated slide, use [callouts and leader lines](../diagrams-js/callouts.md#callouts-and-leader-lines).

**Title pattern** — Why [feature] Matters for [result]

```text
Create one [aspect ratio] presentation slide about [subject]. Show [claim] and its supporting evidence in one frame. Keep all required labels legible without zooming or scrolling.
```

**Example** — Why a Highlighted Seat Still Needs Confirmation

```text
Create one 16:9 kiosk slide. Explain that the visitor has selected A3 and still needs a hold. Point to the highlighted seat and the pending status. Keep all labels and endpoints readable at 1600 × 900 pixels.
```

**Check** — Inspect the entire slide at presentation size without zooming
or scrolling. Is the aspect ratio correct? Do all labels fit and all
leaders reach the right targets without clipping?

## Slide deck

Use several slides when the audience needs an argument in stages. Outline
the claims and conclusion first. Choose a visual for each claim and apply
the [presentation slide](#presentation-slide) check to every frame.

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

One still can cover several connected regions. Keep the evidence on the
image itself. Link a reduced preview to the original. Use a fixed reading
size only for a slide or an explicit constraint such as a printed handout.

**Title pattern** — How [subject] Affects [outcome]

```text
Deliver one full-size [file type] image of [subject] for [audience]. Show [essential relationship] with [required labels or key]. Check the overview and read the details at normal zoom.
```

**Example** — Why a Selection Can Still Fail

```text
Deliver one PNG for a library guide. Show A3 selected on the kiosk while another visitor holds it in inventory. Label both states. Link the preview to the original so readers can zoom in and follow the hold request.
```

**Check** — Can readers reach the original from the preview and answer
the question from the image alone? Hidden details and hover text are
unavailable in a still.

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
