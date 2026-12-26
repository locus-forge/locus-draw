# Mind map in JavaScript

## When to use it

Choose a mind map when a reader explores one topic as a compact tree of pills
and an interactive view may fold branches. Pass the declarative `{ root }`
tree and `direction: "horizontal" | "vertical"` (aliases `"LR" | "TB"`,
default `"horizontal"`) to `layout.mindMap(...)`—the preset handles pill
sizing, stems, branch ports, curves, bindings, and HTML fold controls so you
never need to style or route them by hand.

Each node with children sends all of its curves from one port 18 units outside
its outgoing edge (right edge in horizontal mode, bottom edge in vertical
mode), so the eye finds every child of that node in one place.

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
}, { direction: "horizontal" }); // or "vertical" / "TB" for top-to-bottom
scene.write("mind-map.excalidraw");
```

## Limits

Give every node a unique `id` and a short, single-line `title`. A node may
add `iconId`, `status` or `color`. The layout rejects notes and bullets.
Choose a [task or annotated tree](tree-authoring.md) for that detail.

Set `direction` to `"horizontal"` / `"LR"` (default) or `"vertical"` / `"TB"`.
In horizontal mode, children start one column to the right of the widest node
at the previous depth; in vertical mode, rows stack top-to-bottom while
sibling subtrees pack left-to-right with each parent centered horizontally
over its children. `levelGap` defaults to 64 and must leave at least 34 units
for the port. Every edge is an arrowless polyline bound to both pills. It runs
along a short 18-unit stem to the parent's single port (beyond its right edge
in horizontal mode, or below its bottom edge in vertical mode), then along a
sampled cubic curve to the child's incoming midpoint. The static scene draws
no fold button. An interactive viewer centers a round chevron button on each
port (`<`/`>` for horizontal, `^`/`v` for vertical) and compacts folded
branches automatically. Each node carries a semantic ID and its parent, so
[HTML exports](authoring.md#export-self-contained-html) can fold its branch.

PlantUML has no mind-map route. For [JSON input](layout.md#tree-layout-and-data-only-specs),
set `"layout": "mind-map"` (and optional `"options": { "direction": "vertical" }`)
or pass `--layout mind-map` to `locus-draw tree-spec`.
