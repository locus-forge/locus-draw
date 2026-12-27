---
title: Custom asset packs and domain libraries
type: guide
status: active
updated: "2026-12-27T22:00:45Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=654"
description: "Shows how to combine custom SVG/PNG asset packs, plain JS card helpers, and thin companion skills with Locus Draw."
---

# Custom asset packs and domain libraries

A [Locus Draw Library](../contracts/library/library.md) groups reusable
JavaScript components, theme tokens, icon packs and optional agent guidance.
Only `library.json` is required. Register the library to discover its
contents, then import the trusted modules you need in your `.mjs` file.

1. Store domain artwork under `packs/<name>/`.
2. Use `components/*.mjs` for card and connector helpers. For native bindings,
   return `PlacedBlock` values with a frame set through `.withBindingTarget(frame)`.
3. Store shared palette and spacing values in `themes/*.mjs`. Components can
   accept these as an optional `theme` property.
4. Use `SKILL.md` for domain rules. Link to Draw for layout, routing and export.

The following examples live in the source checkout. To use them from an npm project, copy the selected directories under `examples/custom-libraries/` in that project.

- [examples/custom-libraries/football-tactics/](../../examples/custom-libraries/football-tactics/README.md) — 16 monochrome football SVGs + PNG club crest, JS card helpers, and companion skill.
- [examples/custom-libraries/prioritized-gantt/](../../examples/custom-libraries/prioritized-gantt/README.md) — collapsible `P0`/`P1`/`P2` priority swimlanes, proportional task progress bars, decision milestones (`◆`), bound dependency arrows, and `split-right` HTML export.
- [examples/custom-libraries/experiment-card/](../../examples/custom-libraries/experiment-card/README.md) — ADR-015 structured ML experiment cards (`experimentCard`), data-driven `experimentComparison` composite, separated RMSE vs account planes, and self-contained `split-right` HTML export.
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
  `description`, `keywords`, `synonyms` and `negative_keywords`. Use English strings for discovery and arrays for the three term fields. See [migration guidance](icon-packs.md#migrate-search-consumers).
- **Without a manifest** (directory fallback): drop `.svg` and `.png` files into
  the pack directory (or its `svg/` subfolder). Draw derives IDs, labels, and
  search tokens directly from filenames.

For monochrome SVG icons that adapt to card colors, author them with
`stroke="currentColor"` (or `fill="currentColor"`) and pass `{ tint: "#1d4ed8" }`
to `scene.placeAsset(...)`.

### Wire libraries and packs into settings

For this example, keep `football-tactics/` under `examples/custom-libraries/`
at the project root. Merge the following keys into the project profile
`.locus/locus.draw.json`. The relative path starts in `.locus/`. If the
project has no `.git` directory, pass `--project .` from its root.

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

- For a personal registration use `~/.locus-draw/settings.json` and adjust
  the path relative to that file. A `~/` prefix expands to your home directory.
- For automatic discovery, put `library.json` in `.locus/draw/library/` or
  `~/.locus-draw/library/` with the files it references.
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

Run these discovery commands from the project root. They inspect the
manifest without executing library JavaScript.

```sh
npx --no-install locus-draw settings --project .
npx --no-install locus-draw library list --project .
npx --no-install locus-draw library show football-tactics --project . --json
npx --no-install locus-draw assets packs --project .
npx --no-install locus-draw assets --pack football groups --project .
npx --no-install locus-draw assets --pack football list --group players --limit 16 --offset 0 --project .
npx --no-install locus-draw assets --pack football show player_jersey --project .
npx --no-install locus-draw assets search "whistle" --pack football --limit 5 --project .
```

### Load packs and embed images in JavaScript

Save the example as `team.mjs` and run `node team.mjs` from the project
root. `AssetRegistry.fromConfig()` includes `core` and all configured packs by
default. Pass `packs` to request an exact selection.

```js
import { AssetRegistry, Scene } from "@locus-forge/locus-draw";
import { resolveSettings } from "@locus-forge/locus-draw/settings";

const { style } = await resolveSettings({ project: "." });
const assetRegistry = await AssetRegistry.fromConfig({ project: ".", packs: ["football"] });
const scene = new Scene({ style: style.value, assetRegistry });
scene.placeAsset("football:player_jersey", 40, 40, 28, { tint: "#1d4ed8" });
scene.placeAsset("football:team_crest", 100, 40, 48);
scene.write("team.excalidraw");
```

To load a pack directly without a profile, use its directory relative to the
working directory. A prefix distinguishes icons with the same ID.

```js
import { AssetRegistry, Scene } from "@locus-forge/locus-draw";

const pack = "./examples/custom-libraries/football-tactics/packs/football";
const custom = AssetRegistry.loadPack(pack);
const assetRegistry = AssetRegistry.merge(
  AssetRegistry.bundled("core"),
  { registry: custom, prefix: "football" },
);
const scene = new Scene({ assetRegistry });
scene.placeAsset("football:player_jersey", 40, 40, 28);
scene.embedImage(pack + "/team_crest.png", 100, 40, 48, 48);
scene.write("team-direct.excalidraw");
```

`AssetRegistry.fromDirectory(dir)` loads both `.svg` and `.png` files by
default (passing an explicit `pattern` such as `"*.svg"` preserves single-type
filtering). `Scene.embedImage` and `Scene.embedImageData` auto-detect
`image/svg+xml`, `image/png`, `image/jpeg`, and `image/webp` from magic bytes
or file extensions while keeping `embedSvg` / `embedSvgData` unchanged.

## Layer 2: Plain JS card helpers

Keep domain shapes as plain functions that take a `Scene`, measure text with
`fitCard` (or `nodeCard`) so multi-line titles and rows wrap without fixed
frame heights, and return a `PlacedBlock` with `.withBindingTarget(frame)`:

```js
import { fitCard } from "@locus-forge/locus-draw";

export function tacticNoteCard(scene, x, y, { id = "note", title, bullets = [], width = 320, accent = "#1d4ed8" }) {
  const padding = 16;
  const fitted = fitCard({
    id,
    title,
    rows: bullets.map((bullet, i) => ({ id: `${id}.row[${i}]`, text: `- ${bullet}`, maxLines: 6 })),
    width,
    padding,
    titleSize: 15,
    rowSize: 12.5,
    titleGap: 10,
    rowGap: 8,
    metrics: scene.textMetrics,
  });

  // Use the wrapped text height to size the frame.
  const frame = scene.rect(x, y, fitted.width, fitted.height, { color: accent, strokeWidth: 2 });
  frame.backgroundColor = "#eff6ff";
  const elements = [frame];

  if (fitted.title) {
    elements.push(scene.text(x + fitted.title.x, y + fitted.title.y, fitted.title.fitted.text, {
      size: fitted.title.fitted.size,
      color: "#1e293b",
      width: fitted.title.availableWidth,
      lineHeight: fitted.title.fitted.lineHeight,
    }));
  }
  for (const row of fitted.rows) {
    elements.push(scene.text(x + row.x, y + row.y, row.fitted.text, {
      size: row.fitted.size,
      color: "#475569",
      width: row.availableWidth,
      lineHeight: row.fitted.lineHeight,
    }));
  }
  return scene.group(elements).withBindingTarget(frame);
}
```

Because `tacticNoteCard` sizes `frame` from `fitCard` and returns a `PlacedBlock`
whose `bindingTarget` is `frame`, long titles and bullets wrap cleanly inside the
card boundary, Draw's `layout.connect` and `layout.connectRouted` bind arrows
directly to the frame with `bindings: true`, and callers can invoke
`validateDiagram(...)` and `assertNativeBindings(scene.elements)` explicitly to
verify layout clearance and native bindings before export.

## Layer 3: Companion skills

List the team's icon IDs, card helpers, connector kinds, colors and preferred
terms in the companion skill. Point authors to `locus-draw library show` and
`locus-draw settings` to find the installed modules and packs.

Use the [Draw skill](../../skills/locus-draw/SKILL.md) for setup, layout,
routing, export and visual checks. Keep domain-specific rules in the library.
