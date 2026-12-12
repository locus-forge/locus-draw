---
title: "Slim annotated cards"
type: guide
status: active
updated: "2026-12-12T00:22:24Z"
source_commit: "6e8809319cca"
update_event: "sync"
context: "changes=XL files=371 task=T-26"
description: "Use an icon and a second line only where the metadata adds information beyond the title."
---

# Slim annotated cards

[Diagram examples](../README.md)

Use an icon and a second line only where the metadata adds information beyond the title.

| JavaScript |
| --- |
| ![Slim annotated cards from JavaScript](../../../skills/locus-draw/assets/common-cases/slim-annotated-tree.png) |
| [Source](../../../skills/locus-draw/assets/common-cases/slim-annotated-tree.mjs) · [Scene](../../../skills/locus-draw/assets/common-cases/slim-annotated-tree.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/slim-annotated-tree.png) · [Reference](../../../skills/locus-draw/references/tree-authoring.md) |

From a project with [Draw installed](../../../skills/locus-draw/references/runtime.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/common-cases/slim-annotated-tree.mjs" out/slim-annotated-tree
```
