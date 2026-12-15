---
title: From source to scene
type: system-design
status: active
updated: "2026-12-15T18:58:41Z"
source_commit: "09d128e6aa95"
update_event: "user_request"
context: "changes=M files=8"
description: "Traces a user prompt through an AI agent, the Draw CLI and PlantUML to an editable diagram. Explains direct Scene exports."
---

# From source to scene

“Show how booking works. I need a PNG and an editable diagram.”

The user sends this request and [booking.puml](resources/maps/booking.puml)
to an AI agent. The file already describes the booking form and its API.
The agent follows the [Draw skill](../../../skills/locus-draw/SKILL.md),
keeps the PlantUML source and passes its path to the `locus-draw` command-line tool.
The agent interprets the prompt. Draw reads the file.

![The user asks an agent for a diagram. The agent keeps the attached PlantUML file, runs the Draw CLI, checks the PNG and editable scene, and returns both files.](resources/maps/overview.png)

[Sequence source](resources/maps/overview.mjs) · [Participants and messages](resources/maps/overview.data.json) · [Open the maps in Locus Map](#open-the-maps-in-locus-map)

Read the numbered arrows from top to bottom. At steps 2 and 10 the agent
acts on its own. At step 6 the CLI converts the SVG to editable shapes.
Each of these arrows returns to the same lifeline. The notes explain the
alternative at step 2 and name the files at step 10. Only the final reply
at step 11 delivers both files to the user.

To repeat the agent’s call, run the `build` subcommand with the attached example.

```bash
# From the repository root with locus-draw, PlantUML and Chromium available.
# Use a new working directory so the example leaves any existing files alone.
example=$(mktemp -d)
cp docs/system-design/source-to-scene/resources/maps/booking.puml "$example/booking.puml"
(cd "$example" && locus-draw build --source booking.puml --out-dir out)
```

The CLI writes the files and prints a JSON summary with the output directory
and page filenames. The agent checks `out/booking.png` and
`out/booking.excalidraw` before sharing them with the user.

An author who already has a source file can run the CLI directly. For a
programmatic drawing, an agent or developer can import the [Scene API](#javascript-and-typescript-outputs)
and skip the CLI.

## Components

The [component diagram](resources/draw-components.png) shows the package
boundary and the caller's output folder. [Edit it in Excalidraw](resources/draw-components.excalidraw).

| Participant or module | Responsibility |
| --- | --- |
| AI agent | Interprets the request and chooses an authoring route. The skill provides instructions to the agent. |
| `locus-draw` CLI | `src/cli/main.ts` dispatches commands. For `build`, `src/cli/source.ts` selects a route by file type and mode. |
| PlantUML | An external executable that computes layout and returns SVG pages. Some diagram types require Graphviz. |
| PlantUML transfer | `transferBuild()` in `src/standalone/node/transfer.ts` runs PlantUML, converts its output, applies placements and checks details before publishing. |
| Browser exporter | Draw's client in Chromium restores elements through Excalidraw and renders the PNG. Its entry points in `src/standalone/browser/browserClient.ts` handle placed pages, v1 models and authored scenes. |
| Scene API | `src/authoring/scene.ts` lets JavaScript and TypeScript callers compose elements, write a file or request image export. |

### When the CLI uses the previous format

For an ordinary `.puml` input, `build` uses PlantUML's layout. A `.map.json`
input or an explicit `--mode legacy` selects the internal `legacyBuild()`
function in `src/standalone/node/build.ts`. Draw parses a v1 model, computes
its layout in the browser and writes `source.map.json` alongside the scene,
PNG and diagnostics.

The separate `compile` and `preview` commands stop before image export.
See the [package contract](../../contracts/package.md) for accepted inputs
and outputs, the [scene contract](../../contracts/scene.md) for the application
API and [diagram layout and appearance](../layout-rendering/layout-rendering.md)
for Draw's layout rules.

## PlantUML build

In the [example file](resources/maps/booking.puml), the author added
`'draw: place api at (2, 1)` to move the API rectangle. PlantUML computes
the layout first. Draw converts the SVG, moves the rectangle on the grid
and reroutes the arrow. Remove just the placement line and build into a
new folder to keep PlantUML’s original positions.

Both paths reach the same check in Chromium. If restoring the scene changes
an arrow target, Draw stops before writing any pages.

![PlantUML transfer with an optional grid move and a failed restore check](resources/maps/plantuml.png)

[Transfer map source](resources/maps/plantuml.puml)

### Call order

This closer view starts at the CLI call in the overview. Solid arrows show calls or file writes. Dashed arrows return values. The Node.js transfer code keeps the grid and detail records while the browser restores each page and renders its PNG.

![Call order for a default PlantUML build](resources/draw-transfer.png)

[Editable PlantUML transfer sequence](resources/draw-transfer.excalidraw)

- The runner admits includes and rejects malformed details before starting
  PlantUML. It validates the reported SVG pages and returns them in numeric order.
- Each browser call converts one page and uses official Excalidraw restore.
  Draw checks geometry, bindings and groups before exporting the PNG from
  that restored scene.
- The transfer code verifies details against the restored scenes before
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

Suppose the user sends booking data with the same request. The agent can
write a script that imports `Scene` and draws the form, API and arrow directly.
The script calls `scene.export()` for the requested pair. The agent checks
`scene.png` and `scene.excalidraw` and returns them to the user. The CLI
and PlantUML take no part in this run.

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
connects **locus-draw CLI** and **Alternative · JavaScript / TypeScript** to their workflows.
Select a card or arrow to read its explanation and source references.
The line numbers refer to Draw 0.9.3 at [`e1ac701`](https://github.com/locus-forge/locus-draw/tree/e1ac701161c412e352ffd1ad865d6005d6797563).

```bash
# From the repository root with Locus Map 0.6.5 and Chromium available.
maps=docs/system-design/source-to-scene/resources/maps
library=$(mktemp -d)
cp "$maps/locus-map.toml" "$library/"
mkdir "$library/overview"
cp "$maps/overview.mjs" "$maps/overview.data.json" "$library/overview/"
locus-map build --source "$library/overview/overview.mjs"
for topic in plantuml scene; do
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
