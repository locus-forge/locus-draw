---
title: "Compare two rates that share a countable numerator"
type: guide
status: active
updated: "2027-01-01T02:35:00Z"
source_commit: "ac0f85c"
update_event: "user_request"
context: "changes=M files=13"
description: "Draw each observation once inside solid and dashed set boundaries to show why precision and recall divide the same hits by different populations."
---

# Compare two rates that share a countable numerator

[Diagram examples](../README.md)

Draw each observation once inside solid and dashed set boundaries to show why precision and recall divide the same hits by different populations.

![Compare two rates that share a countable numerator](../../../skills/locus-draw/assets/common-cases/countable-set-overlap.png)

[Source](../../../skills/locus-draw/assets/common-cases/countable-set-overlap.mjs) · [Scene](../../../skills/locus-draw/assets/common-cases/countable-set-overlap.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/countable-set-overlap.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/grouped-sums-and-set-overlap.md#compare-two-rates-that-share-a-numerator)

Each of the 13 sample messages appears once as a grouped envelope with a non-color outcome badge (`✓` caught `#2–10`, `×` false alarm `#1`, `−` missed `#11–13`). The solid boundary counts 10 flagged messages for precision (`9/10 = 90%`), while the dashed boundary counts 12 actual spam messages for recall (`9/12 = 75%`). Pass `--variant removedFlag` to drop the flag on `#1` (nesting the 9 flags inside actual spam for `9/9 = 100%` precision), `--variant transferFiveMessages` to test a case where recall (`2/3 = 66.7%`) exceeds precision (`2/4 = 50%`), or `--variant missingDenominator` to keep recall `Unknown` when missed spam was not counted. Boundary areas are qualitative and fit up to 20 discrete marks at `320 px` display width.

From a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw), choose a fresh output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/common-cases/countable-set-overlap.mjs" out/countable-set-overlap
```
