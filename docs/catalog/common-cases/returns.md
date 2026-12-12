---
title: "Reserve a return lane"
type: guide
status: active
updated: "2026-12-12T00:22:24Z"
source_commit: "6e8809319cca"
update_event: "sync"
context: "changes=XL files=371 task=T-26"
description: "Read the forward handoffs down the right column. The outside path sends changes back to the author and the inside path returns to clarification."
---

# Reserve a return lane

[Diagram examples](../README.md)

Read the forward handoffs down the right column. The outside path sends changes back to the author and the inside path returns to clarification.

| PlantUML |
| --- |
| ![Reserve a return lane from PlantUML](../../../skills/locus-draw/assets/common-cases/returns.png) |
| [Source](../../../skills/locus-draw/assets/common-cases/returns.puml) · [Scene](../../../skills/locus-draw/assets/common-cases/returns.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/returns.png) · [Reference](../../../skills/locus-draw/references/common-cases.md) |

From a project with [Draw installed](../../../skills/locus-draw/references/runtime.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --mode legacy --style default --source "$skill_dir/assets/common-cases/returns.puml" --out-dir out/returns --chromium "$CHROMIUM_PATH"
```
