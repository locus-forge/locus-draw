---
title: "Work breakdown with a prerequisite"
type: guide
status: active
updated: "2026-12-27T21:54:12Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Read the hanging leaves by branch, then follow the cross-branch prerequisite separately from the hierarchy."
---

# Work breakdown with a prerequisite

[Diagram examples](../README.md)

Read the hanging leaves by branch, then follow the cross-branch prerequisite separately from the hierarchy.

![Work breakdown with a prerequisite](../../../skills/locus-draw/assets/common-cases/wbs-task-tree.png)

[Source](../../../skills/locus-draw/assets/common-cases/wbs-task-tree.mjs) · [Scene](../../../skills/locus-draw/assets/common-cases/wbs-task-tree.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/wbs-task-tree.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/tree-authoring.md)

From a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw), choose a new output directory. Set `CHROMIUM_PATH` to use a specific browser.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/common-cases/wbs-task-tree.mjs" out/wbs-task-tree
```
