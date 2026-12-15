---
title: "Indented task checklist"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Trace task status through indentation, vector glyphs and parent rollups in a narrow column."
---

# Indented task checklist

[Diagram examples](../README.md)

Trace task status through indentation, vector glyphs and parent rollups in a narrow column.

| JavaScript |
| --- |
| ![Indented task checklist from JavaScript](../../../skills/locus-draw/assets/common-cases/indented-task-tree.png) |
| [Source](../../../skills/locus-draw/assets/common-cases/indented-task-tree.mjs) · [Scene](../../../skills/locus-draw/assets/common-cases/indented-task-tree.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/indented-task-tree.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/tree-authoring.md) |

From a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/common-cases/indented-task-tree.mjs" out/indented-task-tree
```
