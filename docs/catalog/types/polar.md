---
title: "Polar chart"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "How does one measure vary around a cycle? One series around four cyclic categories."
---

# Polar chart

[Diagram examples](../README.md)

How does one measure vary around a cycle? One series around four cyclic categories.

| JavaScript |
| --- |
| ![Polar chart from JavaScript](../../../skills/locus-draw/assets/types/polar/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/polar/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/polar/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/polar/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-polar.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-polar.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/polar/draw-code.mjs" polar-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/polar/draw-code.mjs). Demand is
expressed as a percentage of the daily peak, with zero at the center and
100 on the outer circle.

| Lines | What they do |
| --- | --- |
| 1 | Imports the public `Scene` composer from the installed package. |
| 3–8 | Defines the UTC windows in clockwise order. The data includes a measured zero, a positive value, the peak and an unavailable measurement. |
| 9–13 | Sets the shared maximum, ring count, outer radius and center coordinates. |
| 14–16 | Projects a radius and angle into canvas coordinates, computes tick values and scales measurements linearly to radii. |
| 18–25 | Creates a scene with repeatable element timestamps, defines styles and draws markers as fixed-size filled editable ellipses. |
| 26–27 | Centers the title and unit above the chart. |
| 29–32 | Draws one circle per positive tick with a smooth outline. |
| 33–40 | Spaces category angles evenly clockwise from the top and draws each full-radius spoke. A positive measurement adds a ray and endpoint marker. |
| 42–50 | Projects the category label beyond the outer circle and chooses its text anchor. The second line shows the measured value, including zero, or `No data`. |
| 52–59 | Draws the side ruler and places its numbered ticks with the same conversion used for the circles and rays. |
| 61–66 | Draws a sample ray and marker beside the legend label, then writes the scene to the requested path or the default file. |
