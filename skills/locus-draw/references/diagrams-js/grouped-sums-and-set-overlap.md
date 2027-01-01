# Trace grouped sums and compare overlapping sets

Choose the composition from the quantitative relationship the reader must recover on one static canvas. Keep the input records, visual marks, and arithmetic derived from one data structure so changing one record updates every arrow, region, and total together.

| What the reader must recover | Composition | Check before delivery |
| --- | --- | --- |
| Which input rows produced each grouped total (`GROUP BY` + `SUM`)? | Keep the input table in original row order. Start a directed arrow at a dot **inside each grouping key cell** to its receiving group, list contributing row numbers, show separate addends, and end with one result row per distinct key. | Cover the caption. Can the reader trace a later row back to its group even when another key sits in between, without thinking the amount column chose the group? |
| Does a calculation stay on every input row (`OVER (PARTITION BY ...)`)? | Keep every input row ordered by `id` (`ORDER BY id`) and attach the partition value beside each row instead of collapsing matching keys into one group row. | Does the output table still have the same row count and row IDs as the input table? |
| Why do identical true positives yield two different rates (such as precision and recall)? | Draw each observation **once** as an editable grouped mark with a non-color outcome cue (`✓` caught, `×` false alarm, `−` missed). Enclose predicted positives in a solid boundary and actual positives in a dashed boundary, then substitute the counted populations into both denominators. | Can the reader count both denominators and the shared intersection directly, and identify every false alarm and every miss without relying on color? |
| Is one denominator missing or too large to count per item? | When unflagged positives were never counted, report precision and mark missed positives and recall **`Unknown`** inside an open uncounted zone. When counts exceed ~20 items, switch to a labeled count matrix instead of overlapping unit marks. | Did the diagram avoid equating an uncounted population with `0` or borrowing a miss count from another scenario? |
| Which part of one object does a note describe? | Use a dot and an arrowhead-free [leader line](callouts.md#callouts-and-leader-lines) to the margin. | Does the note avoid an arrowhead that could be misread as data selection or movement? |

## Trace a grouped sum from its keys

A grouped sum combines two distinct operations: `GROUP BY` partitions rows by the **key** column, and `SUM` adds the **measure** column within each group. Starting an arrow at an amount cell teaches a false rule when two different keys happen to share the same amount (for example, `Cocoa 40`, `Cocoa 70`, and `Juice 40`).

1. **Preserve input order and row identity:** number each input row (`#1`, `#2`, `#3`) so non-adjacent rows with the same key remain distinguishable.
2. **Anchor arrows inside key cells and route in clear gutters:** place a dot inside each row's key cell and route a directed arrow through an outer or inter-column gutter (outside every key cell and amount cell) onto the top edge of its receiving group header.
3. **Separate keys, addends, and totals:** list contributing row numbers under each group (`Rows 1 and 3`), render the addends explicitly under `SUM(amount)` (`90 + 60`), and display the collapsed two-column result table (`Tea 150`, `Coffee 120`).
4. **Contrast window partitions explicitly:** when the query uses `SUM(amount) OVER (PARTITION BY product) ORDER BY id`, do **not** collapse to one row per key—keep all input rows ordered by `id` and show the partition subtotal on every row (`#1 Tea 90 → 150`, `#2 Coffee 120 → 120`, `#3 Tea 60 → 150`).

```js
import { Scene, SCENE_EPOCH, inspectSceneQuality } from "@locus-forge/locus-draw";

const sales = [
  { id: 1, product: "Tea", amount: 90 },
  { id: 2, product: "Coffee", amount: 120 },
  { id: 3, product: "Tea", amount: 60 },
];

const scene = new Scene({ style: "handwritten", seed: 28, now: SCENE_EPOCH, background: "#fcfaf4" });
scene.rect(24, 24, 672, 616, { color: "transparent", strokeWidth: 0, roughness: 0, backgroundColor: "#fcfaf4", fillStyle: "solid" });
const centerText = (x, y, value, opts) => {
  const label = scene.text(x, y, value, opts);
  label.x -= label.width / 2;
  return label;
};

const keys = [...new Set(sales.map((row) => row.product))];
const groups = keys.map((product, index) => {
  const members = sales.filter((row) => row.product === product);
  return {
    product,
    x: index === 0 ? 190 : 520,
    members,
    terms: members.map((row) => row.amount),
    total: members.reduce((sum, row) => sum + row.amount, 0),
  };
});

sales.forEach((row, i) => {
  const y = 96 + i * 96;
  const groupIndex = keys.indexOf(row.product);
  const group = groups[groupIndex];
  const slot = group.members.findIndex((item) => item.id === row.id);
  scene.text(44, y + 10, `#${row.id}`, { size: 28, family: 3 });
  const keyCell = scene.rect(164, y, 188, 56, { backgroundColor: "#e1ecfc", fillStyle: "solid" });
  centerText(258, y + 10, row.product, { size: 30 });
  centerText(606, y + 10, String(row.amount), { size: 32, family: 3 });

  const startX = groupIndex === 0 ? keyCell.x + 16 : keyCell.x + keyCell.width - 16;
  const startY = keyCell.y + keyCell.height / 2;
  const gutterX = groupIndex === 0 ? 112 + slot * 24 : 408 + slot * 24;
  const landingX = group.x + (slot - (group.members.length - 1) / 2) * 32;
  const turnY = 408 + slot * 16;
  scene.ellipse(startX - 5, startY - 5, 10, 10, { backgroundColor: "#204f96", fillStyle: "solid" });
  scene.arrow([[startX, startY], [gutterX, startY], [gutterX, turnY], [landingX, turnY], [landingX, 456]], {
    endArrowhead: "triangle",
  });
});

groups.forEach((group) => {
  scene.rect(group.x - 134, 462, 268, 128, { backgroundColor: "#e1ecfc", fillStyle: "solid" });
  centerText(group.x, 480, group.product, { size: 32 });
  centerText(group.x, 534, `${group.terms.join(" + ")} = ${group.total}`, { size: 28, family: 3 });
});

inspectSceneQuality(scene, { targetDisplayWidth: 320 });
await scene.export("out/grouped-sum", { svg: true });
```

**Limits:** Manual polyline lanes fit small pedagogical tables (1–6 rows across 1–3 keys up to 12 characters). Unbound polylines do not re-route automatically when dragged in Excalidraw; re-run the script when records or coordinates change. For phone delivery (`320 px` display width), verify `minFontSize * 320 / pngWidth >= 12` and check that no two text bounding boxes overlap.

## Compare two rates that share a numerator

When two percentages share the same true positives—such as **precision** (`TP / (TP + FP)`) and **recall** (`TP / (TP + FN)`)—separate bar charts or bare formulas hide why the denominators differ. A countable overlap draws every observation once so the reader can count both populations directly.

1. **One grouped mark per observation:** draw each item once as an editable `scene.group(...)` with a visible ID range or label and a non-color outcome cue (`✓` true positive, `×` false alarm, `−` missed positive, muted unflagged regular item). Never duplicate the shared hits into two separate strips when showing set overlap.
2. **Two distinct boundary styles (plus subset nesting):** outline predicted positives with a **solid** boundary and actual positives with a **dashed** boundary. When false alarms drop to `0`, nest the solid boundary strictly inside the dashed boundary and place unflagged regular items outside both boundaries. Boundary area is qualitative; membership counts come from the discrete marks inside each boundary.
3. **Substitute counts into both questions:** pair each metric name with its plain-language question and substituted counts (`2 / (2 + 2) = 2/4 = 50%` vs `2 / (2 + 1) = 2/3 = 66.7%`). Do not rely on a heuristic such as "precision has the smaller denominator"—with 4 flags, 2 hits, and 3 actual positives, precision (`50%`) is smaller than recall (`66.7%`).
4. **Refuse to invent missing denominators:** if the input states only that 10 items were flagged and 9 were actual positives, precision is `9/10 = 90%`, while missed positives and recall are **`Unknown`**. Draw an open dashed `?` region for uncounted unflagged positives rather than assuming `0` misses or copying misses from another dataset.

```js
import { Scene, SCENE_EPOCH, inspectSceneQuality } from "@locus-forge/locus-draw";

export function summarizeOverlap({ truePositives, falsePositives, falseNegatives = null }) {
  const flagged = truePositives + falsePositives;
  const actual = falseNegatives === null ? null : truePositives + falseNegatives;
  return {
    precision: `${truePositives}/${flagged}`,
    recall: actual === null ? "Unknown (missed positives not counted)" : `${truePositives}/${actual}`,
  };
}

const messages = [
  { id: 1, x: 72, y: 196, cue: "×", fill: "#fbe6d9" },
  { id: 3, x: 72, y: 274, cue: "×", fill: "#fbe6d9" },
  { id: 2, x: 256, y: 246, cue: "✓", fill: "#e1ecfc" },
  { id: 4, x: 360, y: 246, cue: "✓", fill: "#e1ecfc" },
  { id: 5, x: 544, y: 246, cue: "−", fill: "#fffefa" },
];

const scene = new Scene({ style: "handwritten", seed: 29, now: SCENE_EPOCH, background: "#fcfaf4" });
scene.rect(24, 24, 672, 616, { color: "transparent", strokeWidth: 0, roughness: 0, backgroundColor: "#fcfaf4", fillStyle: "solid" });
scene.rect(44, 76, 432, 320, { color: "#204f96", strokeWidth: 3.6, cornerRadius: 28 });
const actualBoundary = scene.rect(224, 144, 452, 320, { color: "#694181", strokeWidth: 3.6, cornerRadius: 28 });
actualBoundary.strokeStyle = "dashed";

scene.text(68, 96, "4 flagged (solid)", { size: 28, color: "#204f96" });
scene.text(248, 166, "2 caught", { size: 28, color: "#204f96" });
scene.text(332, 410, "3 actual spam (dashed)", { size: 28, color: "#694181" });

for (const item of messages) {
  const pill = scene.rect(item.x, item.y, 88, 54, {
    backgroundColor: item.fill,
    fillStyle: "solid",
    cornerRadius: 10,
  });
  const label = scene.text(item.x + 12, item.y + 10, `#${item.id} ${item.cue}`, { size: 28, family: 3 });
  scene.group([pill, label]);
}

scene.text(44, 498, "Precision: 2/4 = 50%", { size: 30, color: "#204f96" });
scene.text(44, 556, "Recall: 2/3 = 66.7%", { size: 30, color: "#694181" });

inspectSceneQuality(scene, { targetDisplayWidth: 320 });
await scene.export("out/countable-overlap", { svg: true });
```

**Limits:** Individual marks stay countable on a `320 px` phone screen up to 20 observations. Above that count, or when populations are continuous weights rather than discrete records, use a labeled confusion table, [unit grid](type-unit-grid.md), or [bar chart](type-bar.md) instead of shrinking marks below legible size.
