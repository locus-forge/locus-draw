# JavaScript composition and layout

## Custom composition

1. For a directed drawing with open placement, list the forward steps that
   answer the question. For a change, use the route through the change.
   Place this path first. Start at the top and derive each next position
   from the previous block's bottom plus label clearance. Continue past the
   viewport. Use left to right when it reads more clearly.
2. Add branches at their handoffs. Position each helper relative to its
   caller. Never assign every card a row and column or reuse one set of
   coordinates across unrelated branches. Leave unused space open.
3. Trace state-changing results back to their owners. Reserve space for
   returns. Keep paired arrows in the same port order at both ends.
4. Fit boundaries around the children. In the script, check consecutive
   forward steps with `next.bounds.top > current.bounds.bottom` (or
   `next.bounds.left > current.bounds.right` for left to right). Exclude
   side calls, replies and retries. Move misplaced blocks before routing.
   Check the [reading direction](../composition-types/view-conventions.md#choose-the-reading-axis)
   again on the image.

For connected groups, start with measured blocks. Give each reusable
component a local body and expose its handoffs as named ports. Use a row
or column to position the groups. Queue connections before or after that
step. Draw reads final positions when the scene is finalized or saved.

```js
import { Scene, defineComponent, layout, nodeCard } from "@locus-forge/locus-draw";

const scene = new Scene({ style: "handwritten", seed: 42 });
const stage = defineComponent("Stage", (scene, { title, task }) => {
  const input = nodeCard(scene, { id: task, title: task, width: 190 }).block;
  const check = layout.pill(scene, "Check " + task);
  return scene.module(title, layout.column([input, check], { gap: 24, align: "center" }), {
    frame: { title, padding: 20 }, ports: { input, check },
  });
});
const draft = stage(scene, { title: "Author", task: "Draft" });
const review = stage(scene, { title: "Editor", task: "Review" });
scene.connect(draft.port("check"), review.port("input"));
scene.setRoot(layout.row([draft, review], { gap: 96 }));
scene.finalize();
await scene.export(process.argv[2] ?? "out/stages");
```

Save as `diagram.mjs` and run `node diagram.mjs`. Use `style: "default"`
with `target: "html"` for plain sans-serif cards and crisp strokes.
Keep fixed coordinates for drawings where position conveys meaning,
such as maps, plots and tactical boards.

### Ports and validation

- A module draws a fitted frame. Use `module.port("self")` for that frame
  and `module.port(key)` for an exported child. The key must belong to the
  supplied body. A named map still works in `layout.row` and `layout.column`.
  For a single card use its `.block` directly. Omit the leading coordinate
  pair together in helpers such as `layout.pill(scene, text)`,
  `layout.badge(scene, number)` and `layout.divider(scene, width)`.
- `scene.connect(a, b, options)` binds both ends by default. It spreads
  automatic ports on a shared side. To keep a particular side or fraction,
  set `from` or `to` explicitly. Supply the whole layout to `scene.setRoot`
  so unrelated cards can block a route. Existing `layout.connectRouted`
  draws immediately. Use it only after all its endpoints are in place.
- `scene.validate()` routes queued links and returns `{ ok, issues }`.
  It checks measured siblings, frame containment and deferred paths through
  unrelated blocks. Use `scene.setRoot(root, { minGap: 8 })` to require a gap.
  Set `overlay: true` on a decorative module to allow intentional overlap.
  `scene.finalize()`, serialization and export throw on composition errors.
  Finalize before reading `scene.elements` directly. Inspect the PNG for
  label fit and crossings between arrows. Raw shapes have no inferred hierarchy.
- Use `scene.svgComponent("arch_build_package_03-05", { size: 48,
  ports: { send: { u: 1, v: 0.25, side: "right" } } })` for an SVG node.
  Its `.port("send")` binds directly to the image. Fractions run from 0 to 1
  along the specified edge, measured from the top left. Lightweight custom
  pack manifest entries accept the same `ports` map. Placement overrides
  individual names. Interior pins and rotated images are unsupported.

### Containers and sections

- Preserve a real ownership or runtime boundary even around one component.
  Apply the group-size guidance below only to optional visual groupings.
- Treat each container like a **C4 Container boundary** ([three compositional levels](authoring.md#compose-in-three-levels-primitives-elements-and-containers)):
  build its internal primitives and semantic elements at local `(0, 0)`, wrap
  them in `scene.module(id, body, { frame, ports })` or `layout.section(...)`,
  and wire cross-boundary relationships to `module.port(key)` rather than
  drawing an uncontained `scene.rect(..., { dashed: true })` box or binding
  arrows to an outer system frame. Apply the same local `(0, 0)` container
  pattern to custom XY and categorical charts so axes, measured tick gutters
  (`measureText(..., { size, metrics: scene.textMetrics })`), data series, and
  `layout.legend` move as one unit.
- Use `diagram.flow(...)` only when the reading path fits its placement rules.
  For custom scenes with text or icon cards, prefer `nodeCard(scene, ...)`
  (pass `iconId`, optional `iconLayout: "header" | "left-column"`, and `card.block`
  into `layout.row`, `layout.column`, `layout.section`, `layout.fitPanel`, and
  `layout.connect` / `layout.connectRouted`) or `layout.node(scene, { title, iconId, bullets })`
  over manual `scene.rect` + `scene.text`. Both wrap titles and bullets with the
  scene's font metrics and grow card height automatically; omit `width` on
  `layout.node` to auto-size from measured text instead of hand-tuning widths
  or bullet spacing.
- Use `layout.panel(...)` only as a low-level fixed rectangle primitive. For
  nested containers, sections, phases, swimlanes, or parent regions with child
  blocks inside, use `layout.section(...)` or `layout.fitPanel(...)` so the
  parent is computed from real child bounds plus padding and a title band.
- For optional groups, keep **3+ related child blocks** and **≤ 2 levels**
  of nesting. Omit `minWidth` and `minHeight` so the frame follows its children.
  See [flowchart and workflow craft](../composition-types/craft-flowchart.md).
- **Size cards by role.** Measure ordinary workflow steps individually with
  `nodeCard` or `fitCard`/`fitText`. Never stretch them to equalize a column.
  For [C4 components](style.md#standard-c4-cards), measure the set once and
  reuse its shared width and height. The spacing can vary between handoffs.
- **Skip decorative phase boxes and single-screen squashing:** when a vertical
  reading spine and side branches already show phase order, omit heavy
  rectangular zone boxes around linear steps (reserve `layout.section` /
  `layout.fitPanel` for real architectural or ownership boundaries). Let a
  branching workflow grow along its natural vertical or pannable axis at
  readable typography scale rather than cramming forks into one fixed screen.

### Composable annotation and hierarchy primitives

For annotated directory trees, code/config walkthroughs, and side-rail notes, combine these smaller reusable blocks from `layout` rather than calculating pixel coordinates by hand:

- `layout.folderGlyph(scene, x, y)` and `layout.fileGlyph(scene, x, y)` draw crisp, native editable vector micro-icons (`roughness: 0`, zero embedded raster images).
- `layout.badge(scene, x, y, label)` and `layout.pill(scene, x, y, text)` draw optically centered numbered circles and measured rounded chips with native binding targets.
- `layout.legend(scene, x, y, items, options)` draws a measured horizontal or vertical legend strip (`kind: "dot" | "rect" | "line" | "dashed"` or custom `glyph` callbacks) with font-matched label sizing, horizontal wrapping (`maxWidth`), `align: "left" | "center" | "right"`, and optional outer pill chrome (`frame: true` or `LegendFrameOptions`).
- `layout.indentedTree(scene, root, options)` draws a vertical indented list with soft rounded branch guides (`branchRadius`, default `8`), folder/file glyphs, and either `"pill"` (tight filename highlight with bindable anchor) or `"band"` (full-width row highlight with right-aligned badge) highlights. Pass `idPrefix` when placing multiple trees on one `Scene` to prevent `HTML_DUPLICATE_BINDING` while keeping `rows` keyed by local IDs.
- `layout.calloutRail(scene, items, options)` places an aligned right-hand column of balanced-wrapped note cards (`balanceLines: true`), either connected to left anchors with bound horizontal dashed arrows (`connect: true, bindings: true`) or height-equalized without arrows (`connect: false, targetHeight`). Pass `idPrefix` when placing multiple rails on one `Scene`; moving `rail.block` refreshes every `rail.cards[key].bounds`.
- `layout.windowFrame(scene, content, options)` wraps any placed block in a framed window header with optional traffic-light dots, title, right chip, and divider, keeping the frame z-ordered behind its content.

See [File tree in JavaScript](type-file-tree.md) for the bound callout-rail composition and [Windowed walkthrough with numbered badges](callouts.md#windowed-walkthrough-with-numbered-badges) for the arrow-free dense layout.

### Layout family choice

Example widths, two-section counts and family defaults are illustrative. Size the composition from
its actual groups and measured children. Preserve requested spatial relationships; independent
columns can share a canvas without a tree root.

Choose a layout family that preserves the [reading direction](../composition-types/view-conventions.md#choose-the-reading-axis).
Keep the main path continuous when it grows. Allow more space where branches split or join.

- `tree` for real top-down hierarchy.
- `roadmap-tree` for a compact two-sided hierarchy around one topic.
- `mind-map` for one topic in pills with one branch port per parent (`direction: "horizontal" | "vertical"`, aliases `"LR" | "TB"`, default `"horizontal"`).
- `timeline-tree` for branching milestones, parallel trial lists, and merges across dated time slices.
- `horizontal-tree` for left-to-right concept trees with compact leaf spacing.
- `wide-tree` for deep vertical hierarchy that needs wider panels.
- `process-flow` for explicitly requested alternating rows.
- `pipeline`/`swimlane` for phase ownership.
- `contract comparison` for two formats or two responsibilities.

In `layout.tree(...)`, put hierarchy in `children`, cross-links in
`secondaryEdges`, and weak/non-hierarchy details in `sidecars`. This keeps
reverse arrows outside the main tree or replaces them with readable notes.

When a diagram has a canvas title or subtitle, start the main layout below it and
pass `reservedTopBand` to `layout.tree(...)` or `layout.processFlow(...)`. This keeps `sidecars` and routed
`secondaryEdges` out of the title area.

### Connections and routing

- **Soft connectors are the default across JavaScript layouts.** Use
  `layout.connect(scene, source, target)` as the default connection helper: it
  keeps aligned ports straight, uses one shallow curve with straight approaches
  between clear offset ports, and softens every multi-segment bend with rounded
  corners (`cornerRadius: 18` by default, including `path: "orthogonal"`,
  `path: "outer"`, `layout.tree`, `layout.horizontalTree`, `layout.routeEdges`,
  and `layout.indentedTree`). Pass `cornerRadius: 0` (or `branchRadius: 0`)
  only when sharp 90° corners are explicitly needed. Use `layout.connectRouted`
  when you need the route points. Pass obstacles when a connection needs
  clearance.
- For a return up the right side of two stacked cards, use
  `layout.connect(scene, lower, upper, { from: "right", to: "right" })`.
  Draw routes outside both cards and points the arrow left into the upper card.
  Use the same side at both ends for a return on the left, top or bottom.
- Avoid drawing arrows through titles, labels, or icon panels. Route arrows along
  empty corridors between levels. For provenance, audit, restore, and feedback
  links, prefer `secondaryEdges` with an outer lane or a `sidecar` note over a
  hand-drawn reverse arrow through the primary trunk.

For an annotation without a flow arrow, use a [callout and leader line](callouts.md#callouts-and-leader-lines).

## Split and rejoin two branches

Use the same branch order at both ends. A `slot` is a fraction along a
card edge, from left to right or top to bottom. With `scene.connect`, omit
it to distribute automatic ports, or set it to preserve a specific fraction.

```js
import { Scene, assertNativeBindings, layout, nodeCard } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 42 });
const card = (id, title) => nodeCard(scene, { id, title, width: 184 }).block;
const request = card("request", "Check request");
const merge = card("merge", "Merge checks");
const stock = card("stock", "Check stock");
const payment = card("payment", "Check payment");
const checks = layout.row([stock, payment], { gap: 56 });
scene.setRoot(layout.column([request, checks, merge], { gap: 80, align: "center" }));
for (const [branch, slot] of [[stock, 0.25], [payment, 0.75]]) {
  scene.connect(request, branch, { from: { side: "bottom", slot }, to: "top" });
  scene.connect(branch, merge, { from: "bottom", to: { side: "top", slot } });
}
scene.finalize();
assertNativeBindings(scene.elements, { requireBoundArrows: true });
await scene.export(process.argv[2] ?? "out/branches");
```

For a horizontal merge, assign slots on the left edge in order from the upper
producer to the lower one. When a card blocks the route, pass its block in
`obstacles`. Compare the shortest clear route with a detour such as
`{ path: "outer", outerSide: "bottom", outerGap: 48 }`. Keep room for the
arrowhead and the label. Give each return its own destination and label.

## Tree layout and data-only specs

Start with [compact trees and single-line labels](tree-authoring.md) before
building a tree so nodes stay crisp and scannable instead of inflating into
redundant title+description cards. For living or frequently updated hierarchies,
keep the tree nodes in JSON (`<name>.data.json` or `locus-draw tree-spec`)
separate from rendering scripts — see
[separate data, rendering, and HTML chrome](modular-architecture.md).

- [`roadmap-tree`](type-roadmap-tree.md) (`layout.roadmapTree`) — first choice
  for a central topic with multiple independent branches. Supply `id`, `title`
  and `children`. For a JSON hierarchy use `locus-draw tree-spec topics.json --layout roadmap-tree --out topics.excalidraw`.
- [`mind-map`](type-mind-map.md) (`layout.mindMap`) — one topic in pills
  (`direction: "horizontal"` / `"LR"` default, or `"vertical"` / `"TB"` for
  top-to-bottom). Each parent sends its curves from one port, and every node
  carries a semantic ID for folding in HTML. Use `--layout mind-map` for JSON
  (with optional `"options": { "direction": "vertical" }`).
- `horizontal-tree` (`layout.horizontalTree`) — left-to-right hierarchy. When
  `iconId` is omitted (or `nodeStyle: "open-leaf"` is passed), renders compact
  color-coded branch pills with borderless single-line leaves (use
  `leafStyle: "pill"` for boxed leaves, `icons: "none" | "branches" | "all"`
  for optional inline icons, or `nodeStyle: "slim-card"` for top-left icons
  spanning title + one non-redundant `note`).
- `wbs-tree` (`layout.wbsTree`) — top-down WBS hybrid with horizontal depth-1
  groups, hanging vertical leaf spines, optional native status dots/legend, and
  bottom-corridor cross-branch `secondaryEdges`. Ideal for 2-level groups with
  flat task or experiment lists.
- `indented-task-tree` (`layout.indentedTaskTree`) — narrow single-column
  vertical task outliner with soft branch elbows, native vector status glyphs,
  branch progress counts (`2/3`), and right-aligned status chips. Scales cleanly
  to 15–40+ tasks in narrow doc or chat columns.
- `tree` — measured top-down hierarchy (`iconId` is optional; omitting it renders
  compact single-line pills).
- `wide-tree` — deep vertical hierarchy with wider cards for context.
- Card style (`nodeStyle: "card"`) — renders measured grouped `nodeCard` cards
  (`iconLayout: "left-column"`) when wide icon cards and right-hand `sidecars`
  are explicitly needed.
- `process-flow` — explicitly chosen rows alternating left-to-right and right-to-left.
- A custom pipeline or swimlane when phases or owners matter more than ancestry.
  Use `layout.section(...)` for a real group and attach handoffs at the relevant steps.

Run `inspectSceneQuality(scene)` from `@locus-forge/locus-draw` after building
a tree to catch bloated `AREA_PER_NODE`, shrunken effective font sizes,
`DESCRIPTION_REPEATS_TITLE`, or unreadable micro-icons before handing over the
PNG (see [explore diagram variants](../composition-types/compare-variants.md)).

### Data-only CLI fallback

Save the spec below as `spec.json`. With no layout preference, `auto` uses
a measured top-down tree, including for long chains:

```bash
locus-draw tree-spec spec.json --layout auto --out diagram.excalidraw
```

For an explicit request for alternating rows, use the following command.

```bash
locus-draw tree-spec spec.json --layout process-flow --out diagram.excalidraw
```

For a left-to-right hierarchy, select `horizontal-tree`.

```bash
locus-draw tree-spec spec.json --layout horizontal-tree --out diagram.excalidraw
```

The JSON fields mirror `layout.tree(...)`. Put hierarchy in `children`,
cross-links in `secondaryEdges`, and weak/non-hierarchy notes in `sidecars`:

```json
{
  "title": "Session tree",
  "subtitle": "Data-only tree spec rendered by locus-draw tree-spec.",
  "seed": 20260602,
  "assetPack": "core",
  "options": { "x": 80, "y": 130, "nodeWidth": 265, "nodeHeight": 122, "levelGap": 78, "siblingGap": 48 },
  "root": {
    "id": "session",
    "title": "Session sharedState",
    "iconId": "memory_database",
    "bullets": ["goal", "plan", "loop"],
    "children": [
      { "id": "plan", "title": "plan (PlanState)", "iconId": "agent_planner", "bullets": ["tasks[]"] },
      { "id": "loop", "title": "loop (LoopState)", "iconId": "model_refresh", "bullets": ["maxTurns"] }
    ]
  },
  "secondaryEdges": [
    { "from": "loop", "to": "plan", "kind": "feedback", "label": "restore", "lane": "rightOuter" }
  ],
  "sidecars": [
    { "id": "hook-note", "attachTo": "loop", "side": "right", "title": "session_start hook", "bullets": ["loads saved loop state"] }
  ]
}
```

### Build a tree from data

When a script should rebuild the tree from data, use the same TreeSpec
reader and renderer as the CLI. This script takes the `spec.json` above and
preserves its options, asset pack, seed, title, and subtitle.

```js
import { readTreeSpec, writeTreeSpecDiagram } from "@locus-forge/locus-draw";

const [input = "spec.json", output = "out/tree.excalidraw"] = process.argv.slice(2);
writeTreeSpecDiagram(readTreeSpec(input), output);
```

Save the script as `diagram.mjs` beside `spec.json` and run it from that directory.

```sh
node diagram.mjs spec.json out/tree.excalidraw
```

For a tree per team or release, build each TreeSpec from your data. Give each
node an ID, a title, and an icon ID as in the example. Keep IDs stable when
the data changes. To place the tree into a scene that already has other
elements, use `layout.planTreeLayout` to choose a family and pass the resolved
options to the matching function, such as `layout.roadmapTree` for `roadmap-tree`.

`layout.processFlow(...)` accepts the same `root`, `secondaryEdges` and `sidecars`
as `layout.tree(...)`. It reverses direction on alternate rows.

Keep provenance, restore, audit, and feedback relationships as `secondaryEdges`
or `sidecars`. Do not hand-draw a long reverse arrow through the main trunk.

## Branching timelines

Use [`layout.timelineTree(scene, spec)`](type-timeline-tree.md) for automatic
placement. To fit a timeline into a larger scene, place these primitives at
explicit coordinates. Draw the background bands before the other elements.

- `layout.timeBands(scene, slices, { y?, height })` draws alternating bands with a
  32-unit header. Give each slice a `label`, `x` and `width`. Optional `gapDays`
  counts skipped calendar days before the slice.
- `layout.dotNode(scene, [x, y], opts)` returns a block with a `center`, a `dot`,
  `entry` and `exit` ports, a native `bindingTarget` and optional `labelBounds`.
  Choose `labelPlacement` from `above`, `below` or `right`. Set `merge` for a
  second ring or `deadEnd` for a stop mark. Supply an `id` for HTML details.
- `layout.forkList(scene, [x, y], items, opts?)` stacks parallel rows in a
  `list` or joins successive rows in a `ladder`. Use `inline: true` to align
  the first row with the given origin. The result includes `block`, `entry`,
  `exit` and a block for each row in `items[id]`.
- `layout.branchCurve(scene, from, to, opts?)` connects the first node's exit
  to the second node's entry. Choose `kind` from `fork`, `merge`, `straight` or
  `corridor`. Set `corridorY` to detour around an obstacle. Use `via` for
  intermediate points and `color` or `status` to style the line.

```js
import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 42 });
layout.timeBands(scene, [
  { label: "Apr 1", x: 0, width: 180 },
  { label: "Apr 2", x: 180, width: 240 },
  { label: "Apr 5", x: 420, width: 180, gapDays: 2 },
], { height: 220 });

const start = layout.dotNode(scene, [90, 120], { id: "start", title: "Baseline", status: "done", color: "#2563eb" });
const trials = layout.forkList(scene, [220, 96], [
  { id: "a", title: "Option A", status: "accepted", outgoing: true },
  { id: "b", title: "Option B", status: "killed", deadEnd: true },
], { style: "list", color: "#0f766e", connected: true });
const merge = layout.dotNode(scene, [510, 120], { id: "merge", title: "Merge", merge: true, status: "active", color: "#2563eb" });

layout.branchCurve(scene, start, trials.items.a, { kind: "fork", color: "#0f766e" });
layout.branchCurve(scene, start, trials.items.b, { kind: "fork", color: "#0f766e" });
layout.branchCurve(scene, trials.items.a, merge, { kind: "merge", color: "#0f766e" });
layout.branchCurve(scene, start, merge, { kind: "corridor", corridorY: 186, color: "#2563eb" });
scene.write("custom-timeline.excalidraw");
```

A standalone list draws its own stems. With `connected: true`, connect each
row using `branchCurve` and mark the rows that continue with `outgoing: true`.
Pass two node blocks or ports to keep both ends attached when moving them
in Excalidraw. Plain coordinate pairs draw an unbound line.
