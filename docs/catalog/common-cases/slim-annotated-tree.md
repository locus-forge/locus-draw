---
title: "Slim annotated cards"
type: guide
status: active
updated: "2026-12-27T21:54:12Z"
source_commit: "ce678ceb80b7"
update_event: "user_request"
context: "changes=XL files=629"
description: "Use an icon and a second line only where the metadata adds information beyond the title."
---

# Slim annotated cards

[Diagram examples](../README.md)

Use an icon and a second line only where the metadata adds information beyond the title.

![Slim annotated cards](../../../skills/locus-draw/assets/common-cases/slim-annotated-tree.png)

[Source](../../../skills/locus-draw/assets/common-cases/slim-annotated-tree.mjs) · [Scene](../../../skills/locus-draw/assets/common-cases/slim-annotated-tree.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/slim-annotated-tree.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/tree-authoring.md)

From a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw), choose a new output directory. Set `CHROMIUM_PATH` to use a specific browser.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/common-cases/slim-annotated-tree.mjs" out/slim-annotated-tree
```
