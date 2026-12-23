# Timeline in JavaScript

## When to use it

Which releases share a date, and how long separates the next event? Calendar milestones, including simultaneous events. Apply [schedule and Gantt craft](../composition-types/craft-schedule.md) for timeframe coherence and route selection.

## Related types

Use [PlantUML for this view](../diagrams-plantuml/type-timeline.md) when the text notation fits the source. Check [other diagram types](../composition-types/index.md) if the reader’s question changes.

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
