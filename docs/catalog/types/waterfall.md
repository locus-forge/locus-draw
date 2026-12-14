---
title: "Waterfall"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "Which signed changes explain the difference between two totals? A start total, signed contributions and the end total."
---

# Waterfall

[Diagram examples](../README.md)

Which signed changes explain the difference between two totals? A start total, signed contributions and the end total.

| JavaScript |
| --- |
| ![Waterfall from JavaScript](../../../skills/locus-draw/assets/types/waterfall/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/waterfall/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/waterfall/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/waterfall/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-waterfall.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-waterfall.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/waterfall/draw-code.mjs" waterfall.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [draw-code.mjs](../../../skills/locus-draw/assets/types/waterfall/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1 | Imports Draw's editable scene builder. |
| 3–7 | Declares the opening balance and the ordered, signed contributions. |
| 9–13 | Requires a positive opening balance and anchors the first bar at zero. |
| 14–23 | Checks integer arithmetic, skips zero changes, records each before and after level, and anchors the calculated closing bar at zero. |
| 25–30 | Derives the tick interval and extends the shared domain to include zero and every running level. |
| 31–38 | Sets the scene seed, bar spacing, plot extent, and linear mapping from a value to a vertical coordinate. |
| 40–47 | Centers text using its measured width and constructs horizontal rules. |
| 49–55 | Adds the title, unit, grid, zero line, and right-aligned tick labels. |
| 57–67 | Draws each bar at its two levels. A zero closing balance gets a line. Totals have the strongest fill and decreases are hollow. |
| 68–71 | Connects each bar to the next at the running balance carried across the gap. |
| 72–75 | Prints each signed change or total and centers the category name beneath it. |
| 77 | Writes the scene to the supplied path or the default filename. |
