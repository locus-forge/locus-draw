---
title: "Trace a grouped sum from its grouping keys"
type: guide
status: active
updated: "2027-01-01T02:35:00Z"
source_commit: "ac0f85c"
update_event: "user_request"
context: "changes=M files=13"
description: "Follow each row's grouping key cell to its receiving group, separate addends under SUM and keep row identities legible at phone width."
---

# Trace a grouped sum from its grouping keys

[Diagram examples](../README.md)

Follow each row's grouping key cell to its receiving group, separate addends under SUM and keep row identities legible at phone width.

![Trace a grouped sum from its grouping keys](../../../skills/locus-draw/assets/common-cases/grouped-sum-trace.png)

[Source](../../../skills/locus-draw/assets/common-cases/grouped-sum-trace.mjs) · [Scene](../../../skills/locus-draw/assets/common-cases/grouped-sum-trace.excalidraw) · [PNG](../../../skills/locus-draw/assets/common-cases/grouped-sum-trace.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/grouped-sums-and-set-overlap.md#trace-a-grouped-sum-from-its-keys)

Rows 1 to 3 stay in their original input order (`Tea 90`, `Coffee 120`, `Tea 60` in RUB). Each directed arrow starts at a dot inside its `product` cell so the reader traces row 3 past Coffee back to Tea (`90 + 60 = 150`) without mistaking an amount cell for the grouping rule. Pass `--variant changedKey` to regroup row 3 into Coffee (`Tea 90`, `Coffee 180`), `--variant transferCocoaJuice` to verify identical amounts (`40`) under different keys, or `--variant windowPartition` to keep all three rows under `OVER (PARTITION BY product)`. Manual polylines fit 1 to 6 sample rows across 1 to 3 short keys at `720 px` width (`720 × 1184` for three grouped rows, expanding vertically for additional rows or window outputs, with `>= 12 px` labels at `320 px` display width); re-run the script after changing records or coordinates.

From a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw), choose a fresh output directory.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/common-cases/grouped-sum-trace.mjs" out/grouped-sum-trace
```
