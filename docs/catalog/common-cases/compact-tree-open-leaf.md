---
title: "Open-leaf tree"
type: guide
status: active
updated: "2026-12-27T21:54:12Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Follow the billing release plan from the root to the leaves. The borderless leaves keep each task on one line."
---

# Open-leaf tree

[Diagram examples](../README.md)

Follow the billing release plan from the root to the leaves. The borderless leaves keep each task on one line.

![Open-leaf tree](../../../skills/locus-draw/assets/common-cases/compact-tree-open-leaf.png)

[Source](../../../skills/locus-draw/assets/common-cases/compact-tree-open-leaf.mjs) · [Scene](../../../skills/locus-draw/assets/common-cases/compact-tree-open-leaf.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/compact-tree-open-leaf.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/tree-authoring.md)

From a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw), choose a new output directory. Set `CHROMIUM_PATH` to use a specific browser.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/common-cases/compact-tree-open-leaf.mjs" out/compact-tree-open-leaf
```
