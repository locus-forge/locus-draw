---
title: "Indented task checklist"
type: guide
status: active
updated: "2026-12-27T21:54:12Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Trace task status through indentation, vector glyphs and parent rollups in a narrow column."
---

# Indented task checklist

[Diagram examples](../README.md)

Trace task status through indentation, vector glyphs and parent rollups in a narrow column.

![Indented task checklist](../../../skills/locus-draw/assets/common-cases/indented-task-tree.png)

[Source](../../../skills/locus-draw/assets/common-cases/indented-task-tree.mjs) · [Scene](../../../skills/locus-draw/assets/common-cases/indented-task-tree.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/indented-task-tree.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/tree-authoring.md)

From a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw), choose a new output directory. Set `CHROMIUM_PATH` to use a specific browser.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/common-cases/indented-task-tree.mjs" out/indented-task-tree
```
