# JavaScript composition and layout

## Custom composition

Build child nodes first, distribute them, then wrap them in a
`layout.section(...)` so the frame is computed from the children. Bundled SVG
assets are embedded into the `.excalidraw` `files` automatically when you place
them.

```js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AssetRegistry, Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 42, assetRegistry: AssetRegistry.bundled() });

// Title + subtitle set the frame; start the body below them.
scene.text(40, 24, "Service request flow", { size: 28, width: 1160, align: "center" });
scene.text(40, 60, "Two measured sections, icon nodes inside each, arrows for the request path.", { size: 15, color: "#475569", width: 1160, align: "center" });

// Build named nodes, compose them into rows, then wrap each row in a measured section.
const edge = layout.row({
  client: layout.iconWithLabel(scene, "api_connector", 0, 0, { label: "Client" }),
  gateway: layout.iconWithLabel(scene, "function_router", 0, 0, { label: "Gateway" }),
  service: layout.iconWithLabel(scene, "robot_agent", 0, 0, { label: "Service" }),
}, { gap: 110 });
layout.section(scene, { title: "Edge", x: 40, y: 90, minWidth: 1160, minHeight: 200, children: [edge] });
layout.connect(scene, edge.client, edge.gateway);
layout.connect(scene, edge.gateway, edge.service);

const data = layout.row({
  store: layout.iconWithLabel(scene, "historical_database", 0, 0, { label: "Store" }),
  lake: layout.iconWithLabel(scene, "data_lake", 0, 0, { label: "Lake" }),
  metrics: layout.iconWithLabel(scene, "monitoring_dashboard", 0, 0, { label: "Metrics" }),
}, { gap: 110 });
layout.section(scene, { title: "Data", x: 40, y: 340, minWidth: 1160, minHeight: 200, children: [data] });
layout.connect(scene, data.store, data.lake);
layout.connect(scene, data.lake, data.metrics);
layout.connect(scene, edge.service, data.store, { dashed: true });

scene.write("out/foundational.excalidraw");
const out = JSON.parse(readFileSync("out/foundational.excalidraw", "utf8"));
assert.equal(out.type, "excalidraw");
assert.ok(out.elements.length > 0);
assert.ok(Object.keys(out.files ?? {}).length > 0);
```

Save the example as `diagram.mjs` and run `node diagram.mjs`. Open
`out/foundational.excalidraw` in Excalidraw to inspect it.

### Containers and sections

- For named node/box diagrams, prefer `diagram.flow(...)` before scene-level
  helpers. For custom scenes with text or icon cards, prefer `nodeCard(scene, ...)`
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
- A container earns its width from its children: group **3+ related child blocks** sharing a real ownership or runtime boundary (do not box a single node or a lone pair—a lone actor or durable surface should look like one node, not a full-width band). Keep container nesting **≤ 2 levels**, drop `minWidth`/`minHeight` so the frame hugs its content, or draw the bare node and connect to it. See [flowchart and workflow craft](../composition-types/craft-flowchart.md) for density and decluttering rules.
- **Measure card height strictly from content:** size workflow and custom cards
  from their actual wrapped title, bullets, and chips via `nodeCard` or
  `fitCard`/`fitText`. Never pass a uniform hardcoded height or stretch shorter
  cards to equalize a column or parallel branch.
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

For one long sequential chain with layout left open (for example ten events), compare a
top-down path with a clearly ordered wrapped/snake layout when the delivery benefits from compactness.
Keep each transition unambiguous at reading scale. This is a chain-specific choice, not a column,
width or pagination rule for other diagrams; an explicit user layout takes precedence.

### Layout family choice

Example widths, two-section counts and family defaults are illustrative. Size the composition from
its actual groups and measured children. Preserve requested spatial relationships; independent
columns can share a canvas without a tree root.

Before drawing, choose one reading direction (`LR` for sequential pipelines, 2–3 level decision trees, and 4–8 entity models; `TD` for hierarchies, vertical owner swimlanes, and tall schemas—hold it consistent across the view and balance rank widths instead of stretching 15+ siblings across one strip) and choose a layout family, recording the reason in your working notes or final answer:

- `tree` for real top-down hierarchy.
- `roadmap-tree` for a compact two-sided hierarchy around one topic.
- `mind-map` for one topic in pills with one branch port per parent (`direction: "horizontal" | "vertical"`, aliases `"LR" | "TB"`, default `"horizontal"`).
- `horizontal-tree` for left-to-right concept trees with compact leaf spacing.
- `wide-tree` for deep vertical hierarchy that needs wider panels.
- `process-flow` only when alternating rows suit the reader, for example a
  compact print layout where every turn keeps the sequence clear.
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

Use separate ports for parallel work. A `slot` is a fraction along a card edge.
It increases from left to right on horizontal edges and from top to bottom on
vertical edges. A side alone selects the midpoint. Match the slots to the order
of the branches at both the split and the join to avoid crossing the arrows.

```js
import { Scene, assertNativeBindings, layout, nodeCard } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 42 });
const card = (id, title, x, y) => nodeCard(scene, { id, title, x, y, width: 184 }).block;
const request = card("request", "Check request", 120, 0);
const merge = card("merge", "Merge checks", 120, 268);
const branches = [
  [card("stock", "Check stock", 0, 134), 0.25],
  [card("payment", "Check payment", 240, 134), 0.75],
];
for (const [branch, slot] of branches) {
  layout.connect(scene, request, branch, { from: { side: "bottom", slot }, to: "top", bindings: true });
  layout.connect(scene, branch, merge, { from: "bottom", to: { side: "top", slot }, bindings: true });
}
assertNativeBindings(scene.elements, { requireBoundArrows: true });
await scene.export(process.argv[2] ?? "out/branches");
```

For a horizontal merge, assign slots on the left edge in order from the upper
producer to the lower one. When a card blocks the route, pass its block in
`obstacles`. Compare the shortest clear route with a detour such as
`{ path: "outer", outerSide: "bottom", outerGap: 48 }`. Keep room for the
arrowhead and the label. Give each return its own destination and label.

## Grid with half-steps

Use this layout for overviews with parallel branches when card alignment and
connector paths need to be predictable. Set the grid before drawing cards.

1. **Set the center guides.** Choose column and row steps separately. Use the
   measured cards and reserve room for connectors and labels. For each axis,
   compute the center as `origin + level * step`. Place the card by subtracting
   half its width and half its height from its center.
2. **Keep the main paths aligned.** Use whole levels for ordinary placement.
   Use an explicit `±0.5` level offset when a shared or side card belongs
   between two guides. A half-step is half the spacing between guides on that
   axis. Keep a branch that reads down in one column.
3. **Connect measured card edges.** Align ports for a straight handoff. Leave
   the path unset for a shallow curve between offset cards. This example
   connects a card to a lower card with straight approaches at both ports.

   ```js
   layout.connect(scene, currentCard, nextCard, {
     from: "bottom",
     to: "top",
   });
   ```

   Pass the intended sides for other directions. Increase clearance if card
   sizes or labels leave too little room for a connection. Set
   `path: "orthogonal"` when the line must follow an orthogonal corridor.
4. **Inspect the scene or PNG.** Check alignment in both axes, arrow direction,
   readable labels, and clearance around cards. Fix placement or ports in the
   source and regenerate.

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
  For a long chain, choose the reading direction and available space first.
- a custom pipeline / swimlane — when phases, owners, or environments matter more than ancestry (draw it directly with `layout.section(...)` + `layout.row(...)`; see the foundational example in [custom composition](#custom-composition)).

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

Choose wrapped rows explicitly when the turns help the reader follow the intended sequence:

```bash
locus-draw tree-spec spec.json --layout process-flow --out diagram.excalidraw
```

Force a left-to-right hierarchy when the source is a wide conceptual tree:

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

`layout.processFlow(...)` takes the same `root` / `secondaryEdges` / `sidecars`
data as `layout.tree(...)`; rows snake so the primary sequence stays compact
while provenance and feedback arrows route through outer lanes.

Keep provenance, restore, audit, and feedback relationships as `secondaryEdges`
or `sidecars`. Do not hand-draw a long reverse arrow through the main trunk.
