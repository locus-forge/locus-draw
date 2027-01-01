# Line chart in JavaScript

## When to use it

How did two queues change over unequal day intervals, including a missing reading? Uneven time intervals and a visible gap.

## Related types

Use a [bar chart](type-bar.md) to compare independent categories or a [scatter plot](type-scatter.md) for paired measurements.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
scene.line([[0, 80], [40, 64]]);
scene.line([[160, 46], [240, 28]]);
scene.write("diagram.excalidraw");
```

## Limits

Manual composition. Scale numeric X intervals proportionally, or space ordered
categories evenly along X; split each series polyline across `null` missing
observations (such as Billing on day 5, while Support stays continuous) instead
of bridging the gap or plotting `0`. Recalculate coordinates when the domain
changes: measure titles and ticks with `measureText(text, { size, metrics })` so
a Y-axis unit label clears above the centered top tick label and gridline
(`topTickY - tickBounds.height / 2 - unitBounds.height - 12`) and an X-axis
label clears below category ticks (`maxTickBottom + 12`). When placing a
right-hand per-series summary rail, add one shared column header naming every
metric in order (for example, `Score / 10 · p95 latency · evaluated`) so leading
numbers are self-explanatory, size the rail width from the longest measured
series name or metric row (or wrap names with `textBox`), and stack grouped
series entries with `layout.column` so long names never collide or clip at
target viewing width.
