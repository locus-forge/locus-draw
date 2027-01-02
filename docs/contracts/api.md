---
title: API reference
type: overview
status: active
updated: "2027-01-02T03:36:02Z"
source_commit: "549d34a847fc"
update_event: "sync"
context: "changes=L files=23"
description: "Defines drawing, composition, graph and layout APIs."
---

# API Reference

Start with a `.mjs` module. Pass a JavaScript object to `buildDiagramSpec`
when a [strict template](semantic-templates.md) fits. Use a named graph for
small system views or custom composition for precise placement. The same
APIs include TypeScript declarations. See [JavaScript authoring](../guides/javascript-authoring.md)
for the complete workflow.

## Imports

Import the symbols your module uses from the package root.

```js
import {
  AssetRegistry, Scene, buildDiagramSpec, diagram, layout,
  BLUE, GRAY, GREEN, LIGHT_GRAY, RED, TextStyle,
} from "@locus-forge/locus-draw";
```

## Layer Guide

- `buildDiagramSpec` accepts `c4.container`, `sequence.interaction`,
  `flow.swimlane`, `flow.band` and `chart.heatmap`.
- `diagram.flow` composes small architecture and system-flow graphs.
- `layout.node`, `layout.row`, `layout.column`, `layout.section` and
  `layout.connect` provide named blocks for custom views and redraws.
- `Scene` supplies individual shapes, lines, images and labels.
- The [CLI](package.md#commands) accepts existing tree or semantic redraw data
  through `tree-spec` and `semantic-redraw-spec`.

Use camelCase names for new code. Existing callers can keep aliases such
as `graphFlow`, `graph_flow`, `node_card`, `fit_text`, `layout.fit_panel`
and `layout.process_flow`.

## Scene

`new Scene({ seed: 7, target: "excalidraw", assetRegistry: null, background: "#ffffff" })`
(pass `target: "t3-html"` for a 712 px T3 width budget, clean sans-serif metrics, and crisp `roughness: 0` defaults).

Core primitives:

- `scene.rect(x, y, w, h, { color: BLUE, strokeWidth: 2, dashed: false })`
- `scene.ellipse(x, y, w, h, { color: BLUE, strokeWidth: 2 })`
- `scene.line(points, { color: BLUE, strokeWidth: 2, dashed: false })`
- `scene.arrow(points, { color: BLUE, strokeWidth: 2, dashed: false })`
- `scene.text(x, y, content, { size: 18, color: BLUE, width, family, align: "left", valign: "top", style, textRole, role })` — when `style: "handwritten"` is active on `Scene`, non-monospace text defaults to `EXCALIFONT` (`5`), while explicit monospace families (`family: 3` / `MONOSPACE`, or `8`) are preserved. `textRole` (`"title" | "body" | "note" | "code"`) and `role` (`ColorRole`) are stored only in WeakMap HTML metadata and never alter `.excalidraw` JSON.

For lines and arrows, supply absolute points from start to end. Draw rounds
open orthogonal paths locally, limiting each bend to half the shorter adjacent
segment. Use `cornerRadius` to set the maximum (default 18). Set it to zero
or pass `roundness: null` for exact vertices. Explicit `roundness` takes
precedence. The native spline (`{ type: 2 }`) passes through the vertices and
can extend beyond them. Closed outlines and diagonal paths keep their points.

SVG and bundled assets:

- `scene.embedSvg(path, x, y, w, h)`
- `scene.placeAsset(iconId, x, y, size, { registry, tint })`
- `scene.placeAssetRect(iconId, x, y, w, h, { registry, tint })`

Serialization:

- `scene.toObject()`
- `scene.toJson({ indent: 2 })`
- `scene.write(path)` writes an editable scene directly.
- `await scene.export(outDir, options?)` writes the scene, PNG and diagnostics to a new directory. Pass `{ svg: true }` for an additional SVG. The default uses Chromium when available and resvg otherwise. See [renderer selection and limits](package.md#runtime-tools-and-image-export).
- `scene.renderHtml(options?)` compiles the current `Scene` in pure Node into `{ artifact, diagnostics }` (`HtmlDiagramArtifact`) without launching Chromium.
- `scene.toHtml(options?)` renders and packages self-contained HTML via `toHtmlDocument(...)`.
- `scene.writeHtml(path, options?)` writes self-contained HTML synchronously and returns the render result.

Grouping, bounds, overlays, and semantic bindings:

- `scene.bounds(elements?)` — bounds of the passed elements, or of the whole scene when omitted
- `scene.group(elements)` — returns a `PlacedBlock`; call `.withSemanticId(meta)` and `.withBindingTarget(element)` to attach HTML metadata (including optional `breadcrumb`, `kindLabel`, and `statusLabel`) without altering `.excalidraw` JSON.
- `addHatchOverlay(scene, rect, { step: 10, pad: 4, color: "#94a3b8", strokeWidth: 1, opacity: 40, roughness: 0, direction: "/", group: false })` — pure, deterministic diagonal hatching lines clipped strictly inside a rectangle (`Bounds`, `PlacedBlock`, `ElementLike`, or `{ x, y, width, height }` / `{ x, y, w, h }`), useful for settled, archived, or draft cards. Also available as `layout.addHatchOverlay(...)`.
- Analytical card primitives (exported at root and under `layout.*`; return `PlacedBlock` with WeakMap `mergeElementMeta` roles for `t3-adaptive` HTML/SVG + Excalidraw parity):
  - `divider(scene, x, y, width, { color, role, strokeWidth, dashed, strokeStyle, opacity, roughness })` — crisp horizontal rule across `[x, x + width]` at `y`.
  - `insetPanel(scene, x, y, width, height, { color, backgroundColor, role, title, titleSize, titleRole, cornerRadius, paddingX, paddingY, group })` — subtle tinted/bordered inner box (with `.withBindingTarget(rect)`) for formulas, metric comparisons, or callouts.
  - `keyValueRow(scene, x, y, width, label, value, { labelWidth, gap, fontSize, monospace, valueAlign, labelRole, valueRole, role, maxLines, group })` — aligned key/value row with measured wrapping and optional monospace value (`monospace: true` or `valueFamily: MONOSPACE`, preserving fixed-width metrics even on handwritten scenes).
  - `segmentBar(scene, x, y, width, filled, total, { height, gap, role, filledColor, emptyColor, emptyRole, label, labelPosition, labelSize, group })` — discrete progress/gate bar (`filled` of `total` segments) with optional inline monospace label fitted strictly inside `[x, x + width]`.

### HTML Rendering (`@locus-forge/locus-draw/html`)

```ts
import {
  renderSceneHtml,
  compileSvgHtmlArtifact,
  toHtmlFragment,
  toHtmlDocument,
  bindingsFromFlow,
  bindingsFromC4,
  bindingsFromTree,
  assertSafeRenderedSvg,
  renderSafeCommonMark,
} from "@locus-forge/locus-draw/html";
```

- External SVG artifacts: `compileSvgHtmlArtifact(input)` compiles one or more sanitized external `<svg>` pages with box or path hit overlays (`ExternalSvgArtifactInput`), semantic bindings, adjacency, and CommonMark details into an `HtmlRenderResult` (`{ artifact, diagnostics }`) ready for `toHtmlDocument(...)` or `toHtmlFragment(...)`. `assertSafeRenderedSvg(svg)` validates SVG markup against the safe tag/attribute subset and `renderSafeCommonMark(markdown)` renders sanitized CommonMark HTML.

- Themes: `"t3-adaptive"` (default for `renderSceneHtml`), `"editorial"` (default for `compileSvgHtmlArtifact`), and `"sketch"` (`sketchPalette: "adaptive" | "paper"`).
- Packaging targets: `"t3"` (compact responsive container for inline chat), `"standalone"` (complete document with theme toggle), and `"embed"` (inert embed fragment).
- The default `layout: "stacked"` shows details below the diagram. Choose `layout: "split-right"` for a searchable inspector beside the canvas. It stacks below the canvas at 640 px and narrower.
- Choose `layout: "popover"` to open details near the selected object. Drag the header to uncover another node or resize the window at its edges or corners. The viewer keeps the chosen width when you select another object. Expand **Connections** to see neighboring nodes by title. Click outside or press Escape to dismiss the window.
- Packaging options: `initialSelection` (`{ kind: "node" | "edge" | "area"; id: string } | string`) auto-selects and opens an object's details on initial load; `headerMeta` renders a compact monospace metadata pill in the document header (`standalone`) or top meta bar (`t3` / fragment); `locale: "en" | "ru"` (default `"en"`) localizes built-in viewer UI controls, legend labels, search placeholder, empty state, and inspector actions.
- Semantic details (`details` with `summary`, `detailsFormat: "commonmark-v1"`, `sources`, and optional structured header metadata `breadcrumb`, `kindLabel`, `statusLabel` on bindings or details) and tree folder branches (`parentId`) enable shape-matched hit targets, keyboard navigation, hover neighbor highlights, inspector drawers, and branch folding only where applicable.
- Bindings may carry `content` with `summary`, `details`, `detailsFormat`, `code`, `tags` and `links`. A matching entry in the render-time `details` array overrides only the supplied fields. A link is a `{ label, href }` pair with an HTTPS URL without credentials or a local fragment such as `#notes`. The viewer escapes labels and filters invalid links when packaging the page.
- The toolbar provides zoom controls, a live percentage, Fit, actual size and the theme switch. Nested branches also get a button that collapses or expands their owners while leaving the first level visible.
- Pinch or roll the wheel with Ctrl, Command or Alt to zoom around the pointer. Use `+`, `-` and `0` in the active diagram. Zoom works when browser storage is unavailable, but the viewer cannot restore it on reload.
- Fold controls and reflow (`foldReflow: "auto" | "vertical" | "horizontal" | "top-down" | "none"`, default `"auto"` on `RenderHtmlOptions`):
  - For left-to-right branch owners (all direct children to the right of the node) and top-down column-tree branch owners (all direct children strictly below with bottom-port clearance and disjoint horizontal sibling bands), interactive HTML renders accessible per-node Ø20 chevron buttons (`<g class="ld-fold-controls">`, `role="button"`, `aria-expanded`, localized `aria-label`, `r=14` hit circle) centred on port `P` (`(node.x + node.width + 18, node.y + node.height / 2)` with `<`/`>` chevrons for horizontal trees; `(node.x + node.width / 2, node.y + node.height + 18)` with `^`/`v` chevrons for top-down column trees). Each button moves with its owner in every reflow mode.
  - In every mode, folding hides each connector that leads to a hidden node, including connectors drawn without a semantic binding, and a stem whose owner is hidden. A connector path that starts with its parent's stem (as in `layout.mindMap`, horizontal or vertical) keeps that stem when a reflow re-routes it; it disappears with the children when its parent folds.
  - Automatic horizontal and top-down reflow is skipped when any link joins tree nodes outside a parent-child pair; folded branches then hide in place.
  - Automatically compacts collapsed `.ld-folded` subtrees in vertically separable stacked layouts (indented trees, vertical roadmaps, collapsible swimlanes), left-to-right horizontal trees, and top-down column trees (shrinking each collapsed subtree's band to the node's own height or width with zero leftover dead space, packing sibling branches tightly with their authored gaps, re-centering ancestors over their visible children, keeping stems attached to their nodes, re-routing edges touching moved nodes as axis-tangent cubic curves from `P` to each child's incoming midpoint, shrinking the SVG `viewBox` width/height, auto-hiding edges attached to folded nodes, and restoring exact coordinates on expand while leaving multi-column, bidirectional, and radial graphs untouched).
- Card and section titles (`nodeCard`, `layout.section`, `layout.panel`, `layout.calloutRail`, templates, and `scene.text(..., { textRole: "title" })`) render with `font-weight="600"` and `.ld-text-title`, while ordinary body, note, badge, and monospace code text stay regular weight without altering `.excalidraw` JSON.

## GraphSpec / diagram.flow

Use `diagram.flow(scene, spec?)` for architecture and system-flow diagrams where
the source should be named and compact. It is an orchestration layer over
`nodeCard`, `avoidOverlap`, and `validateDiagram`, not a generic graph solver.

### Minimal flow

```ts
const scene = new Scene({ seed: 42 });
const g = diagram.flow(scene, {
  title: "Service request flow",
  defaults: { layout: { preset: "lr-flow" }, node: { strict: true } },
});

g.node("intake", {
  title: "intake_document_request",
  bullets: ["normalizes payload"],
});
g.node("route", {
  title: "route_to_shelf",
  bullets: ["selects shelf by size"],
});
g.edge("intake", "route", { label: "request" });
g.note("openQuestions", {
  title: "Open questions",
  bullets: ["confirm timeout policy"],
}).attachTo("route", { side: "bottom" });

g.layout();
g.assertHealthy();
scene.write("diagram.excalidraw");
```

### Tuned flow

Add explicit widths, row order, edge label policy, or manual overrides only when
the minimal defaults do not give a readable result.

```ts
const g = diagram.flow(scene, {
  title: "Document publishing - one release pass",
  defaults: {
    node: { width: 300, strict: true },
    edge: { label: { width: 160, maxLines: 2, overflow: "ellipsis" } },
    layout: { preset: "two-row-flow", columnGap: 84, rowGap: 104 },
  },
});

g.node("draftStore", { title: "DraftStore", bullets: ["per author / folder"] });
g.node("publishDocument", {
  title: "publish_document_with_optional_review",
  role: "changed",
  bullets: ["PUBLISH -> queue review", "max_pages_per_batch"],
});
g.row("check", ["draftStore"]);
g.row("release", ["publishDocument"]);
g.edge("draftStore", "publishDocument", { label: "PUBLISH request", direction: "top-down" });
g.note("publishOnly", { title: "PUBLISH-only", bullets: ["HOLD skips review"] })
  .attachTo("publishDocument", { side: "bottom" });
g.annotation("annotation", {
  items: [
    { text: "normal flow", role: "default" },
    { text: "changed integration", role: "changed" },
    { text: "deployment", role: "risk" },
    { text: "notes and audit", role: "note" },
  ],
});
g.applyOverrides({ nodes: { approveBatch: { width: 340 } } });

g.layout();
g.assertHealthy();
scene.write("diagram.excalidraw");
```

Data-only specs are also supported:

```ts
diagram.flow(scene, {
  layout: { preset: "two-row-flow" },
  nodes: {
    a: { title: "Source", bullets: ["input"] },
    b: { title: "Sink", bullets: ["output"] },
  },
  edges: [{ from: "a", to: "b", label: "feed" }],
}).layout();
```

Supported MVP layout presets:

- `lr-flow` — all nodes in one left-to-right row unless explicit rows are given.
- `two-row-flow` — explicit rows, or an automatic split into two rows for data-only specs.

`GraphSpec` supports `title`, `subtitle`, `theme`, `defaults`, `nodes`, `rows`,
`edges`, `notes`, `annotations`, `overrides`, and `layout`. Source-level
overrides currently cover node/note/annotation `width`, `dx`, `dy`, absolute
`x`/`y`, note `attachTo`/`side`, and edge `lane` and `direction`.
Keep manual movement in those named overrides, not in generated `.excalidraw`
JSON.

Compatibility limits: `labelOffset` and `label_offset` remain in the types but
are intentionally ignored by `diagram.flow`; labels are placed by the engine.
Use `bullets` for node body content: per-node `body` and `text` are not consumed
by its card builder. `overrides.lanes` does not affect placement. General
`defaults.edge` options are not merged into each edge; only its `label` text-fit
settings are read. Set `kind`, `direction`, `dashed`, and `lane` on each edge.
Only `lane: "outer"` selects a distinct routing path; other lane names do
not define corridors. Rows are placement groups, not semantic containers.
The returned graph result exposes routed geometry, not a durable semantic
model of every edge kind; retain the authored JS/TS source for that meaning.
Do not copy these fields between `diagram.flow` and `layout.connect` without
checking the receiving API: they use different routing implementations.

`note(...).attachTo(id, { side })` creates a gray folded-corner note card and a
dashed connector back to the attached node. Use `annotation(id, spec)` for compact,
unattached explanatory cards. An annotation is a small list of rows: each row may
be a string or `{ text, role/color, family, size }`. Width is auto-sized from the title
and rows by default, while `width`, `preferredWidth`, `minWidth`, `maxWidth`,
`minHeight`, `maxHeight`, `padding`, `titleSize`, `itemSize`/`rowSize`,
`titleGap`, `itemGap`/`rowGap`, and `strict` remain source-level knobs.
Annotations default to the bottom-right available area and are separated from
other notes by the same overlap resolver. For color legends, prefer
`items: [{ text, role }]` so the label itself is colored semantically; do not
write the color name into the visible label.

Card sizing is measured before placement. Short rows remain single-line and the
frame shrinks to the actual content width, clamped by `minWidth`/`maxWidth`. Long
rows wrap through `fitText(...)` at the chosen width, and height growth is the
normal outcome. An explicit `width` is fixed. `preferredWidth` is compacted when
the content safely fits narrower. If content still cannot fit because text
overflows or total height exceeds `maxHeight`, the card reports warnings; with
`strict: true` it throws before a broken `.excalidraw` is written. Notes and
annotations use the same measured card policy, while notes keep their folded
corner and dashed `attachTo` connector.

```ts
g.annotation("flowMarkers", {
  title: "flow markers",
  maxWidth: 220,
  items: [
    { text: "normal flow", role: "default" },
    { text: "changed integration", role: "changed" },
    { text: "deployment", role: "risk" },
    { text: "notes and audit", role: "note" },
  ],
});
```

### Text density

`diagram.flow(...)` does not currently take a runtime `textDensity` option. Treat
text density as an authoring decision that shapes the strings you put into
`title`, `bullets`, edge `label`, `note(...)`, and `annotation(...)`.

- `iconic`: icons and node names only, with almost no explanatory text.
- `compact`: short labels and noun phrases for dense overview diagrams.
- `default`: concise explanatory phrases. This is the recommended mode for
  architecture and workflow diagrams.
- `expanded`: fuller short phrases for reviewer-facing diagrams that must be
  readable without surrounding context.

The default mode should not economize every letter. Prefer 1-3 useful bullets on
important nodes, relationship labels on important edges, and small attached notes
for caveats. Avoid long paragraphs inside boxes; move details into notes or a
separate document when they stop being scannable.

### Preview-first authoring

Before rendering a non-trivial diagram, prepare a text plan and ask the user to
approve or edit the whole graph. Include:

- nodes with id, visible title, role/color, and planned bullets;
- edges with `from -> to`, direction, label, and relationship kind;
- notes with attachment target, side, and note text;
- annotations with standalone rows and optional roles/colors.

Settle the reader question, the view and stable IDs before writing the source.
This keeps visual iterations focused on layout and readability instead of
discovering missing text after the scene already exists.

### Measured text

`fitText(content, { width, maxLines, size, minSize, lineHeight, overflow, id, family, metrics })`
wraps by spaces and code delimiters (`_ . / :: → -`); hard-breaks only after
delimiters fail. Policy: grow height to `maxLines`, then shrink the font to
`minSize`, then apply `overflow`:

- `"shrink"` (default) — keep all lines, set `overflowed: true`, push a warning.
- `"ellipsis"` — truncate to `maxLines` with `…`.
- `"error"` — throw, message includes `id`.

Passing `family: 3` (`MONOSPACE`, or `8`) or `metrics: "monospace"` selects fixed-width
monospace measurement (`monospaceTextWidth`) and delimiter-aware monospace wrapping,
preserving indentation and internal spacing so metrics, formulas, paths, and code snippets
do not clip or wrap unexpectedly.

Returns `FittedText`: `{ text, lines, size, width, height, lineHeight, overflowed, warnings }`.

`textBox(scene, x, y, content, { width, ...FitTextOptions, color, align, textRole })` runs
`fitText` and places a real text element. Returns `{ element, block, bounds, fitted, overflowed, warnings }`.

### NodeCard

`nodeCard(scene, spec)` — a grouped node primitive emitting ordinary
`rectangle` / `text` / `image` elements (never a flattened SVG), all sharing one
`groupId` so the card moves and edits as a unit. Text is measured and kept
inside the frame padding by construction. Use `spec.rows` (`ContentCardRow[]`)
for mixed prose and monospace rows (`{ text, family: 3, role, color, size }`);
per-row `family: 3` is preserved even on `style: "handwritten"` scenes.

```ts
const card = nodeCard(scene, {
  id: "publish_batch",
  title: "publish_batch_with_optional_reindex",
  iconId: "robot_agent",            // optional
  iconLayout: "header",             // "header" (default) or "left-column" (alias: icon_layout)
  iconGap: 12,                      // optional gap beside icon (alias: icon_gap)
  bullets: ["batches pending documents", "optional reindex pass"],
  x: 0, y: 0,
  width: 320,                        // preferred 280–360, hard max ~420
  minHeight: 112,                    // optional minimum height (alias: min_height)
  color: "default",                  // ColorRole or hex
  strict: false,                     // true → throw if text overflows
});
// card.bounds, card.anchors.{top,right,bottom,left,center}, card.groupId,
// card.texts, card.overflowed, card.warnings
```

`spec.ports` adds named anchors: `ports: { in: { side: "left", slot: 0.5 } }` → `card.anchors.in`.

### Card measurement for browser consumers

The `@locus-forge/locus-draw/card` subpath contains the pure `fitCard` / `fitText`
functions, their earlier aliases, and TypeScript types. It does not import `Scene`,
the file system, the DOM, or layout engines. The consumer receives sizes and
relative coordinates, then creates its own elements.

```ts
import { fitCard } from '@locus-forge/locus-draw/card';
const card = fitCard({
  id: 'adapter', title: 'Scene adapter',
  rows: [{ id: 'description', text: 'Turns the model into elements.', size: 20, minSize: 20 }],
  width: 320, padding: 20, titleSize: 24, titleMinSize: 24,
  titleMaxLines: Infinity, metrics: 'helvetica', lineHeight: 1.25,
  strict: true,
});
```

`metrics: 'helvetica'` uses the shared `graph-layout/text` measurer, which supports
Cyrillic. `metrics: 'handwritten'` uses Excalifont advances, and `metrics: 'monospace'`
(or per-row `family: 3` / `8`) uses fixed-width monospace advances (`monospaceTextWidth`)
and delimiter-aware wrapping so monospace rows do not clip or wrap unexpectedly. The
default `approximate` keeps the earlier proportional width estimate. `lineHeight` sets
the line-height multiplier explicitly; the earlier default is `1.22`. Naming a
proportional font family does not switch proportional metrics by itself; to match the
calculation, the consumer must render with the same font and spacing.

`title`, `rows`, `badge`, and `icon` hold the layout calculation, coordinates,
available width, and source lines. `iconLayout: "left-column"` places the icon
in a dedicated vertically centered left column beside the wrapped title, rows,
and badge so the icon never collides with multi-line text. `height` grows with
the content and honors `minHeight`. The `maxLines`, `minSize`, `overflow`,
`maxHeight` and `strict` limits keep their earlier meaning. `strict` rejects
the card when even the smallest character does not fit the available width.
Negative or zero widths are rejected.

The library does not know Map roles, diagram types, statuses, localization, or
text-shortening rules. The consumer sets them. The root Node APIs `fitCard`,
`nodeCard`, `fitText` and `textBox` use the same calculation; earlier imports and
defaults are kept.

### Validation gate

```ts
validateDiagram({ blocks, cards, edges, gap, renderBounds, overflowSeverity });
assertDiagramHealthy({ ... });       // throws on any error-severity issue
```

- `blocks` / `cards` — `{ id, bounds, overflowed?, texts?, padding? }` or `PlacedNodeCard[]`.
- `edges` — `{ id, points, from?, to?, label? }`; arrow `points` are absolute.

Checks (severity `warn` | `error`): `text-overflow`, `text-outside-frame`,
`block-overlap` (pairwise after `inflateBounds(gap)`), `arrow-through-block`
(via `polylineIntersectsBounds`, ignoring `from`/`to`), `output-clipped`
(scene vs `renderBounds`). Arrow labels are checked as note blocks. Result:
`{ ok, issues, errors, warnings }`.

### avoidOverlap (opt-in)

`avoidOverlap(items, { gap, maxPasses })` — small resolver, not a global solver.
`items: { id, block, kind }` where `kind: "row"` pushes right and
`"column"|"note"` push down; reading order is preserved (only the later item of
a pair moves). Returns `{ moved: [{ id, dx, dy }] }`. Re-run routing/validation
after using it.

### Colors

Monotone blue by default; accent roles are opt-in via `Colors` / `ColorRole`
instead of scattered hex literals:

| role | color | meaning |
|---|---|---|
| `default` | blue | normal / unchanged |
| `added` | green | added |
| `changed` | purple | changed |
| `removed` | red | removed / breaking |
| `risk` | amber | risk / warning |
| `note` / `external` | gray | notes / external |

`resolveColor(role, fallback?)` resolves a role or passes a hex through.
`legendNeeded(roles)` is `true` once more than one accent role is used — add a
legend or expect a validator warning.

## AssetRegistry

Four [bundled packs](../guides/icon-packs.md) ship with Draw.

- `AssetRegistry.bundled()` loads `core` by default (76 icons for agents, data and architecture).
- `AssetRegistry.bundled("general")` loads 64 icons for people, knowledge, processes and status.
- `AssetRegistry.bundled("tech")` loads 64 icons for hardware, software and networking.
- `AssetRegistry.bundled("trading")` loads 64 finance and trading icons.

```ts
const core = AssetRegistry.bundled();
core.ids();
core.groups();
core.resolve("robot_agent");
core.resolveGroup("agents", "robot_agent");
core.resolveIndex(1, 1);

const trading = AssetRegistry.bundled("trading");
trading.resolve("bull");
```

Use `core.ids().length` for counts and `core.ids()` for iteration. Do not call
`core.size` or `core.keys()`; those are not part of the API.

Browser consumers can enumerate all four packs, validate canonical IDs and request
one packaged SVG at a time. Unknown IDs reject with a `RangeError`.

```ts
import { iconIds, isIconId, loadIconSvg } from "@locus-forge/locus-draw/assets/browser";

const id = "agents_robot_agent_01-01";
if (isIconId(id)) {
  const svg = await loadIconSvg(id);
}
```

`iconIds` is a frozen list of 268 canonical IDs. The entry point uses dynamic
imports so a bundler with code splitting can defer each icon until requested.
`loadIconFile(id)` returns the packaged SVG as a base64 Excalidraw file under
`draw-icon:v1:<id>`. For monochrome `arch_*`, `general` and `tech` drawings, `loadIconFile(id, ink)` replaces `currentColor` with the given hex color and appends its lowercase six digits to the file key. Repeated references with
the same ink share one entry. Use `catalogIconForFile(fileId)` to recover the
original catalog ID and optional ink when hydrating a saved scene.

Custom assets:

```ts
const registry = AssetRegistry.fromDirectory("my-icons/svg");
registry.register("company_logo", "brand/logo.svg");
```

## Layout Helpers

Most helpers return `PlacedBlock(elements, bounds)`.

- `layout.iconWithLabel(scene, iconId, x, y, { label: "...", iconSize: 64 })`
- `layout.iconTextRow(scene, iconId, x, y, text, { iconSize: 32, textWidth: 150 })`
- `layout.iconTextList(scene, rows, x, y, { rowGap: 42 })`
- `layout.bulletList(scene, x, y, items, { width: 220 })`
- `layout.panel(scene, x, y, w, h, { title: null })`
- `layout.fitPanel(scene, content, { title, padding, titleHeight, headerGap, minWidth, minHeight })`
- `layout.section(scene, { title, x, y, padding, titleHeight, headerGap, children })`
- `layout.node(scene, { title, iconId, bullets })`
- `layout.card(scene, x, y, w, h, { iconId: "...", title: "...", description: "" })`
- `layout.iconPanel(scene, x, y, w, h, { title: "...", iconId: "...", bullets: [...] })`
- `layout.row({ api, worker, db }, { gap: 84 })`
- `layout.column({ prompt, review, ship }, { gap: 24 })`
- `layout.tree(scene, { root, secondaryEdges, sidecars }, { x, y, nodeWidth, levelGap, siblingGap, reservedTopBand })`
- `layout.planTreeLayout({ root, secondaryEdges, sidecars }, options, "auto")`
- `layout.horizontalTree(scene, { root, secondaryEdges, sidecars }, { x, y, nodeWidth, levelGap, siblingGap, leafGap, reservedTopBand })`
- `layout.mindMap(scene, { root, secondaryEdges, sidecars }, { direction: "horizontal" | "vertical" | "LR" | "TB", x, y, levelGap, siblingGap, leafGap, reservedTopBand })`
- `layout.leftRightTree(...)` / `layout.left_right_tree(...)` — aliases for `horizontalTree`.
- `layout.processFlow(scene, { root, secondaryEdges, sidecars }, { x, y, nodeWidth, wrapColumns, reservedTopBand })`
- `layout.routeEdges(scene, diagram, secondaryEdges, { gutter: 48, reservedTopBand })`
- `layout.distributeHorizontal(blocks, x, y, { gap: 20 })`
- `layout.distributeVertical(blocks, x, y, { gap: 20 })`
- `layout.connect(scene, source, target, { label, path: "auto" })`
- `layout.connectRouted(scene, source, target, { path: "auto", label, obstacles })`
- `layout.connectSmart(scene, source, target)` — compatibility alias for old prompts.
- `layout.alignLeft/right/center/top/bottom/middle(...)`
- `layout.centerIn(block, bounds)`

For weak/local models and most hand-written diagrams, prefer graph-like
TypeScript code with named objects:

```ts
const flow = layout.row({
  api: layout.node(scene, { title: "API", iconId: "api_connector", bullets: ["request entry"] }),
  worker: layout.node(scene, { title: "Worker", iconId: "robot_agent", bullets: ["handles job"] }),
  store: layout.node(scene, { title: "Store", iconId: "historical_database", bullets: ["persists state"] }),
}, { gap: 48 });

layout.section(scene, { title: "Runtime path", x: 40, y: 90, children: [flow] });
layout.connect(scene, flow.api, flow.worker, { label: "dispatches" });
layout.connect(scene, flow.worker, flow.store, { label: "writes" });
```

`layout.node(...)` and `layout.iconPanel(...)` measure and wrap titles and
bullets with the scene's font metrics (including Excalifont handwritten and
Cyrillic) via `fitCard` and grow card height automatically so wrapped lines
never collide or overflow the frame. When bullets are present, `iconLayout`
defaults to `"header"` (icon beside the title, bullets starting at the left
margin across the full inner width) and also accepts `"left-column"`.
`layout.node(...)` computes a reasonable card size from the measured title and
bullets; use `width`, `minWidth`, `maxWidth`, `height`, or `minHeight` only
when a human or a visual review asks for a local adjustment. `layout.row(...)`
and `layout.column(...)` return a `PlacedBlock` with named child properties, so
you can keep composing upward and write `flow.worker`, not `flow[1]`.

`layout.connect(scene, source, target)` infers direction from the placed blocks
and keeps clear, aligned ports straight. It eases offsets between facing
ports and rounds orthogonal turns. Pass `direction` only when connector
orientation or anchor selection must override the geometry-derived default;
source and target already define the relationship's meaning.
Pass `path: "auto"` with `obstacles` when the
connector should try a straight path, then orthogonal, then an outside lane.

Connection directions choose edge anchors:

- `top-down` / `td`: source bottom edge to target top edge.
- `bottom-up` / `bt`: source top edge to target bottom edge.
- `left-to-right` / `lr`: source right edge to target left edge.
- `right-to-left` / `rl`: source left edge to target right edge.

Use `from` and `to` when you need exact sides:

```ts
layout.connect(scene, source, target, {
  from: "bottom",
  to: "top",
  path: "orthogonal",
});
```

To return up the right side of stacked cards, use
`layout.connect(scene, lower, upper, { from: "right", to: "right" })`.
Matching sides route outside the cards by default. A forced straight path
still connects the two anchors directly.

Use `layout.connectRouted(...)` when a custom composition needs readable edge
labels or obstacle-aware routes. For ports on different sides,
`path: "auto"` tries a straight connector first,
then an orthogonal connector, then an outside lane if the earlier routes hit
`obstacles`. `path: "outer"` forces the outside lane. `outerSide` chooses the
lane around the diagram, while `from` and `to` keep control of the actual source
and target card sides. Multi-point routed arrows use small algorithmic corner
rounding by default, preserving the source and target anchors while making long
outside lanes less likely to sit exactly on card borders. Set `cornerRadius: 0`
when a composition needs a fully rectangular route. Labels are placed from route
segments and shifted away from the connector line; use `labelGap` or
`labelOffset` only when a local composition needs extra tuning. Pass
`avoidRoutes` when labels should also avoid other connector polylines that are
already known to the composition, and pass `avoidLabels` when newly placed
labels should avoid previously placed text boxes.

```ts
const routed = layout.connectRouted(scene, source, target, {
  direction: "left-to-right",
  path: "auto",
  label: "writes scene model",
  labelWidth: 132,
  cornerRadius: 18,
  avoidRoutes: knownConnectorRoutes,
  avoidLabels: knownLabels,
  obstacles: [middleCard, noteCard],
});

layout.connectRouted(scene, feedbackSource, feedbackTarget, {
  direction: "right-to-left",
  path: "outer",
  from: "bottom",
  to: "bottom",
  outerSide: "bottom",
  outerGap: 64,
  cornerRadius: 0,
  routeBounds: diagramBounds,
  dashed: true,
});
```

### Native bindings for edited scenes

To make a low-level connector follow its framed endpoints when the scene is
edited in a current Excalidraw app, opt in explicitly and validate the native
binding graph before writing:

```ts
import { Scene, assertNativeBindings, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 42 });
const producer = layout.node(scene, {
  title: "Producer", iconId: "robot_agent", bullets: ["publishes evidence"], x: 80, y: 120,
});
const reviewer = layout.node(scene, {
  title: "Reviewer", iconId: "human_review", bullets: ["returns a verdict"], x: 480, y: 120,
});
layout.connectRouted(scene, producer, reviewer, { bindings: true, label: "hands off" });
assertNativeBindings(scene.elements);
scene.write("out/editable-handoff.excalidraw");
```

`bindings` defaults to `false`; existing output is unchanged. The opt-in flag
works only when both blocks expose explicit, bounds-equal rectangle frames.
`layout.node`, `layout.iconPanel`, `layout.fitPanel`, `layout.section`, and
`nodeCard(...).block` do so automatically. Text, icons, lists, rows, columns,
groups, plain `layout.panel`, and `layout.card` do not. The connector throws
before mutating the scene when either endpoint is targetless or invalid; it
never guesses from element order.

## Container-Safe Sections

Use `layout.section(...)` or `layout.fitPanel(...)` for parent regions that
contain child blocks. The helper computes the parent rectangle from real child
`bounds`, adds `padding`, `titleHeight`, and `headerGap`, applies
`minWidth/minHeight`, groups the parent with the children, and moves the parent
frame before the children in `scene.elements` so the container stays behind its
contents.

`layout.panel(...)` remains available for fixed decorative rectangles, but it
does not measure or protect children. Do not use raw `panel(...)` for nested
containers, phase sections, swimlanes, or architecture subregions whose size
depends on internal blocks.

```ts
const children = layout.distributeHorizontal(
  [
    layout.iconWithLabel(scene, "data_lake", 0, 0, { label: "Raw data" }),
    layout.iconWithLabel(scene, "model_training", 0, 0, { label: "Train" }),
    layout.iconWithLabel(scene, "model_registry", 0, 0, { label: "Registry" }),
  ],
  96,
  156,
  { gap: 110 },
);

const training = layout.section(scene, {
  title: "Training",
  x: 40,
  y: 80,
  padding: 24,
  titleHeight: 44,
  headerGap: 8,
  minWidth: 760,
  minHeight: 210,
  children,
});
```

Use `layout.fitPanel(...)` when the children are already placed and you only
need a measured parent around their current bounds:

```ts
const content = layout.distributeVertical([
  layout.iconPanel(scene, 0, 0, 300, 120, {
    title: "Skill source",
    iconId: "prompt_template",
    bullets: ["SKILL.md", "references/*"],
  }),
  layout.iconPanel(scene, 0, 0, 300, 120, {
    title: "Package API",
    iconId: "function_router",
    bullets: ["Scene", "layout"],
  }),
], 80, 160, { gap: 24 });

const sourceSection = layout.fitPanel(scene, content.flatMap((block) => block.elements), {
  title: "C4 diagrams",
  padding: 24,
  titleHeight: 44,
  headerGap: 8,
  minWidth: 360,
});
```

Both helpers keep children below the header band. If child elements start above
`y + padding + titleHeight + headerGap`, the helper shifts them down before it
computes the final parent bounds.

## Timeline trees

Use [a timeline tree](../../skills/locus-draw/references/diagrams-js/type-timeline-tree.md) when milestones
have dates and one outcome can depend on several earlier trials.
`layout.timelineTree(scene, spec)` takes a `TimelineTreeSpec` and returns
the complete `block`, nodes by ID, forks, edges, time slices, lane assignments
and an optional legend. The same methods are available from
`@locus-forge/locus-draw/layout`.

`node.id` identifies a milestone in the graph. Use `title` for the full name,
`label` for a shorter canvas label and `code` for an optional identifier in
the viewer. Each `parents` entry points to another node ID. The resulting
graph must be acyclic. Call `scene.toHtml({ layout: "popover" })` on the
same scene to inspect the milestones and their relationships.

For custom placement, [compose the primitives](../../skills/locus-draw/references/diagrams-js/layout.md#branching-timelines).
`dotNode` exposes ports on a native target. `forkList` exposes a port pair
per row. `branchCurve` binds the two ends when both endpoints are ports or
node blocks. `timeBands` draws the background under those objects.

## Tree Layout

Use `layout.tree(...)` when an agent should describe a top-down hierarchy as
data instead of hand-placing every node. The helper creates measured grouped
`nodeCard` cards (`iconLayout: "left-column"`) for icon-bearing nodes, computes
row heights and subtree widths, then connects parent/child relations as primary
top-down edges.

```ts
const diagram = layout.tree(scene, {
  root: {
    id: "session",
    title: "Session",
    iconId: "memory_database",
    bullets: ["shared state"],
    children: [
      { id: "plan", title: "plan", iconId: "agent_planner", bullets: ["tasks"] },
      { id: "loop", title: "loop", iconId: "model_refresh", bullets: ["turns"] },
    ],
  },
  secondaryEdges: [
    { from: "loop", to: "plan", kind: "feedback", label: "restore", lane: "rightOuter" },
  ],
  sidecars: [
    { id: "hook-note", attachTo: "loop", side: "right", title: "hook", bullets: ["restores state"] },
  ],
}, { x: 80, y: 120, nodeWidth: 240, levelGap: 72, reservedTopBand: 110 });
```

Tree node fields are `id`, `title`, `iconId`, optional `bullets`, and optional
`children`. Secondary edge fields are `from`, `to`, optional `kind`, optional
`label`, optional `lane`, and optional `forceArrow`. Supported edge kinds are
`primary`, `secondary`, `feedback`, `annotation`, and `provenance`. Sidecar
fields are `id`, `attachTo`, optional `side`, `title`, and optional `bullets`;
`side` can be `left`, `right`, `top`, `bottom`, or `auto`.

The return value includes `{ nodes, primaryEdges, primaryConnectors,
secondaryEdges, sidecars, sidecarConnectors, bounds }` plus snake_case aliases
for the edge and connector arrays.

Use `layout.horizontalTree(...)` when the hierarchy should read left-to-right.
It uses the same data shape as `layout.tree(...)`, places depths as columns,
centers parents over their child groups, and lets `leafGap` keep adjacent leaf
rows tighter than the larger `siblingGap` between bigger branch groups.

Use `secondaryEdges` for meaningful cross-links that should remain arrows. Use
`sidecars` for weak or explanatory relationships that would otherwise create a
long reverse arrow through the tree.

If the canvas has a title, subtitle, legend, or other reserved heading area, set
`reservedTopBand` to the bottom of that area. `sidecars` and routed
`secondaryEdges` will avoid starting in that top band, and reverse same-row
secondary edges will use a lower route when the usual upper route would collide
with the title.

Use `layout.planTreeLayout(...)` before drawing when the diagram shape is not
obvious. With `auto` or with the layout omitted, a deep, narrow tree or chain
gets `wide-tree`; other shapes get `tree`. Both use a top-down reading direction.
Use `layout.roadmapTree(scene, { root })` for a compact two-sided topic tree. It distributes
whole branches on both sides of the root and connects their labels with
arrowless curves. Each node needs a unique `id`, a short `title` and optional
`children`. See the [roadmap tree reference](../../skills/locus-draw/references/diagrams-js/type-roadmap-tree.md)
for input and layout limits. Use `layout.mindMap(scene, { root }, { direction })` for the same data in
pills, either left-to-right (`direction: "horizontal"` / `"LR"`, default) or
top-to-bottom (`direction: "vertical"` / `"TB"`). Each parent sends its child
curves from one port 18 units outside its right or bottom edge, and each node
carries a semantic ID for folding in HTML. See the [mind map reference](../../skills/locus-draw/references/diagrams-js/type-mind-map.md).
Select `horizontal-tree` for left-to-right
reading or `process-flow` for alternating rows.

Use `layout.processFlow(...)` with the same `root`, `secondaryEdges`, and
`sidecars` data when a linear process should wrap into rows instead of extending
down the page. Rows snake left-to-right, then right-to-left, so the primary
sequence remains compact while provenance and feedback arrows still route
through outer lanes.

For weak/local models, prefer restricted TypeScript graph code before reaching
for JSON. A semantic redraw should normally use `layout.node(...)`,
`layout.row(...)` / `layout.column(...)`, `layout.section(...)`, and
`layout.connect(...)` by named variables.

`semantic-redraw-spec` remains available for older data-only architecture redraw
specs:

```bash
locus-draw semantic-redraw-spec semantic-redraw.json \
  --out diagram.excalidraw
```

The compatibility renderer validates string-array bullets, bundled icon ids,
unique section orders, edge endpoints, and one-icon output before writing the
diagram.
Model-supplied edge directions are advisory by default: the renderer infers
geometry and reports mismatches as warnings. Use `--strict-edge-directions`
when you want declared-direction mismatches to fail.

`SemanticRedrawCardSpec` is a discriminated union:

- Omit `figure` to keep the legacy required icon plus 1–3 bullets contract.
- Set `figure` to `card | bullets | badge | actor | store | queue | decision |
  note` for renderer-owned measured grammar.

Explicit `bullets` requires 1–5 bullet strings; explicit `badge` requires
written badge text; the other figures accept an optional short description.
Only `card`, `actor`, `store`, `queue`, and `decision` may be edge endpoints.
Every decision requires two or more distinctly labeled outgoing edges.
Explicit figures reject caller icons, SVG, geometry, colors, style bags,
palette/status overrides, and arbitrary fields.

Save this minimum [tree specification](../guides/javascript-authoring.md#data-only-cli-fallback)
as `spec.json`.

```json
{
  "layout": "auto",
  "root": {
    "id": "session",
    "title": "Session sharedState",
    "iconId": "memory_database",
    "children": []
  },
  "secondaryEdges": [],
  "sidecars": [],
  "options": { "nodeWidth": 265 }
}
```

Run from the directory containing `spec.json`.

```sh
npx --no-install locus-draw tree-spec spec.json --layout auto --out diagram.excalidraw
```

The `--layout` option overrides the file's `layout` value. Use `auto`,
`tree`, `wide-tree`, `process-flow`, `horizontal-tree`, `roadmap-tree`,
`mind-map`, `wbs-tree` or `indented-task-tree`. The older `left-right-tree`
alias selects `horizontal-tree`. A mind map runs left to right by default.
Set `options.direction` to `"vertical"` to read from the top down.

## Output Contract

Generated files should be `.excalidraw` JSON with:

- `type == "excalidraw"`
- non-empty `elements`
- embedded `files` when SVG assets are used
- reproducible generated IDs for the same operations with a fixed `new Scene({ seed: 7 })`
