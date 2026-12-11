# File tree in JavaScript

## When to use it

Show how a repository, workspace, or directory hierarchy is organized on disk and explain the responsibility of its key files and folders. Compose the left indented tree with `layout.indentedTree(...)` and attach aligned, natively bound callout cards on the right with `layout.calloutRail(...)`.

## Related types

Use a [task tree](type-task-tree.md) for top-down work breakdown hierarchies, or a [nested ownership diagram](type-nested.md) when spatial system or team boundaries matter more than folder paths. For dense trees (15–40 paths), adjacent annotated rows, or windowed code/config walkthroughs where crossing arrows would clutter the canvas, use the arrow-free [windowed badges pattern](../common-cases.md#windowed-walkthrough-with-numbered-badges).

## Minimal source

```js
import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ style: "handwritten", seed: 7 });
const tree = layout.indentedTree(scene, {
  id: "root",
  name: "app/",
  kind: "folder",
  children: [
    { id: "pkg", name: "package.json", kind: "file", highlighted: true },
    { id: "src", name: "src/", kind: "folder", children: [{ id: "main", name: "index.ts", kind: "file" }] },
  ],
}, { x: 24, y: 24 });
layout.calloutRail(scene, [
  { anchor: tree.rows.pkg.anchorBlock, number: 1, title: "Manifest", body: "Defines entry points and scripts." },
], { x: tree.block.bounds.right + 64, y: tree.block.bounds.top, width: 320 });
scene.write("file-tree.excalidraw");
```

## Walk through the complete example

Read [`draw-code.mjs`](../../assets/types/file-tree/draw-code.mjs) with these line numbers.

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

## Limits

This type is authored on the JavaScript route using composable primitives (`indentedTree`, `calloutRail`, `legend`, `folderGlyph`, `fileGlyph`, `badge`) with no PlantUML counterpart. Branch guides use soft rounded elbows (`branchRadius`, default `8`) rather than sharp 90° corners, every folder and file icon is native editable vector geometry rather than rasterized images, and dragging a callout card in Excalidraw pulls its bound dashed arrow along with it. When two adjacent rows both carry long notes or the tree grows beyond roughly 15–20 rows, prefer the arrow-free [windowed badges layout](../common-cases.md#windowed-walkthrough-with-numbered-badges) (`layout.windowFrame` + `layout.indentedTree({ highlightStyle: "band" })` + `layout.calloutRail({ connect: false })`).

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run the script.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/file-tree/draw-code.mjs" file-tree-js.excalidraw
```

Open `file-tree-js.excalidraw` in Excalidraw or export a PNG with `await scene.export(outDir, { overwrite: true })`.

[Source](../../assets/types/file-tree/draw-code.mjs) · [Excalidraw scene](../../assets/types/file-tree/draw-code.excalidraw)

![File tree example](../../assets/types/file-tree/draw-code.png)
