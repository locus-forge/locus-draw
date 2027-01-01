# Trace grouped sums and compare overlapping sets

Choose the composition from the quantitative relationship the reader must recover on one static canvas. Keep the input records, visual marks, and arithmetic derived from one data structure so changing one record updates every arrow, region, and total together.

| What the reader must recover | Composition | Check before delivery |
| --- | --- | --- |
| Which input rows produced each grouped total (`GROUP BY` + `SUM`)? | Keep the input table in original row order. Start a directed arrow at a dot **inside each grouping key cell** to its receiving group, list contributing row numbers, show separate addends, and end with one result row per distinct key. | Cover the caption. Can the reader trace a later row back to its group even when another key sits in between, without thinking the amount column chose the group? |
| Does a calculation stay on every input row (`OVER (PARTITION BY ...)`)? | Keep every input row in input order (`ORDER BY id`) and attach the partition value beside each row instead of collapsing matching keys into one group row. | Does the output table still have the same row count and row identities as the input table? |
| Why do identical true positives yield two different rates (such as precision and recall)? | Draw each observation **once** as an editable grouped mark with a non-color outcome cue (`✓` caught, `×` false alarm, `−` missed). Enclose predicted positives in a solid boundary and actual positives in a dashed boundary, then substitute the counted populations into both denominators. | Can the reader count both denominators and the shared intersection directly, and identify every false alarm and every miss without relying on color? |
| Is one denominator missing or too large to count per item? | When unflagged positives were never counted, report precision and mark missed positives and recall **`Unknown`** inside an open uncounted zone. When counts exceed ~25 items, switch to a labeled count matrix instead of overlapping unit marks. | Did the diagram avoid equating an uncounted population with `0` or borrowing a miss count from another scenario? |
| Which part of one object does a note describe? | Use a dot and an arrowhead-free [leader line](callouts.md#callouts-and-leader-lines) to the margin. | Does the note avoid an arrowhead that could be misread as data selection or movement? |

## Trace a grouped sum from its keys

A grouped sum combines two distinct operations: `GROUP BY` partitions rows by the **key** column, and `SUM` adds the **measure** column within each group. Starting an arrow at an amount cell teaches a false rule when two different keys happen to share the same amount (for example, `Cocoa 40`, `Cocoa 70`, and `Juice 40`).

1. **Preserve input order and row identity:** number each input row (`#1`, `#2`, `#3`) so non-adjacent rows with the same key remain distinguishable.
2. **Anchor arrows inside key cells:** place a dot inside each row's key cell and route a directed arrow on its own lane to the receiving group header. Keep the measure column visually separate from the arrow origins.
3. **Separate keys, addends, and totals:** list contributing row numbers under each group (`Rows 1 and 3`), render the addends explicitly under `SUM(amount)` (`90 + 60`), and display the collapsed two-column result table (`Tea 150`, `Coffee 120`).
4. **Contrast window partitions explicitly:** when the query uses `SUM(amount) OVER (PARTITION BY product)` with `ORDER BY id`, do **not** collapse to one row per key—keep all input rows in order and show the partition subtotal on every row (`#1 Tea 90 → 150`, `#2 Coffee 120 → 120`, `#3 Tea 60 → 150`).

```js
import { Scene, SCENE_EPOCH, inspectSceneQuality } from "@locus-forge/locus-draw";

const sales = [
  { id: 1, product: "Tea", amount: 90 },
  { id: 2, product: "Coffee", amount: 120 },
  { id: 3, product: "Tea", amount: 60 },
];

const scene = new Scene({ style: "handwritten", seed: 28, now: SCENE_EPOCH, background: "#fcfaf4" });
const keys = [...new Set(sales.map((row) => row.product))];
const groups = keys.map((product, index) => {
  const members = sales.filter((row) => row.product === product);
  return {
    product,
    x: index === 0 ? 188 : 532,
    terms: members.map((row) => row.amount),
    total: members.reduce((sum, row) => sum + row.amount, 0),
  };
});

sales.forEach((row, i) => {
  const y = 180 + i * 84;
  const groupIndex = keys.indexOf(row.product);
  const target = groups[groupIndex];
  scene.text(56, y, `#${row.id}`, { size: 30, family: 3 });
  const keyCell = scene.rect(168, y - 24, 196, 56, { backgroundColor: "#e1ecfc", fillStyle: "solid" });
  scene.text(266, y - 10, row.product, { size: 32 });
  scene.text(530, y - 10, String(row.amount), { size: 34, family: 3 });
  const startX = groupIndex === 0 ? keyCell.x + 16 : keyCell.x + keyCell.width - 16;
  const startY = keyCell.y + keyCell.height / 2;
  scene.ellipse(startX - 5, startY - 5, 10, 10, { backgroundColor: "#204f96", fillStyle: "solid" });
  scene.arrow([[startX, startY], [target.x, startY], [target.x, 470]], { endArrowhead: "triangle" });
});

groups.forEach((group) => {
  scene.rect(group.x - 130, 476, 260, 64, { backgroundColor: "#e1ecfc", fillStyle: "solid" });
  scene.text(group.x - 60, 492, `${group.product}: ${group.terms.join(" + ")} = ${group.total}`, { size: 30 });
});

const quality = inspectSceneQuality(scene, { targetDisplayWidth: 320 });
await scene.export("out/grouped-sum", { svg: true });
```

**Limits:** Manual polyline lanes fit small pedagogical tables (2–6 rows across 1–3 short keys). Unbound polylines do not re-route automatically when dragged in Excalidraw; re-run the script when records or coordinates change. For phone delivery (`320 px` display width), verify `minFontSize * 320 / pngWidth >= 12` and check that no two text bounding boxes overlap.

## Compare two rates that share a numerator

When two percentages share the same true positives—such as **precision** (`TP / (TP + FP)`) and **recall** (`TP / (TP + FN)`)—separate bar charts or bare formulas hide why the denominators differ. A countable overlap draws every observation once so the reader can count both populations directly.

1. **One grouped mark per observation:** draw each item once as an editable `scene.group(...)` with a visible ID range or label and a non-color outcome cue (`✓` true positive, `×` false alarm, `−` missed positive, muted unflagged regular item). Never duplicate the shared hits into two separate strips when showing set overlap.
2. **Two distinct boundary styles (plus subset nesting):** outline predicted positives with a **solid** boundary and actual positives with a **dashed** boundary. When false alarms drop to `0`, nest the solid boundary strictly inside the dashed boundary and place unflagged regular items outside both boundaries. Boundary area is qualitative; membership counts come from the discrete marks inside each boundary.
3. **Substitute counts into both questions:** pair each metric name with its plain-language question and substituted counts (`9 / (9 + 1) = 9/10 = 90%` vs `9 / (9 + 3) = 9/12 = 75%`). Do not rely on a heuristic such as "precision has the smaller denominator"—with 4 flags, 2 hits, and 3 actual positives, precision (`2/4 = 50%`) is smaller than recall (`2/3 ≈ 66.7%`).
4. **Refuse to invent missing denominators:** if the input states only that 10 items were flagged and 9 were actual positives, precision is `9/10 = 90%`, while missed positives and recall are **`Unknown`**. Draw an open dashed `?` region for uncounted unflagged positives rather than assuming `0` misses or copying misses from another dataset.

```js
import { Scene, SCENE_EPOCH } from "@locus-forge/locus-draw";

export function summarizeOverlap({ truePositives, falsePositives, falseNegatives = null }) {
  const flagged = truePositives + falsePositives;
  const actual = falseNegatives === null ? null : truePositives + falseNegatives;
  return {
    precision: `${truePositives}/${flagged}`,
    recall: actual === null ? "Unknown (missed positives not counted)" : `${truePositives}/${actual}`,
  };
}

const scene = new Scene({ style: "handwritten", seed: 29, now: SCENE_EPOCH, background: "#fcfaf4" });
scene.rect(34, 140, 460, 360, { color: "#204f96", strokeWidth: 3.6, cornerRadius: 28 });
const actualBoundary = scene.rect(214, 210, 460, 360, { color: "#694181", strokeWidth: 3.6, cornerRadius: 28 });
actualBoundary.strokeStyle = "dashed";
scene.text(64, 168, "Flagged (solid) · #1 false alarm [×]", { size: 28 });
scene.text(244, 240, "Caught in both · #2–10 [✓]", { size: 30 });
scene.text(488, 510, "Missed (dashed) · #11–13 [−]", { size: 28 });
await scene.export("out/countable-overlap", { svg: true });
```

**Limits:** Individual marks stay countable on a `320 px` phone screen up to roughly 15–20 observations. Above that count, or when populations are continuous weights rather than discrete records, use a labeled confusion table, [unit grid](type-unit-grid.md), or [bar chart](type-bar.md) instead of shrinking marks below legible size.
