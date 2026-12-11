# JavaScript/TypeScript authoring

Write a JavaScript ES module (`.mjs`) or a TypeScript file (`.ts`) that imports
the public Draw API from `@locus-forge/locus-draw`. The script writes an
editable `.excalidraw` scene. Use [package setup](runtime.md#install-draw) to
install Draw locally, or [projects without local `node_modules`](runtime.md#projects-without-local-node_modules)
when running `.mjs` scripts against a global installation.

## Choose the API by meaning

| What the reader needs | API | Limits & boundaries | Excalidraw arrows | HTML inspector bindings |
| --- | --- | --- | --- | --- |
| Internal containers and dependencies | `buildDiagramSpec({ template: "c4.container", ... })` | 1 system, 2–6 containers, ≤8 relationships (unique unordered pairs). Fixed left-aligned cards and label placement. | Editable, **unbound** | Auto-registered (system, containers, relationships) + `bindingsFromC4` |
| Ordered calls, handoffs, and returns | `buildDiagramSpec({ template: "sequence.interaction", ... })` | 2–6 participants, 1–18 messages (including self-messages), 0–12 right-rail notes, 0–8 `phases` dividers; warns (`LOW_READABILITY_SCALE`) when authored 13 px message or 12 px note labels scale below 9.5 px at 1280 px against the fitted HTML/SVG frame (live scene / `toObject()` / `toSnapshot()`; reloaded raw JSON uses the generic content-bounds check); no native concurrency, alternatives, or loops. | Editable, **unbound** | No dedicated adapter (participants auto-bind via `nodeCard`; no message/note/phase bindings) |
| Horizontal owner-handoff DAG | `buildDiagramSpec({ template: "flow.swimlane", ... })` | Acyclic, 2–5 horizontal owner rows, 2–16 activities, 1–24 transitions. | Native **bound** | No dedicated adapter (activities auto-bind via `nodeCard`; no transition/lane bindings) |
| Lanes across ordered stages, wrapping or feedback | `buildDiagramSpec({ template: "flow.band", ... })` | 2–6 lanes, 1–12 stages, 1–28 nodes, ≤40 edges, ≤3 bands; `primary` edges acyclic (`feedback` for cycles); engine owns sizing/wrapping. | Native **bound** | No dedicated adapter (automatic bindings for rectangular cards only; no edge/lane bindings) |
| Numeric measurements by row and column | [Heatmap template](js/type-heatmap.md) (`chart.heatmap`) | Rectangular finite numeric/`null` matrix, unique row/column names; derives positions, fills, and numeric legend. | None (matrix cells) | None (no adapter or auto-bindings) |
| A small named graph outside these templates | `diagram.flow(scene, ...)` (alias `graphFlow`) | Measured rows (explicit or auto-split), not a general graph solver. | Editable, **unbound** | Auto-registered (nodes, notes, edges) + `bindingsFromFlow` |
| A hierarchy or a long wrapped process | `layout.tree`, `layout.processFlow` | Same tree data; choose reading direction and whether to wrap (`layout.processFlow` requires `iconId` on every node). | Soft connectors | Icon cards auto-bind via `nodeCard` (iconless `layout.tree` pills need explicit bindings); enrich via `withSemanticId`, `bindings`, or `details` |
| An annotated repository or directory tree | [File tree](js/type-file-tree.md) (`layout.indentedTree` + `layout.calloutRail`) | Native folder/file glyphs, collapsible `parentId` reflow, and callout cards; use [windowed badges](common-cases.md#windowed-walkthrough-with-numbered-badges) for dense trees. | Bound callout leaders by default when anchor has a binding target | Auto-registered (rows + callout areas) + `bindingsFromTree` (`IndentedTreeResult` only) |
| Domain-specific cards or reusable visual grammars | Explicit JS/TS imports from a `library.json` library + `Scene` + `layout.*` | Portable `PlacedBlock` components, frozen themes, and icon packs (checkout examples: `examples/custom-libraries/experiment-card/`, `examples/custom-libraries/prioritized-gantt/`). | Native **bound** via `connectRouted(..., { bindings: true })` on valid endpoint frames | `block.withSemanticId(...)` (blocks) or `scene.registerBinding(...)` (new targets) for `parentId`, `breadcrumb`, `kindLabel`, `statusLabel` |
| Vertical owner columns, nested sections, or editable redraw | `Scene` + `nodeCard` + `layout.*` (e.g. [vertical owner columns](js/type-swimlane.md)) | Explicit composition; full control over card widths, sections, and typography; some advanced geometry remains caller-controlled. | Native **bound** via `connectRouted(..., { bindings: true })` on valid endpoint frames | `nodeCard` auto-bindings (enrich via `withSemanticId` / `bindings` / `details`); `scene.registerBinding(...)` for new targets |
| Larger graphs needing automatic placement or routing | `@locus-forge/locus-draw/graph-layout` (`layoutGraph`, `layoutComponent`, `layoutSequence`) | Returns renderer-independent geometry keyed by ID plus diagnostics (no `Scene`). `layoutGraph` takes measured nodes and needs an initialized runtime (optional Graphviz/libavoid peers) unless positions/routes are complete; `layoutComponent` and `layoutSequence` are engine-free. | Caller draws arrows in target `Scene` or renderer | Caller attaches bindings in the receiving `Scene` |

- **Strict templates vs custom composition and libraries:** Strict templates and
  `diagram.flow` (`graphFlow`) have no custom component injection point and do
  not accept `library.json` components. Check [semantic templates](semantic-templates.md)
  for full field schemas, character/depth limits, and example specs. Switch to
  [custom composition](javascript-layout.md) (or a `library.json` library with
  explicit imports, `Scene`, and `layout.*`) for domain-specific cards, centered
  C4 cards and near-line labels ([view guide](views.md)), vertical owner
  columns, or fixed card widths that make a staged process hard to read.
- **HTML bindings vs inspector content:** A basic binding alone does not open an
  inspector drawer: supply `details`, an extra `summary`, `sources`, or
  structured metadata (`breadcrumb`, `kindLabel`, `statusLabel`) to open the
  drawer (a `parentId` branch without inspector content only toggles its
  descendants on click). `c4.container`, `diagram.flow`, `layout.indentedTree`,
  `layout.calloutRail`, and `nodeCard` auto-register bindings on `scene`;
  `bindingsFromC4`, `bindingsFromFlow`, and `bindingsFromTree` return optional
  `SceneBinding[]` arrays for the `bindings` render option. To enrich an
  already auto-bound target (including sequence participants or swimlane
  activities), pass `details`, `bindings`, or `block.withSemanticId(...)`;
  reserve `scene.registerBinding(...)` for **new** targets that lack an
  automatic binding (calling it twice for the same target emits
  `HTML_DUPLICATE_BINDING`), or use custom composition when full edge, lane,
  message, or non-rectangular node inspector metadata is required.
- **When a graph outgrows `c4.container` or `diagram.flow`:** For a small named
  graph, start with the [shop starter](../assets/examples/minimal.mjs) and the
  declarations below. Because `diagram.flow` (`graphFlow`) lays out explicit or
  auto-split rows without a general graph solver, split larger graphs into
  focused views or compute renderer-independent geometry via
  `@locus-forge/locus-draw/graph-layout` (`layoutGraph` with
  `createLayoutRuntime()` from `@locus-forge/locus-draw/graph-layout/engines`
  and optional `@hpcc-js/wasm-graphviz` / `libavoid-js` peers—complete
  `positions` bypass Graphviz and complete `routes` bypass libavoid—or
  engine-free `layoutComponent` for caller-supplied hierarchies and
  `layoutSequence` for ordered interactions) before drawing onto a `Scene`.
- **Nested sections, trees, and bound connectors:** Read
  [composition and layout](javascript-layout.md) for `layout.section`, trees,
  and `connectRouted(..., { bindings: true })` (which requires each endpoint
  block to expose an unrotated `rectangle`, `ellipse`, or `diamond` via
  `.withBindingTarget(frame)` whose bounds match the block's bounds—keep inner
  chrome and badges inside `frame`).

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

Copy [review-build.mjs](../assets/common-cases/review-build.mjs) into a project
with Draw installed to see the minimal export and bound-connector lifecycle
(use `nodeCard` above for text-heavy cards). Set `CHROMIUM_PATH` to a local
Chrome or Chromium executable.

```sh
node review-build.mjs out/review-build
```

The script ends with `await scene.export(outDir)`. The new directory contains
[scene.excalidraw](../assets/common-cases/review-build.excalidraw),
[scene.png](../assets/common-cases/review-build.png) and `diagnostics.json`.
The package supplies the official Excalidraw renderer and fonts. Relative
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
intermediate points respond. For a precise manual path, pass absolute points
in travel order to `scene.line(...)` or `scene.arrow(...)`.

A raw `scene.text()` element with an explicit `width` (or `w`) has a fixed-width
text box. If a line exceeds it, the editor wraps the text and the build report
gives `TEXT_WIDTH_OVERFLOW`, the element ID, position, measured and allocated
widths. Prefer `nodeCard`, `textBox`, or `fitText` so lines wrap to measured
widths instead of widening boxes or inserting manual `\n` breaks. Text without a
width grows to fit.

## Export self-contained HTML

Use the pure-Node HTML renderer when delivering an interactive HTML/SVG diagram
or rendering inline inside T3 chat without launching Chromium:

- Construct `new Scene({ target: "t3-html", seed: 42 })` to enable the 712 px
  T3 width budget, crisp sans-serif metrics, and `roughness: 0` defaults (or
  keep `style: "handwritten"` with `theme: "sketch"` for roughjs output).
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

## Separate data, rendering, and HTML chrome

Keep editable diagram facts small and readable by separating **domain data**,
**scene rendering/components**, and **HTML viewer chrome**. Place code on the
lowest tier that solves the task:

| Tier | Where code lives | What belongs there | When to choose it |
| --- | --- | --- | --- |
| **1. Built-in Draw** | `@locus-forge/locus-draw` | `buildDiagramSpec`, `layout.*` (`horizontalTree`, `wbsTree`, `indentedTaskTree`, `indentedTree`, `calloutRail`, `section`), `nodeCard`, core primitives (`divider`, `insetPanel`, `keyValueRow`, `segmentBar`, `addHatchOverlay`), `locus-draw tree-spec`, and `scene.toHtml(...)` / `toHtmlFragment(...)`. | **Default first choice.** Covers most diagrams without bespoke card geometry or custom HTML/CSS/JS. |
| **2. Shared Draw Library** | `<repo>/.locus/draw/library/library.json` (project) or `~/.locus-draw/library/library.json` (user) | Reusable `PlacedBlock` components (`components/*.mjs`), theme tokens and exported HTML option presets (`themes/*.mjs`), icon packs (`packs/*`), and domain `SKILL.md`. | Promote once **≥ 2 diagrams** or **≥ 2 repositories** share the same card grammar or theme (see [settings](settings.md#choose-the-scope-and-values)). |
| **3. Diagram-local companions** | Beside the diagram (`<name>.data.json`, `<name>.mjs`, optional `<name>.render.mjs`, `<name>.css`, `<name>.client.js`) | Facts in `<name>.data.json`, a thin build entrypoint in `<name>.mjs`, bespoke scene assembly in `<name>.render.mjs`, and host-shell CSS/JS wrapped around `toHtmlFragment(...)`. | A **single** bespoke diagram whose data changes repeatedly or whose custom layout outgrows a short script. |

**Split rules and thresholds:**

- **Living or repeatedly updated data** (status boards, roadmaps, registries,
  inventories, experiment logs): store facts in `<name>.data.json` from the
  start (or use an owning CLI such as `locus-draw tree-spec` / `locus owner board`)
  so content updates never touch rendering code. Use `<name>.data.mjs` (pure
  exported object, zero logic) only when multiline Markdown or comments are
  genuinely needed.
- **Static one-off diagrams:** a single `<name>.mjs` file is fine up to
  **150 nonblank lines** (inline data ≤ 60 lines, zero inline `<style>`/`<script>`
  strings, and zero `html.replace(...)`). Split once the file exceeds **150
  nonblank lines**, or earlier when a second diagram reuses the component or
  custom HTML chrome is needed.
- **Keep the entrypoint thin:** after splitting, keep `<name>.mjs` around
  **15–50 lines** (reading data, calling the renderer, and writing outputs).
  Content-only updates edit `<name>.data.json` and re-run `<name>.mjs` without
  modifying `<name>.render.mjs`, CSS, or client scripts.
- **No document-string patching:** never embed large `<style>` or `<script>`
  template strings in a data script and never patch `toHtmlDocument()` output
  with `html.replace("</style>" | "</body>", ...)`. Use Draw's built-in viewer
  options first, or wrap `toHtmlFragment()` inside a dedicated host shell.

```js
// roadmap.mjs — thin entrypoint (data lives in roadmap.data.json)
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildRoadmapScene } from "./roadmap.render.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(readFileSync(resolve(here, "roadmap.data.json"), "utf8"));
const { scene, details } = buildRoadmapScene(data);

scene.writeHtml(resolve(here, "roadmap.html"), {
  id: data.id,
  title: data.title,
  theme: "t3-adaptive",
  target: "t3",
  layout: "split-right",
  locale: data.locale ?? "en",
  headerMeta: data.headerMeta,
  initialSelection: data.initialSelection,
  details,
});
```

## Reuse an SVG diagram

Copy [fragment.puml](../assets/examples/svg-reuse/fragment.puml) and
[reuse.mjs](../assets/examples/svg-reuse/reuse.mjs) into your project.
With Draw and PlantUML installed and `CHROMIUM_PATH` set, run:

```sh
npx --no-install locus-draw build --source fragment.puml --style handwritten --out-dir out/fragment --svg
node reuse.mjs out/fragment/fragment.svg out/reuse
```

`scene.embedSvg(path, x, y, width, height)` stores the SVG bytes in the
receiving scene and places an image at `(x, y)`. Match the dimensions' ratio
to the SVG's `viewBox`. The script places the same SVG twice. Each image can
be moved or resized independently. To change the fragment's shapes, arrows,
or text, edit its source or scene, export it again, and rebuild the receiving scene.

| Diagram | Files |
| --- | --- |
| Request flow | [SVG](../assets/examples/svg-reuse/fragment.svg) · [Editable scene](../assets/examples/svg-reuse/fragment.excalidraw) · [PNG](../assets/examples/svg-reuse/fragment.png) |
| Two placements | [SVG](../assets/examples/svg-reuse/reuse.svg) · [Editable scene](../assets/examples/svg-reuse/reuse.excalidraw) · [PNG](../assets/examples/svg-reuse/reuse.png) |

## Choose the appearance

Resolve the style using [settings precedence](settings.md#apply-the-skill-recommendations).
With no style preference or explicit override, use handwritten Excalifont:

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene({ style: "handwritten" });
```

For a template, pass `buildDiagramSpec(spec, { style: "handwritten" })`.
Apply the selected style when adapting a starter or catalog example, even if
its original constructor omits it. The preset uses Excalifont and preserves
the drawing's fills. Constructors do not read
profiles. `style: "default"` disables the preset but does not select a plain
font: `scene.text()` still defaults to Excalifont. For a configured or requested
plain appearance, use `style: "default"`, pass `family: 2` to every text call,
and use clean shapes as described below. If a template fixes its own typography,
use `Scene` composition to honor the font choice before measuring the layout.
For other selected appearances, customize the script below. A PlantUML `.iuml`
file cannot style a JS scene directly; reproduce the requested appearance in JS.

With `Scene`, choose typography, card appearance and connector appearance
independently. Use one set of settings for the diagram and override individual
elements where their role calls for it. Keep the node IDs and edge directions.

| What to style | How |
| --- | --- |
| Text | Pass `family: EXCALIFONT` to `scene.text()` for Excalidraw's hand-drawn typeface, `family: 2` for sans serif, or `family: 3` (`MONOSPACE`) for code, paths, IDs, and formulas (preserved even on `style: "handwritten"` scenes). Pass `textRole: "title"` for custom HTML/SVG headings (`font-weight: 600`). |
| Card | Prefer `nodeCard()` for text cards and adjust `card.frame` (`backgroundColor`, `strokeColor`, `roughness`). For custom frames, pass `color`, `strokeWidth`, `dashed`, `backgroundColor`, `roughness`, and `cornerRadius` to `scene.rect()`. |
| Connector | Pass `color`, `strokeWidth`, `dashed`, and the desired `path` to `layout.connectRouted()`. Set `roughness` on the returned `arrow`. Use dashes consistently where they indicate a different kind of relation. |

**Readable scale.** For fixed document images, 950–1400 px width with
26–34 px titles, 18–22 px card titles, 15–18 px body text and 14–15 px edge labels
is a starting point (see [C4 component](../assets/types/c4-component/draw-code.mjs)).
Check the actual display size; change spacing/type or stack sections only when
that preserves the request, and agree a required split. For a pannable canvas,
keep text readable at working zoom and let the canvas grow in both dimensions
without stacking or splitting requested adjacent groups.

For a PlantUML-like appearance, start with clean strokes (`roughness = 0`)
and the [visual grammar of the view](views.md). Excalifont can change the
typeface while preserving the shapes and layout. On custom C4 cards, use
`scene.text()` with `align: "center"` and the measured inner card width.
Use [the layout connectors](javascript-layout.md#connections-and-routing) for
soft connectors by default: straight runs, shallow curves between clear offset
ports, and softly rounded bends on orthogonal corridors and tree forks
(`layout.tree`, `layout.horizontalTree`, `layout.indentedTree`). Use
`scene.arrow()` with `roundness: { type: 2 }` only when explicit waypoints are
required.

## Declare nodes and relationships

Copy the [shop starter](../assets/examples/minimal.mjs) into a project with Draw
installed. Keep the source name `diagram.mjs` or use `diagram.ts` if the project
uses TypeScript. The argument sets the output path.

```sh
# JavaScript ES module
node diagram.mjs out/shop-context.excalidraw

# TypeScript in a project with tsx installed
npx --no-install tsx diagram.ts out/shop-context.excalidraw
```

The starter declares two named nodes in one row and connects the customer to
the shop. The [PNG](../assets/examples/minimal-js.png) shows
the scene after export. Its [legacy PlantUML counterpart](../assets/examples/minimal.puml)
uses the same nodes and relation and carries element details and citations.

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

Strict templates own their geometry: C4 uses a bounded grid, sequence lays out
participants and message order, swimlane places activities by ownership and flow,
and band wraps lane/stage cells into bands. Authors supply semantic order and
membership, not pixel coordinates. For hierarchies and long processes, describe
the tree as data and choose a layout for the reader. The automatic planner
keeps a top-down reading direction; see
[tree specifications](javascript-layout.md#tree-layout-and-data-only-specs).
For explicit sections and rows, use the
[grid with half-steps](javascript-layout.md#grid-with-half-steps). Place
cards from their measured content, then set ports and route clear connections.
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
scene per input, as the [tree script](javascript-layout.md#typescript-path)
does. Run it again when the data changes.

Keep the JS/TS source as the authored truth. Regeneration uses that source and
does not merge manual canvas edits back into it. A hand-edited scene can be kept
as a separate presentation artifact; there is no general scene-to-model
round-trip. C4 and sequence template arrows are editable but unbound; swimlane
and band connectors have native bindings. Do not promise identical edit behavior
for every authoring layer.
