---
title: Shared scene and geometry API
type: overview
status: active
updated: "2026-12-25T23:01:01Z"
source_commit: "331de57a6bb7"
update_event: "sync"
context: "changes=L files=21"
description: "Defines shared presentation records, conversions and geometry budgets."
---

# Shared drawing and geometry API

Locus Draw owns measured presentation, page and area composition, card templates,
label slots, ports, routing and layout. The schema-v1 build route and Locus Map use the same
`buildScene` and official Excalidraw 0.18.1 `convertScene`. The `Diagram`
builder remains available for JS/TS authoring; it is not the DSL path.

```js
import { parsePlantumlSource, toDrawing } from '@locus-forge/locus-draw/source';
import { buildScene, needsLayoutEngines } from '@locus-forge/locus-draw/scene';
import { createLayoutRuntime } from '@locus-forge/locus-draw/graph-layout/engines';

const { source } = parsePlantumlSource(text);
const input = toDrawing(source);
const runtime = needsLayoutEngines(input) ? await createLayoutRuntime() : undefined;
const build = buildScene(input, { runtime });
// In a browser, after deploying the official fonts and layout assets:
const { convertScene } = await import('@locus-forge/locus-draw/scene/browser');
const scene = await convertScene(build);
```

`loadSceneFonts(elements)` is also exported from `scene/browser`. Await it before
official `restore(..., { refreshDimensions: true })` or installing a saved scene
in the editor. It uses the same local assets as `convertScene`, registers Cascadia
when active text needs it, and reports `SCENE_FONT_UNAVAILABLE` on failure.
`document.fonts.ready` alone cannot load a font that has not been registered.

Element details and their `detailsFormat`/model `bodyFormat` are semantic data,
not scene fields. Standalone `.excalidraw` output is visual-only: keep the authored
source and `source.map.json` to retain details. Locus Map stores the semantic body
and format in its own document and renders them in its Inspector. Markdown is
not rendered on the canvas.

`DrawSceneInput` contains prepared visual nodes and relations, layout and page
choices, and optional prepared reading-key content. Relations carry separate
`displayText` and `authoredText`. It accepts no model/chain version, document,
evidence, assets, cue approval or UI state. `profile` is explicit; `template`
selects an existing saved template when a document consumer needs it. Supported
markers include `legacy`, `e2`, `c4-2b`, compact structure, scenario candidate,
ArchiMate application, C4 reference, `c4-modern-v1`, `c4-modern-v2`, `editorial-v1` through `editorial-v5`, and `task-card-v1`. Family is semantic, component,
sequence or decision. Existing IDs, seeds, paint order and profile measurements
are retained. Unknown profiles fail before placement.
The modern C4 profile uses warm paper, role-colored faces and badges, tinted
boundaries, a cylinder for storage, a folded sheet for artifacts and a hexagon for decisions.
Its primary and supporting arrows use the width and head resolved from the authored
relation style. Label placement and move repair measure the two open wings or the
filled triangle, including the stroke width and short final segment.

For editorial-v2 through editorial-v5 and modern C4, `layout.presentation.nodeAppearance`
maps selected node IDs to their explicit `iconId`, `shape` and `badge` fields.
Each entry has at least one field. A missing field inherits the selected template.
Membership, role compatibility, badge length and canonical catalog IDs are checked
before layout. Official browser conversion embeds one packaged SVG per distinct file key.
When calling Excalidraw's SVG exporter directly, pass its files through
`svgExportFiles(files)` from `@locus-forge/locus-draw/scene/browser`. The SVG renderer
uses CSS selectors for symbol names. This adapter supplies selector-safe names for
the export while the original scene and file references keep their canonical IDs.
Catalog images use the `icon-image` part. Original artwork uses `draw-icon:v1:<id>`.
Tinted monoline artwork uses `draw-icon:v1:<id>:<rrggbb>`, with lowercase hex digits.
Pass the file key to `catalogIconForFile` from `assets/browser` to recover its ID and ink.
[Authoring fields and examples](../../skills/locus-draw/references/legacy/node-appearance.md)

The editorial markers select distinct native templates: v1 retains its outlined
tag; v2 uses an unboxed muted tag, a 20-unit title, secondary 13-unit identifiers,
14-unit body text and a thin subdued frame. V3 adds a labeled role glyph, cylinder and decision silhouettes, and a dashed external treatment. V4 puts the title first and suppresses the generic component label and glyph on action cards. V5 raises body text to 16, metadata to 14, edge labels to 15, and badges/tags to 13, adds an 8-unit body gap, uses `320`/`420`/`520` tiers with `maxHeight: 1200`, enables non-ASCII Helvetica typography advances, balances wrapped titles automatically, keeps default `kind: "artifact"` rectangles unfolded unless given explicit `shape: "document"`, places `badge` consistently on its own secondary row directly beneath the title (`editorial-v4` and `c4-modern-v2` preserve inline-when-fits placement for saved-bundle compatibility), and joins `editorial-v4`, `c4-modern-v2`, and `task-card-v1` in supporting `layout.presentation.cardWidthPolicy` (`tier` or `fit-title` with caps in `320..640`) and bounded `layout.presentation.nodeWidths` (`240..640`) with width priority `requestedWidth -> nodeWidths -> cardWidthPolicy -> nodeSizes`. Scene inspection (`inspectPresentation`) and live repair (`reconcilePresentation`) also retain cold-open compatibility for previously saved flat-rectangle legend swatches (`savedFlatLegendSamples`). All five editorial profiles retain the paper background,
accent identity and native editable text. Saved geometry keeps its exact marker;
scene admission rejects parts from different editorial templates.

To hatch handwritten cards, call
`buildScene(input, { runtime, style: "handwritten", handwrittenCardFill: "hachure" })`.
Omitting `handwrittenCardFill` or selecting `"solid"` keeps the authored fills.
C4 and other supported profiles reuse their original hatch colors on painted card faces,
including the outline and cap of a C4 data store. ArchiMate keeps its prescribed paint.
The neutral `editorial-v2` card uses a pale gray hatch (`#E1E3E6`) and a separate outline
(`#A9AAAE`). The accent retains its tinted hatch. Node legend samples follow
their owners. Text, relation strokes and geometry keep the handwritten default.

Document adapters can call `cardHatchStyles(elements, partOf, template.id)` from
`@locus-forge/locus-draw/scene`. The callback identifies the mapped kind, role
and subject ID. Pass the resulting `cardHatches` map to `protectedSceneParts`.
For a referenced owner, compare its paint with
`handwrittenElement({ type: "rectangle", ...canonicalPaint }, cardHatches.get(nodeId))`. Use the admitted
baseline to select the recipe during a save. On reopen, use the saved node faces.
An older neutral owner and sample both retain their original gray hatch.
A mixed pair or an altered protected paint fails inspection.

The declared visual records are closed at runtime, including nodes/technical/notation,
edges/notation, layout hints/catalog values/areas/presentation choices, page notes/legend
samples and reading-key items. An undeclared field is rejected as `INVALID_DRAW_INPUT`
at its JSON-pointer path (for example `/nodes/0/evidence` or `/page/schemaVersion`),
including escaped IDs inside catalogs. Records are checked without mutating the input;
source and Map semantic rules remain with their existing owners.

`DrawGuideRole` describes the native role sample (`id`, `label`, `shape`, `glyph`,
`body`, `fill`, `stroke`, `ink`, `panel`, optional `roundness.type/value`, `strokeStyle`, `strokeWidth` and catalog `iconId`). The body can be
`rectangle`, `hexagon`, `cylinder` or a folded-corner `document`.
`DrawGuideRelation` describes a relation sample (`id`, `label`, `stroke`, `arrowhead`,
optional `startArrowhead`, `strokeStyle` and `strokeWidth`). Both sample widths must be finite, greater than zero and at most 8 scene units.

Required fields, nested object/list types, finite numbers and closed choices are
validated before placement. A required field cannot be omitted or set to `undefined`;
an optional field may be omitted or explicitly `undefined`. No input is normalized
in place. Missing fields report their own path, such as `/page/notes`.

The field inventory is `DrawSceneInput` in `src/scene/types.ts`: root identity,
title/profile/nodes/edges/layout; each node's id/label/kind/status/technical; each
edge's id/from/to/label/kind/status and both prepared text channels; layout family.
A present page requires title/notes, even if notes is empty; question is optional. A present
guide requires all its text fields and both arrays. Role samples require
id/label/shape/fill/stroke/ink/panel. Glyph, body, roundness, stroke style and width are optional.
Relation samples require id/label/stroke/arrowhead (null is an explicit arrowhead).
Present notation requires type; its remaining vocabulary and node/edge kinds stay
open strings, owned by the caller. Technical fields are generally optional, with
the conditional prerequisites below. No model
semantic rules, evidence requirements or source-only quotas are added here.

Profile-dependent prerequisites are checked at runtime before rendering. The
effective card template is `template ?? profile` (`cards/template.js:modelCardTemplate`).
C4-2B and both compact templates require each node's `technical.responsibility`
because `cards/geometry.js:cardLayout/compactLayout` measures that tier. An explicit
empty string is valid; no placeholder is injected. Other templates preserve its
optional behavior. Nodes require `notation` when either the effective template
or the profile is `archimate-application-v1`: card resolution reads it by template,
and `nativePresentation.js:nativeLegend` reads it by profile. Edges require
`notation` only for that profile (`archimatePresentation.js:archimateRelationStyle`).
Every present notation still requires string `type`; the semantic vocabulary,
mode and owner policy remain with callers. These conditions also apply when
profile and template differ. The profile-agnostic `DrawNode`/`DrawEdge` interfaces
retain optional fields with explicit comments; TypeScript structural types do not
encode the cross-record refinement.

| Visual choice | Admitted values / source of the contract |
|---|---|
| Node/edge status | `current`, `proposed`, `unknown` (`SourceStatus`) |
| Layout mode / direction | `auto`, `grid`, `explicit` / `LR`, `TB` |
| Hint | Exactly one `SourceHint` form: row/column/lane list, or node with place/below/rightOf |
| Route and port side | top/right/bottom/left (`graph-layout/pipeline.ts`, source port contract) |
| Relation line / colour token | solid/dashed/dotted / default/api/accent/muted (`nativePresentation.js:nativeEdgeStyle`) |
| Card size / routing | `cardSizesForProfile(template ?? profile)` includes `extra-wide` for `editorial-v2` through `editorial-v5` and `compact` for `task-card-v1` (`nodeWidths` `240..640` and `cardWidthPolicy` on title-first profiles and `task-card-v1`) / orthogonal, rounded, straight, curved |
| Area style | dashed/tinted/outline (`areas.js:areaStyle`) |
| Label anchor | Required at in [0.1,0.9], side above/below/left/right, gap in [8,24]; or literal `auto` |
| Port fraction | Required finite at in [0.1,0.9] after source projection |
| Note tone | normal/aside; omitted retains the existing default |
| Legend | auto forbids items; declared requires items. Each sample selects exactly one node/relation/area and renders matching silhouettes (`cylinder`, `hexagon`, `document`, dashed frames). Position `bottom`/`bottom-right`. Optional `cardAnatomy` (`boolean \| {title?,slots?,note?}`) appends a Card Anatomy key |
| Guide shape | rectangle/diamond/ellipse: native Excalidraw shape primitives |
| Guide body | rectangle/hexagon/cylinder/document. The native key uses `cardBodyParts` for composite shapes. |
| Guide glyph | person/software-system/container/component/data-store/artifact/decision/application-process/application-component/data-object (`cards/glyphs.js`); null or omission draws no glyph |
| Guide arrows | All twelve Excalidraw 0.18.1 `Arrowhead` values declared in `DrawArrowhead`, or null; omitted startArrowhead defaults to null |
| Guide stroke | solid/dashed/dotted. Role and relation samples default to a solid, 1.5-unit stroke. Valid widths are greater than 0 and at most 8. |
| Guide roundness | null or required type 1/2/3 (Excalidraw `ROUNDNESS`); optional finite value in [0, 2**24]; omitted retains native default |

Positions, waypoint coordinates and group offsets are finite scene units in
`[-B,B]`, where `B=2**24` (16,777,216). Guide radius values are in `[0,B]` and grid
gaps in `(0,B]`. Ordering values (`edge.order`, lane/order/rank hints) remain any
finite number; they do not allocate tracks. Dense grid row/column indexes are
integers in `0..4095`; a note's optional third cell entry is a span in `1..4096`
(omitted means one), fitting the available columns. Note rows use the same bound.
These engineering bounds are independent of source-only ±100000 coordinates,
0–63 cells and 24–240 gaps. Values64/65, gap241 and compact scenes translated to
±1000000 remain supported without moving them back to the origin.
Colors used directly as paint (`fill`, `stroke`, `ink`, `panel`)
remain strings. Only the relation `colour` palette token is a closed choice.
`presentation.accent` is a node identity, as consumed by the editorial card palette
and page legend; it must resolve to an existing node.
Whole optional page/presentation/guide records retain existing profile defaults;
a present presentation requires nodeSizes, relations and routing, and every
present relation choice requires display, line and colour. Existing layout
algorithms still own geometric conflicts and layout diagnostics.

Visual references are validated after record shape and before layout. Node and
relation identities are separate namespaces. Areas, page notes, declared legend
items, guide roles and guide relations each have their own identity namespace;
area-note identities are scoped to their containing area. IDs must be nonempty,
well-formed Unicode strings that can be encoded into native element IDs. Duplicate
IDs within a namespace are rejected at the later item's `/id`; the same ID across
namespaces is valid. Labels, notation vocabulary and paint strings are not IDs.

Node-keyed catalogs (`nodeHints`, `positions`, `grid.cells`, `nodeSizes`) and
relation-keyed catalogs (`routes`, presentation `relations`) accept only existing
subjects. Partial catalogs remain valid, except active grid mode requires a cell
for every node and the grid record itself. Hint members and node/below/rightOf
references must resolve to nodes; list members cannot repeat. Geometry engines
retain hint feasibility and typed conflict diagnostics, including conflicting
but structurally valid order constraints. Ordinary relation cycles are valid.

Area members refer to nodes; parents refer to areas and form an acyclic forest.
Each area has at least one node or child area so its bounds can be measured.
Repeated members within one area are rejected; shared membership across separate
areas is not forbidden by this identity check. Page-note below/area fields and
each declared legend sample resolve in their respective namespaces even when
another placement option would take precedence. A note cell requires active grid
mode; its starting column and span must fit the columns generated from node
cells. Note rows may extend the grid. These are structural references, not source
quotas, model semantic rules, or a second geometric feasibility solver.

Declared legend rows with different IDs must have distinct drawn samples.
`LEGEND_SAMPLE_COLLISION` emits one error per group of identical samples,
listing every row ID, label and sample owner in row order. Groups follow the
order of their first rows. Before creating diagnostics, Draw refuses with
`LAYOUT_RESOURCE_LIMIT` at `/page/legend/items` if the collision groups plus a
possible missing-style warning would exceed the operation limit of 100. Owner
indexing, lookups and grouping charge linear work to the build budget; direct
`legendStyleDiagnostics` calls own a fresh budget. To migrate duplicate rows,
merge them into one shared description or explicitly change one owner's visual
styling in the source; renaming a row or moving its owner does not distinguish
the sample. One shared row covers all
owners with the same visual treatment. Automatic legends deduplicate these
samples and retain distinct status dashes (`current`: solid, `proposed`: dashed,
`unknown`: dotted). A genuinely omitted treatment still produces the
`LEGEND_STYLE_MISSING` warning; `legend: false` disables the legend.

`buildScene` returns the pure skeleton, one computed layout, text slots,
diagnostics, and a neutral `PresentationGeometry`. Its `parts` map element IDs to
subjects, roles, template markers and protected anchors. Label anchors and
relative group boxes are separate maps. The public elements contain no Map
custom-data protocol. `convertScene` uses that catalog to normalize only this
fresh conversion. Never run it to repair an edited/saved scene.

`/source`, `/scene`, `/geometry` and `/graph-layout` imports do not load DOM,
filesystem, Graphviz or libavoid. Load `/graph-layout/engines` explicitly when
fresh placement needs it. Low-level `layoutGraph` retains its required caller
`fit` contract. The high-level builder owns one fixed profile Fit policy
(1898×909, zoom 0.1–30, padding 0.94, side-drop budget 0.2), including compact
retry selection. A consumer's final camera/readability viewport cannot change it.

## Operation resource contract

The limits in `src/limits.ts` bound the existing representation and actual JS
work. They are not a promise about absolute memory use inside external solvers.
Every published budget-bearing operation under `/graph-layout`, `/scene`'s
`presentation` namespace and `/geometry` owns a fresh execution-local budget;
callers cannot supply or reset resource authority. This includes direct grid/layout,
route/label/page helpers and the hint/interpolation controls. Internal layout retries, Fit references and
inner label comparisons charge that same budget. Hint and constraint compilation,
including page and metric callers, use it too. Alignment pair keys, Set references
and their copied text are reserved before either pair Set is materialized.
The forwarding capability is created and frozen by Draw; structural copies,
proxies and replaced methods are rejected by internal phase boundaries. No budget
factory or budget field is part of the supported public package surface. Budget state is neither global
nor serialized into the input, model, layout result, scene or saved document.

| Boundary | Limit and reason |
|---|---|
| Raw spatial values | B=2**24 above; conservative numeric precision for existing geometry epsilon |
| Derived geometry | Coordinates and box endpoints within ±2B; nonnegative sizes at most4B; finite local points, differences and accumulated route lengths |
| Dense grid | 4096 rows and4096 columns, including note rows; at most8192 tracks rather than allocation proportional to arbitrary safe integers |
| Input traversal | At most16384 entries in one build collection;1million visited values/references; bounded known-field traversal before measurement or engines |
| Text | Fresh builds:65536 UTF-16 units per field. Every operation:8million aggregate charged units; inspection does not impose the fresh-build per-field quota |
| Diagnostics / area depth | At most100 diagnostics;256 area levels before recursive geometry |
| Label sampling | 65536 candidates per path,131072 total charged candidate allocations; exact pre-count and integer-index loop before allocation; no increased step or thinning |
| JS comparisons | 8million charged comparisons, including actual nested candidate/card/label/segment checks and reserved known pair scans; retries share the remaining budget |
| Existing diagram label guard | The existing250000 outer estimate remains; exhausting actual work is a distinct resource refusal, not LABEL_NO_SLOT |
| Detour inspection | At most4096 Cartesian points and8million comparisons; incomplete measurement is explicit |
| PNG | At most8192 pixels per side and16,777,216 pixels in area after padding/scale; one RGBA buffer alone can occupy64MiB |

Raw values outside the numeric or track domain return `INVALID_DRAW_INPUT` at the
exact field path. A well-shaped input that exhausts traversal/work or produces
unrepresentable derived geometry returns `LAYOUT_RESOURCE_LIMIT`. The high-level
builder translates only `LayoutResourceError` into its `DrawSceneError`; solver,
runtime and callback errors retain their own classes and diagnostics. Direct
geometry helpers guard their own dangerous allocations as well. Pure imports
still load no browser, filesystem or layout engine.

### Relation wrapping and implicit grid gaps

`layout.grid.gap` is optional. Omission retains the profile default (C4 72/80,
editorial 48/64) and permits bounded growth for adjacent labels that cannot fit
in three whole-word lines. Explicit gaps, including gaps in older saved inputs,
remain authoritative. Growth stays at most 240 and within the grid envelope's
Fit allowance; it does not grant more solver work or guarantee a dense layout.

Grid layout exposes per-boundary `columnGaps[]` and `rowGaps[]` alongside the
base `gap` tuple. When `layout.areas` is present, only the specific row
boundaries entering a titled area or transitioning between different areas
reserve the area's wrapped header height and frame clearance, and only
column boundaries entering or exiting an area reserve horizontal frame
separation. Same-area sibling rows and columns keep the base `gap`, explicit
gaps that already exceed the required headroom stay unchanged, and cold
inspection continues to admit complete pre-widening saved pages.

Horizontal straight candidates try display wrapping before a detour. Authored
newlines remain exact, vertical labels retain their height, and source/model
wording stays unchanged. The scene stores the fitted copy in both `text` and
`originalText` so native restore can measure the same lines. Inspection accepts
only canonical words with at most three automatic lines and their rendered
metrics. A live card move preserves that admitted copy and its dimensions;
rebuild is the operation that chooses new line breaks.

Automatic placement first tries a compact 240-unit corridor for long diagram
labels, including its 32-unit margins. Once routes exist, their actual wrapping
and dimensions are measured before label slots are allocated. Vertical diagram
labels keep their authored height; native bound-arrow labels reserve their
route-dependent wrapped height, including extra lines within authored paragraphs.
The internal measurement callback also follows placement repairs and Fit trials;
the public graph-layout request and document schema are unchanged.

Undo/Redo may restore a bound arrow's route and label anchor. If the restored
pair clears cards, protected text and foreign labels/routes, repair keeps its
exact points, provenance and anchor. A normal drag still searches for shorter
automatic routes, and a conflicting restored pair still receives repair.

### Actionable diagnostics

Route refusals retain the compatible `{code, path, message}` shape. The
`DECLARED_ROUTE_OBSTRUCTED` message names the actual relation and starts with
the cases a shape change cannot repair: overlapping cards, or a relation that is
already orthogonal. It then supplies `.puml` and `.map.json` repairs
with global orthogonal routing first. A per-relation change or a larger gap is
conditional and does not promise a successful build. Each `.puml` repair says
whether it adds or replaces a statement, and the relation ID is quoted so that
the repair parses as printed, including for a `Rel` ID with a hyphen. The
per-relation `.map.json` repair is merged into the existing relation object,
which keeps its `from` and `to`.

`buildScene` adds guidance to `LAYOUT_RESOURCE_LIMIT` at
`/layout/labels/<escaped-id>` only when the work budget is exhausted, preserving
the budget and limit. The budget is shared, so the named relation is where the
search ran out and may not be the cause. Only this variant offers a label line
break, as a conditional repair next to the per-relation change. Other refusals
on that path, such as derived geometry or list length, and other resource paths
keep their original diagnostics. No routing, budgets or geometry are changed by
this text.

Repairs live in `message`, rather than an extra field, because document/browser
protocols retain only `code`, `path` and `message`. Standalone Draw forwards them
to JSON stderr on refusal; Map forwards them to stderr and failed `check.json`.
Draw writes `diagnostics.json` only on success, not a failed `check.json`.

`LayoutRuntimeError.message` includes its cause chain, error codes and aggregate
cleanup causes. Initialization also names the failing stage (peer import, WASM
preparation, `Graphviz.load()`, `AvoidLib.load(prepared.url)` or API validation).
The original `cause` is retained for programmatic callers. The standalone
browser boundary preserves the runtime code and cause-bearing message, without
an unconditional dependency-installation recommendation or automatic retry.

PNG is a separate operation. The pure `rasterDimensions` helper exported by
`/scene` is passed to the official `getDimensions` callback, before the SDK assigns
canvas dimensions. It returns exact rounded pixel dimensions and the explicit
scale; checks area by division; throws `RASTER_LIMIT` without allocating a canvas
buffer or silently reducing quality. Standalone export uses the scene bounds at
scale 1 with 24 units of padding. A consumer may request a different scale explicitly.
An export refusal does not
invalidate a saved document and produces no successful PNG result.

Cold inspection does not trigger a fresh layout or spend its candidate/grid
budget. Saved text is charged to the inspector's aggregate text/work budget,
without applying the fresh-build65536 limit to each annotation. The document
consumer retains its own codec limits. Inspector resource exhaustion remains `complete:false`/`limited:true`,
without positive certification, verified save geometry or repair patches. A
limited detour computation does not report Infinity as proof that no path exists.
Existing Map saved-coordinate safety and cold/open/save behavior remain separate.
The preliminary boolean `inspectRepairDirection` returns false on its known
`LayoutResourceError`: no direction is certified and no repair is attempted, but
the caller can still forward the incoming scene to its diagnostic/Save gate.
Unknown exceptions continue to propagate.

## Inspection and repair

```js
import { inspectPresentation, reconcilePresentation, measureRoute }
  from '@locus-forge/locus-draw/geometry';
const current = { elements: scene.elements, geometry: build.geometry };
const checked = inspectPresentation(input, current, { baseline, persistedGroups });
const repaired = reconcilePresentation(input, previous, current);
```

Snapshots contain neutral Excalidraw elements and the complete actual catalog.
Inspection checks canonical roles/groups, relative protected geometry, page and
area copy, and label anchoring. It does not authenticate a document or approve
its semantic claims. Successful inspection returns `verifiedGeometry` and
`saveGeometry`; failed inspection returns neither. `noteGroupOffsets[id]` is a
verified whole-group offset, `null` removes a previous offset, and a missing key
means no change. `protectedGroups` is computed from the verified scene.
Diagnostics with `severity: 'warning'`, including `ROUTE_COMPARISON_LIMIT`, may
accompany `valid: true` or a successful repair. Consumers must retain these
warnings without rejecting an otherwise admitted scene. A diagnostic without
that warning severity still blocks verified save geometry.

`ROUTE_COMPARISON_LIMIT` includes the public boolean `searchReduced`. `false`
means optional expansion reached only its normal per-relation ceiling. `true`
means search was reduced by a remaining-budget share, the invocation allowance,
reserved work, the 64-neighbor limit, truncation before the short set completed,
or a hard resource limit after a feasible pair was found. Consumers should show
this warning to authors only when `searchReduced === true`. Both outcomes retain
this diagnostic for inspection. Each call emits at most one such diagnostic;
a reduced outcome upgrades an earlier normal one, including its path, and cannot
be downgraded by a later normal outcome. These diagnostics do not alter routes
or search ceilings. Failure to find an unobstructed optional improvement keeps
the current safe route without a limit diagnostic.

Actual node/edge `element.groupIds` are checked independently of the catalog.
Ordinary card parts and diagram relation parts retain their sole canonical group;
legacy bound relations retain their ungrouped representation. Decision cards preserve
the historical allowance for a canonical node group plus an enclosing group. Foreign
parts cannot join a canonical graph group. Even an otherwise permitted regrouping is
refused by reconciliation when the previous/current memberships differ: regrouping is
not a geometry-only repair. These refusals return no patches or verified save geometry.

Repair returns `unchanged`, `repaired` or `refused`, geometry-only patches by ID
and the complete next catalog. Endpoints, bindings, labels/masks and notes are
processed in that order. Input snapshots are not mutated; refusals publish no
partial patches: `geometry` equals the input catalog when `status` is `refused`.
A blocked card move may return `retainedAutoRoutes`, an explicit partial catalog
of arrow IDs to automatic interior points relative to their incoming start.
Consumers may merge only these entries into their automatic-route metadata on
refusal, without applying spatial changes or any other catalog. This preserves
proven automatic provenance when native binding moved the start while leaving
interior world points fixed. Manual bends receive no entries. The field does not
admit the refused scene for saving. Metadata-only changes and reversed routes
are refused. The consumer must first admit identity, content and the requested editing gesture,
then merge changed geometry/metadata and perform its own final admission.
Draw accepts no updater callback and does not own version nonces or editor history.
`measureRoute` measures the actual W4 point path, not a shape inferred from its
bounding rectangle.

Map keeps its legacy label anchors unversioned (`at`, `side`, `gap`), and decodes
and writes its own version-1 group geometry and page catalog. Those wrappers never
enter Draw. Map re-admits enriched note placement before publishing its catalog.

The `presentation`, `pageGeometry` and `areaGeometry` namespaces expose the pure
primitives used by existing Map inspectors and export consumers during this
migration. They take visual records/neutral computational elements, never Map
custom data. Prefer the typed `buildScene`, `inspectPresentation` and
`reconcilePresentation` seams for new consumers.

### Tree ports (horizontal and vertical)

`/geometry` exports shared port geometry for Map's reading tree, `layout.mindMap`
and the HTML viewer. A box with visible children has one outgoing port at
`TREE_PORT_OFFSET` (18) scene units outside its outgoing edge:

- Horizontal (`LR`): `treePort(box)` sits 18 units beyond the right edge at
  mid-height. `treePortPath(parent, child, leadIn?)` returns the stem start,
  port, cubic control points with horizontal end tangents, and child's left
  middle. `treePortRoute` samples the path as polyline points
  (`TREE_PORT_CURVE_SAMPLES`, 16 by default).
- Vertical (`TB`): `verticalTreePort(box)` sits 18 units below the bottom edge
  at mid-width. `verticalTreePortPath(parent, child, leadIn?)` returns the
  vertical stem start, port, cubic control points with vertical end tangents,
  and child's top middle. `verticalTreePortRoute` samples the same path as
  polyline points.

An optional `leadIn` ends the curve early and adds a straight approach, for
example under an edge caption. `layoutCompactTree` returns horizontal port
routes. A leaf has no port. A viewer may draw a round fold button centered on
the port (`<`/`>` for right-side ports, `^`/`v` for bottom-side ports), but
scenes store no button.

## Standalone commands

Install a packed local archive as described in the README, plus the exact optional
layout peers for automatic/grid routing. No registry publication is implied.

```sh
locus-draw compile --source shop.puml --out source.map.json
locus-draw build --source shop.puml --out-dir out/shop-1 --chromium /path/to/chromium --mode legacy
```

`--mode legacy` selects this Draw-dialect route. Without it, `build` transfers
a `.puml` source from PlantUML's own SVG, as described in the
[package contract](package.md).

Both commands accept `.map.json` through the same source validator. `compile`
creates a new JSON file; `build` requires a new output directory and produces
`source.map.json`, `<id>.excalidraw`, `<id>.png` and `diagnostics.json`.
`--chromium` may be supplied through `CHROMIUM_PATH`; `--timeout` is a finite
millisecond budget for each build attempt (default 60000, maximum 300000), so a
default-routing fallback can take up to twice the value. The package supplies its own
prebuilt export page, local fonts and compatible WASM/license resources in
`dist/standalone-client/`, served on loopback without Vite. It closes
its browser/server and removes only its own temporary directory. There is no
PlantUML/Java execution or network layout service.

Diagnostics attest source/layout and official conversion/restore, not Map
semantic evidence, reader acceptance or final readability policy. Draw does not
write `.locus-map.json` or `check.json`; use Map's `build-map.mjs` for those.
Orthogonal and rounded point routing retain their current behavior. Straight,
curved and per-relation shapes remain outside this migration.

## Native curve readability on fresh builds

Fresh diagram builds admit `roundness.type = 2` curves against the same RoughJS
cubics used for obstacle measurement. `curveQuality` measures tangent variation
over a 30-unit arc window and detects returns to the curve after that window.
`curvePairQuality` measures parallel painted runs and the native terminal-head
direction (the final cubic's 0.7 sample). Editable control chords do not decide
these checks. Adaptive chords retain the existing 0.1-unit transverse accuracy.

The scene-unit policy is exported as `CURVE_QUALITY_LIMITS`: more than 120 degrees
of local tangent variation; a self-return within 0.2 units; more than 30 units
within a parallel 4-unit corridor (directions within 15 degrees), excluding a
shared 30-unit endpoint approach; or native heads within 4 units whose directions
differ by more than 10 degrees. Thirty units equal two full native arrowheads;
four units reuse the route clearance. These are automatic admission indicators,
not a replacement for official-image reader inspection.

The bounded selector tries sparse corner supports and distributed free ports,
rejects defective candidates before label search, and rechecks the completed
route set. A `CURVE_UNREADABLE` refusal names the relation, measured defect or
search obstruction, and source-format repairs. The same code refuses a fresh
curved relation whose label has no slot once routes settle. That message offers
a shorter label, then removing declared waypoints or moving the cards, because
orthogonal routing alone can keep the label blocked or move the conflict to
another label. Other shapes keep `LABEL_NO_SLOT` as a diagnostic on the built
scene. Authored points and ports stay authoritative; the builder never silently
substitutes another shape. Limits and orthogonal routes are unchanged.
Retained-scene repair and native history keep
their existing contract; this admission does not regenerate historical scenes.
