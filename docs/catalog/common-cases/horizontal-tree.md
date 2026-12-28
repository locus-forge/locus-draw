---
title: "Horizontal tree with notes"
type: guide
status: active
updated: "2026-12-27T21:54:12Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Read the hierarchy from left to right. The side notes align with their subjects without widening every card."
---

# Horizontal tree with notes

[Diagram examples](../README.md)

Read the hierarchy from left to right. The side notes align with their subjects without widening every card.

![Horizontal tree with notes](../../../skills/locus-draw/assets/common-cases/horizontal-tree.png)

[Source](../../../skills/locus-draw/assets/common-cases/horizontal-tree.mjs) · [Scene](../../../skills/locus-draw/assets/common-cases/horizontal-tree.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/horizontal-tree.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/tree-authoring.md)

From a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw), choose a new output directory. Set `CHROMIUM_PATH` to use a specific browser.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/common-cases/horizontal-tree.mjs" out/horizontal-tree
```
