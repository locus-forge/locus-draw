# Check the diagram and its outputs

Check the reader's task against the actual image. Trace the visible facts,
connections, order, and guards at the requested scale. Check the scene
separately when the reader needs editable shapes and connections.

- **PlantUML transfer** — read `diagnostics.json` for page counts, official
  restore, and simplifications. Inspect each page's PNG and scene. When you
  moved shapes or added details, check the grid or details sidecar too.
  Follow [transfer diagnostics](transfer.md#diagnose-a-refusal) for the default build.
- **Native PlantUML** — verify all expected PNG pages were written and display
  diagram content. Inspect the source and PlantUML error output if a page
  is missing or shows an error.
- **Draw code** — check the script's diagnostics, then use Excalidraw to
  inspect the saved scene and export the PNG if requested. When a connector
  must follow a moved card, inspect its bindings or test the move in the editor.

## Reader acceptance

Before delivery, answer the reader's question and the chosen [view's question](views.md)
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

For a PlantUML transfer, check the native layout and any [requested placements](placement.md).
For Draw code, check the [JavaScript layout](javascript-layout.md) and follow each
connector between its intended endpoints.

## Legacy source checks

Use this section for `--mode legacy` and for Locus Map sources.
First read stderr. The legacy PlantUML importer reports
`path:line:column CODE: message`; errors stop import and warnings retain the
source location. Fix the named statement in `.puml`, not generated intermediate JSON.

| Diagnostic | Repair |
| --- | --- |
| `DIAGRAM_ID_MISSING`, `TITLE_MISSING`, `QUESTION_MISSING` | Name `@startuml`, add `title` and `LM_Question` |
| `C4_INCLUDE_MISSING`, `C4_INCLUDE_INSUFFICIENT` | Include the required C4 level before its macros |
| `LM_INCLUDE_MISSING`, `LM_INCLUDE_ORDER` | Include `locus-map.puml` after C4 and before extensions/tags |
| `ALIAS_UNKNOWN`, `LM_TARGET_UNKNOWN` | Correct the alias; declare endpoints before drawn relations |
| `RELATION_ID_REQUIRED` | Use `LM_Rel` with an explicit ID for another relation on the same ordered pair |
| `GRID_CELL_MISSING`, `LAYOUT_MODE_CONFLICT` | Give every node a cell; do not mix placement modes |
| `LINE_SHAPE_UNSUPPORTED` | Use orthogonal, rounded, straight, or curved |
| `TAG_CONFLICT` | Keep one tag per field, such as one line style or colour |
| `TEXT_ESCAPE_UNSUPPORTED`, `TEXT_FUNCTION_UNSUPPORTED` | Use supported escapes and literal text |
| `TAG_IGNORED`, `PLANTUML_STYLE_IGNORED`, `LAYOUT_HINT_IGNORED` | Do not rely on discarded meaning or presentation |
| `TEXT_PREVIEW_DIFFERS` | Check the engine's literal text; PlantUML may expand it differently |

### Rendering and repairs

Use the actual connected consumer's report and image. A failed import may occur
before any output directory exists; a later rendering failure may leave diagnostics
without a deliverable. Draw writes `diagnostics.json` on a successful build;
see [runtime outputs and refusals](runtime.md). Do not infer a passed build from parsing.

Fix the drawing rather than the measure. Preserve required stages, branches,
guards, facts and distinctions on the surface the user requested. Required canvas
content stays on the canvas; requested Details content stays accessible there.
Remove only genuine redundancy without weakening the agreed answer. If a real limit still blocks delivery, name the failing route, diagnostic, measured value/limit
and affected requirement. Offer intent-preserving options first, then any split or scope change
with its losses; let the user decide changes to the agreed result.

Check label size at the reader's intended scale. Let the canvas grow with the
flow when the delivery supports panning or scrolling. Move supporting
explanation to `LM_Details` where the requested surface supports it. Keep
required conditions and stages visible. Give labels room and keep each
arrowhead near its intended target. Reorder supporting cards to clear routes
while preserving the main path. Use the [layout guidance](layout.md) for ports
and routing. These preservation rules apply to every repair below.

| Diagnostic | What to do |
| --- | --- |
| `DECLARED_ROUTE_OBSTRUCTED` | Read the relation ID in `message`. If its cards overlap, or the relation is already rounded or orthogonal, move the cards or declare clear waypoints; shape changes will not help. Otherwise switch all relations to soft rounded bends: `LM_LineShape(rounded)` in `.puml`, replacing any other `linetype`, `LM_LineShape` and `LM_Shape`; `layout.routing: "rounded"` in `.map.json`, removing relation shape overrides. For one relation, add `LM_Shape("rel", rounded)`, or put it in place of that relation's existing `LM_Shape`; in `.map.json`, merge `{"id":"rel","shape":"rounded"}` into the existing relation object with that id, keeping its `from` and `to`; other relations may still fail. Use `orthogonal` (`skinparam linetype ortho` / `layout.routing: "orthogonal"`) only when sharp 90° corners are explicitly requested. Keep the quotes: a `Rel` ID contains a hyphen. In a sparse layout a larger gap may be enough. |
| `CURVE_UNREADABLE` | Fresh builds only. Explicit curved routing refuses; an absent global setting allows a soft `rounded` retry with `DEFAULT_ROUTING_FALLBACK` in Draw CLI source builds. Read the relation ID and reason in `message`. **Label without a slot**, reason `No collision-free label slot remains on the final route set`: shorten that label. If the relation has waypoints, you can instead delete its `LM_Route` in `.puml` or its `route` in `.map.json`. If it has none, you can instead move the cards further apart with `LM_Position` / `layout.positions`, or `LM_GridGap` / `layout.gap` on a grid. Soft `rounded` routing may also help but is not guaranteed: waypoints stay and can keep the label blocked, and without them the conflict can move to another relation's label as `LABEL_NO_SLOT`. **Unreadable curve**, any other reason: first switch all relations to `rounded` as above. To keep curves, revise the named waypoints, port placement or card spacing. Changing one relation or wrapping labels alone may leave another unreadable curve. Any of these can expose a different refusal, so rebuild after each change. |
| `LAYOUT_RESOURCE_LIMIT` | Keep the limit. Only an exhausted budget at `/layout/labels/<rel>` carries routing repairs. The budget is shared, so `<rel>` is where the search ran out and may not be the cause. If the relations are curved, switch all of them to `rounded` as above. To keep curves, the one-relation change or a `\n` in that relation's label may be enough but often is not. A larger gap can increase the search. For other resource refusals, reduce the named collection, text, coordinates or diagram size only within the preservation rules above; otherwise propose a split or scope change. Do not interpret every resource refusal as a routing problem. |
| `RASTER_LIMIT` | Report measured export bounds and the raster limit; use the route-specific [export options](#raster-export-limits) below. Do not paginate the source just to clear export. |
| `RENDERED_TEXT_MIN` | Use the reading scale defined by the consumer. For a Map source read by panning, use Map’s multi-screen checks. Apply a whole-image Fit limit when the requested delivery has fixed dimensions. |
| `PAGE_PART_HIDDEN` | A card can cover an area heading after gaps shrink. Move the offending card/cell or restore enough space below the heading, then recheck the whole page; do not remove the heading or relax visibility checks. |
| `EDGE_ROUTE_DETOUR` | Measured against the direct orthogonal distance between endpoint card boundaries (`> 4×`). If the label is wider than the corridor, insert `\n` in the label or create label room with a different anchor/gap. Otherwise move endpoints closer or reorder cells to clear the route. Recheck fit after enlarging gaps. |
| `ADJACENT_EDGE_DETOUR` | Warning on directly adjacent cards when a route detours more than `2.5×` the card-to-card gap or abandons the facing sides (for example `bottom`/`bottom` on horizontal neighbours). Widen the gap, shorten/wrap the label, or move transit edges out of the shared corridor. |
| `TIGHT_CORRIDOR` | Warning when transit relations split a horizontal corridor between adjacent cards so the remaining free sub-span is cramped (`< 64px`) or forces the adjacent label outside the corridor. Increase `layout.gap` / `LM_GridGap`, wrap the label, or reorder crossing cells. |
| `AREA_ROUTE_OUTSIDE` | For an internal relation, keep its members in neighbouring cells with a free corridor inside the area. If the label is wider than the gap, wrap the label, move it with `LM_LabelAt` / `labelPosition`, or increase the gap; recheck fit and area headings. |

Routing repairs are included in `message` alongside the existing `code` and
`path`; consumers that retain only these three fields still show them. A fix
must be checked by rebuilding. Draw's successful source build writes
`diagnostics.json`; Map retains build refusals in stderr and failed `check.json`.

Inspect the engine image at the intended reading scale. When the view has one main path, follow its entry,
core and result. Place helpers and records near the action
they support. Every label must
be readable and associated with its own line; the legend must match real styles.
Keep meaningful guards visible. A machine pass does not answer these reader questions.

Document applications own their delivery, edit admission, readability thresholds
and evidence review. In Locus Map, follow its companion skill for `check.json`,
the document, Inspector, save/reopen and reader understanding; this skill does
not duplicate that consumer policy. Report engine errors with the source and
actual message rather than concealing them with an authoring workaround.

Parsing proves source acceptance; a round trip proves preserved source meaning;
PlantUML syntax proves preview compatibility. None proves engine geometry,
editability or factual truth. Check those separately through the actual consumer.

`SHAPE_ROUTE_CONFLICT` means a straight relation also declares waypoints. Remove
the route or explicitly select a compatible shape. Native curved geometry must
retain its roundness, directed endpoints, bindings and exact declared ports.

### Main path for legacy layouts

When preparing a legacy diagram with a main path, check its [direction-first placement](layout.md). For a Locus Map handoff, also check Map readiness.

| Author check | Pass condition |
| --- | --- |
| Orientation before cells | The main path reads in the intended direction at a readable scale. Investigate visible crowding before splitting a path. |
| Meaning and order | The entry is first and the outcome is last on the straight main path. Helpers and records sit near the steps they support. |
| Declaration and record | `LM_MainPath` declares the ordered IDs and places them on one line in automatic mode. The decision trail records the orientation. |
| Map readiness | `check.json` contains all four `MAIN_PATH_*` rows with `passed: true`; any missing row, `passed: false`, or `MAIN_PATH_MISSING` (an undeclared path) means not ready, unless the Map handoff records `none — <reason>` for a view without one flow; for an explicitly different reading order follow Map’s scoped path checks; warning severity alone does not determine readiness |
| Crossing repair | No crossing was removed by folding the main path |

### Default routing and fallback

Without an explicit global shape (`skinparam linetype`, `LM_LineShape` or JSON
`layout.routing`), both source formats build native curves (`curved`): a clear
two-point path stays straight, and a detour uses a native editable curve. Draw
source builds retry the whole diagram with soft `rounded` routing if a
routing-dependent failure prevents the curve. Explicit `LM_Shape` /
`relations[].shape` values stay unchanged. An explicit global `curved` choice
still refuses instead of falling back. Choose `orthogonal`
(`skinparam linetype ortho` or `layout.routing: "orthogonal"`) only when sharp
90° corners are explicitly requested.

A successful retry in Draw emits `DEFAULT_ROUTING_FALLBACK` with
`severity: warning`, the relation or reader-check cause, and a repair. It
appears in command output and `diagnostics.json`; it does not fail the build.
To remove the warning, either fix the named route, ports, labels or spacing so
curves pass, or accept soft rounded routing explicitly with
`LM_LineShape(rounded)` or `layout.routing: "rounded"`.

Only a refusal that route shape can change starts the retry: `CURVE_UNREADABLE`,
`DECLARED_ROUTE_OBSTRUCTED` on a curved relation, `LAYOUT_RESOURCE_LIMIT` from the
curve and label search, `RASTER_LIMIT` at `/export/png`, `LABEL_NO_SLOT`, and
reader checks that follow the routes after scene construction: route/label
collisions, crossing limits, `MEASUREMENT_COMPLETE`, and the extent-dependent
`FIT_ZOOM_MIN` and `RENDERED_TEXT_MIN`, because a curved detour can widen the scene
and lower its fit scale. Every error of the refusal must qualify; rows with
`severity: warning` are ignored. Source, environment, browser and card-content
errors such as `CARD_TEXT_OVERFLOW` do not retry. A relation with explicit `curved`
that the refusal names still retries, because a neighbour inheriting the default
can be what blocks it; the relation itself stays curved.

Each attempt gets the full timeout and its own work budget, so a build with fallback
can take up to twice the timeout. If the rounded fallback attempt refuses with the
same code, path and message as the curved one, the default shape was not the cause
and the original error is reported once. Different reasons are both reported,
prefixed `Default curved attempt:` and `Rounded fallback attempt:`.

Import, compile and print preserve an absent global setting. A rebuild of an old
`.map.json` without `routing` requests curves. Saved documents keep their stored
geometry when opened or saved; a fallback document records the actual `rounded`
routing, while `source.map.json` retains the author's absent setting.


## Reader walkthrough cases

These examples exercise the existing acceptance checks, not a universal diagram template.

| Request | Author choice and reviewer check |
| --- | --- |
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
  `scene.writeHtml()` provides the [HTML/SVG route](javascript-authoring.md#export-self-contained-html).
  Check its supported features and output; these calls do not prove official browser restore.
- **Ordinary PlantUML:** [native SVG](transfer.md#native-svg) uses `plantuml -tsvg`.
  It keeps PlantUML rendering; Draw placement/detail directives remain comments there.
- **Legacy Map source:** Map `build --source --multi-screen` produces its semantic
  document and 1600×1000 overview PNG; verify its admission and all reading regions.

A required full-size PNG remains unmet. Scaled-PNG or SVG-only browser export in
standalone Draw would require an engine change, not a skill flag or hidden source split.
