---
title: "Axonometric plan"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which zone contains an object on an oblique floor plan? Adjacent rectangular zones and a placed object."
---

# Axonometric plan

[Diagram examples](../README.md)

Which zone contains an object on an oblique floor plan? Adjacent rectangular zones and a placed object.

| JavaScript |
| --- |
| ![Axonometric plan from JavaScript](../../../skills/locus-draw/assets/types/axonometric-plan/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/axonometric-plan/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/axonometric-plan/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/axonometric-plan/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-axonometric-plan.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-axonometric-plan.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/axonometric-plan/draw-code.mjs" axonometric-plan.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [the fulfillment floor source](../../../skills/locus-draw/assets/types/axonometric-plan/draw-code.mjs)
with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports the public scene builder. |
| 3–10 | Declares two strips of equal depth and their widths. Intake owns a bench with coordinates measured from the zone origin. |
| 12–14 | Sets reproducible scene IDs and uses the same 2:1 projection as the exploded example. Height moves a point upward without changing its screen x coordinate. |
| 16–19 | Projects four corners of a rectangle at a given elevation. |
| 21–26 | Closes and fills an editable line with straight edges. |
| 28–36 | Reuses the outline at the top and base to build three faces. The top shares an edge with each side, and the two sides share one vertical edge. |
| 38–43 | Centers horizontal text on a projected anchor using its measured width and height. |
| 45–46 | Sums the zone widths and builds the floor slab with its walkable surface at height zero. |
| 48–51 | Projects each zone onto the slab. Starts its edit group with the floor shape. |
| 52–56 | Rejects an object whose footprint extends beyond its zone. |
| 57–63 | Translates the local object x to a floor coordinate, builds the object from floor to roof, and centers its tag on the roof. Puts the object group inside the zone group. |
| 64–67 | Places the zone tag over open floor and groups the zone. Advances by this zone's width, so the next zone starts at the shared edge. |
| 69–70 | Adds the floor title and writes the scene to the requested filename. |
