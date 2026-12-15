---
title: "Sankey"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "How much flow leaves each branch and recombines at the next one? Conserved flow through one split and merge."
---

# Sankey

[Diagram examples](../README.md)

How much flow leaves each branch and recombines at the next one? Conserved flow through one split and merge.

| JavaScript |
| --- |
| ![Sankey from JavaScript](../../../skills/locus-draw/assets/types/sankey/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/sankey/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/sankey/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/sankey/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-sankey.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-sankey.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/sankey/draw-code.mjs" sankey.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [draw-code.mjs](../../../skills/locus-draw/assets/types/sankey/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1 | Imports Draw's editable scene builder. |
| 3–8 | Declares the expected total and each branch's incoming and outgoing minutes. The sum function totals either side. |
| 10–14 | Requires each quantity to be a positive safe integer. |
| 15–23 | Checks the split, the merge, and every branch. Each error names the imbalance and its quantities. |
| 25–33 | Sets the seed, the common scale, and the three columns. The branch stack gets room for captions above its bars. |
| 35–44 | Samples the top edge of a cubic Bézier whose two controls share the horizontal midpoint. The curve approaches both bars horizontally. |
| 45–48 | Offsets the lower edge by the scaled amount and reverses it to close one filled, editable line. |
| 50–59 | Measures and aligns captions and builds the solid, square-cornered node bars. |
| 61–72 | Stacks the ribbons in branch order at both ends. The offsets reserve exactly the height each ribbon uses. Rejects bands thinner than four pixels and records placements for the branch bars. |
| 74–85 | Adds the title, stage labels, bars, and captions with the values in minutes. |
| 87 | Writes the scene to the supplied path or the default filename. |
