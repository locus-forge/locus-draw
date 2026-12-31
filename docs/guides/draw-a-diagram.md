---
title: Getting started
type: guide
status: active
updated: "2026-12-30T21:41:06Z"
source_commit: "ed0f93f4d078"
update_event: "user_request"
context: "changes=XL files=47"
description: "Create an editable reservation sequence, export PNG and SVG, and revise a message."
---

# Getting started

Create a reservation sequence in a JavaScript module. One run gives you an
editable Excalidraw scene and images for documentation. To start from a
different example, browse the [diagram catalog](../catalog/README.md).

## 1. Install the package

Use Node.js `^20.19.0 || >=22.12.0`. Install Draw in the project that holds
your diagrams. This example needs no separate layout engines.

```sh
npm install @locus-forge/locus-draw
npx --no-install locus-draw doctor
```

For a local release candidate, replace the install command with
`npm install "$DRAW_ARCHIVE"` where `DRAW_ARCHIVE` points to the supplied
archive. The `doctor` report identifies the available renderer. Draw uses
Chrome or Chromium when available and includes resvg for static export.
See [runtime tools](../contracts/package.md#runtime-tools-and-image-export)
for explicit renderer choices.

## 2. Write the sequence

Save this as `reservation.mjs` in the project directory. Participants appear
from left to right. Messages run from top to bottom in array order.
The [classic presentation](../../skills/locus-draw/references/diagrams-js/type-sequence.md)
uses print labels and a visible key. Calls have filled tips, returns are
dashed and asynchronous sends have open tips. Existing sources without
`presentation` retain their original appearance.

```js
import { buildDiagramSpec } from "@locus-forge/locus-draw";

const result = buildDiagramSpec({
  template: "sequence.interaction",
  presentation: "classic",
  title: "Reservation exchange",
  participants: [
    { id: "client", name: "Client" },
    { id: "api", name: "Reservation API" },
    { id: "db", name: "Inventory" },
  ],
  messages: [
    { id: "reserve", from: "client", to: "api", label: "Reserve seat", kind: "call" },
    { id: "hold", from: "api", to: "db", label: "Hold seat", kind: "call" },
    { id: "held", from: "db", to: "api", label: "Seat held", kind: "return" },
    { id: "confirm", from: "api", to: "client", label: "Reservation number", kind: "return" },
  ],
}, { seed: 608 });

if (!result.ok) throw new Error(JSON.stringify(result.diagnostics, null, 2));
for (const diagnostic of result.diagnostics) console.warn(diagnostic);
await result.scene.export(process.argv[2] ?? "out/reservation", { svg: true });
```

The [bundled sequence](../../skills/locus-draw/assets/types/sequence/draw-code.mjs)
also shows how to confirm a hold with a token. Its final `scene.write()` call
saves just the editable scene.

## 3. Export and inspect

Choose a new output directory for each run. Relative paths start at the
current working directory.

```sh
node reservation.mjs out/reservation
```

| File under `out/reservation/` | What to check |
| --- | --- |
| `scene.png` | The reader can follow all four messages in order. |
| `scene.svg` | The picture remains clear when scaled for your document. |
| `scene.excalidraw` | Participants, labels and arrows are separate editable objects. |
| `diagnostics.json` | `checks.renderer` identifies the renderer. Only Chromium performs official Excalidraw restore. |

The sequence template draws unbound arrows. After moving a participant in
the editor, check the arrows manually. For a repeatable change, edit
`reservation.mjs` and regenerate the outputs.

## 4. Change a message

Replace `"Reserve seat"` with `"Reserve aisle seat"`. Keep `id`, `from` and
`to` unchanged so the interaction keeps the same identity and direction.

```sh
node reservation.mjs out/reservation-2
```

Compare the two previews. Verify the longer request stays clear of the
lifelines and the reply still points back to the client.

For a larger diagram, let the canvas grow. Keep real stages in reading order
and leave space for branches and responses. Check the result at reading zoom.

## Next steps

- [JavaScript authoring](javascript-authoring.md) covers templates, custom layouts and HTML output.
- [How the agent skill works](author-with-an-agent/author-with-an-agent.md) follows a request through delivery.
- [Package and CLI](../contracts/package.md#commands) lists tools for settings, libraries, examples and assets.
