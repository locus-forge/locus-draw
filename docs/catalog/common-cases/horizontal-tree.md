---
title: "Horizontal tree with notes"
type: guide
status: active
updated: "2026-12-12T00:22:24Z"
source_commit: "6e8809319cca"
update_event: "sync"
context: "changes=XL files=371 task=T-26"
description: "Read the hierarchy from left to right. The side notes align with their subjects without widening every card."
---

# Horizontal tree with notes

[Diagram examples](../README.md)

Read the hierarchy from left to right. The side notes align with their subjects without widening every card.

| JavaScript |
| --- |
| ![Horizontal tree with notes from JavaScript](../../../skills/locus-draw/assets/common-cases/horizontal-tree.png) |
| [Source](../../../skills/locus-draw/assets/common-cases/horizontal-tree.mjs) · [Scene](../../../skills/locus-draw/assets/common-cases/horizontal-tree.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/horizontal-tree.png) · [Reference](../../../skills/locus-draw/references/tree-authoring.md) |

From a project with [Draw installed](../../../skills/locus-draw/references/runtime.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/common-cases/horizontal-tree.mjs" out/horizontal-tree
```
