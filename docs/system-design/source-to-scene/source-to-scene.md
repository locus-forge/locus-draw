---
title: From source to scene
type: system-design
status: active
updated: "2026-12-27T22:00:46Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=654"
description: "Trace a JavaScript booking diagram through scene composition, rendering and publication."
---

# From source to scene

“Show how booking works. I need a PNG and an editable diagram.”

The agent checks who makes the request and which service receives it.
In [booking.mjs](resources/maps/booking.mjs) the form sends a single
request to the booking API. The script imports Draw directly. Node.js runs
the module and waits for `scene.export()` to finish.

![A booking form sends Reserve seat to the booking API](resources/maps/booking.png)

Run the script from a built Draw checkout. Use a new output directory.

```sh
node docs/system-design/source-to-scene/resources/maps/booking.mjs out/booking
```

Open `out/booking/scene.png` to read the request. Open
`out/booking/scene.excalidraw` and move the API card. The arrow should
follow it. Inspect `out/booking/diagnostics.json` for the renderer and any
warnings. The PNG alone cannot tell you whether the arrow is bound.

## Follow the request

![An agent turns a booking request into a JavaScript file, runs it, checks both exports and returns them](resources/maps/overview.png)

[Sequence source](resources/maps/overview.mjs) · [Participants and messages](resources/maps/overview.data.json) · [Open both maps in Locus Map](#open-the-maps-in-locus-map)

Follow the numbered arrows from top to bottom. At step 2 the agent writes
the script. At step 6 the script requests the image and editable scene
together. This run uses Chromium. The browser returns the restored scene
and its PNG, then Draw publishes the files. The agent checks both outputs
at step 11 before sending them to the user. The folded notes explain
actions on the agent's own lifeline.

## Components

![The Scene API writes JSON or HTML directly and delegates image rendering to Chromium or resvg](resources/draw-components.png)

[Editable component diagram](resources/draw-components.excalidraw) · [JavaScript source](resources/draw-architecture.mjs)

| Owner | Responsibility |
| --- | --- |
| `src/authoring/scene.ts` | Create elements and their bindings. Write editable JSON with `scene.write()` or request a rendered export from a snapshot. |
| `src/html/` | Resolve semantic details and package SVG with a viewer for `scene.writeHtml()`. |
| `src/standalone/node/exportDrawing.ts` | Select the renderer and assemble one export from the resulting scene, image and diagnostics. |
| `src/standalone/browser/exportDrawingBrowser.ts` | Load fonts, restore elements with Excalidraw, verify identities and bindings and render from the restored elements. |
| `src/standalone/node/staticExport.ts` | Draw supported scenes in Node.js with resvg. |
| `src/standalone/node/publish.ts` | Stage the complete set of files before making them available in the output directory. |

## Choose an output

![Scene methods for editable JSON, HTML and image export with Chromium or resvg](resources/maps/scene.png)

[Workflow source](resources/maps/scene.mjs)

For a drawing you can edit, use `scene.write()`. For a portable viewer,
use `scene.writeHtml()`. Both run in Node.js. For an image together with
an editable drawing, use `await scene.export(outDir)`. Set `svg: true`
to include an SVG.

In automatic mode, a missing browser or failed launch can trigger a fallback
to resvg when no browser path was configured. A rendering error after
startup stops the export. In the diagnostic report, `checks.officialRestore`
says whether Excalidraw restored the scene. Check the
[package contract](../../contracts/package.md) for renderer limits,
the [scene contract](../../contracts/scene.md) for application data and
[layout and appearance](../layout-rendering/layout-rendering.md) for
routing rules.

## Open the maps in Locus Map

The optional [library](resources/maps/locus-map.toml) connects **Choose the
output** on the sequence to the workflow. Select the first card in the
workflow to go back. Each view also has a standalone PNG above.

```sh
# From a built checkout with Locus Map and Chromium available.
maps=docs/system-design/source-to-scene/resources/maps
library=$(mktemp -d)
cp "$maps/locus-map.toml" "$library/"
for topic in overview scene; do
  mkdir -p "$library/src/$topic"
  cp "$maps/$topic.mjs" "$library/src/$topic/"
  if test "$topic" = overview; then cp "$maps/overview.data.json" "$library/src/overview/"; fi
  locus-map build --source "$library/src/$topic/$topic.mjs" --source-root . \
    --style default --out-dir "$library/$topic"
done
locus-map view "$library/locus-map.toml"
```

## Rebuild the figures

The library build writes `overview/overview.png` and `scene/scene.png`.
The following command exports the component diagram and its editable scene.

```sh
# From a built checkout. Use a new destination.
node docs/system-design/source-to-scene/resources/draw-architecture.mjs out/components
```

Check the image and bindings before replacing the figures beside their sources.
