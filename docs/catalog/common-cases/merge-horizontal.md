---
title: "Merge three inputs"
type: guide
status: active
updated: "2026-12-12T00:22:24Z"
source_commit: "6e8809319cca"
update_event: "sync"
context: "changes=XL files=371 task=T-26"
description: "Keep the middle path straight. Arrange the other inputs on the same side in the order of their producers."
---

# Merge three inputs

[Diagram examples](../README.md)

Keep the middle path straight. Arrange the other inputs on the same side in the order of their producers.

| PlantUML |
| --- |
| ![Merge three inputs from PlantUML](../../../skills/locus-draw/assets/common-cases/merge-horizontal.png) |
| [Source](../../../skills/locus-draw/assets/common-cases/merge-horizontal.puml) · [Scene](../../../skills/locus-draw/assets/common-cases/merge-horizontal.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/merge-horizontal.png) · [Reference](../../../skills/locus-draw/references/common-cases.md) |

From a project with [Draw installed](../../../skills/locus-draw/references/runtime.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --mode legacy --style default --source "$skill_dir/assets/common-cases/merge-horizontal.puml" --out-dir out/merge-horizontal --chromium "$CHROMIUM_PATH"
```
