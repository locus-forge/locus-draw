# Waterfall in JavaScript

## When to use it

Show how signed changes turn an opening balance into a closing balance. The
totals start at zero, each change spans its before and after balances, and the
horizontal rules carry the running balance between bars.

## Related types

Use a [bar chart](../diagrams-plantuml/type-bar.md) for independent values or a
[Sankey](type-sankey.md) when a quantity splits into multiple paths.

## Minimal source

```js
import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene();
const opening = 10;
const changes = [5, -3];
const y = value => 165 - 9 * value;
const width = 54;
let balance = 0;
for (const [index, change] of [opening, ...changes, null].entries()) {
  const x = 82 * index;
  const from = change === null ? 0 : balance;
  const to = change === null ? balance : balance + change;
  const bar = scene.rect(x, y(Math.max(from, to)), width, 9 * Math.abs(to - from));
  bar.roundness = null;
  bar.roughness = 0;
  bar.backgroundColor = change < 0 ? "#ffffff" : "#dce8f1";
  const label = index === 0 || change === null ? String(to) : change > 0 ? `+${change}` : String(change);
  scene.text(x + 8, 173, label);
  if (change !== null) {
    scene.line([[x + width, y(to)], [x + 82, y(to)]]).roughness = 0;
  }
  balance = to;
}
scene.write("waterfall.excalidraw");
```

## Limits

The script composes rectangles, rules, and text manually. It takes a positive
opening balance and safe integer contributions in one unit. Use a small number
of short labels at the example's fixed spacing. Geometry and labels recalculate
when the source runs. Editing a bar in Excalidraw leaves adjacent rules in place.

The PlantUML stacked-chart probe failed on a zero-height segment. A hand-drawn
DOT bridge transferred, and changing a contribution required recalculating its
geometry by hand. Use JavaScript for the data-driven route.
