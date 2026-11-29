# Waterfall in JavaScript

## When to use it

Show how signed changes turn an opening balance into a closing balance. The
totals start at zero, each change spans its before and after balances, and the
horizontal rules carry the running balance between bars.

## Related types

Use a [bar chart](../plantuml/type-bar.md) for independent values or a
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

## Walk through the complete example

Read [draw-code.mjs](../../assets/types/waterfall/draw-code.mjs) alongside this table.

| Lines | What they do |
| --- | --- |
| 1 | Imports Draw's editable scene builder. |
| 3–7 | Declares the opening balance and the ordered, signed contributions. |
| 9–13 | Requires a positive opening balance and anchors the first bar at zero. |
| 14–23 | Checks integer arithmetic, skips zero changes, records each before and after level, and anchors the calculated closing bar at zero. |
| 25–30 | Derives the tick interval and extends the shared domain to include zero and every running level. |
| 31–38 | Sets the scene seed, bar spacing, plot extent, and linear mapping from a value to a vertical coordinate. |
| 40–47 | Centers text using its measured width and constructs horizontal rules. |
| 49–55 | Adds the title, unit, grid, zero line, and right-aligned tick labels. |
| 57–67 | Draws each bar at its two levels. A zero closing balance gets a line. Totals have the strongest fill and decreases are hollow. |
| 68–71 | Connects each bar to the next at the running balance carried across the gap. |
| 72–75 | Prints each signed change or total and centers the category name beneath it. |
| 77 | Writes the scene to the supplied path or the default filename. |

## Limits

The script composes rectangles, rules, and text manually. It takes a positive
opening balance and safe integer contributions in one unit. Use a small number
of short labels at the example's fixed spacing. Geometry and labels recalculate
when the source runs. Editing a bar in Excalidraw leaves adjacent rules in place.

The PlantUML stacked-chart probe failed on a zero-height segment. A hand-drawn
DOT bridge transferred, and changing a contribution required recalculating its
geometry by hand. Use JavaScript for the data-driven route.

## Run the example

From a project with [Draw installed](../runtime.md#install-draw), run:

```sh
skill_dir="$(dirname "$(node -p 'require.resolve("@locus-forge/locus-draw/skill")')")"
node "$skill_dir/assets/types/waterfall/draw-code.mjs" waterfall.excalidraw
```

Open `waterfall.excalidraw` in Excalidraw and export it as PNG.

[Source](../../assets/types/waterfall/draw-code.mjs) · [Excalidraw scene](../../assets/types/waterfall/draw-code.excalidraw)

![Waterfall example](../../assets/types/waterfall/draw-code.png)
