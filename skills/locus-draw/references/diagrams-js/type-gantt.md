# Gantt chart in JavaScript

## When to use it

Show scheduled dates and durations with bars on a common calendar scale. A milestone takes a position on the axis without occupying a time span. Apply [schedule and Gantt craft](../composition-types/craft-schedule.md) for timeframe coherence, dependency-driven offsets, and critical-path restraint.

## Related types

Use a [task tree](type-task-tree.md) when the reader needs a hierarchy of work. Use a [staged process](type-staged-process.md) when the sequence of handoffs and ownership matter more than calendar dates.

## Minimal source

```js
import { Scene, layout, nodeCard } from "@locus-forge/locus-draw";

const scene = new Scene({ style: "handwritten", seed: 23 });
const axisX = 40, dayWidth = 116;
["May 4", "May 5", "May 6", "May 7"].forEach((day, i) => {
  scene.text(axisX + i * dayWidth, 16, day, { width: dayWidth, align: "center", size: 15 });
});
const draftPlan = { start: 0, days: 2 };
const reviewPlan = { start: draftPlan.start + draftPlan.days, days: 2 };
const draft = nodeCard(scene, {
  id: "draft", title: "Draft (2d)",
  x: axisX + draftPlan.start * dayWidth, y: 52, width: draftPlan.days * dayWidth - 20,
});
const review = nodeCard(scene, {
  id: "review", title: "Review (2d)",
  x: axisX + reviewPlan.start * dayWidth, y: 136, width: reviewPlan.days * dayWidth - 20,
});
layout.connectRouted(scene, draft.block, review.block, {
  from: "right", to: "left", path: "orthogonal", bindings: true,
});
scene.write("gantt.excalidraw");
```

## Limits

This is manual composition on a fixed calendar scale with derived dependency offsets and bound connectors. Changing Draft's start or duration shifts Review and reroutes the dependency when you rerun the source. Keep all dates within the displayed axis or extend the grid. The
[PlantUML pair](../diagrams-plantuml/type-gantt.md) calculates the calendar from
project dates and dependencies automatically.
