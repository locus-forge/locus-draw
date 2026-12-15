---
title: "File tree"
type: guide
status: active
updated: "2026-12-14T11:39:38Z"
source_commit: "167f9daf6c58"
update_event: "sync"
context: "changes=XL files=243"
description: "How is a repository or directory hierarchy organized on disk, and what is the role of each key path? Indented folder tree with bound callout cards."
---

# File tree

[Diagram examples](../README.md)

How is a repository or directory hierarchy organized on disk, and what is the role of each key path? Indented folder tree with bound callout cards.

| JavaScript |
| --- |
| ![File tree from JavaScript](../../../skills/locus-draw/assets/types/file-tree/draw-code.png) |
| [Source](../../../skills/locus-draw/assets/types/file-tree/draw-code.mjs) · [Scene](../../../skills/locus-draw/assets/types/file-tree/draw-code.excalidraw) · [PNG](../../../skills/locus-draw/assets/types/file-tree/draw-code.png) · [Reference](../../../skills/locus-draw/references/diagrams-js/type-file-tree.md) |

Run from a project with [Draw installed](../../../skills/locus-draw/references/setup/installation.md#install-draw). Use a new output path.

## JavaScript

[Syntax and limits](../../../skills/locus-draw/references/diagrams-js/type-file-tree.md)

### JavaScript build

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/file-tree/draw-code.mjs" file-tree-js.excalidraw
```

Open the editable scene in Excalidraw to export a PNG.

### Walk through the source

Read [`draw-code.mjs`](../../../skills/locus-draw/assets/types/file-tree/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports `Scene`, `SCENE_EPOCH`, native binding validation, and the `layout` helpers. |
| 3–5 | Creates a deterministic handwritten scene on a white canvas and defines ink and muted text colors. |
| 7–8 | Places the diagram title and subtitle above the two-column layout. |
| 10–67 | Declares the repository hierarchy with `layout.indentedTree(...)`, using `highlightStyle: "pill"` on the six annotated files and folders so each highlighted row exposes a bindable anchor pill. |
| 69–71 | Adds aligned column headers above the tree frame and right-hand callout rail. |
| 73–116 | Places the six numbered callout cards with `layout.calloutRail(...)`, binding horizontal dashed arrows natively to each row's `anchorBlock` and wrapping descriptions cleanly in handwritten Excalifont. |
| 118–122 | Draws a measured top-right legend with `layout.legend(...)` reusing `layout.folderGlyph`, `layout.fileGlyph`, and `layout.badge`. |
| 124–125 | Verifies all native Excalidraw arrow bindings and writes the editable scene. |
