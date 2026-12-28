# File tree in JavaScript

## When to use it

Show how a repository, workspace, or directory hierarchy is organized on disk and explain the responsibility of its key files and folders. Compose the left indented tree with `layout.indentedTree(...)` and attach aligned, natively bound callout cards on the right with `layout.calloutRail(...)`.

## Related types

Use a [task tree](type-task-tree.md) for top-down work breakdown hierarchies, or a [nested ownership diagram](type-nested.md) when spatial system or team boundaries matter more than folder paths. For dense trees (15–40 paths), adjacent annotated rows, or windowed code/config walkthroughs where crossing arrows would clutter the canvas, use the arrow-free [windowed badges pattern](callouts.md#windowed-walkthrough-with-numbered-badges).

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

## Limits

The example combines `indentedTree` with `calloutRail`. Folder and file glyphs
are editable vectors. Branch guides use rounded elbows (`branchRadius` defaults
to `8`). Dragging a callout card moves its bound arrow with it.

When two adjacent rows have long notes or the tree exceeds roughly 15–20 rows,
use [windowed badges](callouts.md#windowed-walkthrough-with-numbered-badges).
Set `highlightStyle: "band"` on the tree and `connect: false` on the rail.
