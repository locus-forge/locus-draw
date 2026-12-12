---
title: "Place a compact fork"
type: guide
status: active
updated: "2026-12-12T00:22:24Z"
source_commit: "6e8809319cca"
update_event: "sync"
context: "changes=XL files=371 task=T-26"
description: "Use two wide research cards around a central guide. Their centers are 360 units apart, leaving a 40-unit gap for two 320-unit cards."
---

# Place a compact fork

[Diagram examples](../README.md)

Use two wide research cards around a central guide. Their centers are 360 units apart, leaving a 40-unit gap for two 320-unit cards.

| PlantUML |
| --- |
| ![Place a compact fork from PlantUML](../../../skills/locus-draw/assets/common-cases/compact-research.png) |
| [Source](../../../skills/locus-draw/assets/common-cases/compact-research.puml) · [Scene](../../../skills/locus-draw/assets/common-cases/compact-research.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/compact-research.png) · [Reference](../../../skills/locus-draw/references/common-cases.md) |

From a project with [Draw installed](../../../skills/locus-draw/references/runtime.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
npx --no-install locus-draw build --mode legacy --style default --source "$skill_dir/assets/common-cases/compact-research.puml" --out-dir out/compact-research --chromium "$CHROMIUM_PATH"
```
