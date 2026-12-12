---
title: "Recognize a crossing"
type: guide
status: active
updated: "2026-12-12T00:22:24Z"
source_commit: "6e8809319cca"
update_event: "sync"
context: "changes=XL files=371 task=T-26"
description: "Follow the copy above the reviewer. The short route crosses the incoming review request once."
---

# Recognize a crossing

[Diagram examples](../README.md)

Follow the copy above the reviewer. The short route crosses the incoming review request once.

| PlantUML |
| --- |
| ![Recognize a crossing from PlantUML](../../../skills/locus-draw/assets/common-cases/crossing.png) |
| [Source](../../../skills/locus-draw/assets/common-cases/crossing.puml) · [Scene](../../../skills/locus-draw/assets/common-cases/crossing.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/crossing.png) · [Reference](../../../skills/locus-draw/references/common-cases.md) |

From a project with [Draw installed](../../../skills/locus-draw/references/runtime.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --mode legacy --style default --source "$skill_dir/assets/common-cases/crossing.puml" --out-dir out/crossing --chromium "$CHROMIUM_PATH"
```

[Compare the lower route](detour.md)
