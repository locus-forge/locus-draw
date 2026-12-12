---
title: "Reuse an SVG"
type: guide
status: active
updated: "2026-12-12T00:22:24Z"
source_commit: "6e8809319cca"
update_event: "sync"
context: "changes=XL files=371 task=T-26"
description: "Build the fragment first if you want to modify it. The second command uses the packaged fragment so it can also run independently."
---

# Reuse an SVG

[Diagram examples](README.md)

Build the fragment first if you want to modify it. The second command uses the packaged fragment so it can also run independently.

## Create the request fragment

Transfer one request from Client to API. Export the editable scene and a reusable SVG.

| PlantUML |
| --- |
| ![Create the request fragment from PlantUML](../../skills/locus-draw/assets/examples/svg-reuse/fragment.png) |
| [Source](../../skills/locus-draw/assets/examples/svg-reuse/fragment.puml) · [Scene](../../skills/locus-draw/assets/examples/svg-reuse/fragment.excalidraw) · [PNG](../../skills/locus-draw/assets/examples/svg-reuse/fragment.png) · [SVG](../../skills/locus-draw/assets/examples/svg-reuse/fragment.svg) · [Reference](../../skills/locus-draw/references/javascript-authoring.md) |

From a project with [Draw installed](../../skills/locus-draw/references/runtime.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --style handwritten --svg --source "$skill_dir/assets/examples/svg-reuse/fragment.puml" --out-dir out/fragment --chromium "$CHROMIUM_PATH"
```

## Place the fragment twice

Place the same SVG under Frontend and Mobile at 1.5 times its original size. Each placement moves independently.

| JavaScript |
| --- |
| ![Place the fragment twice from JavaScript](../../skills/locus-draw/assets/examples/svg-reuse/reuse.png) |
| [Source](../../skills/locus-draw/assets/examples/svg-reuse/reuse.mjs) · [Scene](../../skills/locus-draw/assets/examples/svg-reuse/reuse.excalidraw) · [PNG](../../skills/locus-draw/assets/examples/svg-reuse/reuse.png) · [SVG](../../skills/locus-draw/assets/examples/svg-reuse/reuse.svg) · [Reference](../../skills/locus-draw/references/javascript-authoring.md) |

From a project with [Draw installed](../../skills/locus-draw/references/runtime.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/examples/svg-reuse/reuse.mjs" "$skill_dir/assets/examples/svg-reuse/fragment.svg" out/reuse
```
