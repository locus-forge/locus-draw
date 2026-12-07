# Diagram source schema and presentation contract

This page covers the previous Draw dialect for Locus Map and existing sources
(`--mode legacy` for `.puml`). For ordinary PlantUML, use [transfer](transfer.md).

Locus Forge Locus Draw owns schema version 1. PlantUML authors normally use the
[language reference](plantuml.md); this page defines the admitted data, defaults,
limits and presentation choices behind that language. Read it when diagnosing a
schema error, maintaining a converter or preserving an existing JSON source.
It is not a second recommended authoring workflow.

The installed `@locus-forge/locus-draw/source` entry exports
`parseDiagramSourceText(text)` and `validateDiagramSource(value)`. They copy
input and freeze the returned root; nested collections remain mutable.
`printPlantumlSource(value)` validates before printing. Unknown fields and
invalid cross-references fail with `DrawSourceError`; diagnostics retain code,
JSON Pointer and message. Plain input data cannot invoke accessors.

JSON input is limited to 2,000,000 characters, 100,000 visited values and 32
nesting levels. Duplicate keys, cycles, non-JSON values and unsafe keys are
refused. The source API does not read cited files or verify factual claims.
Locus Map is a consumer: its canonical model, document, Inspector, save/open
admission, reader thresholds and `check.json` policy remain owned by Map.

## Source schema version 1

Unknown fields fail. IDs match `[A-Za-z0-9][A-Za-z0-9._:-]*`, contain 1–128
characters and cannot be `__proto__`, `prototype` or `constructor`. Nodes,
relations, areas and notes share one namespace; legend IDs are unique within
the legend. PlantUML node/area aliases have stricter rules in the language contract.
Ordinary plain-text fields reject markup (including HTML tags, headings, code
fences, links, and Markdown list prefixes `- `, `* `, `+ `, `1. `), controls,
bidi controls, U+2063 and invisible-only filler. For concise bulleted card
`body` lines, prefix each line with the Unicode bullet `• ` (`U+2022`). Details
have the format-specific policy below. Legacy line-ending normalization does not
authorize trimming CommonMark body text.

### Root

Required fields:

- `schemaVersion`: `1`.
- `id`, `title`: document identity and reader-facing title, 1–256 characters.
- `profile`: `c4-reference-v1`, `editorial-v1`, `editorial-v2`, `editorial-v3`, `editorial-v4`, `editorial-v5`, `c4-modern-v1`, `c4-modern-v2` or `task-card-v1`.
- `nodes`: one to 500 node records.
- `layout`: placement and routing record.

Optional fields:

- `question`: optional reader question, 1–4,096 characters when present. It is
  not copied from `title`; explicit empty or invalid values fail.
- `language`: `en` by default or `ru`.
- `relations`: zero to 2,000 relation records.
- `accent`: optional in `editorial-v2` through `editorial-v5`, required in `editorial-v1`; it names one internal node. C4
  rejects it.
- `areas`: zero to 64 declared reading areas. Coverage may be partial.
- `page`: native on-canvas page copy, notes, footer, and legend. When omitted,
  the source route still compiles a default native page from root `title` and
  any present `question`; its legend uses the same automatic default as an explicit page.

### Nodes

Each node requires `id` and a 1–256-character `label`. Optional fields are:

- `kind`: `person`, `system`, `container`, `component` (default), `store`,
  `external`, `library`, or `artifact`.
  With either modern C4 profile or `editorial-v3` through `editorial-v5`, use `kind: "decision"` for an internal decision. Draw gives it a hexagonal body and compiles it without a C4 type.
- `tag`: 1–48 visible characters, or `null` to suppress the C4 default tag.
  An omitted C4 tag becomes the lowercase C4 type in `«…»` (localized to Russian
  in `c4-reference-v1` when `language` is `"ru"`); editorial tags must
  be authored in uppercase.
- `technology`: zero to 120 visible characters. An empty value creates no tier.
- `body`: zero to 240 visible plain-text characters for the card. An empty or omitted body
  creates no element or gap. For concise multi-line card bullets, separate items
  with `\n` and prefix each line with the canonical Unicode bullet `• ` (`U+2022`),
  for example `"• Parses blocks\n• Preserves anchors"`. Markdown list prefixes
  (`- `, `* `, `+ `, `1. `) are refused with `INVALID_TEXT` (with a hint to use
  `• ` or move Markdown lists to `details`). Multi-line bullet lists read best on
  left-aligned cards (`editorial-v5`, `editorial-v4`, `task-card-v1`, `editorial-v2`,
  `editorial-v3`, `c4-modern-v1`, or rectangular/document `c4-modern-v2` cards);
  `c4-reference-v1` centers all card text, title-first profiles (`editorial-v4`,
  `editorial-v5`, `c4-modern-v2`) center text inside hexagons and cylinders, and
  fixed-height profiles enforce their line and height budgets.
- `outcome`: 1–240 plain-text characters, available only with `task-card-v1`; a separate expected-result row.
- `details`: 1–4,000 characters in the same details grammar as relations
  (paragraphs, `## ` headings, `- ` lists, closed `text` or `sh` fences). It
  compiles to the semantic node body; without it, the card body remains the
  element-details fallback. Repeating the canvas does not reject JSON input; PUML import reports the
  `DETAILS_REPEATS_CANVAS` warning.
- `detailsFormat`: optional `commonmark-v1`, only with `details`. With it, details
  allow up to 16,384 literal characters under the CommonMark text policy; without
  it, the 4,000-character legacy grammar above applies.
- `sources`: 1–16 portable relative citations in `path`, `path:line`, or
  `path:start-end` form. These are citations, not verified claims.
- `external`: boolean. `kind: "external"` implies true and refuses explicit false. An external data store
  is supported; store styling wins over external fill in the C4 profile.
- `tone`: optional `negative`, `caution` or `positive` in `editorial-v2` through `editorial-v5` and `task-card-v1`. Any number of cards may use the same tone. Omit it to retain the profile palette. A toned card cannot also be the accent. Give its result in words.
- `size`: `normal` by default, `wide`, or `extra-wide` in `editorial-v2` through `editorial-v5` (`editorial-v5` uses `320`, `420`, and `520` units), or `compact` (`420` units), `normal` (`800` units), and `wide` (`800` units) in `task-card-v1`.
- `width`: optional finite card width override from `240` to `640` scene units on title-first profiles (`c4-modern-v2`, `editorial-v4`, `editorial-v5`) and `task-card-v1`, projected to `layout.presentation.nodeWidths`. JSON-only: `printPlantumlSource` refuses it with `TEXT_NOT_REPRESENTABLE` (`printPlantumlPreview` omits it).
- `status`: `current` by default, `proposed`, or `unknown`.

Use [per-node appearance](node-appearance.md) for optional `iconId`, `shape`, and `badge` fields on the modern C4 profiles and editorial-v2 through editorial-v5.

### Relations

In either modern C4 profile, use `colour: "accent"` with `line: "solid"` for a 3.6-unit teal triangle,
or `colour: "muted"` with `line: "dashed"` for a 1.7-unit slate open arrow.
Set each relation independently, including parallel relations. Give a gate a short
visible relation label and record its full condition in the details.


Each relation requires `id`, `from`, and `to`. Optional fields are:

- `kind`: `flow` (default), `data`, `call`, or `dependency`.
- `label`: zero to 256 characters.
- `technology`: zero to 120 characters. C4 renders it on a bracketed second
  line; editorial renders it unbracketed.
- `details`: 1–4,000 characters in the relationship-body grammar: paragraphs,
  `## ` headings, `- ` lists, and closed `text` or `sh` fenced blocks. It is
  Element-details-only. PUML warns on repetition of the visible label; JSON
  does not add a warning layer.
- `detailsFormat`: the same optional `commonmark-v1` marker and 16,384-character
  policy as nodes; a marker without details or an unknown marker is invalid.
- `sources`: the same cited-source format as nodes.
- `condition`: 1–2,048 characters of guard text in element details. It is never appended to the visible
  canvas label.
- `status`: `current`, `proposed`, or `unknown`.
- `displayLabel`: defaults to true when label or technology is nonempty. False
  keeps the semantic text in element details but creates no label element. True
  without label or technology fails.
- `shape`: `orthogonal`, `rounded`, `straight`, or `curved`; overrides `layout.routing`.
- `line`: `solid` (default), `dashed`, or `dotted`.
- `colour`: `default`, `api`, `accent`, or `muted`.
- `labelPosition`: `auto`, or `{ "at": 0.1..0.9, "side":
  "above|below|left|right", "gap": 8..24 }`. Gap defaults to 8. The renderer may
  retry nearby route fractions to avoid a card, label, or foreign relation.
- `ports`: optional `from` and `to` records with `side` and optional `at`
  fraction from 0.1 to 0.9; `at` defaults to 0.5.
- `route`: `{ "waypoints": [{"x":…, "y":…}] }`, one to 16 points. It
  requires both port sides. Orthogonal authored waypoints cannot form a
  diagonal segment.

### Layout

All modes default to `curved` when `routing` is absent, with a conditional soft `rounded` retry and `DEFAULT_ROUTING_FALLBACK` warning in Draw CLI source builds. Explicit shapes never change during retry. Saved documents retain their stored geometry on open and save. All modes accept optional `routing`: `curved` (primary default), `rounded` (soft bends for dense grids), `straight`, or `orthogonal` (explicit opt-in for sharp 90° corners). A relation's optional `shape` overrides the global setting, including an explicit value equal to that setting.

`straight` is exactly one segment between the endpoint card boundaries or the
exact declared ports. Combining it with `route.waypoints` is refused with
`SHAPE_ROUTE_CONFLICT`, even for collinear points. Ports need an outward approach,
not a perpendicular segment. Obstacles never cause a silent shape change.
`curved` uses native editable arrow points with `roundness: {type: 2}` and
`roughness: 0`; waypoints are ordered points on the curve. Labels, distances,
collisions and bounds use the painted cubic, not its control polyline.
Legacy orthogonal/rounded scenes and legend samples retain their old admission.
Only the semantic family with `c4-reference-v1`, `editorial-v1`, `editorial-v2`, `editorial-v3`, `editorial-v4`, `editorial-v5`, `c4-modern-v1`, `c4-modern-v2` or `task-card-v1` supports the new shapes.

All placement modes on title-first profiles (`c4-modern-v2`, `editorial-v4`, `editorial-v5`) and `task-card-v1` also accept optional `layout.cardWidthPolicy` (JSON-only; refused by `printPlantumlSource` with `TEXT_NOT_REPRESENTABLE`):
- `{"mode":"tier"}`: use the profile's `node.size` tier (`normal`, `wide`, `extra-wide`, or `compact` for `task-card-v1`). No width caps are allowed in `tier` mode.
- `{"mode":"fit-title","maxWidth"?:320..640,"hexagonMaxWidth"?:320..640}`: measure each single-line title (accounting for icons, shape cuts, and explicit newlines without stretching for single-line badges) and quantize upward through `[320, 420, 480, 512, 560]` up to `maxWidth` (`560` by default; `512` by default for decision hexagons via `hexagonMaxWidth`). Explicit `node.width` takes precedence over `cardWidthPolicy`. At most one aggregated `CARD_TITLE_WRAP` warning reports titles that still wrap onto more lines than authored.

Placement modes are:

- `{"mode":"explicit","positions":{...}}`: every node has a finite top-left
  `{x,y}` position between -100000 and 100000. Profile-owned card dimensions do
  not change these authored positions.
- `{"mode":"grid","cells":{...},"gap":[x,y]}`: every node has one
  `[row,column]` cell with indices 0–63. Cells are unique. Columns use their
  widest card, rows use their tallest content, cards are horizontally centred,
  and row tops align. Gaps are 24–240; defaults are `[72,80]` for C4 and
  `[48,64]` for editorial. Empty intervening rows or columns keep their gap.
  When `areas` are declared, grid layout reserves area header headroom and
  frame clearance selectively on per-boundary `rowGaps` and inter-area
  `columnGaps` without inflating sibling rows or columns inside the same area.
- `{"mode":"auto","direction":"TB|LR","hints":[...]}`: direction defaults
  to `TB`, or `LR` when root `mainPath` is declared. Existing `{node,place}`, `{node,below}`, and `{node,rightOf}` hints
  remain available. `{row:[ids]}` fixes left-to-right order on one screen row;
  `{column:[ids]}` fixes top-to-bottom order on one screen column. A
  `{lane:[ids]}` is a column for `TB` and a row for `LR`. A `{mainPath:[ids]}`
  hint, emitted only from root `mainPath`, aligns like a lane and also places
  the other cards around it (see [Declared main reading path](#declared-main-reading-path)).
  Conflicts, repeated
  members, unknown IDs, and ordering cycles fail instead of being ignored.
  Overlapping hard alignments are merged as connected constraints and checked
  against final geometry; an unmet row or column fails with
  `HARD_ALIGNMENT_UNMET`. Automatic `TB` and `LR` placement both support
  reading areas. Automatic native-page width and area dimensions are derived
  from profile card sizes plus the declared row/column/rank structure; saved
  scene metadata and the internal geometry cache cannot redefine them.

### Areas

Each area requires `id`, a 1–256-character `title`, and `nodes` with at most
500 distinct node IDs. It must contain a direct node or a child area. Optional fields are:

- `subtitle`: up to 120 visible characters.
- `notes`: up to eight `{id,text}` records, each up to 240 characters.
- `parent`: another area ID. Parent relationships must be acyclic.
- `style`: C4 accepts `dashed`; editorial accepts `tinted` or `outline` and
  defaults to `tinted`.

A node has at most one direct area. An area may contain direct nodes, child
areas, or both; nodes outside every area are valid. Boundaries enclose declared
members, child areas, and attached notes with protected header clearance.
Membership is never inferred from visual enclosure. Document consumers own
edit admission, save/open behavior and evidence reconciliation.

### Page

`page` makes the root `title` and any present `question` native protected canvas text.
An omitted question creates no empty heading or placeholder. It
may contain:

- `eyebrow`: up to 120 characters.
- `footer`: up to 1,024 characters.
- `notes`: up to 16 `{id,text}` records; text is 1–1,024 characters. A note may use exactly one placement:
  `cell:[row,column,columnSpan]` in grid mode, `below:nodeId`, or the default
  bottom slot. `columnSpan` defaults to 1, ranges from 1 to 64 and may cover only
  occupied columns within indices 0–63. A note cannot overlap a node cell or another note.
  `area` attaches the note to that area; when combined with `below`, the node
  must be a direct member. `tone` is `normal` or `aside`.
  Unattached notes and area-only notes use page/area slots; the document
  consumer owns movement and persistence of the rendered groups.
- `legend`: `false`, or `{mode:"auto|declared",title?,position?,items?,cardAnatomy?}`.
  Position is `bottom` or `bottom-right`. Declared items require `id`, `label`,
  and a `sample` object containing exactly one of `node`, `relation`, or `area`,
  for example `{"id":"request","label":"Request","sample":{"relation":"a-b"}}`.
  Title is 1–120 characters; up to 128 items have 1–256-character labels.
  Declared mode requires an items array (which may be empty); auto mode refuses it.
  Auto mode derives one English service label per used visual treatment.
  Optional `cardAnatomy` (`boolean`, or `{title?, slots?, note?}` with 1–4 slots
  describing the card rows) adds a compact Card Anatomy key below the legend.

## Profiles

`c4-reference-v1` uses centered Helvetica card text, C4-type palettes, a C4
store cylinder, 264/320-unit cards, and a 31-unit native page title so the
tracked wide explicit layout retains the fixed 22 px rendered-title minimum.
`editorial-v1` uses a paper background,
left-aligned cards, outlined uppercase tags, Cascadia technology/relation text,
one accent node, muted external nodes, and a 232-unit readable card width.
Editorial person cards place their glyph beside the tag and start the name
below the glyph clearance.
The editorial width and 13/15/19 type scale preserve the accepted slice-(a)
rendered-text thresholds at the W2 transcription coordinates.

`editorial-v2` is a supported earlier profile; [card presentation](presentation-profiles.md)
owns current defaults. It keeps the paper
background, 320-unit default width and an optional accent node, with an unboxed muted 12-unit tag,
20-unit title, secondary 13-unit technical identifier and 14-unit body. A thin
subdued frame and small radius separate the card from the page. Card text and
13-unit relation captions use Helvetica; automatic inter-word wrapping preserves
the canonical label and explicit authored newlines. Person glyph clearance follows
the same measured tier policy. An `extra-wide` card is 420 units wide with a minimum
height of 96. The full title and body wrap at their usual font sizes. Height grows with
the copy up to 1,200 units, beyond which the build reports `CARD_TEXT_OVERFLOW`.
Earlier saved `editorial-v2` scenes can retain their 232-unit default cards.
Saved `editorial-v1` scenes retain their original presentation.

`editorial-v5` keeps the title-first structure and `editorial-v4` saved-scene compatibility while balancing typography (`20` title, `16` body with an `8`-unit separation gap, `14` metadata, `15` edge labels, `13` badges/tags), fixing `normal`/`wide`/`extra-wide` width tiers at `320`/`420`/`520` with `maxHeight: 1200`, applying accurate non-ASCII Helvetica typography advances (`₽`, `—`, `–`, `«`, `»`, `№`, `…`, `→`, `\u00A0`, `−`, `×`, `≠`, `•`), automatically balancing wrapped titles without explicit newlines, and emitting a single aggregated `CARD_TITLE_WRAP` warning instead of silent wraps.

`task-card-v1` is an opt-in work-item card: a left identifier (`tag`) and right
source-status text (`technology`) share the header (`50%/50%` on `800`-unit
cards; fitted to the identifier on narrower `compact` / custom-width cards), followed by the full canonical
`label`, concise `body`, and optional `outcome` separated by a rule. `normal` and
`wide` use an 800-unit rectangle, `compact` uses a 420-unit column width, and
`node.width` / `layout.cardWidthPolicy` support custom column widths (`240..640`).
Task cards also accept semantic `tone` accents (`negative`, `caution`, `positive`).
Text wraps without a two-line title cap; the card
grows up to its bounded 1,200-unit height. It uses 20-unit titles, 14-unit
body/outcome, 13-unit identifiers and 14-unit source-status text. The `language` field selects the English or Russian prefix for the expected result. Existing profiles keep their measurements.

All four profiles use roughness 0, solid fills, and official Excalidraw elements.
There is no SVG/HTML card renderer and no post-build style patch. Rounded route
points, port fractions, label masks, and label anchors belong to presentation.
The source entry only admits data; rendering and document admission are separate boundaries.

## Citations and relationship text

Citations are 1–1,024 visible characters. The path part is at most 512 characters,
relative and slash-separated: no empty, `.` or `..` segments, backslashes, drive/URL
syntax, percent escapes, query/fragment markers, wildcard/markup characters,
trailing dots, whitespace-padded segments or reserved device names. Optional
line numbers are safe integers from 1 to 10,000,000; the end cannot precede the start.
Citations preserve order and do not establish that a file exists or a claim is true.

Unmarked legacy node and relationship details admit paragraphs, `## ` headings, `- ` lists and
closed fences labelled `text` or `sh`. Fenced text is never executed. Malformed
blocks, other fence labels, HTML and control characters fail. Other Markdown,
such as `inline code`, stays literal text in the source; a consumer may render
inline code spans.

Marked `commonmark-v1` details preserve meaningful spaces, tabs and line breaks.
They require non-whitespace text, reject forbidden controls and invisible
separators, and admit CommonMark syntax, including nested lists, emphasis, links
and arbitrary fenced code languages; this is not a promise of GFM tables or task lists. The
`/source` entry checks admission and text hygiene without importing a Markdown
library or performing I/O. The separate `/markdown` entry owns CommonMark parsing
and visible-text extraction. Map owns safe rendering, HTTPS URL admission and model `bodyFormat`; code is
never executed and raw HTML is displayed as literal text. Marked Map node bodies
may be empty, unlike source details or edge bodies; their model limit is 16,384.
A Markdown image is not automatically a portable bundle asset.

The format marker and details are semantic source data. They survive canonical
printing and Map document conversion, and are excluded from the visual scene.
Unmarked saved bodies and research packets remain legacy.

## Source diagnostics

Errors carry a code, JSON Pointer and message. PlantUML import attaches the
originating source location. Schema validation retains at most 100 reported
issues and adds `DIAGNOSTICS_OMITTED` when more occur; the PlantUML wrapper
has its separate 100-entry cap described in the language contract.

| Code | Refusal |
| --- | --- |
| `INPUT_LIMIT` | Character, nesting or value limit exceeded |
| `INVALID_JSON`, `DUPLICATE_KEY` | Invalid JSON or duplicate object keys |
| `JSON_VALUE_REQUIRED` | Non-JSON object/value, unsafe property, accessor, cycle or sparse array |
| `INVALID_TYPE`, `REQUIRED_FIELD`, `UNKNOWN_FIELD` | Wrong type, missing required field (including details for detailsFormat), or unknown field |
| `SOURCE_VERSION` | Source schema version other than 1 |
| `INVALID_ID`, `DUPLICATE_ID` | Invalid or repeated identity |
| `OUT_OF_RANGE`, `INVALID_VALUE` | Value outside its number/text/list limit or allowed set, including an empty/overlong details value or unknown detailsFormat |
| `INVALID_TEXT`, `INVISIBLE_TEXT` | Markup, control or invisible text |
| `PROFILE_KIND` | Unsupported profile/kind, incompatible accent/tag or contradictory external flag |
| `INVALID_RELATION_BODY` | Legacy details violate the relationship grammar |
| `INVALID_SOURCE_CITATION`, `UNSAFE_PATH`, `INVALID_RANGE` | Invalid citation, path or line interval |
| `LABEL_EMPTY` | A visible relation label has neither label nor technology text |
| `PORT_CONFLICT` | Authored waypoints lack both endpoint ports |
| `BROKEN_REFERENCE` | Unknown node, relation, area, accent or sample target |
| `LAYOUT_COVERAGE` | Missing placement, duplicate direct membership, empty area or uncovered note span |
| `AREA_CYCLE` | Cyclic area parentage |
| `GRID_CELL_CONFLICT` | Duplicate/overlapping cells, incompatible note placement or note cells outside grid mode |
| `LAYOUT_MODE_CONFLICT` | Fields or hints conflict with the layout/legend mode, alignment or ordering |
| `UNSUPPORTED_ROUTE_STYLE` | Curved routing or diagonal authored orthogonal route segments |
| `ACCENT_REQUIRED`, `ACCENT_EXTERNAL` | Missing editorial accent or accent on an outside node |
| `DIAGNOSTICS_OMITTED` | Further source diagnostics omitted |

Hints admit at most 500 records. Each row/column/lane lists at most 500 distinct
nodes; a node hint selects exactly one of `place`, `below` or `rightOf`.
Coordinates and waypoints are finite and bounded by −100000..100000. These source
checks do not replace rendering, readability, persistence or factual review.

## Declared main reading path

`LM_MainPath("entry process result")` declares the ordered main path; JSON uses
optional root `mainPath: ["entry", "process", "result"]`. It must contain at least
two distinct known node IDs. It may precede node declarations. The canonical
printer preserves it as the one `LM_MainPath` line; the native PlantUML stub draws
nothing for this procedure.

In automatic mode the path also places the graph. `toDrawing` lowers it to one
`{mainPath:[ids]}` layout hint, first in `layout.hints`, and the default direction
becomes `LR` (an explicit `LAYOUT_TOP_DOWN()` keeps `TB`). The engine puts the path
on one row for `LR` or one column for `TB`, entry first and result last, and spaces
it by card width plus each joining label's compact corridor (at most three lines).
Every other card stays whole between the path ends: a card joined to path cards
takes the nearest free slot at their column in the band just above or below the row
(left or right of the column for `TB`), a card joined to none keeps its Graphviz
position. A card that shares a reading area with path cards stays within their span.
A reading area without path cards keeps its cards together on one side of the line;
if the author fixes one of them along the reading axis, the whole area keeps the
ordinary automatic placement.
Where cards compete for one column, the narrowest joining label takes it. An author
hint across the reading axis (`LM_Place` top/bottom in LR or left/right in TB, `below`
in LR, `rightOf` in TB) only chooses the card's side; the card still stays in a band
between the path ends. Two branches ordered across the axis both stay off the line,
on sides that keep their order. A hint that fixes its reading-axis position (`LM_Place` left/right in
LR or top/bottom in TB, `rightOf` in LR, `below` in TB, or a `row`, `column` or
`lane` with other cards) keeps the ordinary automatic placement, so
`LM_Place(node, right)` in LR may stand past the result on purpose.
The automatic page width follows the path extent. In grid and explicit modes the
path places nothing and no hint is emitted. The hint is part of the view's layout:
documents carry it and reopen with it; nodes, relations and claims do not change.
A second `{mainPath}`, fewer than two IDs, an unknown or repeated ID, or a crossing
`row`/`column` is refused. Map also checks the final card geometry and warns about
turns, entry/result order and missing links.
