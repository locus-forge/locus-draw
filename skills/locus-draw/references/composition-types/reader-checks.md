# Check the diagram and its outputs

Check the reader's task against the actual image. Trace the visible facts,
connections, order, and guards at the requested scale. Check the scene
separately when the reader needs editable shapes and connections.

Use the [scene checks](../diagrams-js/checks.md) to verify the technical output.

## Reader acceptance

Before delivery, verify both tiers against the rendered PNG or HTML/SVG view at its target size (green geometry diagnostics alone never prove reader comprehension):

- **Hard acceptance failures (must fix in source before delivery):**
  - **Unanswerable from the visible canvas:** the reader's question or chosen [view's question](view-conventions.md) cannot be answered from the visible drawing alone, or required facts/guards live only inside closed `Details` / Inspector drawers (an omission note does not satisfy required content).
  - **Missing run/trace mechanics (when the view follows a request, run, or data path):** missing initiator or starting state, broken main path to the effect, missing state owner/updater, missing final guard before an external effect, unmarked conditional integrations, or unattributed records/readers. *(Static Context or Container views owe none of these unless asked—never add a note just to say a topic is absent.)*
  - **Broken spatial contract:** lost reading axes, grouping, chronology, adjacency, page boundaries, shared conclusions, or requested click targets. Hide redundant headings and trace the main handoffs. Rework any path that reverses only to fill cells. Preserve genuine branches and feedback.
  - **Illegible delivery scale:** unreadable text, clipped labels, or arrow-through-label collisions at the requested fixed image size (or at reading zoom across every region of a pannable canvas after using Fit for orientation).
- **Readability and framing checks (refine within iteration budget):**
  - Editorial emphasis, branch outcomes, and arrow directions read unambiguously without tracing through unrelated boxes.
  - Legend entries, shape vocabulary, and output language match what is actually drawn on the canvas.

| Avoid | Prefer | Why |
| --- | --- | --- |
| Hiding a load-bearing branch guard inside a closed HTML drawer | Putting the guard label on the arrow or a visible canvas note | Readers must recover the rule even when the inspector is closed. |
| Adding a note `"No async retries in this C4 Context view"` | Omitting unasked behavioral disclaimers on static views | Keeps the canvas free of defensive meta-commentary. |
| Approving a wide pannable board from its zoomed-out Fit thumbnail | Using Fit for layout orientation, then checking every region at 100% zoom | Catches tiny text, overlapping labels, and clipped distant columns. |

### Pre-handover checklist

For C4, also run the [standalone and series review](c4-review.md#review-the-export).
For sequences, read the exported image at delivery size and reduced in grayscale. Say who called whom, what came back and which condition controls the next effect.
Check each message against the source, including any intermediary. Check that an attached note describes this outcome. A success reply with a failure-only note needs correction.

1. **Canvas-alone answer:** state the answer to the user's question using only words and arrows visible on the rendered image.
2. **End-to-end trace:** find the start without the source. Follow the main path down or to the right before tracing branches, guards, retries and returns. Check for shortcuts.
   - If the next forward step requires scanning unrelated rows, jumping across the page or doubling back, reposition the branch and retest. Keep a requested reading order.
   - At a decision, follow the result to the next actor. Stop if you have to jump to an earlier caller and guess the answer. Label the verdict or show the actual return.
   - For a change, trace the proposed route first. Check that the new handoff and the next action advance along the chosen axis. Hide the proposal and retrace the existing routes.
3. **Reading scale:** check the route the recipient will actually use.
   - Open each saved full-size original. For ordinary charts and diagrams, locate the start and major regions in the overview. Zoom in and scroll through each region. Do labels stay clear beside their targets? Can you follow each handoff?
   - From a reduced preview, verify that readers can reach the original. Repair a missing link or a downscaled-only delivery.
   - Read every presentation slide as a whole at presentation size without zooming or scrolling. Check other explicitly fixed outputs at the agreed display or print size.
   - When reporting a width, say where it came from and what you checked there. A preview alone cannot establish full-size legibility.
4. **Spatial & notation fidelity:** confirm requested orientation, boundaries, card roles, and language survived simplification.
   - For C4 components, compare the peer rectangles. Check for a shared width and height, no clipped text and no stretching to fill a branch. Exclude other roles and boundary frames.
5. **Legend & annotation restraint:** verify every symbol/line style in the legend appears in the drawing and annotations do not mix direct leaders with numbered pin legends.
6. **Editable scene & compositional check (when `.excalidraw` or custom JS is delivered):** run the [compositional boundary review](../diagrams-js/checks.md#compositional-boundary-review) (measured primitives, grouped marks, real container boundaries, encapsulated chart plot frames with `layout.legend`) and confirm connectors stay bound (`assertNativeBindings(scene.elements, { requireBoundArrows: true })`) or note known unbound template arrows honestly.
7. **Honest reporting:** report only checks actually performed, name any unverified revision or scope trade-off, and rebuild repairs from source.

## Independent reading before handover

When authorized, use one independent reader for a new explanation or a change of meaning. For each image, ask a neutral question without providing the intended answer, previous feedback or source material.
Ask the reader to point to evidence, flag ambiguities and identify what the picture cannot establish. Record the first response before comparing it with the source and the author's intent.
Read related views together only after the individual readings. A change in shared identity, ownership or meaning reopens every affected view.
A cosmetic repair needs a focused check. A self-check is not independent. If no independent reader is authorized, report that gap and respect any required review.

## When two readings seem plausible

If a service passes a decision from Ledger to Dispatcher, label the data flow “decision via Service” when the intermediate call is outside this view.
If the label is `submit()`, draw `Service → Dispatcher` when Service calls that method. For message order, use lifelines and show where the decision returns before the next call.

A chart of confirmed and outstanding seats can show a late booking during cancellation. To establish who can release a hold, trace the messages through the final response.
If both questions matter, connect the two representations with the same booking and event. A missing response must not look like a confirmed cancellation.
Keep consequential guards next to the exchange. Leave page counters and repeated deck headings to the host unless the requested format needs them.

## Reader walkthrough cases

These examples exercise the existing acceptance checks, not a universal diagram template.

| Request | Author choice and reviewer check |
| --- | --- |
| Explain one request to a drawing tool | Can the reader identify who interprets the request, what the CLI receives and how the files reach the user? A diagram that starts at the renderer omits the caller. |
| Show a build with optional SVG export | Trace the same scene through both builds. Only the requested build writes SVG. Both write the scene and PNG. |
| Show a cycle or independent triggers | Trace each start separately. A profile supplies settings. What starts a run? What triggers each pass? Who acts again, if anyone? Who gets the result? |
| Adjacent columns on one growing canvas, downward chronology and side conclusions | Compose columns from measured children; keep complete series and shared result connections. Inspect all regions at reading zoom. Pagination, a forced tree root or hidden conclusions fail even with green geometry. |
| Fixed slide or print image | Check the delivered image at the requested size. A readable zoomed scene does not satisfy unreadable fixed output. |
| Explicit nested pages or another reading order | Preserve that structure in the selected viewer. Trace page links and the requested order; defaults must not rotate or flatten it. |
| PNG exceeds the export raster limit | Report `RASTER_LIMIT` and requested dimensions. Use the export options below only if the delivery allows them; retain a required PNG as unmet otherwise. Do not hide the failure by splitting the source. |
| Ten sequential events, layout open | Follow one downward path at reading size. Let it extend beyond the viewport. |
| Component change | Can you name the entry, the existing alternatives, where the new route joins, and who applies the result? A list of component names cannot answer this. |

## Raster export limits

Draw browser exports render a 1× PNG first. The limit is 8192 pixels per side
and 16,777,216 pixels in area. Measure the export bounds including padding.
The refusal message gives the limits. When the raster export fails,
`scene.export()` stops before publishing any files, even with `{ svg: true }`.

If the agreed delivery allows another format, `scene.write()` saves an editable
scene without browser rasterization. `scene.writeHtml()` creates a
[standalone HTML/SVG view](../diagrams-js/authoring.md#export-self-contained-html).
Check the supported features and inspect the result. Neither operation performs
official browser restore.

A required full-size PNG remains unmet. Agree any change to its size, content or
format with the user before splitting the drawing.
