---
title: "A numbered walkthrough"
type: guide
status: active
updated: "2026-12-12T00:22:24Z"
source_commit: "6e8809319cca"
update_event: "sync"
context: "changes=XL files=371 task=T-26"
description: "Match the numbered rows on the left to notes on the right. Path labels distinguish similar names without crossing arrows."
---

# A numbered walkthrough

[Diagram examples](../README.md)

Match the numbered rows on the left to notes on the right. Path labels distinguish similar names without crossing arrows.

| JavaScript |
| --- |
| ![A numbered walkthrough from JavaScript](../../../skills/locus-draw/assets/common-cases/windowed-badges.png) |
| [Source](../../../skills/locus-draw/assets/common-cases/windowed-badges.mjs) · [Scene](../../../skills/locus-draw/assets/common-cases/windowed-badges.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/windowed-badges.png) · [Reference](../../../skills/locus-draw/references/common-cases.md) |

From a project with [Draw installed](../../../skills/locus-draw/references/runtime.md#install-draw), set `CHROMIUM_PATH` and choose a new output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/common-cases/windowed-badges.mjs" out/windowed-badges
```
