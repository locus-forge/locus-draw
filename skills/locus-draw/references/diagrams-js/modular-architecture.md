# Separate data, rendering, and HTML chrome

Use this scaling ladder alongside [JavaScript authoring](authoring.md) when a diagram has living data, shared components, or grows past a compact single-file script.

## Compose a static drawing

When the reader wants one finished diagram from separate JavaScript files,
choose the layout in the entry module. Start with the rendered PNG and provide
all imported files together, the editable scene and the exact rebuild command.
A static drawing needs no custom viewer or manual positioning.

1. **Choose one visible input.** For a numbered walkthrough, follow a setting
   through the command to its result. For example, `holdMinutes = 10` should
   appear as “Hold for 10 min” in the drawing. Put optional notes off that path.
2. **Build each part locally.** Pass the same `Scene` to each drawing function.
   Start at the local origin. Return a block with measured bounds and expose
   any child blocks that external arrows need to reach. Keep data imports
   free of export side effects.
3. **Compose in one entry point.** Place the next part relative to the
   preceding block’s right or bottom edge. Move a complete block with
   `translate`. Call `layout.connectRouted` only after placing both endpoints
   because it draws the arrow immediately.
   If a block moves, rebuild its routes or the tips can stay behind even
   with valid bindings. For [deferred routing](layout.md#custom-composition),
   queue links with `scene.connect` before or after placement. Call
   `scene.finalize()` before inspecting the arrows in `scene.elements`.
4. **Export once per drawing.** Check native bindings, call `await scene.export(out)`
   and inspect the PNG. If the last step shows another drawing, reuse the
   drawing function so its labels and shapes stay editable. Run the entry
   point with Node in a fresh output directory.

Use [layout and routing](layout.md) for placement and [module checks](checks.md#verify-reusable-submodules)
for reusable parts. Keep a small one-off drawing together unless the user
asks for modules or the parts have separate uses.

## Choose a module boundary

Keep editable diagram facts small and readable by separating **domain data**,
**scene rendering/components**, and **HTML viewer chrome**. Place code on the
lowest tier that solves the task:

| Tier | Where code lives | What belongs there | When to choose it |
| --- | --- | --- | --- |
| **1. Built-in Draw** | `@locus-forge/locus-draw` | `buildDiagramSpec`, `layout.*` (`roadmapTree`, `horizontalTree`, `wbsTree`, `indentedTaskTree`, `indentedTree`, `calloutRail`, `section`), `nodeCard`, core primitives (`divider`, `insetPanel`, `keyValueRow`, `segmentBar`, `addHatchOverlay`), `locus-draw tree-spec`, and `scene.toHtml(...)` / `toHtmlFragment(...)`. | **Default first choice.** Covers most diagrams without bespoke card geometry or custom HTML/CSS/JS. |
| **2. Shared Draw Library** | `<repo>/.locus/draw/library/library.json` (project) or `~/.locus-draw/library/library.json` (user) | Reusable `PlacedBlock` components (`components/*.mjs`), theme tokens and exported HTML option presets (`themes/*.mjs`), icon packs (`packs/*`), and domain `SKILL.md`. | Promote once **≥ 2 diagrams** or **≥ 2 repositories** share the same card grammar or theme (see [settings](../setup/settings.md#choose-the-scope-and-values)). |
| **3a. Flat data split** | Beside the diagram (`<name>.data.json`, `<name>.mjs`, optional `<name>.render.mjs`, `<name>.css`, `<name>.client.js`) | Facts or run state in `<name>.data.json` (or `data/state.json`), a thin build entrypoint (`15–50` lines) in `<name>.mjs`, and rendering in `<name>.render.mjs`. | A **single** visual grammar whose data or run state changes repeatedly, or one template with per-run JSON overlays. |
| **3b. Modular directory** | `<name>/` (`content/`, `theme.mjs`, `components/*.mjs`, optional `layout.mjs`, `diagram.mjs`) | Pure content modules (`content/`), frozen tokens (`theme.mjs`), typed `place*(scene, data, opts) => PlacedModule<TPorts>` factories (`components/`), and layout/assembly (`diagram.mjs` / `layout.mjs`). | **`≥ 2` triggers** (or explicit delegation): `≥ 3` distinct visual entities/grammars, `> 150–200` nonblank lines, parallel agent delegation (e.g. a lighter worker model), theme swapping, or a candidate `library.json` component. |

**Split rules and thresholds:**

- **Keep simple diagrams single-file (Tier 0):** strict templates, `diagram.flow`,
  `tree-spec`, and custom one-off scripts up to **150 nonblank lines** (inline
  data ≤ 60 lines, `1–2` entities, zero inline `<style>`/`<script>` strings,
  zero `html.replace(...)`) need no extra files or module wrappers.
- **Living or repeatedly updated data (Tier 3a):** store facts or per-run status
  overlays in `<name>.data.json` / `data/state.json` from the start (or use an
  owning CLI such as `locus-draw tree-spec` / `locus owner board`) so content
  and status updates never touch rendering code. Keep the entrypoint thin
  (**15–50 lines**). Use `<name>.data.mjs` (pure exported object, zero logic)
  only when multiline Markdown or comments are genuinely needed.
- **Typed modular composition (Tier 3b):** keep submodules plain ES modules with
  zero build step or plugin runtime:
  - Inject one shared `Scene` into every submodule factory
    `place*(scene, data, { theme, idPrefix, ... })` returning the exported
    `PlacedModule<TPorts>` shape (`{ id, block, ports, details? }`, importable
    as a TypeScript type or JSDoc `@returns {import("@locus-forge/locus-draw").PlacedModule<...>}`).
    Prefer building the container via `scene.module(id, body, { frame, ports })`
    (or `defineComponent`), whose `ModuleBlock<TPorts>` already implements
    `{ id, block, ports }` with parent containment and live `PortRef` handles.
    Build at `(0, 0)`, keep every port a live bindable `PlacedBlock` whose
    bounds refresh when `block` moves (via `layout.windowFrame`, `layout.group`,
    `layout.column`, `layout.indentedTree`, or `layout.calloutRail`), and pass
    `idPrefix` to `layout.indentedTree` and `layout.calloutRail` whenever two
    instances share a `Scene` so auto-registered HTML IDs never collide
    (`"repo"` and `"repo:"` normalize identically to `"repo:<id>"`; local
    `rows`/`cards` keys stay unprefixed, and `calloutRail` requires unique local
    item keys).
  - Submodules never import sibling components and never mutate shared template
    specs.
- **Edge ownership rule (where relationships live):** ask whether an edge must
  still exist without the current drawing (for example, to rebuild at `712 px`,
  carry run status in `state.json`, or inspect in a table/linter):
  - **Canvas-only connector (compositional map, e.g. trees + notes + doc sheets):**
    declare **zero edge table** in `content/`; wire every cross-module arrow
    in `diagram.mjs`. Use `scene.connect(srcPort, dstPort)` for deferred
    routing or `layout.connectRouted(scene, srcPort, dstPort, { bindings: true, ... })`
    once both ports are in place.
  - **Stateful workflow transition (template + `state.json` runs):** declare one
    canonical `transitions` registry in `content/` (`Object.freeze({ ... })`
    with JSDoc `/** @satisfies {Record<string, TransitionSpec>} */` in `.mjs`,
    or `as const satisfies Record<string, TransitionSpec>` in `.ts`),
    infer standard routes from placed `Bounds` in `layout.mjs`, and override
    only rare exceptions in a small typed `routeExceptions` map (never maintain
    a duplicate full routing list). Name replaceable workflow entrypoints
    `entry` (never `"start"`, which collides with `id: "start"` edges in
    global-ID targets like Locus Map). When the reader needs actual visit order,
    retry attempts, decision reasons, parallel joins, or `Next` versus a
    confirmed `In progress` start, project one ordered run record onto the fixed
    graph using [recorded workflow routes](recorded-workflow-routes.md).
- **Lean delegation contract (lighter worker models):** when delegating a
  component submodule, give the worker one input data shape, one `place*`
  signature, the fixed expected `ports` keys, and one reproducible verification
  script (see [module verification](checks.md#verify-reusable-submodules)).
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
