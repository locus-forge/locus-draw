# From story to placement

This page covers the previous Draw dialect for Locus Map and existing sources
(`--mode legacy` for `.puml`). For ordinary PlantUML, use [transfer](transfer.md).

Decide the story, directed relationships and the roles before placement.
For one directed flow without a requested orientation, start at the top and keep its outcome on the main path.
Use the direction required by the view. Let long paths continue across the
canvas at reading scale. Place supporting objects near the steps they serve.

| Role | Place |
| --- | --- |
| Entry: who starts | First on the main row or column |
| Path: steps before the core | Same row or column, in story order |
| Core: what the reader remembers | On the main path, in story order |
| Result: effect and outside world | Last on the main row or column |
| Helper: pure library or function | Beside the step that calls it |
| Record: log, store, status file | Beside the step that reads or writes it |

Declare the ordered node IDs with `LM_MainPath("entry process result")` (or root
`mainPath` in JSON) first. In automatic mode the engine places the path itself:
one row left to right (or one column with `LAYOUT_TOP_DOWN()`), every other card
between the path ends in the nearest band beside the path cards it joins. It does
not know roles: when a helper or record must sit on a particular side, add
`LM_Place(node, top|bottom)` (or `left|right` for TB); the card keeps that side and
still stays between the path ends. In grid and explicit modes the declaration only
checks the layout.
Record the chosen orientation, ordered path and story roles with the build decisions.
Retain evidence for each role in source-backed work. This main-path recipe applies to a single
straight flow; independent series need no invented common root or path. Map owns readiness and
exceptions in its companion skill’s `references/checks.md`; inspect the requested order there.

For that single-flow recipe, start with `LM_MainPath` and without cells, positions or `LM_Row` so the engine
places the graph automatically. Build and inspect the consumer's actual image
against the chosen direction. Add the smallest alignment hint that fixes a
specific relationship. Use manual cells when rows and columns themselves
explain the subject. Keep arrow direction clear and leave room for labels.

## Manual cells and gaps

- `LM_Cell(node, row, column)` uses integer row and column indices from 0 to 63.
  Give every node exactly one unique cell. Do not mix cells and `LM_Position`.
- In C4, keep path nodes in the chosen row or column inside their real boundaries;
  owned files and in-process state stay inside their owner. Put off-path callees
  with helpers, not in a second path row. Keep real backward calls honest.
- Reserve an empty cell for a note, for example
  `LM_Note("caveat", "Payment is confirmed later.", $place="cell:2,1,2", $tone="aside")`.
- `$place="below:<node>"` only puts a note under that card. It belongs to an area only with `$area="<area>"`, and
  the area then grows around it. Under a bottom-row card without `$area` the boundary can run through the text, and
  the build refuses that with `AREA_NOTE_BOUNDARY`. Declare the area, or use a free cell fully inside or outside the boundary.
- `LM_GridGap(x, y)` sets gaps from 24 to 240. Defaults are C4 `(72, 80)` and editorial `(48, 64)`.
  Start near 160 horizontally for labelled C4 neighbours, 96 for short editorial labels.
  Increase vertical spacing for labels crossing an area border. Empty rows/columns retain their gap.
- More space increases canvas and export bounds. There is no universal five-column limit.
  Check the actual consumer or export diagnostic; preserve requested grouping and readable text.
  Use the Map source multi-screen route when applicable, or report a concrete engine limit.

## Automatic placement

Automatic placement is the starting point for a new graph. Inspect its reading
order and the routes before choosing manual placement.

Without cells or positions, layout is automatic. Request the orientation chosen
above: `LAYOUT_LEFT_RIGHT()` or `LAYOUT_LANDSCAPE()` for LR, `LAYOUT_TOP_DOWN()`
for TB, including with areas. Without a direction the default is LR when
`LM_MainPath` is declared and TB otherwise. Do not infer quality or support from
a successful PlantUML preview.

`Rel_D/U/L/R` and `Lay_D/U/L/R` express directional hints in automatic mode;
`LM_Row("a b c")`, `LM_Column`, `LM_Lane` and `LM_Place(node, side)` add hints.

## Repair one observed route

See [Common Cases — choosing arrow ports](common-cases.md) for illustrated repairs and measured tradeoffs.

Leave ports, label positions and waypoints out initially. Add them for a problem
visible in the engine rendering, not to anticipate every possible collision.

```plantuml
LM_Ports("payments-provider", "right 0.33", "left 0.33")
LM_Ports("provider-payments", "left 0.67", "right 0.67")
LM_LabelAt("provider-payments", 0.5, below)
```

Ports use `top|right|bottom|left`; the optional fraction along that side is in
`0.1..0.9` (default `0.5`). For a return over both cards, use top ports and a label `above`; for a
return under them, use bottom ports and `below`. Choose the side without helpers or records.
`LM_LabelAt(rel, at, side, gap)` uses a fraction `0.1..0.9` along the route and
`above|below|left|right`; the optional gap is `8..24` (default `8`).
Move a label off a boundary with a different fraction, such as `0.75`.
Use `LM_Route(rel, "x,y x,y ...")` only as a last resort for 1–16 measured waypoints.
It requires both port sides; authored orthogonal segments cannot run diagonally.
This escape hatch belongs to the `.puml` source route. The reviewed `.mjs` research
route keeps its own placement restrictions. Waypoints cannot repair missing meaning
or a comprehension failure.

Select `LM_LineShape(curved|rounded|straight|orthogonal)` for the global shape,
and `LM_Shape(rel, shape)` for a relation override. Preferred style:
- **Primary default:** `curved` (native smooth curves; used whenever global routing and `linetype` are absent).
- **Soft fallback / dense grids:** `rounded` (soft rounded bends when `curved` cannot clear a dense layout).
- **Explicit angular opt-in:** `orthogonal` (`skinparam linetype ortho` or `layout.routing: "orthogonal"`) only when sharp 90° corners are explicitly requested.

`polyline` selects `straight`. Straight refuses `LM_Route`; curved preserves its ordered
waypoints and measures its native cubic path. A declared port is exact but
does not require a perpendicular approach.

To keep soft bends after a crossing repair, move the affected grid cells or separate
their ports, then rebuild with `LM_LineShape(curved)` or `LM_LineShape(rounded)`.
Check per-relation `LM_Shape` overrides too. For one difficult curve, try
`LM_Shape("review-publish", rounded)` to keep the other curves. Check the final
arrows and labels at the new card widths.

With an explicit curved setting, a dense grid fresh build may refuse a curve with `CURVE_UNREADABLE`, either
because the curve is unreadable or because its label has no slot on the final
routes. Global `rounded` routing is the first soft exit for an unreadable curve; for
a blocked label it may help but is not guaranteed, so try the label and route
exits first. [Diagnostic repairs](checks.md) gives the exits for both.

A relation with no clear route is refused with `DECLARED_ROUTE_OBSTRUCTED`. If
its cards overlap, or the relation is already rounded or orthogonal, move the cards or
declare clear waypoints; shape changes will not help. Otherwise first try
`LM_LineShape(rounded)` for all relations, replacing any other `linetype`,
`LM_LineShape` and `LM_Shape`; in `.map.json`, set `layout.routing` to
`"rounded"` and remove relation shape overrides. For one relation, add
`LM_Shape("rel", rounded)`, or put it in place of that relation's existing
`LM_Shape`; in `.map.json`, merge `{"id":"rel","shape":"rounded"}` into the
existing relation object with that id, keeping its `from` and `to`. Other
relations can still fail. Use `orthogonal` only when sharp 90° corners are explicitly
wanted. A larger gap may be enough, but it is not a general
repair and can expose a different refusal. The neutral twelve-card grid refuses
curves at gap 96/80 and builds them at 200/140; global `rounded` routing builds
all 14 arrows at both gaps. Rebuild after each change; do not raise the work
limit. See [diagnostic repairs](checks.md).

## Other placement modes

In grid/explicit mode relation suffixes do not move nodes; other hints are
dropped with `LAYOUT_HINT_IGNORED`. Do not rely on them to fix a grid source.
`LM_Position(node, x, y)` is for transcribing known coordinates; every node then needs a position.

For detours move endpoints closer or create label room. For internal lines that
leave an area, reorder its members. For crossings swap off-path cells without
folding the main path; for a shared line segment separate ports or off-path
rows/columns. Repair meaning before introducing routing detail.

## Automatic relation-label wrapping

Before taking a detour, a horizontal relation with a free straight corridor can
replace inter-word spaces with line breaks, up to three lines. It never splits
a word or changes source/model text. This applies to orthogonal, rounded,
straight and curved relations. Cards stay in place for this first attempt.
An authored `\n` takes precedence: its line breaks are kept exactly. Use it for
a deliberate phrase grouping, more than three lines, or a word that cannot fit.
A vertical relation keeps its label beside the line; automatic width wrapping
would increase the constrained height.

When `LM_GridGap` (or JSON `layout.gap`) is absent, an adjacent pair that still
needs room can increase the default gap. The current engine bounds automatic growth by its page Fit
allowance and 240 units (an algorithm limit, not a fixed-canvas authoring requirement); a declared gap is never changed. Obstacles and labels
that still cannot fit retain the existing detour/refusal and diagnostics. On a
dense page, inspect the result rather than relying on growth as a guaranteed fix.
Moving a card in Map keeps the admitted label's line breaks and dimensions;
Save, reopen and Undo preserve that presentation. Rebuild from source to choose
wrapping for a new layout. Separate coincident straight relations with distinct
ports before asking the labels to identify their respective lines.

Automatic placement measures the wrapped label after routing, before allocating
its slot. Long labels first try the existing compact corridor rather than forcing
their full single-line width. Undo/Redo retains a restored route and label anchor
when the pair is still clear; conflicting geometry is repaired as on a normal move.

## Default routing and fallback

Without an explicit global shape (`skinparam linetype`, `LM_LineShape` or JSON
`layout.routing`), both source formats build native curves (`curved`): a clear
two-point path stays straight, and a detour uses a native editable curve. Draw
source builds retry the whole diagram with soft `rounded` routing if a
routing-dependent failure prevents the curve. Explicit `LM_Shape` /
`relations[].shape` values stay unchanged. An explicit global `curved` choice
still refuses instead of falling back. Locus Map does not auto-fallback to
`orthogonal`; it reports refused curves directly so the author can repair
spacing/ports or opt into `rounded`.

A successful Draw retry emits `DEFAULT_ROUTING_FALLBACK` with
`severity: warning`, the relation or reader-check cause, and a repair. It
appears in command output and `diagnostics.json`; it does not fail the build.
To remove the warning, either fix the named route, ports, labels or spacing so
curves pass, or accept soft rounded routing explicitly with
`LM_LineShape(rounded)` or `layout.routing: "rounded"`. Choose `orthogonal`
(`skinparam linetype ortho` or `layout.routing: "orthogonal"`) only when sharp
90° corners are explicitly requested.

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
