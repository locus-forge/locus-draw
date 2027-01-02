# JavaScript authoring

Write a JavaScript ES module (`.mjs`) that imports
the public Draw API from `@locus-forge/locus-draw`. The script writes an
editable `.excalidraw` scene. Use [package setup](../setup/installation.md#install-draw) to
install Draw locally, or [projects without local `node_modules`](../setup/installation.md#projects-without-local-node_modules)
when running `.mjs` scripts against a global installation.

Choose a [diagram type](../composition-types/index.md) or a custom composition.
For C4, [choose the view](../composition-types/c4-review.md) and follow the [manual card conventions](style.md#standard-c4-cards).
For a new [sequence](type-sequence.md), set `presentation: "classic"` in the spec.
Set the [appearance](style.md) before measuring, arrange the [layout](layout.md)
and [check the resulting scene](checks.md).

**Hard rules and pre-build traps:**
- **Set `style` before measuring:** pass the [selected style](../setup/settings.md#apply-the-skill-recommendations) to `new Scene(...)` or `buildDiagramSpec(...)` first so text and card measurements match rendered fonts.
- **Measure text before placing cards.** Use `nodeCard(...)`, `fitCard(...)` or `textBox(...)`. Let workflow steps grow independently. Give [C4 components](style.md#standard-c4-cards) one shared rectangle size.
- **Connect measured blocks.** For nested groups, use [components and ports](layout.md#custom-composition). Pass `nodeCard(...).block` or `module.port(key)` to `scene.connect`. Call `scene.finalize()` before inspecting arrows. For immediate routing, finish placement before `layout.connectRouted(scene, src.block, dst.block, { bindings: true })`.
- **Fresh output directory & renderer boundaries:** `scene.export(outDir)` refuses an existing folder (`OUTPUT_EXISTS`); iterate in a scratch directory (`out/attempt-1`). Official Excalidraw restore, CJK text, emoji, and WebP require Chromium (`resvg` outlines packaged Latin/Cyrillic fonts only).
- **Preserve 1:1 semantic identity & HTML hygiene:** never duplicate a node under fake IDs (`aLog`/`bLog`), never call `scene.registerBinding(...)` twice for an auto-bound target (`HTML_DUPLICATE_BINDING`), and never string-patch `toHtmlDocument()` with `html.replace(...)`.
- **Split past 150 lines or living data:** keep one-off scripts single-file up to `150` nonblank lines; separate living JSON state, shared components, or larger builds using [modular architecture](modular-architecture.md).

## Source comments

Put the [source record](../explanations/index.md#source-record) in four `//` lines after
any required prologue. For related views, share names and IDs in local data.
Keep dependencies separate from ordered messages and pass only supported
fields to each API. Try [one dependency, two calls](dependency-and-sequence.md#one-dependency-two-calls)
to see which views change after a rename or a different reply.

```js
// Purpose: Architecture and change
// Output format: Slide deck
// Composition: C4 container diagram + sequence diagram
// Authored with: Locus Draw [authoring version]
```

```js
// Purpose: Visual concept
// Output format: Single image
// Composition: Free illustration
// Authored with: Locus Draw [authoring version]
```

## Choose the API by meaning

For a familiar C4 view, follow the [boundaries and store shape](../composition-types/view-conventions.md#c4-composition-and-ownership).
For a new component view, [place the main path first](layout.md#custom-composition).
For a reusable frame, return `scene.module(id, body, { frame, ports })` from a
`defineComponent` factory. Arrange blocks with `layout.row([a, b], { gap: 60 })`,
call `scene.setRoot(root)` and queue bound links with `scene.connect(a, b)`.
For a standalone icon, use a known ID with the matching registry.

```js
import { AssetRegistry, Scene } from "@locus-forge/locus-draw";

const scene = new Scene({ assetRegistry: AssetRegistry.bundled("tech") });
scene.placeAsset("database-sql", 16, 16, 48);
scene.text(80, 28, "Orders · PostgreSQL");
scene.write("orders.excalidraw");
```

| What the reader needs | API | Limits & boundaries | Excalidraw arrows | HTML inspector bindings |
| --- | --- | --- | --- | --- |
| Requested `c4.container` template | `buildDiagramSpec({ template: "c4.container", ... })` | 1 system, 2–6 containers, ≤8 relationships (unique unordered pairs). Fixed left-aligned cards and label placement. | Editable, **unbound** | Auto-registered (system, containers, relationships) + `bindingsFromC4` |
| Ordered calls, async sends and returns | `buildDiagramSpec({ template: "sequence.interaction", presentation: "classic", ... })` | 2–6 participants, 1–18 messages (including self-messages), 0–12 right-rail notes, 0–8 `phases` dividers; warns (`LOW_READABILITY_SCALE`) when message or note labels scale below 9.5 px at 1280 px against the fitted HTML/SVG frame (live scene / `toObject()` / `toSnapshot()`; reloaded raw JSON uses the generic content-bounds check); no native concurrency, alternatives, or loops. | Editable, **unbound** | No dedicated adapter (participants auto-bind via `nodeCard`; no message/note/phase bindings) |
| Horizontal owner-handoff DAG | `buildDiagramSpec({ template: "flow.swimlane", ... })` | Acyclic, 2–5 horizontal owner rows, 2–16 activities, 1–24 transitions. | Native **bound** | No dedicated adapter (activities auto-bind via `nodeCard`; no transition/lane bindings) |
| Lanes across ordered stages, wrapping or feedback | `buildDiagramSpec({ template: "flow.band", ... })` | 2–6 lanes, 1–12 stages, 1–28 nodes, ≤40 edges, ≤3 bands; `primary` edges acyclic (`feedback` for cycles). **Hard stop:** do **not** use when cell occupancy `< 45–50%`, `> 50%` single-lane stages, or lanes are internal subsystems rather than concurrent owners (switch to `sequence.interaction` or custom composition). | Native **bound** | All nodes auto-bind, including decisions and actors. Edges and lanes need explicit bindings. |
| Numeric measurements by row and column | [Heatmap template](type-heatmap.md) (`chart.heatmap`) | Rectangular finite numeric/`null` matrix, unique row/column names; derives positions, fills, and numeric legend. | None (matrix cells) | None (no adapter or auto-bindings) |
| A small named graph outside these templates | `diagram.flow(scene, ...)` (alias `graphFlow`) | Measured rows (explicit or auto-split), not a general graph solver. | Editable, **unbound** | Auto-registered (nodes, notes, edges) + `bindingsFromFlow` |
| A central topic with several branches of tasks or skills | [Roadmap tree](type-roadmap-tree.md) (`layout.roadmapTree`) | Distribute whole branches to the left and right | Curved membership lines | Bound endpoints |
| One topic read from left to right with foldable branches | [Mind map](type-mind-map.md) (`layout.mindMap`) | Pill columns; one branch port per parent | Curves from the port | Bound endpoints + semantic node IDs with `parentId` |
| Branching milestones, parallel trials, and merges over time | [Timeline tree](type-timeline-tree.md) (`layout.timelineTree`, or `layout.timeBands` + `layout.dotNode` + `layout.forkList` + `layout.branchCurve`) | Left-to-right graph with `chain`, `list`, and `ladder` branches and optional time bands | Native **bound** headless curves | Node and edge bindings include `summary`, `details`, `tags` and `links` without branch folding |
| A hierarchy or a long wrapped process | `layout.tree`, `layout.processFlow` | Same tree data; choose reading direction and whether to wrap (`layout.processFlow` requires `iconId` on every node). | Soft connectors | Icon cards auto-bind via `nodeCard` (iconless `layout.tree` pills need explicit bindings); enrich via `withSemanticId`, `bindings`, or `details` |
| An annotated repository or directory tree | [File tree](type-file-tree.md) (`layout.indentedTree` + `layout.calloutRail`) | Native folder/file glyphs, collapsible `parentId` reflow, and callout cards; use [windowed badges](callouts.md#windowed-walkthrough-with-numbered-badges) for dense trees. | Bound callout leaders by default when anchor has a binding target | Auto-registered (rows + callout areas) + `bindingsFromTree` (`IndentedTreeResult` only) |
| Domain-specific cards or reusable visual grammars | Explicit JavaScript imports from a `library.json` library + `Scene` + `layout.*` | Portable `PlacedBlock` components, frozen themes, and icon packs. | Native **bound** via `connectRouted(..., { bindings: true })` on valid endpoint frames | `block.withSemanticId(...)` (blocks) or `scene.registerBinding(...)` (new targets) for `parentId`, `breadcrumb`, `kindLabel`, `statusLabel` |
| Vertical owner columns, nested sections, or editable redraw | `Scene` + `nodeCard` + `layout.*` (e.g. [vertical owner columns](type-swimlane.md)) | Explicit composition; full control over card widths, sections, and typography; some advanced geometry remains caller-controlled. | Native **bound** via `connectRouted(..., { bindings: true })` on valid endpoint frames | `nodeCard` auto-bindings (enrich via `withSemanticId` / `bindings` / `details`); `scene.registerBinding(...)` for new targets |
| Larger graphs needing automatic placement or routing | `@locus-forge/locus-draw/graph-layout` (`layoutGraph`, `layoutComponent`, `layoutSequence`) | Returns renderer-independent geometry keyed by ID plus diagnostics (no `Scene`). `layoutGraph` takes measured nodes and needs an initialized runtime (optional Graphviz/libavoid peers) unless positions/routes are complete; `layoutComponent` and `layoutSequence` are engine-free. | Caller draws arrows in target `Scene` or renderer | Caller attaches bindings in the receiving `Scene` |

- **Strict templates vs custom composition and libraries:** Strict templates and
  `diagram.flow` (`graphFlow`) have no custom component injection point and do
  not accept `library.json` components. Check [semantic templates](semantic-templates.md)
  for full field schemas, character/depth limits, and example specs. Switch to
  [custom composition](layout.md) (or a `library.json` library with
  explicit imports, `Scene`, and `layout.*`) for domain-specific cards, centered
  C4 cards and near-line labels ([view guide](../composition-types/view-conventions.md)), vertical owner
  columns, or fixed card widths that make a staged process hard to read.
- **HTML bindings vs inspector content:** A basic binding alone does not open an
  inspector drawer: supply `details`, an extra `summary`, `sources`, or
  structured metadata (`breadcrumb`, `kindLabel`, `statusLabel`) to open the
  drawer (a `parentId` branch without inspector content only toggles its
  descendants on click). `c4.container`, `diagram.flow`, `layout.indentedTree`,
  `layout.calloutRail`, and `nodeCard` auto-register bindings on `scene`;
  `bindingsFromC4`, `bindingsFromFlow`, and `bindingsFromTree` return optional
  `SceneBinding[]` arrays for the `bindings` render option. To enrich an
  already auto-bound target (including sequence participants, swimlane
  activities and all band nodes), pass `details`, `bindings`, or `block.withSemanticId(...)`;
  reserve `scene.registerBinding(...)` for **new** targets that lack an
  automatic binding (calling it twice for the same target emits
  `HTML_DUPLICATE_BINDING`), or add explicit bindings for band edges, lanes
  and sequence messages.
- **When a graph outgrows `c4.container` or `diagram.flow`:** For a small named
  graph, start with the declarations below. Because `diagram.flow` (`graphFlow`) lays out explicit or
  auto-split rows without a general graph solver, split larger graphs into
  focused views or compute renderer-independent geometry via
  `@locus-forge/locus-draw/graph-layout` (`layoutGraph` with
  `createLayoutRuntime()` from `@locus-forge/locus-draw/graph-layout/engines`
  and optional `@hpcc-js/wasm-graphviz` / `libavoid-js` peers—complete
  `positions` bypass Graphviz and complete `routes` bypass libavoid—or
  engine-free `layoutComponent` for caller-supplied hierarchies and
  `layoutSequence` for ordered interactions) before drawing onto a `Scene`.
- **Nested sections, trees, and bound connectors:** Read
  [composition and layout](layout.md) for `layout.section`, trees,
  and `connectRouted(..., { bindings: true })` (which requires each endpoint
  block to expose an unrotated `rectangle`, `ellipse`, or `diamond` via
  `.withBindingTarget(frame)` whose bounds match the block's bounds—keep inner
  chrome and badges inside `frame`).
- **Living data, shared libraries, or scripts over 150 nonblank lines:** Keep
  one-off scripts up to 150 nonblank lines in a single file; once data updates
  repeatedly, ≥ 2 diagrams share card components, or a build exceeds 150–200
  nonblank lines, follow [separate data, rendering, and HTML chrome](modular-architecture.md).

## Compose in three levels: primitives, elements, and containers

Even when authoring a diagram or custom chart directly in JavaScript, do not
assemble graphs from raw `scene.rect`, `scene.line`, and `scene.text` pixel
offsets. Separate three compositional levels:

1. **Primitives (measured visuals):** use font-aware building blocks (`nodeCard`,
   `fitCard`, `textBox`, `fitText`, `layout.pill`, `layout.badge`,
   `layout.legend`, analytical helpers `divider`, `insetPanel`, `keyValueRow`,
   `segmentBar`, and timeline helpers `layout.dotNode`, `layout.forkList`,
   `layout.timeBands`, `layout.branchCurve`) so text metrics
   (`scene.textMetrics`), line wrapping, and local geometry are computed rather
   than hand-estimated.
2. **Semantic elements (addressable entities):** represent each actor, service,
   component, step, milestone, or grouped data mark as a `PlacedBlock` with a
   stable `id`, `.withBindingTarget(frame)` (or live `PortRef`), and optional
   `.withSemanticId(...)` / HTML inspector details.
3. **Containers (C4 Container discipline in JavaScript):** model every ownership,
   runtime, swimlane, or chart-plot boundary as an explicit container
   (`scene.module` / `defineComponent`, `layout.section`, `layout.fitPanel`,
   `layout.windowFrame`, `scene.calloutRail`, local `(0, 0)` chart plot frames,
   and `layout.row` / `layout.column` passed to `scene.setRoot`). Like a
   **Container in C4 notation**, a JavaScript container builds its children in
   local coordinates, enforces `child-outside-parent` insets, acts as one opaque
   routing obstacle to unrelated arrows, refreshes child ports together on move,
   and exposes named `ports` (`container.port(key)`) so external links wire to
   concrete internal elements rather than outer boundary boxes.

Match ceremony to diagram size without dropping down to raw shapes:

- **Flat diagram (`≤ 6` nodes, no ownership boundary):** place primitives as
  semantic elements inside `layout.row` or `layout.column`, call
  `scene.setRoot(root, { minGap: 8 })`, and wire links with
  `scene.connect(a, b, { label })`.
- **Bounded system, C4 container view, or custom chart (`≤ 150` nonblank lines):**
  wrap each system, container, or `(0, 0)` chart plot region in `scene.module`
  (or `layout.section` / `layout.windowFrame`) and connect external callers to
  `container.port(key)`.
- **Repeated grammar, living JSON data, or `> 150` nonblank lines:** wrap
  reusable containers in `defineComponent("Name", (scene, props) => scene.module(...))`
  and split files using [modular architecture](modular-architecture.md).

| Low-level `scene.rect / line / ellipse / diamond / arrow / text` usage | Rule |
| --- | --- |
| Inside a primitive or `library.json` component factory | **Allowed.** Measure text via `fitCard`, `fitText`, or `measureText(..., { size, metrics: scene.textMetrics })`, build in local coordinates, group elements, and return a `PlacedBlock`. |
| Geometric or projective artwork marks (ribbons, radar polygons, cylinders, 2.5D faces) | **Allowed.** Group each mark with its measured label into a `PlacedBlock` before placing or connecting it. |
| Data-space polylines and axes inside a chart plot container | **Allowed inside a plot container.** Resolve domain scales (`xScale`, `yScale`) to local coordinates inside an owning plot `PlacedBlock` / `ModuleBlock` with measured tick gutters and `layout.legend`. |
| Single-line canvas title or subtitle outside the connected graph | **Allowed** (`scene.text(..., { textRole: "title" })`; use `textBox` when wrapping applies). |
| Ad hoc `rect + text` card functions or `.split("\n").length` height math | **Avoid.** Breaks on soft line wraps and style changes; use `nodeCard`, `fitCard`, `layout.pill`, or a tested library component. |
| Orphan dashed boundary boxes (`scene.rect(..., { dashed: true })`) around nodes | **Avoid.** Bypasses `child-outside-parent` containment, breaks on `translate()`, and hides obstacles from `Composition`; use `scene.module` or `layout.section`. |
| Floating pixel labels for edges, bars, or cells (`note(x, y, text)` or `text.x -= text.width`) | **Avoid.** Detaches captions from routed segments and causes unmeasured collisions; pass `{ label }` to `scene.connect` / `layout.connectRouted` or group measured labels with their mark. |
| Unbound `scene.arrow([[x1, y1], [x2, y2]])` between addressable blocks | **Avoid.** Breaks Excalidraw dragging and HTML adjacency; use `scene.connect` or `layout.connectRouted(..., { bindings: true })`. |

## Measured cards and text

For cards with titles, optional icons (`iconId`), and bullet or body copy, prefer
`nodeCard(...)` or `layout.node(...)` over hand-built `scene.rect()` + `scene.text()`
+ manual `\n` breaks. On `new Scene({ style: "handwritten" })`, both primitives
measure and wrap titles and bullets with Excalifont metrics (including Cyrillic),
grow card height automatically so wrapped lines never overlap, and group their
elements with a native `bindingTarget` for `layout.row`, `layout.column`,
`layout.section`, `layout.fitPanel`, and `layout.connectRouted`.

By default (`iconLayout: "header"`), an icon sits beside the title in the card
header and bullets start cleanly at the left margin across the full inner width
of the card. Pass `iconLayout: "left-column"` when you want a vertically
centered icon column on the left with the title and wrapped bullets stacked on
the right. Let the card primitive wrap and grow vertically instead of widening
cards, shrinking gaps, or trimming copy by hand to prevent collisions.

```js
import { Scene, layout, nodeCard } from "@locus-forge/locus-draw";

const scene = new Scene({ style: "handwritten", seed: 42 });
const review = nodeCard(scene, {
  id: "review",
  title: "Review change",
  rows: [{ text: "Checks assumptions and verifies guard behavior.", size: 16, minSize: 15, maxLines: 3 }],
  x: 40,
  y: 40,
  width: 300,
  titleSize: 20,
  strict: true,
});
review.frame.backgroundColor = "#e7f1fc";
```

`nodeCard` fits **height** to the chosen `width` (default `320` px); its default
`titleSize` (`17`) and `bulletSize` (`13`, shrinking to `11` under the default
2-line cap) are compact, so pass explicit `titleSize` and `rows` when targeting
document-readable scale. Individual rows in `nodeCard` / `fitCard` accept
`family: 3` (`MONOSPACE`) for metrics, IDs, formulas, paths, and code snippets;
monospace rows are measured with fixed-width monospace metrics and are preserved
even when `new Scene({ style: "handwritten" })` is active. To avoid empty
horizontal slack on short copy, choose a narrower `width` or call
`fitCard({ id, title, rows, metrics: "handwritten" })` without a fixed `width`.

For standalone wrapped text blocks, use `textBox(scene, x, y, text, { width, size })`
(which also defaults to handwritten metrics on a handwritten scene) or `fitText`.
When measuring manually with `measureText(content, options)`, always pass an
options object such as `{ size: 16, metrics: "handwritten" }`.

For structured analytical cards (status headers, setup tables, inset formula
blocks, or discrete gate/progress bars), compose the domain-neutral core
primitives (`divider`, `insetPanel`, `keyValueRow`, `segmentBar`, also available
on `layout.*`):

- `divider(scene, x, y, width, { role, color, dashed, opacity })` — crisp horizontal rule.
- `insetPanel(scene, x, y, width, height, { title, role, color, backgroundColor })` — subtle tinted/bordered inner box for formulas, metric comparisons, or callouts.
- `keyValueRow(scene, x, y, width, label, value, { labelWidth, monospace, valueAlign, role })` — aligned key/value row with measured wrapping and optional monospace values (`family: 3`).
- `segmentBar(scene, x, y, width, filled, total, { role, label, labelPosition })` — discrete progress/gate bar (for example `4/4` segments) fitted strictly inside `width`.

All four return `PlacedBlock` values and attach WeakMap semantic roles for
`t3-adaptive` HTML/SVG + Excalidraw parity without changing `.excalidraw` JSON.
For a complete Locus Draw Library built from these primitives, see
`examples/custom-libraries/experiment-card/`.

## Export a scene and PNG

Call `await scene.export(outDir)` to write `scene.excalidraw`, `scene.png` and `diagnostics.json`.
The default `renderer: "auto"` uses Chrome or Chromium if available and resvg
otherwise. For an explicit choice, pass `renderer: "chromium"` or
`renderer: "resvg"`. Use `chromiumPath` or `CHROMIUM_PATH` to select a browser.
An explicit resvg selection ignores the environment path. It cannot be paired
with `chromiumPath`. Browser startup failure can trigger automatic resvg
export with a warning. Explicit requests and failed scene checks never fall back.

Read `checks.renderer` and `checks.officialRestore` in the diagnostics.
Only Chromium performs official Excalidraw restore and text and binding checks.
Static export preserves the authored scene and uses packaged Excalifont,
Liberation Sans and Cascadia Code. Its SVG outlines text. Unsupported elements,
arrowheads, WebP images, CJK text and emoji require the browser path.
Use Chromium for other characters outside the packaged fonts. Relative
output paths resolve from the working directory. Choose a fresh directory
for each build. You can pass `{ chromiumPath, timeoutMs }` as the second
argument (the browser timeout defaults to 60000 ms).
Use `await scene.export(outDir, { svg: true })` to add `scene.svg` beside
`scene.png`. Draw renders both from the same scene.

Each card groups a frame with its label and uses `.withBindingTarget(frame)`
(`nodeCard` sets this on `card.block`).
`connectRouted(scene, review, build, { from: "bottom", to: "top",
bindings: true })` takes its endpoints from those frames.
Move a card in the source and rerun to calculate the full route. In the saved
scene, dragging a card moves the bound end. The editor controls how its
intermediate points respond. For a [return connection](layout.md#connections-and-routing),
choose the same side on both cards. For a manual path, pass absolute points
in travel order to `scene.line(...)` or `scene.arrow(...)`. Open orthogonal paths
get soft corners by default. Use `roundness: null` to keep every vertex exact,
for example on chart axes.

A raw `scene.text()` element with an explicit `width` (or `w`) has a fixed-width
text box. If a line exceeds it, the editor wraps the text and the build report
gives `TEXT_WIDTH_OVERFLOW`, the element ID, position, measured and allocated
widths. Prefer `nodeCard`, `textBox`, or `fitText` so lines wrap to measured
widths instead of widening boxes or inserting manual `\n` breaks. Text without a
width grows to fit.

## Export self-contained HTML

Use the pure-Node HTML renderer when delivering an interactive HTML/SVG diagram
or rendering inline inside T3 chat without launching Chromium:

- For a zoomable HTML diagram, `new Scene({ target: "html", seed: 42 })`
  leaves the layout width open. Previewing it in chat imposes no canvas width.
  Choose `target: "t3-html"` when designing for the 712 px inline content
  budget. Both HTML targets default to sans-serif metrics and `roughness: 0`.
  Use `style: "handwritten"` with `theme: "sketch"` for roughjs output.
- Enrich existing bindings with `block.withSemanticId({ kind, id, title, role, breadcrumb, kindLabel, statusLabel })`,
  `details`, or the `bindings` render option (using optional adapters
  `bindingsFromFlow(...)`, `bindingsFromC4(...)`, and `bindingsFromTree(...)`
  for `IndentedTreeResult` only); reserve `scene.registerBinding(...)` for new
  targets that lack an automatic binding (re-registering an existing target
  emits `HTML_DUPLICATE_BINDING`). `sequence.interaction`, `flow.swimlane`,
  `flow.band`, and `chart.heatmap` do not ship dedicated `bindingsFrom*`
  adapters; enrich auto-bound targets directly with `details`, or use custom
  composition when full edge, lane, or message inspector metadata is required.
- Call `scene.renderHtml({ theme, bindings, details, foldReflow })` for `{ artifact, diagnostics }`,
  `scene.toHtml({ target: "t3", layout: "split-right", initialSelection, headerMeta, locale })`
  for an HTML string, or `scene.writeHtml(path, { target: "t3" })`.
- Collapsible vertical hierarchies (`layout.indentedTree` and stacked swimlanes using `parentId`)
  reflow vertically by default (`foldReflow: "auto"`), shortening spanning spines/frames and `viewBox`
  without distorting horizontal or radial graphs (pass `foldReflow: "none"` to hide in place).
- Choose `layout: "popover"` for movable, resizable details beside the selection.
  Expand **Connections** to see related nodes. The default `"stacked"` layout
  keeps details below the diagram.
- Use `layout: "split-right"` for master–detail dashboards with a sticky right-hand inspector
  and object search on desktop (automatically stacking below `640px`), `initialSelection` to
  open a default node/edge on load, `headerMeta` for compact monospace source/revision context,
  and `locale: "en" | "ru"` to localize viewer controls.
- Use `addHatchOverlay(scene, rect, { step, pad, color, strokeWidth, opacity, roughness })`
  to add deterministic clipped diagonal hatching across settled, archived, or draft cards.
- Themes: `"t3-adaptive"` (default Light/Dark CSS variables), `"editorial"`, and
  `"sketch"` (`sketchPalette: "adaptive" | "paper"`).
- Card and section titles (`nodeCard`, `layout.section`, `layout.calloutRail`,
  templates, or `scene.text(..., { textRole: "title" })`) render at
  `font-weight: 600` (`.ld-text-title`) while body, note, and monospace code
  rows stay regular weight.
- Objects without `details`, extra `summary`, `sources`, structured inspector
  metadata (`breadcrumb`, `kindLabel`, `statusLabel`), or collapsible tree
  branches remain non-clickable and omit redundant hover tooltips or empty drawers.
- When a host page needs custom outer chrome (tabs, topbars, or a companion
  panel), compose the exported `toHtmlFragment(artifact, { instanceId, target, layout, initialSelection, locale })`
  (packaging `scene.renderHtml()` output) inside a host-owned document instead
  of string-patching `toHtmlDocument()` output.
- Built-in Draw HTML export (`scene.toHtml()`, `scene.writeHtml()`, and
  `toHtmlFragment(artifact, options)` driven by `withSemanticId` /
  `registerBinding` / `details`) is separate from external Locus Map
  `draw-scene-v1` source profiles, which compile scenes into `.locus-map.json`
  for Locus Map; keep Draw authoring on `Scene` + `toHtml()` / `toHtmlFragment()`
  unless explicitly targeting a Locus Map export.

## Reuse an SVG diagram

Call `await scene.export(outDir, { svg: true })` to write the fragment to `scene.svg`.

`scene.embedSvg(path, x, y, width, height)` stores the SVG bytes in the
receiving scene and places an image at `(x, y)`. Use `scene.embedSvgData(bytes, x, y, width, height)` for a buffer. Match the dimensions' ratio
to the SVG's `viewBox`. Repeated placements can each be moved or resized independently. To change the fragment's shapes, arrows,
or text, edit its source or scene, export it again, and rebuild the receiving scene.

For interactive HTML, check `scene.renderHtml()` diagnostics and inspect each embedded image.
Browser-exported SVGs can contain styles and metadata outside the supported HTML subset.
If `HTML_INVALID_IMAGE` appears, regenerate a supported fragment with `{ renderer: "resvg", svg: true }`
to outline the text, or embed a PNG. Use the last two `viewBox` numbers for width and height.
The origin can be negative.

## Declare nodes and relationships

Declare the nodes before connecting them with `graph.edge`. Call `graph.layout()` and `graph.assertHealthy()` before writing the scene.

IDs connect declarations; labels explain them to the reader. Change a visible
title without changing its ID when identity is unchanged. Declare meaningful edge
IDs when you need to refer to an edge later. Use an action and object such as
“Submits order” or “Reads customer record”, rather than a generic “Uses”.
`from`/`to` establish direction; a visual direction hint does not reverse meaning.
For component diagrams, name modules and explain responsibility. For process
diagrams, name actions and explain results. An actor is not a decision diamond.

The same relationship has genre-specific field names:

| API | Relationship declaration | Visible text |
| --- | --- | --- |
| Named graph | `graph.edge("api", "worker", { id: "submit", label: "Submits order" })` | `label` |
| Strict C4 | `relationships: [{ id: "submit", from: "api", to: "worker", description: "Submits order", technology: "HTTPS" }]` | `description` and optional `technology` |
| Band flow | `edges: [{ from: "accept", to: "process", label: "Accepted", kind: "primary" }]` | `label`; `kind` has band-specific semantics |
| Swimlane | `transitions: [{ id: "handoff", from: "accept", to: "process", label: "Accepted" }]` | `label` |
| Sequence | `messages: [{ id: "request", from: "api", to: "worker", label: "Process order", kind: "call" }]` | `label`; array order is temporal order |

These rows are fragments for their respective specs, not interchangeable schemas.
Do not transfer an edge `kind` across genres without checking its meaning.

## Where nodes go

For a new directed scene, let the main path grow down the page. If a fixed
template would wrap it or hide a handoff, use [custom composition](layout.md#custom-composition).

For `diagram.flow`, insertion order determines the default left-to-right row.
`graph.row("name", [ids])` declares explicit rows in call order. Every node should
appear once; omitted nodes are appended in an extra row. `two-row-flow` splits
insertion order into two halves when explicit rows are absent. It does not infer
stages, dependencies, or optimal positions from the edges. Changing an edge's
`direction` changes connector routing, not the node layout.

The engine measures cards, positions them within those rows, and resolves
overlaps. Its graph router chooses direct or outer paths; use `lane: "outer"`
only for a meaningful secondary route. Feedback and provenance edges are dashed
by default. This path does not promise arbitrary obstacle-free graph routing or
native connectors that follow every manual move. Inspect the rendered result.

The fixed positions in `c4.container` belong only to that template.
For a manual C4 view, [position each handoff](layout.md#custom-composition).
The sequence template lays out
participants and message order, swimlane places activities by ownership and flow,
and band wraps lane/stage cells into bands. Authors supply semantic order and
membership, not pixel coordinates. For hierarchies and long processes, describe
the tree as data and choose a layout for the reader. The automatic planner
keeps a top-down reading direction; see
[tree specifications](layout.md#tree-layout-and-data-only-specs).
Place measured cards, set ports and route clear connections.
When placing a label on a routed segment, measure the text and allow enough
clearance to keep the label near the line.

Some older graph types expose unsupported knobs. In `diagram.flow`, edge
`labelOffset` is ignored, node `body`/`text` are not applied per node, and
`overrides.lanes` does not place rows. Use `bullets` for node body text, the
row APIs above, and engine-owned label placement.

## Build, inspect, and regenerate

For strict templates, pass the selected style alongside options such as `seed: 42`
to `buildDiagramSpec`, inspect `ok`
and `diagnostics`, then call `await result.scene.export(outDir)` on success. For a named graph, call
`layout()` and `assertHealthy()` before `scene.write(...)`. These checks have
different coverage; success is not proof that a reader understands the diagram.

Open the scene in Excalidraw and inspect labels, crossings, clipping, and
reading order. Use `await scene.export(outDir)` on the authored `Scene` to regenerate both files.

When the diagram follows data, let the script read the data file and write one
scene per input, as the [tree script](layout.md#build-a-tree-from-data)
does. Run it again when the data changes.

Keep the JavaScript source as the authored truth. Regeneration uses that source and
does not merge manual canvas edits back into it. A hand-edited scene can be kept
as a separate presentation artifact; there is no general scene-to-model
round-trip. C4 and sequence template arrows are editable but unbound; swimlane
and band connectors have native bindings. Do not promise identical edit behavior
for every authoring layer.
