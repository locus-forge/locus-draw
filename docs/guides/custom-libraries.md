---
title: Custom asset packs and domain libraries
type: guide
status: active
updated: "2026-12-05T21:36:01Z"
source_commit: "9650c7e7ec46"
update_event: "user_request"
context: "changes=XL files=44"
description: "Shows how to combine custom SVG/PNG asset packs, plain JS card helpers, and thin companion skills with Locus Draw."
---

# Custom asset packs and domain libraries

Locus Draw stays lightweight by design: there is no runtime plugin loader or
inheritance hierarchy to maintain. Domain teams bundle their extensions in a
portable **Locus Draw Library** (`library.json`, `schemaVersion: 1`) combining
four composable layers (see the full
[Locus Draw Library contract](../contracts/library/library.md)):

1. **Custom SVG/PNG asset packs (`packs/<name>/`)** — local directories (with or
   without a `manifest.json`) surfaced automatically when the library is
   registered or loaded directly via `AssetRegistry`.
2. **Plain JS card and connector helpers (`components/*.mjs`)** — ordinary ES
   modules built on `fitCard` / `nodeCard` that return `PlacedBlock` values with
   `.withBindingTarget(...)` so Draw's native routing and binding work out of
   the box.
3. **Frozen theme tokens (`themes/*.mjs`)** — plain `Object.freeze(...)` palette
   and spacing tokens accepted via an optional `theme` prop.
4. **Thin companion skills (`SKILL.md`)** — short (~30–80 line) domain rule
   files that declare vocabulary, pack icons, and card helpers while delegating
   layout, routing, export, and visual verification to `locus-draw`.

For runnable references covering external packs and full custom libraries, see:

- [examples/custom-libraries/football-tactics/](../../examples/custom-libraries/football-tactics/README.md) — 16 monochrome football SVGs + PNG club crest, JS card helpers, and companion skill.
- [examples/custom-libraries/prioritized-gantt/](../../examples/custom-libraries/prioritized-gantt/README.md) — collapsible `P0`/`P1`/`P2` priority swimlanes, proportional task progress bars, decision milestones (`◆`), bound dependency arrows, and `split-right` HTML export.
- [examples/custom-libraries/science-pack/](../../examples/custom-libraries/science-pack/README.md) — 64 monochrome math, statistics, physics, and biology icons (`science`).
- [examples/custom-libraries/humanities-pack/](../../examples/custom-libraries/humanities-pack/README.md) — 64 monochrome philosophy and psychology icons (`humanities`).
- [examples/custom-libraries/business-pack/](../../examples/custom-libraries/business-pack/README.md) — 64 monochrome product, sales, marketing, corporate finance, and personal finance icons (`business`).
- [examples/custom-libraries/health-pack/](../../examples/custom-libraries/health-pack/README.md) — 64 monochrome clinical care, anatomy, vitals, nutrition, fitness, and recovery icons (`health`).
- [examples/custom-libraries/travel-pack/](../../examples/custom-libraries/travel-pack/README.md) — 64 monochrome transport, documents, luggage, navigation, and stay icons (`travel`).

## Layer 1: Custom SVG and PNG asset packs

A custom pack is a directory containing SVG and/or raster assets (`svg`, `png`,
`jpg`/`jpeg`, `webp`). It works in two forms:

- **With a lightweight `manifest.json`** (recommended for search and aliases):
  list each asset's `id`, relative `filename` (resolved against the pack root
  or its `svg/` subfolder), optional `group`, `aliases`, `label`,
  `description`, and `keywords`.
- **Without a manifest** (directory fallback): drop `.svg` and `.png` files into
  the pack directory (or its `svg/` subfolder). Draw derives IDs, labels, and
  search tokens directly from filenames.

For monochrome SVG icons that adapt to card colors, author them with
`stroke="currentColor"` (or `fill="currentColor"`) and pass `{ tint: "#1d4ed8" }`
to `scene.placeAsset(...)`.

### Wire libraries and packs into settings

Register a structured **Locus Draw Library** directory once in
`.locus/locus.draw.json` (project scope) or `~/.locus-draw/settings.json`
(user scope), or place it in a conventional location
(`.locus/draw/library/library.json` or `~/.locus-draw/library/library.json`)
for automatic discovery:

```json
{
  "method": "js",
  "style": "handwritten",
  "libraries": [
    {
      "name": "football-tactics",
      "path": "../examples/custom-libraries/football-tactics"
    }
  ]
}
```

- Paths resolve relative to the profile file's directory; `~/` expands against
  the home directory.
- Project entries override user entries with the same `name`.
- Packs declared inside a library's `library.json` automatically appear in
  `locus-draw assets` and `AssetRegistry.fromConfig()`. Full pack precedence
  (highest to lowest, deduplicated by pack `name`) is: explicit project
  `assetPacks` > project library `packs` > explicit user `assetPacks` > user
  library `packs`. Within the same scope, explicit `assetPacks` override
  library-declared `packs`; across scopes, project library `packs` outrank
  explicit user `assetPacks`. Legacy loose `.mjs`/`.md` entries in `libraries`
  continue to work unchanged.
- **Upgrading from an older `football-tactics` profile:** replace **both** the
  old `assetPacks` (`.../pack`) and `libraries` (`.../cards.mjs`) entries with
  the single `football-tactics` library entry above. Keeping the old explicit
  project `assetPacks` entry would outrank the library's `packs/football` path.
- Custom pack names must be lowercase slugs (`^[a-z0-9][a-z0-9_-]*$`) and
  cannot reuse reserved names (`core`, `trading`, `general`, `tech`, `all`).

### Discover libraries and packs from the CLI

Use the read-only discovery commands to inspect libraries statically (without
executing library JavaScript) and browse icons in small batches:

```bash
locus-draw settings
locus-draw library list
locus-draw library show football-tactics --json
locus-draw assets packs
locus-draw assets --pack football groups
locus-draw assets --pack football list --group players --limit 16 --offset 0
locus-draw assets --pack football show player_jersey
locus-draw assets search "whistle" --pack football --limit 5
locus-draw assets search "inductor" --pack science --group physics-mechanics-em --limit 5
```

### Load packs and embed images in JS/TS

```js
import { AssetRegistry, Scene } from "@locus-forge/locus-draw";

// Option A: load bundled + all configured packs from .locus/locus.draw.json
const configured = await AssetRegistry.fromConfig();

// Option B: load a pack explicitly and merge with bundled core icons
const custom = AssetRegistry.loadPack("./pack");
const merged = AssetRegistry.merge(
  AssetRegistry.bundled("core"),
  { registry: custom, prefix: "football" },
);

const scene = new Scene({ style: "handwritten", assetRegistry: merged });
scene.placeAsset("football:player_jersey", 40, 40, 28, { tint: "#1d4ed8" });
scene.placeAsset("football:team_crest", 100, 40, 48); // PNG auto-detected
scene.embedImage("./pack/team_crest.png", 180, 40, 48, 48);
```

`AssetRegistry.fromDirectory(dir)` loads both `.svg` and `.png` files by
default (passing an explicit `pattern` such as `"*.svg"` preserves single-type
filtering). `Scene.embedImage` and `Scene.embedImageData` auto-detect
`image/svg+xml`, `image/png`, `image/jpeg`, and `image/webp` from magic bytes
or file extensions while keeping `embedSvg` / `embedSvgData` unchanged.

## Layer 2: Plain JS card helpers

Keep domain shapes as plain functions that take a `Scene` and return a
`PlacedBlock` with `.withBindingTarget(frame)`:

```js
export function playerCard(scene, x, y, { number, name, role, tint, registry }) {
  const frame = scene.rect(x, y, 126, 62, { color: tint, strokeWidth: 2 });
  frame.backgroundColor = "#eff6ff";
  const icon = scene.placeAsset("player_jersey", x + 10, y + 14, 24, { registry, tint });
  const title = scene.text(x + 42, y + 10, `#${number} ${name}`, { size: 15, color: "#1e293b", w: 76 });
  const sub = scene.text(x + 42, y + 32, role, { size: 12, color: tint, w: 76 });
  return scene.group([frame, icon, title, sub]).withBindingTarget(frame);
}
```

Because `playerCard` returns a `PlacedBlock` whose `bindingTarget` is `frame`,
Draw's `layout.connect` and `layout.connectRouted` bind arrows directly to the
card boundary with `bindings: true`, and `validateDiagram` / `assertNativeBindings`
check the scene automatically.

## Layer 3: Thin companion skills

When working with coding agents, keep your domain skill thin and additive:

1. Point the agent to the configured pack (`locus-draw assets --pack <name> list`)
   and helper module (`libraries` in `locus-draw settings`).
2. State domain-specific visual grammar (colors, card helpers, connector kinds,
   and standard terminology).
3. Defer setup, routing, export (`scene.export`), and visual verification to
   `locus-draw` rather than copying Draw's instructions.

Draw's own skill (`skills/locus-draw/SKILL.md`) explicitly prefers configured
`assetPacks`, `libraries`, and active companion domain skills over Draw's
default card styles and bundled icons.
