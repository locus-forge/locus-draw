# PlantUML source contract

This page covers the previous Draw dialect for Locus Map and existing sources
(`--mode legacy` for `.puml`). For ordinary PlantUML, use [transfer](transfer.md).

Put the [source record](explanations.md#source-record) on plain single-quote
lines immediately after `@startuml`, outside macros and details. Check it
after printing because ordinary comments can disappear. Keep JSON strict.

Locus Forge Locus Draw (`@locus-forge/locus-draw`) owns this strict subset of
C4-PlantUML, its `LM_*` extension, the [source schema](source-schema.md), import
and canonical printing. This is the normative language reference; the skill
teaches the authoring method. Map consumes it and owns its own document and viewer.

The installed `@locus-forge/locus-draw/source` entry exports
`parsePlantumlSource(text, { sourcePath })`, which returns
`{ source, diagnostics, locations }`, and `printPlantumlSource(source)`.
`locations` maps JSON Pointers to source positions, not diagram data.
Source errors are `DrawSourceError` with `code: "DRAW_SOURCE_FAILED"` and
`diagnostics`. The importer does not execute PlantUML, Java, the preprocessor,
network requests or included files. The accepted data uses schema version 1.

## Scope and starting point

A source contains one named diagram, a C4 include, a title and at least one node.
The default presentation profile is `c4-reference-v1`; the default language is
`en`. Question, details, sources and authored placement are optional. An omitted
question remains absent; it is never copied from the title. A present question
must be valid nonempty text. Bare C4 without `LM_*` calls or closed tags needs
no extension include.

```plantuml
@startuml shop-context
!include <C4/C4_Context>
title Shop context
Person(buyer, "Buyer", "Places an order")
System(shop, "Shop", "Accepts orders")
Rel(buyer, shop, "places an order")
@enduml
```

This invented example uses automatic placement. The importer never executes
PlantUML or reads includes. A raw CommonMark container extends the source language
beyond directly runnable PlantUML; export a compatible graph with
`printPlantumlPreview` or the `preview` command instead. It excludes details;
canonical source printing preserves them. PlantUML ignores most `LM_*` metadata
and cannot verify Draw layout, rendering or claims.

Runtime, installation, the preview stub and command outputs belong to
[runtime](runtime.md). See [descriptions](descriptions.md) for element text and citations.

## File shape

- The first statement is `@startuml <id>`. `<id>` is the document `id` and
  follows the schema ID rules. A bare `@startuml` fails with
  `DIAGRAM_ID_MISSING`. The last statement is `@enduml`. A second `@startuml`
  or any statement after `@enduml` fails with `MULTIPLE_DIAGRAMS`; a missing
  `@enduml` fails with `DIAGRAM_END_MISSING`.
- Outside raw details, comments are lines whose first non-blank character is `'`, and `/' … '/`
  blocks outside strings. `'` inside a string or inside statement text is text.
- One statement per line. Boundary blocks open with `{` on the boundary line and
  close with `}` on its own line. `note … end note`, `footer … end footer`, legacy details comments and raw
  details containers are the supported multi-line forms. An unclosed string, comment, block, or
  parenthesis fails with `SYNTAX_UNTERMINATED`; a `}` without an open block
  fails with `SYNTAX_UNBALANCED`.
- An unquoted argument is a bare word: an alias, a number, or a keyword such as
  `right`. Text with spaces or commas must be quoted.
- Named arguments use the macro's own names (`$tags="api"`, `$descr="…"`).
  Unknown names, and a parameter given both by position and by name, fail with
  `ARGUMENT_INVALID`.

### Compact grammar

The forms below summarize file structure; the inventories later in this page
specify the accepted statements and argument sets. `ID` is a schema identity,
`ALIAS` a node/area alias, and `IDENTIFIER` a raw-container delimiter.

```text
file          = "@startuml " ID EOL statements "@enduml"
statement     = include | text | call | boundary | note | footer | details
call          = NAME "(" arguments ")"
boundary      = boundary-call " {" EOL statements "}"
legacy-detail = "LM_Details(" ID ", " quoted-text ")"
              | "/' LM_Details(" ID ")" EOL legacy-text EOL "'/"
raw-detail    = "LM_Details(" ID ") <<" IDENTIFIER EOL raw-text EOL IDENTIFIER
```

Statements occupy their own lines; arguments may be positional or named.
The exact closing delimiter line belongs to the raw container, rather than
ordinary statement/comment parsing. This summary is not a full PlantUML grammar.

### Text encoding

The same rules apply to quoted strings and to statement text (`title`,
`header`, `footer`, and note text). The encoding is Locus Draw's own and is
lossless; the forms below are also the ones PlantUML 1.2026 understands.

| Write | Text |
| --- | --- |
| `\n` | line break |
| `\\` | one backslash |
| `%chr(34)` | `"` |
| `%chr(39)` | `'` |
| `%chr(37)` | `%` |

- Strings use `"…"` or `'…'`. A double-quoted string may contain `'`, a
  single-quoted string may contain `"`; the delimiter itself is written with
  `%chr`. There is no backslash escape for quotes: PlantUML rejects `\"`.
- A backslash followed by anything other than `n` or `\` fails with
  `TEXT_ESCAPE_UNSUPPORTED` (PlantUML would turn `\t` into a tab).
- `%name(` is a PlantUML built-in call that PlantUML expands, for example
  `%date()`. Any such call other than the three `%chr` forms above fails with
  `TEXT_FUNCTION_UNSUPPORTED`. A `%` not followed by a name and `(` is literal
  (`50%`).
- Statement text runs to the end of the line; leading and trailing spaces are
  removed.
- Schema version 1 text checks run after decoding. These escape rules do not
  apply inside raw details. Legacy details keep their existing restricted grammar;
  CommonMark-marked details use the separate format policy below.

### Preview differences

Locus Draw always uses the decoded text literally. PlantUML expands some text
again before drawing it, so its preview can differ in the text it draws: element,
boundary, and relation arguments (including the `label` and `techn` arguments
of `LM_Rel`), `title`, `header`, `footer`, and native notes.

| Decoded text contains | PlantUML preview |
| --- | --- |
| a backslash | C4 macros turn a literal `\n` into a line break and can split text at a backslash (`"A\\nB"` draws `A\` and `B`) |
| `$` followed by a letter or `_` | substitutes a defined variable (`"$SYSTEM_BG_COLOR"` draws `#1168BD`) |
| a name followed by `(` | calls a defined function (`"DashedLine()"` draws `dashed`) |
| creole markup such as `**bold**` | renders the markup |

For the first three cases in drawn text the importer adds the warning
`TEXT_PREVIEW_DIFFERS`; the imported text does not change. The other `LM_*`
arguments, and the `id` and `tags` of `LM_Rel`, are never drawn as text, so they
get no warning. Rarely, such text can also make PlantUML
itself fail; Locus Draw accepts the source regardless.

### Includes

Includes are recognized by name and never read.

| Include | Defines |
| --- | --- |
| `<C4/C4>` | `Boundary`, relations, `Lay_*`, layout and legend macros except `LAYOUT_WITH_LEGEND()`, tags |
| `<C4/C4_Context>` | the above plus `Person`, `System`, `System_Boundary`, `Enterprise_Boundary` families, `SHOW_PERSON_*`, and `LAYOUT_WITH_LEGEND()` |
| `<C4/C4_Container>` | the above plus `Container` families and `Container_Boundary` |
| `<C4/C4_Component>` | the above plus `Component` families |

- At least one C4 include is required (`C4_INCLUDE_MISSING`). A macro that the
  highest level included before that call does not define fails with
  `C4_INCLUDE_INSUFFICIENT`. C4 macros before any C4 include fail with
  `C4_INCLUDE_MISSING`; later includes do not define earlier calls.
- An `https://` include (or `!includeurl`) whose path ends with `C4.puml`,
  `C4_Context.puml`, `C4_Container.puml`, or `C4_Component.puml` counts as that
  level. Locus Draw does not fetch it; the PlantUML preview guarantee covers only
  `<C4/…>` includes.
- The extension is any path whose last segment is `locus-map.puml`. It is
  required as soon as any `LM_*` call or closed tag is used
  (`LM_INCLUDE_MISSING`). It must precede those calls and tags and come after the C4 include
  (`LM_INCLUDE_ORDER`).
- Every other include and every other preprocessor directive (`!define`,
  `!procedure`, `!function`, `!if`, `!$variable`, `!theme`, `!pragma`) fails with
  `PREPROCESSOR_UNSUPPORTED`.

### Input limits

Limits are checked before anything is parsed or dropped:

- at most 2,000,000 characters, comments included (the same limit as the JSON
  source);
- boundary blocks nested at most 64 deep.

A larger input fails with `INPUT_LIMIT` and no output. There is no separate line
limit: one statement may be as long as the whole input. At most 100 diagnostics
are reported; the last one is then `DIAGNOSTICS_TRUNCATED`.

## Identity

- Node and area aliases match `[A-Za-z][A-Za-z0-9_]*`, are 1–128 characters,
  and are not `prototype` or `constructor`. This is the intersection of
  PlantUML aliases and schema version 1 IDs (`ALIAS_INVALID`). The alias is the
  ID.
- A relation declared with `Rel` gets the ID `<from>-<to>`. Aliases contain no
  `-`, so the ID names exactly one ordered pair. For each ordered pair, at most
  one relation may be declared with `Rel`; every other relation between the
  same pair uses `LM_Rel` with an explicit ID (`RELATION_ID_REQUIRED`). The rule
  holds whatever the line order.
- A derived ID that equals another ID fails with `RELATION_ID_COLLISION`; a
  derived ID longer than 128 characters fails with `RELATION_ID_TOO_LONG`. Use
  `LM_Rel` with a shorter ID in both cases.
- Nodes, relations, areas, area notes, and page notes share one ID namespace, as
  in schema version 1. A native note on node `x` gets the ID `x-note`; a second
  native note on the same node needs `LM_Note` (`NOTE_ID_REQUIRED`).
- Legend item IDs are unique within the legend only; a legend item may reuse a
  node ID.
- Reordering lines never changes an ID. Drawn relations (`Rel`, `LM_Rel`),
  `Lay_*`, and native notes must follow their node declarations; a forward
  reference fails with `ALIAS_UNKNOWN`. Non-drawing `LM_*` metadata may refer
  forward, provided the target exists in the completed document.

## Order

Every ordered collection of schema version 1 is preserved:

| Collection | Order on import |
| --- | --- |
| `nodes` | `LM_NodeOrder("ids")` when present (every node exactly once); otherwise declaration order |
| `areas` | `LM_AreaOrder("ids")` when present (every area exactly once); otherwise the order in which boundary blocks open |
| area `nodes` | declaration order inside the block |
| `relations`, page notes, area notes, legend items, `sources`, hints | statement order |

Authors rarely need `LM_NodeOrder` or `LM_AreaOrder`; the printer writes them
when an area's members are not contiguous in the node list or the area list is
not in block order.

## Elements become nodes

| Macro | `kind` | `external` |
| --- | --- | --- |
| `Person` / `Person_Ext` | `person` | – / `true` |
| `System` | `system` | – |
| `System_Ext` | `external` | `true` |
| `SystemDb` / `SystemDb_Ext` | `store` | – / `true` |
| `Container`, `Component` | `container`, `component` | – |
| `Container_Ext`, `Component_Ext` | `container`, `component` | `true` |
| `ContainerDb`, `ComponentDb` and their `_Ext` forms | `store` | – / `true` |

`kind: "system"` with `external: true` is written `System(…, $tags="external")`.
Queue macros (`SystemQueue`, `ContainerQueue`, `ComponentQueue` and their `_Ext`
forms) fail with `ELEMENT_UNSUPPORTED`: Locus Draw has no queue shape.

Arguments:

- `$alias` → `id`; `$label` → `label`; `$descr` → `body` (plain text; use `\n` and `• ` (`U+2022`) for concise multi-line card bullets instead of Markdown `- ` / `* ` / `+ ` / `1. ` list prefixes).
- `$techn` (container and component families) → `technology`.
- `$type` (person and system families) → `tag`, the visible type text.
- `$tags` → [closed tags](#closed-tags).
- `$link` → one entry of `sources` when it has the portable `path`,
  `path:line`, or `path:start-end` form; any other link is dropped with the
  warning `LINK_IGNORED`.
- `$sprite` and `$baseShape` are dropped with `PLANTUML_STYLE_IGNORED`.

Node fields without a C4 argument come from `LM_Tag`, `LM_Technology`, `LM_Tone`,
`LM_Outcome`, `LM_Icon`, `LM_NodeShape`, `LM_Badge`, `LM_Decision`, `LM_Details`,
`LM_Sources`, and the tags `external`, `library`, `artifact`, `compact`, `wide`,
`extra-wide`, `accent`, `proposed`, and `unknown`.

## Boundaries become areas

`Boundary`, `System_Boundary`, `Container_Boundary`, and `Enterprise_Boundary`
each become one area:

- `$alias` → `id`; `$label` → `title`; `$descr` → `subtitle`.
- `$tags` → `style`: `dashed` (C4), `tinted` or `outline` (editorial).
- Elements declared directly inside the block → `nodes`; an enclosing boundary
  → `parent`.
- `$type` and `$link` are dropped with `PLANTUML_STYLE_IGNORED`.

Relations, notes, and `LM_*` calls inside a block are allowed and do not make
anything a member. `LM_AreaNote` adds area notes.

## Relations

| Statement | Meaning |
| --- | --- |
| `Rel(from, to, label, techn)` | Relation `from-to`. |
| `Rel_D`, `Rel_U`, `Rel_L`, `Rel_R` and `Rel_Down`, `Rel_Up`, `Rel_Left`, `Rel_Right` | The same relation plus a direction hint ([Layout](#layout)). |
| `Rel_Neighbor` | Same as `Rel_R`. |
| `LM_Rel(id, from, to, label, techn, tags, dir)` | Relation with an explicit ID; `dir` is `D`, `U`, `L`, `R`, or empty. |

- `from` and `to` must be node aliases; an area alias fails with
  `RELATION_ENDPOINT_NOT_NODE`.
- `label` → `label`; an empty string means no label. `techn` → `technology`.
- `$tags` → [closed tags](#closed-tags); `$link` → one source, as for nodes.
- `$descr` fails with `RELATION_DESCR_UNSUPPORTED`: use `LM_Details` for
  element details or the label for canvas text. `$sprite` is dropped with
  `PLANTUML_STYLE_IGNORED`.
- `BiRel`, `Rel_Back`, and their direction forms fail with
  `RELATION_FORM_UNSUPPORTED`: write the direction explicitly with one or two
  `Rel` statements.

Relation fields without a C4 argument come from `LM_Details`, `LM_Sources`,
`LM_Condition`, `LM_Ports`, `LM_LabelAt`, `LM_Route`, `LM_Shape`, and tags.

## Closed tags

Semantic tags set identity-independent meaning such as relation kind, external
ownership or status. Presentation tags set colour, line pattern, width or label
visibility. `async` is only an alias for a dashed line: it establishes no runtime
asynchrony, ordering, acknowledgement or delivery guarantee. Explain those claims
in text and support them with sources when needed.


Tags combine with `+`, as in C4-PlantUML: `$tags="api+async"`. Only these tags
carry meaning; `locus-map.puml` declares them so PlantUML draws them too.

| Tag | On | Field |
| --- | --- | --- |
| `accent` | node | `accent` (exactly one node, editorial only) |
| `accent`, `api`, `muted` | relation | `colour` |
| `async`, `dashed` | relation | `line: "dashed"` |
| `dotted` | relation | `line: "dotted"` |
| `data`, `call`, `dependency` | relation | `kind` |
| `nolabel` | relation | `displayLabel: false` |
| `external` | node | `external: true` |
| `library`, `artifact` | container or component node | `kind` |
| `compact` | node in `task-card-v1` | `size: "compact"` (420 units) |
| `wide` | node | `size: "wide"` |
| `extra-wide` | node in `editorial-v2` through `editorial-v5` | `size: "extra-wide"` (420 units in v2–v4; 520 in v5) |
| `proposed`, `unknown` | node, relation | `status` |
| `dashed` | area | `style` (C4) |
| `tinted`, `outline` | area | `style` (editorial) |

Two tags for the same field fail with `TAG_CONFLICT`; `library` or `artifact` on
another macro fails with `TAG_NOT_ALLOWED`. Any other tag is dropped with the
warning `TAG_IGNORED`. `AddElementTag`, `AddRelTag`, `AddBoundaryTag`,
`UpdateElementStyle`, `UpdateRelStyle`, and `UpdateBoundaryStyle` never define
meaning: they are dropped with `PLANTUML_STYLE_IGNORED`. Required first arguments and valid call syntax remain mandatory
(`ARGUMENT_INVALID` for missing required arguments or invalid binding). Additional
style arguments are accepted and ignored with a warning; they never extend the
semantic vocabulary. Nested style values such as
`DashedLine()` are kept opaque and never evaluated. Colours, fonts, and
sizes belong to the profile.

## Diagram statements

| Statement | Field |
| --- | --- |
| `title <text>` | `title` (required, `TITLE_MISSING`) |
| `header <text>` | `page.eyebrow` |
| `footer <text>` or a `footer … end footer` block | `page.footer` |
| `LM_Question(text)` | optional `question`; omission stays absent, a present empty/invalid value fails validation |
| `LM_Language(code)` | `language`: `en` (default) or `ru` |
| `LM_Profile(id)` | `profile`: `c4-reference-v1` (default), `editorial-v1`, `editorial-v2`, `editorial-v3`, `editorial-v4`, `editorial-v5`, `c4-modern-v1`, `c4-modern-v2` or `task-card-v1`; exact IDs only |

`title`, `header`, `footer`, one layout direction (`LAYOUT_TOP_DOWN()`,
`LAYOUT_LEFT_RIGHT()`, `LAYOUT_LANDSCAPE()`), `skinparam linetype`, and one
legend directive (`SHOW_LEGEND()`, `SHOW_FLOATING_LEGEND()`,
`LAYOUT_WITH_LEGEND()`) may each appear once; a second one fails with
`STATEMENT_DUPLICATE`, even when it repeats the same value.

`caption`, `legend … endlegend`, `skinparam` other than `linetype`, `hide`,
`HIDE_STEREOTYPE()`, `SHOW_PERSON_PORTRAIT()`, `SHOW_PERSON_SPRITE()`,
`SHOW_PERSON_OUTLINE()`, `LAYOUT_AS_SKETCH()`, and
`Lay_Distance` are dropped with `PLANTUML_STYLE_IGNORED` (`legend` blocks with
`LEGEND_BLOCK_IGNORED`). Any other statement fails with
`STATEMENT_UNSUPPORTED`.

### Notes

A native `note left|right|top|bottom of <node> : text` (or its
`note … of <node>` / `end note` block) becomes a page note `{id: "<node>-note",
text, below: "<node>"}`. Locus Draw places page notes below their node; any side
other than `bottom` adds the warning `NOTE_PLACED_BELOW`. Floating notes
(`note "…" as N`) fail with `STATEMENT_UNSUPPORTED`; use `LM_Note`.

### Legend

| Source | `page.legend` |
| --- | --- |
| any `LM_LegendItem` | `mode: "declared"` with those items |
| `LM_Legend(…, $mode="declared")` without items | `mode: "declared"`, `items: []` |
| a legend directive or `LM_Legend(…)` | `mode: "auto"` |
| none of these | `false` |

`LM_Legend(title, position, $mode, $cardAnatomy)` sets `title`, `position` (`bottom` or
`bottom-right`), `mode` (`auto` or `declared`), and optional `$cardAnatomy` (`"true"` or `"false"`). `$mode="auto"` with legend
items fails with `LEGEND_MODE_CONFLICT`. Keep `SHOW_LEGEND()` in a declared-legend
source so that PlantUML draws a legend too. An omitted legend in JSON means
`auto`, so the printer writes `SHOW_LEGEND()` for it.

## Layout

The placement mode follows from the `LM_*` calls:

| Calls present | `layout.mode` | Rule |
| --- | --- | --- |
| `LM_Cell` | `grid` | Every node has exactly one cell (`GRID_CELL_MISSING`). `LM_GridGap(x, y)` sets `gap`. |
| `LM_Position` | `explicit` | Every node has exactly one position (`POSITION_MISSING`). |
| neither | `auto` | Direction and hints below. |

Cells and positions together fail with `LAYOUT_MODE_CONFLICT`. PlantUML ignores
cells and positions, so its preview of a grid or explicit source does not show
the Locus Draw arrangement.

Auto mode:

- `LAYOUT_TOP_DOWN()` → `direction: "TB"` (default); `LAYOUT_LEFT_RIGHT()` or
  `LAYOUT_LANDSCAPE()` → `"LR"`.
- Each direction suffix and each `Lay_*` adds one hint, in statement order.
  Identical hints are kept, as schema version 1 accepts them:

  | Statement | Hint |
  | --- | --- |
  | `Rel_D(a, b)`, `Lay_D(a, b)` | `{node: b, below: a}` |
  | `Rel_U(a, b)`, `Lay_U(a, b)` | `{node: a, below: b}` |
  | `Rel_R(a, b)`, `Lay_R(a, b)`, `Rel_Neighbor(a, b)` | `{node: b, rightOf: a}` |
  | `Rel_L(a, b)`, `Lay_L(a, b)` | `{node: a, rightOf: b}` |

- `LM_Row("a b c")`, `LM_Column("a b c")`, and `LM_Lane("a b c")` add `row`,
  `column`, and `lane` hints; `LM_Place(node, top|bottom|left|right)` adds a
  `place` hint. `LM_MainPath` adds the `mainPath` hint and the `LR` default
  (see [Declared main reading path](#declared-main-reading-path)); do not repeat
  the path with `LM_Row` or `LM_Lane`.
- Conflicting hints fail as in schema version 1; they are never dropped.

In grid and explicit modes, relation direction suffixes are ignored without a
diagnostic, and `Lay_*`, `LM_Row`, `LM_Column`, `LM_Lane`, and `LM_Place` are
dropped with `LAYOUT_HINT_IGNORED`.

## Relation shape

| Source | Shape |
| --- | --- |
| `skinparam linetype ortho` | orthogonal |
| `skinparam linetype polyline` | straight |
| no `linetype` (PlantUML's own default) | curved |
| `LM_LineShape(shape)` with `orthogonal`, `rounded`, `straight`, or `curved` | the default for every relation; overrides `linetype` |
| `LM_Shape(rel, shape)` | one relation |

`LM_LineShape` overrides `linetype` regardless of line order. A relation's
`LM_Shape` overrides that global choice, even when both values are equal.
The JSON contract uses `layout.routing` and optional `relations[].shape`;
JSON without routing uses the same `curved` default and conditional soft `rounded` retry in Draw CLI builds. Use `skinparam linetype ortho` / `layout.routing: "orthogonal"` only when sharp 90° corners are explicitly requested.
`straight` is one segment and refuses `LM_Route` with `SHAPE_ROUTE_CONFLICT`.
`curved` keeps native editable points and measures the actual cubic for labels,
collisions and bounds. Fixed ports are exact without requiring right angles.

## Extension reference

Choose extensions by purpose: question/language/profile and explicit order describe
the document; details/sources/conditions explain elements; cells/positions/hints
control placement; shapes/ports/labels/routes control lines; notes and legends
explain the page. None is required merely to draw an ordinary C4 graph.

All `LM_*` procedures are declared in [locus-map.puml](../assets/locus-map.puml).
`text` is a quoted string; IDs may be bare when they are aliases and must be
quoted otherwise (relation IDs such as `"api-orders"`).

| Call | Field | Repeat |
| --- | --- | --- |
| `LM_Question(text)` | `question` | once |
| `LM_Language(code)` | `language` | once |
| `LM_Icon(node, iconId)` | A [canonical catalog ID](icon-catalog.md) on a supported card profile | once per node |
| `LM_NodeShape(node, shape)` | A [role-compatible card outline](node-appearance.md) | once per node |
| `LM_Badge(node, text)` | A trimmed single-line badge of 1–24 characters | once per node |
| `LM_Decision(node)` | Marks an internal `Component` as a decision in either modern C4 profile or `editorial-v3` through `editorial-v5`. | once per node |
| `LM_Tone(node, tone)` | `tone` in `editorial-v2` through `editorial-v5` or `task-card-v1`: `negative`, `caution` or `positive`. Draw renders the tone. The PlantUML preview accepts the declaration. | once per node |
| `LM_Profile(id)` | `profile` | once |
| `LM_NodeOrder(ids)`, `LM_AreaOrder(ids)` | order of `nodes`, `areas`; `ids` is one space-separated string | once |
| `LM_Rel(id, from, to, label, techn, tags, dir)` | relation with an explicit ID | – |
| `LM_Outcome(node, text)` | `outcome`, a separate expected-result row in `task-card-v1` | once per node |
| `LM_Tag(node, text)` | `tag`; `""` → `null` (no tag) | once per node |
| `LM_Technology(node, text)` | `technology` for person and system families | once per node |
| `LM_Details(id, text)` | legacy node or relation `details` | repeatable; calls join as paragraphs (`\n\n`) |
| `/' LM_Details(id)` … `'/` | legacy details block | repeatable; joins like the call |
| `LM_Details(id) <<DELIMITER` … `DELIMITER` | literal `details` and `detailsFormat: "commonmark-v1"` | repeatable; cannot mix with legacy details on the same target |
| `LM_Sources(id, source, …)` | `sources`, up to 16 per call | repeatable; at most 16 in total |
| `LM_Condition(rel, text)` | relation `condition` | once per relation |
| `LM_Cell(node, row, column)` | `layout.cells` | once per node |
| `LM_GridGap(x, y)` | `layout.gap` | once |
| `LM_Position(node, x, y)` | `layout.positions` | once per node |
| `LM_Row(ids)`, `LM_Column(ids)`, `LM_Lane(ids)` | auto hints | repeatable |
| `LM_Place(node, side)` | auto `place` hint | repeatable |
| `LM_LineShape(shape)` | default relation shape | once |
| `LM_Shape(rel, shape)` | relation shape | once per relation |
| `LM_Ports(rel, from, to)` | `ports`; each value is `"<side>"` or `"<side> <at>"`, `""` for none | once per relation |
| `LM_LabelAt(rel, at, side, gap)` | `labelPosition`; `gap` optional | once per relation |
| `LM_Route(rel, points)` | `route.waypoints`; `points` is `"x,y x,y …"` | once per relation |
| `LM_Note(id, text, $place, $area, $tone)` | `page.notes`; `$place` is `""`, `"below:<node>"`, or `"cell:<row>,<column>[,<span>]"` | – |
| `LM_AreaNote(area, id, text)` | area `notes` | – |
| `LM_Legend(title, position, $mode, $cardAnatomy)` | `legend` title, position, mode, and optional boolean `$cardAnatomy` | once |
| `LM_LegendItem(id, label, sample)` | declared legend item; `sample` is `"node:<id>"`, `"relation:<id>"`, or `"area:<id>"` | – |

### Details blocks

A raw block stores literal CommonMark for an existing node or relation:

````plantuml
LM_Details(api) <<MARKDOWN
Owns the order state and **validates** each request.

1. Read the cart.
   - Keep the original item order.
2. Store the result.

```python
path.split('/')
```
MARKDOWN
````

A delimiter matches `[A-Za-z_][A-Za-z0-9_]*`, with no separate length limit beyond
the input quota. Put its exact, case-sensitive match alone on a separate closing
line, without indentation or trailing spaces. Pick one that does not occur as
a complete content line. A missing closer fails with `SYNTAX_UNTERMINATED`. Quotes,
apostrophes, `'/`, `@enduml`, `%chr`, backslashes, nested lists and fenced-code
languages inside the body are content. The opening/closing framing line breaks
belong to the container; meaningful body spaces, tabs, line breaks, trailing
spaces and blank lines are preserved without common-indent removal or trimming.
Raw details set `detailsFormat: "commonmark-v1"`. The combined value must contain
non-whitespace text and at most 16,384 characters. Repeated blocks of that format
append in source order, separated by `\n\n`. Mixing raw and legacy details on
one target fails with `DETAILS_FORMAT_CONFLICT`. Headers inside an ordinary
comment, native note, footer, legend or ignored style block remain content of that
container; they do not declare details.

Legacy `LM_Details(id, text)` calls and `/' LM_Details(id)` … `'/` comments
remain legacy; they do not acquire CommonMark by being reopened or printed.
Calls use normal string escapes. A legacy comment opens and closes alone on
its lines, cannot contain `'/`, removes common indentation and outer blank lines,
and does not decode escapes. Legacy details remain limited to 4,000 characters
and the [legacy details grammar](source-schema.md#citations-and-relationship-text).
Repeated legacy fragments append as paragraphs in source order. A malformed
legacy block fails with `DETAILS_BLOCK_INVALID`.

Details stay outside the canvas. Map preserves and renders their semantic body;
a standalone Excalidraw scene does not contain an Inspector or a second copy of
that body. Research-packet/fromPacket authoring retains its legacy text contract.

An unknown `LM_*` name fails with `STATEMENT_UNSUPPORTED`, a call naming an
unknown ID with `LM_TARGET_UNKNOWN`, and a second once-only call with
`LM_DUPLICATE`. `LM_Technology` on a macro that already has `$techn`, and
`LM_Tag` together with `$type`, also fail with `LM_DUPLICATE`.

## Diagnostics

The API returns structured diagnostics with code, JSON Pointer, severity and,
for PUML, source path, line and column. Source-command failures write JSON to
stderr; successful compile/preview commands return warnings in stdout JSON, and
a successful build stores them in `diagnostics.json`. Errors stop source import
before output; the consuming build owns warning persistence. After import, every
schema version 1 check runs; its JSON Pointer is mapped back to the originating line. Meaning fails
closed; only PlantUML-only presentation is dropped with a warning.

| Code | Kind | Cause |
| --- | --- | --- |
| `INPUT_LIMIT` | error | Input or nesting limit exceeded |
| `DIAGRAM_ID_MISSING`, `DIAGRAM_END_MISSING`, `MULTIPLE_DIAGRAMS` | error | Missing or repeated diagram delimiters |
| `SYNTAX_UNTERMINATED`, `SYNTAX_UNBALANCED` | error | Unclosed or unmatched string, comment, block, or parenthesis |
| `TEXT_ESCAPE_UNSUPPORTED`, `TEXT_FUNCTION_UNSUPPORTED` | error | Backslash escape or `%` call outside the text encoding |
| `C4_INCLUDE_MISSING`, `C4_INCLUDE_INSUFFICIENT` | error | No C4 include, or a macro its level does not define |
| `LM_INCLUDE_MISSING`, `LM_INCLUDE_ORDER` | error | Extension include absent or before the C4 include |
| `PREPROCESSOR_UNSUPPORTED` | error | Preprocessor directive or unknown include |
| `STATEMENT_UNSUPPORTED`, `STATEMENT_DUPLICATE` | error | Unknown statement or macro; repeated once-only statement |
| `TITLE_MISSING` | error | Required title absent; question omission is allowed |
| `ELEMENT_UNSUPPORTED` | error | Queue macro |
| `RELATION_FORM_UNSUPPORTED` | error | `BiRel`, `Rel_Back` |
| `RELATION_DESCR_UNSUPPORTED` | error | `$descr` on a relation |
| `RELATION_ENDPOINT_NOT_NODE` | error | Relation or `Lay_*` endpoint is an area |
| `ARGUMENT_INVALID` | error | Wrong argument count, unknown or duplicate argument, unquoted text |
| `ALIAS_INVALID`, `ALIAS_UNKNOWN` | error | Malformed or undeclared alias |
| `RELATION_ID_REQUIRED`, `RELATION_ID_COLLISION`, `RELATION_ID_TOO_LONG`, `NOTE_ID_REQUIRED` | error | Ambiguous, colliding, or overlong derived ID |
| `TAG_CONFLICT`, `TAG_NOT_ALLOWED` | error | Tags contradict or do not fit the macro |
| `GRID_CELL_MISSING`, `POSITION_MISSING`, `LAYOUT_MODE_CONFLICT` | error | Incomplete or mixed placement |
| `LINE_SHAPE_UNSUPPORTED` | error | Unknown global line shape |
| `LM_TARGET_UNKNOWN`, `LM_DUPLICATE`, `LEGEND_MODE_CONFLICT` | error | Bad or contradictory extension call |
| `DETAILS_BLOCK_INVALID` | error | Legacy details block not alone on its lines, empty, or outside the diagram |
| `DETAILS_FORMAT_CONFLICT` | error | Raw CommonMark and legacy details address the same target |
| `DETAILS_REPEATS_CANVAS` | warning | PUML details repeat visible copy; JSON validation accepts repetition without a warning layer |
| `TAG_IGNORED`, `LINK_IGNORED` | warning | Tag or link without meaning in Locus Draw |
| `PLANTUML_STYLE_IGNORED`, `LEGEND_BLOCK_IGNORED` | warning | PlantUML-only presentation |
| `LAYOUT_HINT_IGNORED` | warning | Auto hint in grid or explicit mode |
| `NOTE_PLACED_BELOW` | warning | Native note side other than bottom |
| `TEXT_PREVIEW_DIFFERS` | warning | Drawn text that PlantUML expands differently |
| `DESCR_LOOKS_LIKE_PATH` | warning | A card `$descr` that is a file path instead of a responsibility phrase |
| `DIAGNOSTICS_TRUNCATED` | – | More than 100 diagnostics |

## Printing back

The canonical printer preserves authored meaning, including details and their format.
The separate preview printer drops details for a compatible PlantUML graph.

The source printer turns a schema version 1 source into canonical `.puml`:
`@startuml <id>`, `!include <C4/C4_Component>`, `!include artifacts/locus-map.puml` (the folder's stub), the
diagram statements, nodes (area members inside their boundary blocks, in area
member order), relations, element details, placement, and legend, each in source
order. It writes:

- `Rel` when the relation ID is `<from>-<to>`, and `LM_Rel` otherwise;
- `System_Ext` for `kind: "external"` and `Boundary` for every area;
- hints as `Lay_*`, `LM_Row`, `LM_Column`, `LM_Lane`, and `LM_Place`, never as
  direction suffixes;
- `skinparam linetype ortho` for orthogonal and rounded routing, plus
  `LM_LineShape(rounded)` for rounded; `skinparam linetype polyline` for straight;
  `LM_LineShape(curved)` without `linetype` for explicit curved; no shape statement when the setting is absent;
- every explicit per-relation `shape` as `LM_Shape`, including values equal to the default;
- `LM_NodeOrder` and `LM_AreaOrder` only when declaration order differs from
  the source order;
- CommonMark details as a raw [details block](#details-blocks), selecting `MARKDOWN`
  or the first unused `MARKDOWN_2`, `MARKDOWN_3`, … complete content line; legacy multi-line details as a legacy comment when it
  reads back unchanged, otherwise as an `LM_Details` call;
- no `LM_Profile` for `c4-reference-v1` and no `LM_Language` for `en`;
  an absent question stays absent;
- every other text with the [text encoding](#text-encoding), always in double quotes.

The printer refuses rather than alters when a node or area ID is not an alias
(`ALIAS_INVALID`), when `title`, page `eyebrow`, or page `footer` starts or ends
with whitespace (`TEXT_NOT_REPRESENTABLE`), when JSON-only `node.width`,
`layout.cardWidthPolicy`, or object `page.legend.cardAnatomy` is set
(`TEXT_NOT_REPRESENTABLE`), or when the printed source would
exceed the 2,000,000-character input limit (`INPUT_LIMIT`; `%chr(34)` makes a
quote eight characters long).

Round trip: for every valid schema version 1 source the printer accepts,
importing the printed `.puml` yields a source equal to the original after
defaults are made explicit. Equality compares objects by key and arrays in
order, so every ordered collection must match. The other direction is not
text-stable: comments, dropped statements, and the author's line order are not
kept.

## Example

```plantuml
@startuml shop-order
!include <C4/C4_Container>
!include artifacts/locus-map.puml
LM_Language(en)
LM_Question("How does an order travel from buyer to payment?")
title Shop: checkout

Person(buyer, "Buyer", "Places an order")
System_Boundary(shop, "Shop") {
  Container(api, "Orders API", "Node.js", "Validates and stores an order")
  ContainerDb(db, "Orders database", "PostgreSQL")
}
System_Ext(pay, "Payment gateway")

Rel_R(buyer, api, "places an order", "HTTPS")
Rel_D(api, db, "stores an order")
Rel_R(api, pay, "requests payment", "HTTPS", $tags="api+async")
LM_Details(api, "Checks stock and price, then stores the order with payment pending.")
LM_Sources(api, "src/orders/api.js:12-48")
SHOW_LEGEND()
@enduml
```

This source has no cells or positions, so it uses auto mode with three hints:
`api` right of `buyer`, `db` below `api`, and `pay` right of `api`. Its
relations are `buyer-api`, `api-db`, and `api-pay`.

## Default routing and fallback

Without an explicit global shape (`skinparam linetype`, `LM_LineShape` or JSON
`layout.routing`), both source formats build native curves (`curved`): a clear
two-point path stays straight, and a detour uses a native editable curve. Draw
source builds retry the whole diagram with soft `rounded` routing if a
routing-dependent failure prevents the curve. Explicit `LM_Shape` /
`relations[].shape` values stay unchanged. An explicit global `curved` choice
still refuses instead of falling back.

A successful Draw retry emits `DEFAULT_ROUTING_FALLBACK` with
`severity: warning`, the relation or reader-check cause, and a repair. It
appears in command output and `diagnostics.json`; it does not fail the build.
To remove the warning, either fix the named route, ports, labels or spacing so
curves pass, or accept soft rounded routing explicitly with
`LM_LineShape(rounded)` or `layout.routing: "rounded"`. Choose `orthogonal`
(`skinparam linetype ortho` or `layout.routing: "orthogonal"`) only when sharp
90° corners are explicitly requested. Only route-dependent refusals retry, not
source, environment, browser or card-content errors; each attempt gets the full
timeout, and a refusal identical in both attempts is reported once. See
[checks](checks.md#default-routing-and-fallback) for the exact list.

Import, compile and print preserve an absent global setting. A rebuild of an old
`.map.json` without `routing` requests curves. Saved documents keep their stored
geometry when opened or saved; a fallback document records the actual `rounded`
routing, while `source.map.json` retains the author's absent setting.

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
