# Timeline in JavaScript

## When to use it

Which releases share a date, and how long separates the next event? Calendar milestones, including simultaneous events. Apply [schedule and Gantt craft](../composition-types/craft-schedule.md) for axis scale and milestone spacing.

## Related types

Use a [Gantt chart](type-gantt.md) for tasks with durations or a [Git graph](type-git-graph.md) for ancestry.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.line([[0, 50], [640, 50]]);
scene.text(0, 10, "March 3 · Pilot opens");
scene.text(500, 10, "March 10 · Review");
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. The scale covers March 2–10 only. Assign separate lanes for additional milestones on the same day.
