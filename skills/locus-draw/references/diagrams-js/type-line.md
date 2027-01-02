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

Manual composition. On numeric or time X axes, scale intervals proportionally and
keep exact `(x, y)` coordinates (days 0, 1, 5, 8, and 12 keep 1:4:3:4 horizontal
spacing—never jitter `x`). Space ordered categories evenly along X; offset markers
slightly along `x` only within a discrete category column when markers collide,
keeping `y` exact. When two series coincide on a numeric or time axis, pair
distinct line and marker styles (solid line with a white-filled hollow square
drawn before a dashed line with a solid circle at the same center) and attach
separate leaders to the summary rail. Subtract both half-strokes so the clear
white ring per side, `(outerWidth - outerStroke - innerWidth - innerStroke) / 2`,
stays visible in grayscale and reduced digital previews (for example, an `18×18`
outer square at `strokeWidth: 2` around a `6×6` inner dot at `strokeWidth: 1.5`
leaves `4.25 px`, whereas inner `strokeWidth: 3` drops it to `3.5 px`; this is a
digital display example, not a print guarantee or universal threshold).

Check each reading with `typeof v === "number" && Number.isFinite(v)`: plot a
real `0` on the baseline and include it in averages (on signed scales, darken the
`0` reference line and format non-zero numbers with `+` or `-`, never `-0.0`),
and split polylines across `null` missing observations (such as Billing on day 5,
while Support stays continuous) instead of bridging the gap or plotting `0`. Fill
a final-measurement column only from `values.at(-1)`, never from an earlier slot:
print missing finals explicitly (for example, `missing`), omit their endpoint
leader, and exclude `null` from ties and averages (`n/a` when no finite readings
exist, never `NaN`).

Recalculate coordinates when the domain changes: measure titles and ticks with
`measureText(text, { size, metrics })` so a Y-axis unit label clears above the
centered top tick label and gridline
(`topTickY - tickBounds.height / 2 - unitBounds.height - 12`) and an X-axis label
clears below category ticks (`maxTickBottom + 12`). For a right-hand per-series
summary rail, add one shared column header naming every metric in order (for
example, `Score / 10 · p95 latency · evaluated`) so leading numbers are
self-explanatory, size the rail width from the longest measured series name or
metric row (or wrap names with `textBox`), and stack grouped series entries with
`layout.column` so long names never collide or clip at target viewing width.
