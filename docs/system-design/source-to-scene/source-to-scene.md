---
title: From source to scene
type: system-design
status: active
updated: "2026-11-29T01:21:22Z"
source_commit: "3a254f9b267e"
update_event: "sync"
context: "changes=L files=21"
description: "Shows Draw build components and the default PlantUML transfer sequence."
---

# From source to scene

By default, `locus-draw build` sends a `.puml` file to the installed PlantUML
and transfers its SVG pages to editable Excalidraw scenes. A legacy build
starts from the v1 source model and computes its layout in Draw. Both CLI routes
use the prebuilt browser client for official Excalidraw restore and PNG export.
JS/TS authors can write a scene directly with `Scene.write()` or render the
scene, PNG and diagnostics through Chromium with `Scene.export()`.

Read the [package contract](../../contracts/package.md) for supported commands
and outputs, the [scene contract](../../contracts/scene.md) for the application
API and [diagram layout and appearance](../layout-rendering/layout-rendering.md)
for the rules that shape Draw-authored layouts.

## Components

The dashed frame marks the package boundary. The figure traces CLI builds and
the direct JS scene write. PlantUML calls the external Graphviz executable
for diagram types that need it. The JS PNG export uses the same Node and
browser export components as the CLI. The output folder belongs to the caller.

![Draw components and build paths](resources/draw-components.png)

[Editable component diagram](resources/draw-components.excalidraw)

| Component | Responsibility |
| --- | --- |
| CLI | `src/bin/locus-draw.ts` delegates to `src/cli/`. The command router validates flags and selects transfer, legacy, compile or preview. |
| Source v1 | `src/source/` parses and validates the previous Draw dialect and JSON model. It prints the PlantUML preview and projects the legacy model into drawing input. |
| Node export | `src/standalone/node/` coordinates either build route, serves the bundled client over loopback, controls Chromium and publishes the output. |
| PlantUML transfer | `src/plantuml-transfer/` admits local includes, invokes PlantUML, converts SVG pages and applies grid and details records. Its browser module completes one page. |
| Browser export | `src/standalone/browser/browserClient.ts` exposes `__drawTransfer` and `__drawBuild`. The first finishes a transferred page. The second builds and converts a v1 scene. The client also exposes `__drawExport` for an authored JS scene. |
| JS/TS authoring | `src/authoring/` provides `Scene`, manual composition, named graphs, strict templates and semantic redraw. |

`compile` writes the admitted v1 model and `preview` writes a PlantUML source
and its include file. Both commands run in Node. A `.map.json` source or a
`.puml` build with `--mode legacy` goes through the v1 model and publishes
`source.map.json` alongside the scene, PNG and diagnostics.

## PlantUML transfer sequence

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
  Pages with details also get a details file. Diagnostics cover the entire build.
- The publisher stages the complete result beside the destination. A
  pre-existing destination fails with `OUTPUT_EXISTS` and keeps its files.

In a checkout, trace the sequence through `src/cli/source.ts`,
`src/standalone/node/transfer.ts`, `src/plantuml-transfer/runner.ts` and
`src/plantuml-transfer/browser.ts`. The package and scene contracts above
define the supported interfaces.

## Rebuild the figures

The [diagram source](resources/draw-architecture.mjs) writes both editable
scenes. The renderer opens them in Chromium and writes the adjacent PNGs.

```bash
# From a built Draw checkout. CHROMIUM_PATH points to a Chromium executable.
draw_figures=docs/system-design/source-to-scene/resources
node "$draw_figures/draw-architecture.mjs"
node scripts/render-skill-scenes.mjs --chromium "$CHROMIUM_PATH" \
  "$draw_figures/draw-components.excalidraw" "$draw_figures/draw-transfer.excalidraw"
```
