---
title: "One PNG from several JavaScript files"
type: guide
status: active
updated: "2026-12-29T02:18:46Z"
source_commit: "652804683487"
update_event: "user_request"
context: "changes=L files=19"
description: "Build one diagram from several JavaScript files."
---

# One PNG from several JavaScript files

[Diagram examples](../README.md)

Follow a ten-minute hold from the project settings to the reservation diagram. One entry point places the file tree, command, note and result.

![The script reads holdMinutes from settings.mjs and shows Hold for 10 min between seat selection and the two possible outcomes.](../../../skills/locus-draw/assets/examples/composition/compose.png)

[Source](../../../skills/locus-draw/assets/examples/composition/compose.mjs) · [Scene](../../../skills/locus-draw/assets/examples/composition/compose.excalidraw) · [PNG](../../../skills/locus-draw/assets/examples/composition/compose.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/modular-architecture.md#compose-a-static-drawing)

## Run the walkthrough

Start in a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw).
Use a fresh output directory. The command on the canvas draws only the
reservation. This command draws the whole walkthrough.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/examples/composition/compose.mjs" out/walkthrough
```

Open `out/walkthrough/scene.png`. The editable version is `scene.excalidraw` beside it.

## Change one part

Save `compose.mjs` and all three imports together in a new `booking/` directory.

- [folders.mjs](../../../skills/locus-draw/assets/examples/composition/folders.mjs) draws the two input files and returns their rows as arrow targets.
- [settings.mjs](../../../skills/locus-draw/assets/examples/composition/settings.mjs) supplies the hold time. Change it to 15 to update both the note and the blue step.
- [seat.mjs](../../../skills/locus-draw/assets/examples/composition/seat.mjs) draws the reservation in either scene. Importing it adds no output files.

From `booking/`, run `node compose.mjs walkthrough` for the full picture or
`node seat.mjs out` for the reservation alone. To move the preview, change
the gap passed to `translate` in `compose.mjs`. The entry point computes the
external routes after placement and exports once.
