---
title: "Reuse an SVG"
type: guide
status: active
updated: "2026-12-27T21:54:12Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Build the fragment first if you want to modify it. The second command uses the packaged fragment so it can also run independently."
---

# Reuse an SVG

[Diagram examples](README.md)

Build the fragment first if you want to modify it. The second command uses the packaged fragment so it can also run independently.

## Create the request fragment

Draw a request from Client to API. The script uses `resvg` to turn text into paths so the exported SVG also works in the HTML viewer.

![Create the request fragment](../../skills/locus-draw/assets/examples/svg-reuse/fragment.png)

[Source](../../skills/locus-draw/assets/examples/svg-reuse/fragment.mjs) · [Scene](../../skills/locus-draw/assets/examples/svg-reuse/fragment.excalidraw) · [PNG](../../skills/locus-draw/assets/examples/svg-reuse/fragment.png) · [SVG](../../skills/locus-draw/assets/examples/svg-reuse/fragment.svg) · [Reference](../../skills/locus-draw/references/diagrams-js/authoring.md#export-a-scene-and-png)

From a project with [Draw installed](../../skills/locus-draw/references/setup/installation.md#install-draw), choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/examples/svg-reuse/fragment.mjs" out/fragment
```

## Place the fragment twice

Place the same SVG under Frontend and Mobile at 1.5 times its original size. Each placement moves independently.

![Place the fragment twice](../../skills/locus-draw/assets/examples/svg-reuse/reuse.png)

[Source](../../skills/locus-draw/assets/examples/svg-reuse/reuse.mjs) · [Scene](../../skills/locus-draw/assets/examples/svg-reuse/reuse.excalidraw) · [PNG](../../skills/locus-draw/assets/examples/svg-reuse/reuse.png) · [SVG](../../skills/locus-draw/assets/examples/svg-reuse/reuse.svg) · [Reference](../../skills/locus-draw/references/diagrams-js/authoring.md#reuse-an-svg-diagram)

From a project with [Draw installed](../../skills/locus-draw/references/setup/installation.md#install-draw), choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
# To reuse your own output, replace the packaged SVG path with out/fragment/scene.svg.
node "$skill_dir/assets/examples/svg-reuse/reuse.mjs" "$skill_dir/assets/examples/svg-reuse/fragment.svg" out/reuse
```
