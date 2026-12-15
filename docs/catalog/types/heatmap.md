---
title: "Heatmap"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which row and column combinations have high, low, zero or missing values? Rectangular numeric data with explicit missing values."
---

# Heatmap

[Diagram examples](../README.md)

Which row and column combinations have high, low, zero or missing values? Rectangular numeric data with explicit missing values.

| JavaScript |
| --- |
| ![Heatmap from JavaScript](../../../skills/locus-draw/assets/types/heatmap/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/heatmap/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/heatmap/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/heatmap/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-heatmap.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-heatmap.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/heatmap/draw-code.mjs" heatmap.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read the [full source](../../../skills/locus-draw/assets/types/heatmap/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports the public builder. |
| 3–5 | Select the heatmap template and supply the measure shown above the matrix. |
| 6–7 | Give the service rows and day columns their display order. |
| 8 | Record zero failures for Search on Monday and a missing measurement for Orders on Monday. |
| 9–10 | Fix the color scale at zero through forty for comparison across reports, then build the scene. |
| 12 | Stop on an invalid matrix or range before writing an output. Diagnostics identify the input path. |
| 13 | Save to the filename supplied on the command line or to the example default. |
