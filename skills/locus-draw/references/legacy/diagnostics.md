# Diagnose legacy source failures

For [legacy builds](build-and-preview.md), check the input before inspecting layout.
See the full lists of [import diagnostics](plantuml-macros.md#diagnostics)
and [schema diagnostics](source-schema.md#source-diagnostics).
First read stderr. The legacy PlantUML importer reports
`path:line:column CODE: message`; errors stop import and warnings retain the
source location. Fix the named statement in `.puml`, not generated intermediate JSON.

| Diagnostic | Repair |
| --- | --- |
| `DIAGRAM_ID_MISSING`, `TITLE_MISSING` | Name `@startuml` and add `title` |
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

## Rendering and repairs

Use the actual connected consumer's report and image. A failed import may occur
before any output directory exists; a later rendering failure may leave diagnostics
without a deliverable. Draw writes `diagnostics.json` on a successful build;
see [runtime outputs and refusals](build-and-preview.md). Do not infer a passed build from parsing.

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
| `RASTER_LIMIT` | Report measured export bounds and the raster limit; use the route-specific [export options](../composition-types/reader-checks.md#raster-export-limits). Do not paginate the source just to clear export. |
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

## Main path for legacy layouts

When preparing a legacy diagram with a main path, check its [direction-first placement](layout.md). For a Locus Map handoff, also check Map readiness.

| Author check | Pass condition |
| --- | --- |
| Orientation before cells | The main path reads in the intended direction at a readable scale. Investigate visible crowding before splitting a path. |
| Meaning and order | The entry is first and the outcome is last on the straight main path. Helpers and records sit near the steps they support. |
| Declaration and record | `LM_MainPath` declares the ordered IDs and places them on one line in automatic mode. The decision trail records the orientation. |
| Map readiness | `check.json` contains all four `MAIN_PATH_*` rows with `passed: true`; any missing row, `passed: false`, or `MAIN_PATH_MISSING` (an undeclared path) means not ready, unless the Map handoff records `none — <reason>` for a view without one flow; for an explicitly different reading order follow Map’s scoped path checks; warning severity alone does not determine readiness |
| Crossing repair | No crossing was removed by folding the main path |

See [default routing and fallback](layout.md#default-routing-and-fallback) for the retry conditions and warnings.
