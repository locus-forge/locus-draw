---
title: "Three routes between the same ports"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Compare a direct diagonal, the default shallow curve and a rounded orthogonal path. Only the path option changes."
---

# Three routes between the same ports

[Diagram examples](../README.md)

Compare a direct diagonal, the default shallow curve and a rounded orthogonal path. Only the path option changes.

| JavaScript |
| --- |
| ![Three routes between the same ports from JavaScript](../../../skills/locus-draw/assets/common-cases/offset-routing.png) |
| [Source](../../../skills/locus-draw/assets/common-cases/offset-routing.mjs) · [Scene](../../../skills/locus-draw/assets/common-cases/offset-routing.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/offset-routing.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/layout.md#connections-and-routing) |

From a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/common-cases/offset-routing.mjs" out/offset-routing
```
