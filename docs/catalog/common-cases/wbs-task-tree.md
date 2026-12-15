---
title: "Work breakdown with a prerequisite"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Read the hanging leaves by branch, then follow the cross-branch prerequisite separately from the hierarchy."
---

# Work breakdown with a prerequisite

[Diagram examples](../README.md)

Read the hanging leaves by branch, then follow the cross-branch prerequisite separately from the hierarchy.

| JavaScript |
| --- |
| ![Work breakdown with a prerequisite from JavaScript](../../../skills/locus-draw/assets/common-cases/wbs-task-tree.png) |
| [Source](../../../skills/locus-draw/assets/common-cases/wbs-task-tree.mjs) · [Scene](../../../skills/locus-draw/assets/common-cases/wbs-task-tree.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/wbs-task-tree.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/tree-authoring.md) |

From a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/common-cases/wbs-task-tree.mjs" out/wbs-task-tree
```
