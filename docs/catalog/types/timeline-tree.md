---
title: "Timeline tree"
type: guide
status: active
updated: "2027-01-02T03:32:47Z"
source_commit: "549d34a847fc"
update_event: "created"
context: "changes=L files=11"
description: "Track branching experiments, parallel trials, and merges across dated time slices with layout.timelineTree."
---

# Timeline tree

[Diagram examples](../README.md)

Which search experiments made it into the release? Follow the lines from
**Baseline v1** on April 1. Of the three trials on April 2, only **BM25 tuning**
continues to **Cross-encoder**. The dense vector trial was inconclusive and the
team stopped manual boosts.

On April 7 the reranker joins the main track at **Merge ranker**. The ring marks
two incoming paths. The gap marker counts the three days without events between
April 3 and April 7. Select any milestone in the editable scene to move it with
its labels and attached lines.

![Timeline tree](../../../skills/locus-draw/assets/types/timeline-tree/draw-code.png)

[Source](../../../skills/locus-draw/assets/types/timeline-tree/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/timeline-tree/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/timeline-tree/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-timeline-tree.md)

## JavaScript build

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/timeline-tree/draw-code.mjs" timeline-tree-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

## Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/timeline-tree/draw-code.mjs).
Add or reorder milestones in `nodes` and rerun the script to recompute bands, lanes, and bound merges.

| Lines | What they do |
| --- | --- |
| 1–3 | Import `Scene`, `SCENE_EPOCH`, and `layout`, then create a deterministic scene on a white canvas. |
| 5–11 | Start `layout.timelineTree`, enable dated time-slice bands with gap markers, and declare the `main`, `trials` (`style: "list"`), and `rerank` branches. |
| 12–16 | Place the `Baseline v1` root on April 1 and fork three parallel experiments into the `trials` list on April 2 (`accepted`, `inconclusive`, and `killed`). |
| 17–18 | Continue `Traffic shadow` on `main` while promoting the winning `BM25 tuning` trial onto the `rerank` branch as `Cross-encoder`. |
| 19–21 | Merge both active tracks at `Merge ranker` on April 7 and advance `main` to `Release v2`. |
| 22–27 | Attach a three-track legend below the planned lanes and close the `layout.timelineTree` call. |
| 29 | Write the editable Excalidraw scene to the requested output path. |
