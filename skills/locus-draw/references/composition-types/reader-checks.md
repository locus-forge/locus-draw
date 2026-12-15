# Check the diagram and its outputs

Check the reader's task against the actual image. Trace the visible facts,
connections, order, and guards at the requested scale. Check the scene
separately when the reader needs editable shapes and connections.

Check the technical output with the guide for [JavaScript](../diagrams-js/checks.md),
[PlantUML](../diagrams-plantuml/checks.md) or [legacy sources](../legacy/diagnostics.md).

## Reader acceptance

Before delivery, answer the reader's question and the chosen [view's question](view-conventions.md)
from the image alone. When the view follows a run, request or data through a system,
such as a story strip, a data flow or a component view told as a process, also answer
the topics that question raises: what starts it and what state exists at the start,
the main path to the effect, who owns the state and what updates it, the last guard
before an outside effect, which integrations are conditional, what is recorded and
who reads it. A context or container view owes none of these unless the question
asks; do not add a note only to say a topic is absent. For a topic that applies, an
answer found only in Details does not count: put it on the canvas as a label or a
note, or name it as omitted. An omission report does not satisfy required content.

Compare canvas continuity or page boundaries, axes, grouping, chronology, adjacency, shared results
and click targets with the original request or sketch. A green geometry report cannot accept their
loss. For a pannable canvas use Fit for orientation, then inspect every region at reading zoom,
including distant columns and long continuations. For fixed output inspect the requested size.

Keep required stages, branches and guards visible when simplifying a view. Check
reading order, the intended editorial emphasis and result labels, matching legend meanings, output language
and readable text. Report actual checks and gaps; rendering is not factual review.

## Reader walkthrough cases

These examples exercise the existing acceptance checks, not a universal diagram template.

| Request | Author choice and reviewer check |
| --- | --- |
| Explain one request to a drawing tool | Can the reader identify who interprets the request, what the CLI receives and how the files reach the user? A diagram that starts at the renderer omits the caller. |
| Show a build with optional placement | Trace the file with and without its placement comment. Both paths must pass through layout. Only the first moves the shape. |
| Show a cycle or several independent triggers | Trace one turn and its repeat condition, or follow each real trigger separately. A shared starting point could imply a dependency that does not exist. |
| Adjacent columns on one growing canvas, downward chronology and side conclusions | Compose columns from measured children; keep complete series and shared result connections. Inspect all regions at reading zoom. Pagination, a forced tree root or hidden conclusions fail even with green geometry. |
| Fixed slide or print image | Check the delivered image at the requested size. A readable zoomed scene does not satisfy unreadable fixed output. |
| Explicit nested pages or another reading order | Preserve that structure using a supported route/consumer. Trace page links and the requested order; defaults must not rotate or flatten it. |
| PNG exceeds the export raster limit | Report `RASTER_LIMIT` and requested dimensions. Use the route-specific export options below only if the delivery allows them; retain a required PNG as unmet otherwise. Do not hide the failure by splitting the source. |
| Ten sequential events, layout open | Compare TB with a clear snake when compactness helps; verify every transition. Do not generalize this chain choice to independent columns or an explicitly chosen layout. |

## Raster export limits

Draw browser exports render a 1× PNG first: at most 8192 pixels per side and
16,777,216 pixels in area. Measure the export bounds (including padding) separately;
the refusal message gives limits, not the actual dimensions. `build`, legacy builds
and `scene.export()` stop before publishing scene/SVG when that PNG fails, including
with `--svg` or `{ svg: true }`. Standalone Draw has no reduced-overview PNG switch.

Choose only an alternative supported by the source route and the agreed delivery:

- **JS scene:** `scene.write()` saves the editable scene without browser rasterization;
  `scene.writeHtml()` provides the [HTML/SVG route](../diagrams-js/authoring.md#export-self-contained-html).
  Check its supported features and output; these calls do not prove official browser restore.
- **Ordinary PlantUML:** [native SVG](../diagrams-plantuml/authoring.md#native-svg) uses `plantuml -tsvg`.
  It keeps PlantUML rendering; Draw placement/detail directives remain comments there.
- **Legacy Map source:** Map `build --source --multi-screen` produces its semantic
  document and 1600×1000 overview PNG; verify its admission and all reading regions.

A required full-size PNG remains unmet. Scaled-PNG or SVG-only browser export in
standalone Draw would require an engine change, not a skill flag or hidden source split.
