# Roadmap tree in JavaScript

## When to use it

Start with a two-sided roadmap tree when a reader needs to explore several branches
of one topic, such as a skills map, product capabilities or a task breakdown.
Read from the root outwards. A frame marks each main branch. Short curved lines
connect the remaining labels without boxing every row.

## Related types

Use a [task tree](type-task-tree.md) for prerequisites, a
[timeline](type-timeline.md) for dates or a [file tree](type-file-tree.md)
for directory order. A [one-sided tree](tree-authoring.md) saves width
when the reader must follow every branch from left to right.

## Minimal source

```js
import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene();
layout.roadmapTree(scene, {
  root: {
    id: "on-call", title: "On-call skills",
    children: [
      { id: "investigate", title: "Investigation", children: [
        { id: "metrics", title: "Metrics" },
        { id: "logs", title: "Logs" },
      ] },
      { id: "respond", title: "Response", children: [
        { id: "mitigate", title: "Mitigation" },
        { id: "recover", title: "Recovery" },
      ] },
    ],
  },
});
scene.write("roadmap-tree.excalidraw");
```

## Limits

Give every node a unique `id` and a short, single-line `title`. This view
omits icons and rejects notes, bullets and status fields. Choose a
[task or annotated tree](tree-authoring.md) for that detail. The layout
keeps each first-level branch together and distributes branches between the
two sides. A single branch stays on one side. To prescribe which topics go
on each side, use [PlantUML](../diagrams-plantuml/type-roadmap-tree.md).

For [JSON input](layout.md#tree-layout-and-data-only-specs), set
`"layout": "roadmap-tree"` or pass `--layout roadmap-tree` to `locus-draw tree-spec`.
The `auto` option keeps its top-down reading direction.
