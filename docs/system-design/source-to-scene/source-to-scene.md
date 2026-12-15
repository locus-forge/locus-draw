---
title: From source to scene
type: system-design
status: active
updated: "2026-12-15T02:27:42Z"
source_commit: "e5a55b67e1d3"
update_event: "user_request"
context: "changes=M files=8"
description: "Explains where Draw gets its layout, how it checks transferred pages and how a Scene becomes a file, image or HTML viewer."
---

# From source to scene

PlantUML calculates the layout for a default `locus-draw build`. Draw converts
the SVG pages into editable Excalidraw elements. A legacy build starts with a
v1 model and lets Draw place the elements. In JavaScript or TypeScript, the
author composes a `Scene` directly.

![PlantUML pages, v1 models and JavaScript scenes enter the browser exporter through different paths](resources/maps/overview.png)

[Overview source](resources/maps/overview.puml) · [PlantUML transfer](#plantuml-transfer-sequence) · [Scene outputs](#javascript-and-typescript-outputs) · [Open the maps in Locus Map](#open-the-maps-in-locus-map)

Read the [package contract](../../contracts/package.md) for supported commands
and outputs, the [scene contract](../../contracts/scene.md) for the application
API and [diagram layout and appearance](../layout-rendering/layout-rendering.md)
for the rules that shape Draw-authored layouts.

## Components

The dashed frame marks the package boundary. PlantUML runs outside Draw and
calls Graphviz for diagram types that need it. The caller owns the output
folder. The [component diagram](resources/draw-components.png) also shows the
caller and the direct scene write. [Edit it in Excalidraw](resources/draw-components.excalidraw).

| Component | Responsibility |
| --- | --- |
| Build command | `src/bin/locus-draw.ts` delegates to `src/cli/`. The command router validates flags and selects transfer, legacy, compile or preview. |
| Legacy builder | `src/source/` parses and validates the previous Draw dialect and JSON model. It prints the PlantUML preview and projects the legacy model into drawing input. |
| Image export | `src/standalone/node/exportDrawing.ts` selects Chromium or resvg for a scene snapshot and publishes the output. |
| Transfer coordinator | `src/standalone/node/transfer.ts` uses `src/plantuml-transfer/` to run PlantUML, convert SVG pages and apply placements. It checks details before publishing. |
| Browser exporter | `src/standalone/browser/browserClient.ts` exposes `__drawTransfer` and `__drawBuild`. The first finishes a transferred page. The second builds and converts a v1 scene. The client also exposes `__drawExport` for an authored JS scene. |
| Scene API | `src/authoring/` provides `Scene`, manual composition, named graphs, strict templates and semantic redraw. |

`compile` writes the admitted v1 model and `preview` writes a PlantUML source
and its include file. Both commands run in Node. A `.map.json` source or a
`.puml` build with `--mode legacy` goes through the v1 model and publishes
`source.map.json` alongside the scene, PNG and diagnostics.

## PlantUML transfer sequence

A grid instruction can move a named shape and reroute its arrows before
the page enters Chromium. Draw checks the restored scene against that
placement. If an arrow changes targets during restore, the build stops
before it writes any pages.

![PlantUML transfer with an optional grid move and a failed restore check](resources/maps/plantuml.png)

[Transfer map source](resources/maps/plantuml.puml)

### Call order

Solid arrows are calls or file writes. Dashed arrows return values. Node export
keeps the grid and details records with each converted page. The browser call
takes the placed page and returns its restored scene and PNG.

![Call order for a default PlantUML build](resources/draw-transfer.png)

[Editable PlantUML transfer sequence](resources/draw-transfer.excalidraw)

- The runner admits includes and rejects malformed details before starting
  PlantUML. It validates the reported SVG pages and returns them in numeric order.
- Each browser call converts one page and uses official Excalidraw restore.
  Draw checks geometry, bindings and groups before exporting the PNG from
  that restored scene.
- Node export verifies the details against the restored scenes before
  publishing. Each page gets an `.excalidraw`, a PNG and a grid file.
  With `--svg`, Draw also renders an SVG from the restored scene.
  Pages with details also get a details file. Diagnostics cover the entire build.
- The publisher stages the complete result beside the destination. A
  pre-existing destination fails with `OUTPUT_EXISTS` and keeps its files.

In a checkout, trace the sequence through `src/cli/source.ts`,
`src/standalone/node/transfer.ts`, `src/plantuml-transfer/runner.ts` and
`src/plantuml-transfer/browser.ts`. The package and scene contracts above
define the supported interfaces.

## JavaScript and TypeScript outputs

![Scene methods for editable JSON, HTML and image export with Chromium or resvg](resources/maps/scene.png)

[Scene map source](resources/maps/scene.puml)

`scene.write()` saves editable JSON. `scene.writeHtml()` packages an SVG viewer
with the scene's bound details. Both run in Node.js. For a PNG together with
the scene and diagnostics, use `scene.export()`.

In automatic mode, Draw can use resvg if it cannot find or start Chromium
and no browser path was set.
A rendering error after startup stops the export. Check `officialRestore`
in `diagnostics.json` to see whether Excalidraw restored the scene.
The static renderer skips that step. In a checkout, see
`src/standalone/node/exportDrawing.ts` and `src/standalone/node/staticExport.ts`.

## Open the maps in Locus Map

Build the three maps into a fresh folder. The [library file](resources/maps/locus-map.toml)
connects **Transfer coordinator** and **Scene API** to their workflows.
Select a card or arrow to read its explanation and source references.
The line numbers refer to Draw 0.9.3 at `e5a55b6`.

```bash
# From the repository root with Locus Map 0.6.4 and Chromium available.
maps=docs/system-design/source-to-scene/resources/maps
library=$(mktemp -d)
cp "$maps/locus-map.toml" "$library/"
for topic in overview plantuml scene; do
  locus-map build --source "$maps/$topic.puml" --out-dir "$library/$topic"
done
locus-map view "$library/locus-map.toml"
```

## Rebuild the figures

The [Excalidraw source](resources/draw-architecture.mjs) writes the editable
component and sequence scenes. The renderer opens them in Chromium and writes
the adjacent PNGs.

```bash
# From a built Draw checkout. CHROMIUM_PATH points to a Chromium executable.
draw_figures=docs/system-design/source-to-scene/resources
node "$draw_figures/draw-architecture.mjs"
node scripts/render-skill-scenes.mjs --chromium "$CHROMIUM_PATH" \
  "$draw_figures/draw-components.excalidraw" "$draw_figures/draw-transfer.excalidraw"
```
