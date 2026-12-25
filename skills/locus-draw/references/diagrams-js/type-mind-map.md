# Mind map in JavaScript

## When to use it

Choose a mind map when a reader explores one topic from left to right and an
interactive view may fold branches. Compact pills hold single-line titles.
Each node with children sends all of its curves from one port just beyond
its right edge, so the eye finds every child of that node in one place.

## Related types

A [roadmap tree](type-roadmap-tree.md) splits branches across both sides of
the root to save height. Use a [task tree](type-task-tree.md) for
prerequisites or status rollups, and a [file tree](type-file-tree.md) for
directory order. Other [left-to-right trees](tree-authoring.md) color
branches or add notes.

## Minimal source

```js
import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene();
layout.mindMap(scene, {
  root: {
    id: "ml-tests", title: "Statistical tests in ML",
    children: [
      { id: "reporting", title: "Effect sizes and reporting", children: [
        { id: "intervals", title: "Confidence intervals" },
        { id: "multiplicity", title: "Multiple comparisons" },
      ] },
      { id: "drift", title: "Drift monitoring" },
    ],
  },
});
scene.write("mind-map.excalidraw");
```

## Limits

Give every node a unique `id` and a short, single-line `title`. A node may
add `iconId`, `status` or `color`. The layout rejects notes and bullets.
Choose a [task or annotated tree](tree-authoring.md) for that detail.

Children start one column to the right of the widest node at the previous
depth. `levelGap` defaults to 64 and must leave at least 34 units for the
port. Every edge is an arrowless polyline bound to both pills. It runs
along a short stem to the port at 18 units beyond the parent's right edge,
then along a sampled cubic curve to the child's left middle. The static
scene draws no fold button. An interactive viewer may center one on the
port. Each node carries a semantic ID and its parent, so
[HTML exports](authoring.md#export-self-contained-html) can fold its branch.

PlantUML has no mind-map route. For [JSON input](layout.md#tree-layout-and-data-only-specs),
set `"layout": "mind-map"` or pass `--layout mind-map` to `locus-draw tree-spec`.
