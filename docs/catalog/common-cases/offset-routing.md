---
title: "Three routes between the same ports"
type: guide
status: active
updated: "2026-12-12T00:22:24Z"
source_commit: "6e8809319cca"
update_event: "sync"
context: "changes=XL files=371 task=T-26"
description: "Compare a direct diagonal, the default shallow curve and a rounded orthogonal path. Only the path option changes."
---

# Three routes between the same ports

[Diagram examples](../README.md)

Compare a direct diagonal, the default shallow curve and a rounded orthogonal path. Only the path option changes.

| JavaScript |
| --- |
| ![Three routes between the same ports from JavaScript](../../../skills/locus-draw/assets/common-cases/offset-routing.png) |
| [Source](../../../skills/locus-draw/assets/common-cases/offset-routing.mjs) · [Scene](../../../skills/locus-draw/assets/common-cases/offset-routing.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/offset-routing.png) · [Reference](../../../skills/locus-draw/references/common-cases.md) |

From a project with [Draw installed](../../../skills/locus-draw/references/runtime.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/common-cases/offset-routing.mjs" out/offset-routing
```
