---
title: "Radar / Spider"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "How do two profiles compare on five equally scaled dimensions? Two series across five axes with a shared scale."
---

# Radar / Spider

[Diagram examples](../README.md)

How do two profiles compare on five equally scaled dimensions? Two series across five axes with a shared scale.

| JavaScript |
| --- |
| ![Radar / Spider from JavaScript](../../../skills/locus-draw/assets/types/radar/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/radar/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/radar/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/radar/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-radar.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-radar.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/radar/draw-code.mjs" radar-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/radar/draw-code.mjs). Atlas and Birch
share the same 0–10 score scale. Their scores are keyed by dimension name so
the axis order can change independently.

| Lines | What they do |
| --- | --- |
| 1 | Imports the public `Scene` composer from the installed package. |
| 3–7 | Lists the clockwise dimensions and each series' name, color and scores. |
| 8–12 | Sets the shared scale limit, ring count, outer radius and center coordinates. |
| 13–17 | Spaces angles evenly clockwise from the top, projects radii into canvas coordinates, closes a path by repeating its first point, and computes tick values and score radii. |
| 19–23 | Creates a scene with repeatable element timestamps, defines grid and text styles, and centers the title. |
| 25–27 | Projects each nonzero tick along all axes and joins the points into a closed reference ring. |
| 28–36 | Draws each spoke and projects its label beyond the outer ring. The top label is centered and the side labels extend away from the plot. |
| 38–41 | Selects a solid or dashed stroke and places each series vertex by looking up the score for its current spoke. Closes the series path. |
| 42–46 | Spaces the legend entries below the plot and draws a sample of each stroke beside the series name. |
| 48–55 | Draws a reference ruler beside the plot. The ruler shares the first spoke’s top and center heights. Each labeled tick uses the same conversion as its ring. |
| 56 | Writes the editable scene to the requested path or the default file. |
