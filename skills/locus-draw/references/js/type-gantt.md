# Gantt chart in JavaScript

## When to use it

Show scheduled dates and durations with bars on a common calendar scale. A milestone takes a position on the axis without occupying a time span.

## Related types

Use a [task tree](type-task-tree.md) when the reader needs a hierarchy of work. Use a [staged process](type-staged-process.md) when the sequence of handoffs and ownership matter more than calendar dates.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.text(122, 0, "May 4     May 5", { size: 16 });
scene.text(0, 28, "Draft", { size: 18 });
scene.rect(120, 28, 124, 20);
scene.write("gantt.excalidraw");
```

## Walk through the complete example

Read [`draw-code.mjs`](../../assets/types/gantt/draw-code.mjs) with these line numbers.

| Lines | What they do |
| --- | --- |
| 1 | Imports Scene for manual composition. |
| 3–12 | Sets the shared horizontal day scale and vertical row scale, then titles the chart. |
| 14–21 | Labels May 2026, lists the five dates and draws the column boundaries. |
| 23–25 | Defines two two-day tasks and starts Review on the day after Draft's last day. |
| 26–30 | Places each task title and scales the bar by duration, with a margin at both ends. |
| 31–34 | Draws the dependency at the boundary between Draft and Review. |
| 36–39 | Centers a diamond on May 8 in the Publish row and writes the scene. |

## Limits

This is manual composition for a fixed calendar and one dependency. Changing
Draft's start or duration shifts Review and the arrow when you rerun the
source. Publish has an independent day offset. Keep all dates within the
five displayed days or extend the grid. The
[PlantUML pair](../plantuml/type-gantt.md) calculates the calendar from
project dates and dependencies.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run the script.

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/gantt/draw-code.mjs" gantt-js.excalidraw
```

Open `gantt-js.excalidraw` in Excalidraw and export it as PNG.

[Source](../../assets/types/gantt/draw-code.mjs) · [Excalidraw scene](../../assets/types/gantt/draw-code.excalidraw)

![Gantt chart example](../../assets/types/gantt/draw-code.png)
