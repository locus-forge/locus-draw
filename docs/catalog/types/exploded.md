---
title: "Exploded axonometric"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "In what order do the separated parts fit together? Rectangular parts along a common vertical axis."
---

# Exploded axonometric

[Diagram examples](../README.md)

In what order do the separated parts fit together? Rectangular parts along a common vertical axis.

| JavaScript |
| --- |
| ![Exploded axonometric from JavaScript](../../../skills/locus-draw/assets/types/exploded/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/exploded/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/exploded/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/exploded/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-exploded.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-exploded.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/exploded/draw-code.mjs" exploded.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [the sensor enclosure source](../../../skills/locus-draw/assets/types/exploded/draw-code.mjs)
with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports the public scene builder. |
| 3–8 | Lists parts from tray to lid. Each row gives a centered rectangular footprint, a thickness and the top, left and right fills. Green singles out the sensor board. |
| 10–15 | Sets reproducible scene IDs and colors. Projects model points with a horizontal difference, half the horizontal sum, and an upward height offset. Uses the largest projected footprint height plus 20 units between layers so the front of one part clears the back of the next. |
| 17–22 | Accumulates each part's base and top elevations. The next base sits one gap above the current top. |
| 24–33 | Takes the half-dimensions of the common footprint and projects opposite lateral corners at the tray top and lid base. The two dashed guides paint behind the parts. |
| 35–40 | Closes a line through its first point, fills it, and uses straight strokes to make an editable face. |
| 42–49 | Projects the four top corners and the three visible bottom corners of each part from its half-dimensions and elevations. |
| 50–54 | Builds the sides and top from shared vertices. Different fills show which way each face points. |
| 56–62 | Anchors a horizontal leader at mid-thickness on the right edge. Places the label in a common column and groups it with the part's faces and leader. |
| 64–67 | Places the title above the tallest part and writes the scene to the requested filename. |
