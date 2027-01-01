// Purpose: Trace grouped sums from grouping-key cells and contrast non-collapsing window partitions.
// Output format: Editable Excalidraw scene, PNG and SVG.
// Composition: Input rows in original order, key-origin arrows, separate addends and result table.
// Authored with: Locus Draw 0.14.0
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { Scene, SCENE_EPOCH, inspectSceneQuality } from "@locus-forge/locus-draw";

const PALETTE = Object.freeze({
  paper: "#fcfaf4",
  white: "#fffefa",
  ink: "#1c2533",
  gray: "#485563",
  line: "#b8c2cb",
  blue: "#204f96",
  sky: "#e1ecfc",
  deep: "#153768",
  rust: "#963c22",
  peach: "#fbe6d9",
  teal: "#0f6a5f",
  mint: "#daf4ee",
  yellow: "#ffe59a",
  light: "#ebeae6",
});

const GROUP_TONES = Object.freeze([
  { ink: PALETTE.blue, fill: PALETTE.sky },
  { ink: PALETTE.rust, fill: PALETTE.peach },
  { ink: PALETTE.teal, fill: PALETTE.mint },
]);

export const SALES_CASES = Object.freeze({
  groupedSum: Object.freeze([
    Object.freeze({ id: 1, product: "Tea", amount: 90 }),
    Object.freeze({ id: 2, product: "Coffee", amount: 120 }),
    Object.freeze({ id: 3, product: "Tea", amount: 60 }),
  ]),
  changedKey: Object.freeze([
    Object.freeze({ id: 1, product: "Tea", amount: 90 }),
    Object.freeze({ id: 2, product: "Coffee", amount: 120 }),
    Object.freeze({ id: 3, product: "Coffee", amount: 60 }),
  ]),
  transferCocoaJuice: Object.freeze([
    Object.freeze({ id: 1, product: "Cocoa", amount: 40 }),
    Object.freeze({ id: 2, product: "Cocoa", amount: 70 }),
    Object.freeze({ id: 3, product: "Juice", amount: 40 }),
  ]),
  windowPartition: Object.freeze([
    Object.freeze({ id: 1, product: "Tea", amount: 90 }),
    Object.freeze({ id: 2, product: "Coffee", amount: 120 }),
    Object.freeze({ id: 3, product: "Tea", amount: 60 }),
  ]),
});

const VARIANT_CONFIG = Object.freeze({
  groupedSum: { rows: SALES_CASES.groupedSum, mode: "group", title: "Why does tea total 150?" },
  changedKey: { rows: SALES_CASES.changedKey, mode: "group", title: "Row 3 is now coffee" },
  transferCocoaJuice: {
    rows: SALES_CASES.transferCocoaJuice,
    mode: "group",
    title: "Same 40, different keys",
  },
  windowPartition: {
    rows: SALES_CASES.windowPartition,
    mode: "window",
    title: "Window sum keeps all rows",
  },
});

function normalizeSalesRows(sales) {
  assert.ok(Array.isArray(sales) && sales.length >= 1 && sales.length <= 6, "Expected 1 to 6 sales rows.");
  const seenIds = new Set();
  return sales.map((entry, index) => {
    const product = typeof entry?.product === "string" ? entry.product.trim() : "";
    assert.ok(
      product.length > 0 && product.length <= 12,
      `Expected a 1 to 12 character product key at row ${index + 1}.`,
    );
    assert.ok(
      Number.isSafeInteger(entry.amount) && entry.amount > 0 && entry.amount < 10_000,
      `Expected a positive integer amount under 10000 at row ${index + 1}.`,
    );
    const id = entry.id ?? index + 1;
    assert.ok(
      Number.isSafeInteger(id) && id > 0 && id < 1000,
      `Expected a positive integer row id under 1000 at row ${index + 1}.`,
    );
    assert.ok(!seenIds.has(id), `Duplicate row id ${id}.`);
    seenIds.add(id);
    return Object.freeze({ id, rowNumber: index + 1, product, amount: entry.amount });
  });
}

export function projectGroupedSum(sales) {
  const rows = normalizeSalesRows(sales);
  const products = [...new Set(rows.map((row) => row.product))];
  assert.ok(products.length >= 1 && products.length <= 3, "Expected 1 to 3 distinct grouping keys.");
  const groups = products.map((product, index) => {
    const members = rows.filter((row) => row.product === product);
    const indices = members.map((row) => row.rowNumber - 1);
    const rowIds = members.map((row) => row.id);
    const rowNumbers = members.map((row) => row.rowNumber);
    const terms = members.map((row) => row.amount);
    const sum = terms.reduce((acc, value) => acc + value, 0);
    return Object.freeze({
      index,
      product,
      indices: Object.freeze(indices),
      rowIds: Object.freeze(rowIds),
      rowNumbers: Object.freeze(rowNumbers),
      terms: Object.freeze(terms),
      sum,
    });
  });
  const grandTotal = groups.reduce((acc, group) => acc + group.sum, 0);
  return Object.freeze({
    rows: Object.freeze(rows),
    products: Object.freeze(products),
    groups: Object.freeze(groups),
    grandTotal,
  });
}

export function projectWindowPartition(sales) {
  const grouped = projectGroupedSum(sales);
  const groupByProduct = new Map(grouped.groups.map((group) => [group.product, group]));
  // Equivalent to: SELECT id, product, amount, SUM(amount) OVER (PARTITION BY product) FROM sales ORDER BY id
  const outputRows = [...grouped.rows]
    .sort((left, right) => left.id - right.id)
    .map((row) => {
      const group = groupByProduct.get(row.product);
      return Object.freeze({
        ...row,
        groupIndex: group.index,
        partitionTerms: group.terms,
        partitionSum: group.sum,
      });
    });
  return Object.freeze({
    ...grouped,
    outputRows: Object.freeze(outputRows),
  });
}

function formatRowNumbers(ids, { compact = false } = {}) {
  if (ids.length === 1) return `Row ${ids[0]}`;
  if (ids.length === 2) {
    const full = `Rows ${ids[0]} and ${ids[1]}`;
    if (!compact && full.length <= 13) return full;
    return `Rows ${ids[0]}, ${ids[1]}`;
  }
  let contiguous = true;
  for (let i = 1; i < ids.length; i += 1) {
    if (ids[i] !== ids[i - 1] + 1) {
      contiguous = false;
      break;
    }
  }
  if (contiguous) return `Rows ${ids[0]}–${ids.at(-1)}`;
  const joined = `Rows ${ids.join(",")}`;
  const limit = compact ? 11 : 15;
  if (joined.length <= limit) return joined;
  return `Rows ${ids[0]} +${ids.length - 1}`;
}

function formatAddendLines(terms, groupCount) {
  const maxLineChars = groupCount === 3 ? 9 : 14;
  const single = terms.join(" + ");
  if (single.length <= maxLineChars) {
    return { text: single, lines: 1 };
  }
  const lines = [];
  let current = String(terms[0]);
  for (let i = 1; i < terms.length; i += 1) {
    const nextTerm = String(terms[i]);
    const isLast = i === terms.length - 1;
    const candidate = `${current} + ${nextTerm}`;
    const candidateWithSuffix = isLast ? candidate : `${candidate} +`;
    if (candidateWithSuffix.length <= maxLineChars) {
      current = candidate;
    } else {
      lines.push(`${current} +`);
      current = nextTerm;
    }
  }
  lines.push(current);
  return { text: lines.join("\n"), lines: lines.length };
}

function createScaledPage(logicalHeight, seed = 28) {
  const u = 2;
  const scene = new Scene({
    style: "handwritten",
    seed,
    now: SCENE_EPOCH,
    background: PALETTE.paper,
  });
  const named = new Set();
  const mark = (element, id) => {
    if (id) {
      assert.ok(!named.has(id), `Duplicate example mark "${id}".`);
      named.add(id);
      element.customData = { ...element.customData, exampleId: id };
    }
    return element;
  };
  const scalePoints = (pts) => pts.map(([x, y]) => [x * u, y * u]);
  const stroke = (color, width, roughness = 0) => ({
    color,
    strokeWidth: width * u,
    roughness,
  });
  const rect = (x, y, w, h, fill, ink = "transparent", radius = 0, width = 1, id) =>
    mark(
      scene.rect(x * u, y * u, w * u, h * u, {
        ...stroke(ink, width),
        backgroundColor: fill,
        fillStyle: "solid",
        cornerRadius: radius * u,
      }),
      id,
    );
  const margin = 24 / u;
  rect(margin, margin, 360 - 2 * margin, logicalHeight - 2 * margin, PALETTE.paper, "transparent", 0, 0, "paper");

  const oval = (x, y, rx, ry, fill, ink = "transparent", width = 1, id) =>
    mark(
      scene.ellipse((x - rx) * u, (y - ry) * u, rx * 2 * u, ry * 2 * u, {
        ...stroke(ink, width),
        backgroundColor: fill,
        fillStyle: "solid",
      }),
      id,
    );
  const dot = (x, y, color, radius = 2.9, id) => oval(x, y, radius, radius, color, "transparent", 0, id);
  const text = (x, y, value, size = 16, color = PALETTE.ink, align = "center", mono = false, id) => {
    const element = scene.text(x * u, y * u, String(value), {
      size: size * u,
      color,
      family: mono ? 3 : 5,
      align,
      lineHeight: 1.17,
    });
    element.x -= align === "center" ? element.width / 2 : align === "right" ? element.width : 0;
    element.y -= element.height / 2;
    return mark(element, id);
  };
  const line = (pts, ink = PALETTE.ink, width = 1.25, id, options = {}) =>
    mark(scene.line(scalePoints(pts), { ...stroke(ink, width), cornerRadius: 5 * u, ...options }), id);
  const arrow = (pts, ink, id) =>
    mark(
      scene.arrow(scalePoints(pts), {
        ...stroke(ink, 1.85),
        cornerRadius: 7 * u,
        endArrowhead: "triangle",
      }),
      id,
    );
  const group = (fn) => {
    const start = scene.elements.length;
    fn();
    scene.group(scene.elements.slice(start));
  };
  const rule = (y, x1 = 17, x2 = 343, ink = PALETTE.line) => line([[x1, y], [x2, y]], ink, 0.9);
  return { scene, rect, oval, dot, text, line, arrow, group, rule, logicalWidth: 360, logicalHeight };
}

function drawCup(page, x, y) {
  const { line, oval, rect, group } = page;
  group(() => {
    const ink = PALETTE.deep;
    oval(x + 2, y + 13, 21, 3.8, PALETTE.sky, ink, 1.2);
    oval(x + 15, y + 2, 6, 6, PALETTE.paper, ink, 1.6);
    const body = [
      [x - 15, y - 4],
      [x - 13, y + 6],
      [x - 9, y + 11],
      [x + 8, y + 11],
      [x + 13, y + 6],
      [x + 15, y - 4],
      [x - 15, y - 4],
    ];
    line(body, ink, 1.5, undefined, {
      backgroundColor: PALETTE.sky,
      fillStyle: "solid",
      roundness: null,
    });
    oval(x, y - 4, 15, 4, PALETTE.white, ink, 1.5);
    oval(x, y - 3.5, 11.6, 2.3, "#d1933e");
    line([[x - 3, y - 4], [x - 8, y], [x - 8, y + 5]], ink, 1);
    rect(x - 11, y + 4, 6, 5, PALETTE.yellow, ink, 1, 1);
    for (const dx of [-5, 4]) {
      line([[x + dx, y - 12], [x + dx - 2, y - 16], [x + dx + 1, y - 21]], PALETTE.blue, 1.4, undefined, {
        roundness: { type: 2 },
        roughness: 0.3,
      });
    }
  });
}

function groupLayoutForCount(count) {
  if (count === 1) return { centers: [180], boxWidth: 164 };
  if (count === 2) return { centers: [94, 266], boxWidth: 148 };
  return { centers: [68, 180, 292], boxWidth: 104 };
}

function productFontSize(product, maxSize, minSize = 13.8) {
  if (product.length <= 7) return maxSize;
  if (product.length <= 9) return Math.max(minSize, maxSize - 2);
  return minSize;
}

function interpolateTrack(minX, maxX, index, count, singleDefault) {
  if (count <= 1) return singleDefault;
  return minX + ((maxX - minX) * index) / (count - 1);
}

export function buildGroupedSumScene(
  sales = SALES_CASES.groupedSum,
  {
    mode = "group",
    title,
    unit = "RUB",
  } = {},
) {
  assert.ok(mode === "group" || mode === "window", `Unsupported mode "${mode}".`);
  const projection = mode === "window" ? projectWindowPartition(sales) : projectGroupedSum(sales);
  const { rows, groups } = projection;
  const resolvedTitle = title ?? (mode === "window" ? "Window sum keeps all rows" : "Why does tea total 150?");

  const firstRowY = 150;
  const rowStep = 43;
  const lastRowCenterY = firstRowY + (rows.length - 1) * rowStep;
  const rightRows = groups.length === 1
    ? []
    : rows.filter((row) => projection.products.indexOf(row.product) >= 1);
  const turnBandCount = groups.length === 1 ? rows.length : rightRows.length;
  const minGroupTopForTurns = lastRowCenterY + 23 + Math.max(0, turnBandCount - 1) * 5.5 + 17;
  const groupTopY = Math.max(277, Math.ceil(minGroupTopForTurns));

  const addendPlans = groups.map((group) => formatAddendLines(group.terms, groups.length));
  const maxAddendLines = Math.max(...addendPlans.map((plan) => plan.lines));
  const addendPillHeight = maxAddendLines === 1 ? 34 : 34 + (maxAddendLines - 1) * 18;

  const sumRuleY = groupTopY + 71;
  const addendTopY = sumRuleY + 38;
  const resultTitleY = addendTopY + addendPillHeight + 27;
  const resultBarY = resultTitleY + 19;
  const outputCount = mode === "window" ? rows.length : groups.length;
  const resultRowStep = mode === "window" ? 38 : 40;
  const lastRuleY = resultBarY + 48 + (outputCount - 1) * resultRowStep + 20;
  const logicalHeight = Math.max(592, lastRuleY + 20);

  const page = createScaledPage(logicalHeight);
  const { scene, text, rect, line, rule, arrow, dot } = page;
  const { centers, boxWidth } = groupLayoutForCount(groups.length);

  text(
    18,
    23,
    mode === "window" ? "SQL  ·  Window partition" : "SQL  ·  Sample sales",
    14.5,
    PALETTE.blue,
    "left",
  );
  text(17, 53, resolvedTitle, 21.5, PALETTE.ink, "left");
  drawCup(page, 319, 42);
  rule(76);

  if (mode === "window") {
    text(18, 93, "PARTITION BY product", 15, PALETTE.deep, "left", true, "key-operator");
    text(342, 93, "Keep every row", 14.5, PALETTE.gray, "right");
  } else {
    text(18, 93, "GROUP BY product", 16, PALETTE.deep, "left", true, "key-operator");
    text(342, 93, "Match names", 15, PALETTE.gray, "right");
  }

  rect(17, 111, 326, 23, PALETTE.light, "transparent", 4);
  text(32, 122, "#", 14, PALETTE.gray);
  text(136, 122, "product", 15, PALETTE.gray, "center", true);
  text(282, 122, `amount, ${unit}`, 14, PALETTE.gray);

  const rightRankByRowNumber = new Map(rightRows.map((row, idx) => [row.rowNumber, idx]));

  rows.forEach((row, i) => {
    const group = groups[projection.products.indexOf(row.product)];
    const tone = GROUP_TONES[group.index];
    const id = `row-${row.rowNumber}`;
    const y = firstRowY + i * rowStep;
    const slot = group.indices.indexOf(i);
    const memberCount = group.indices.length;

    const isLeftOrigin = (group.index === 0 && groups.length >= 2) || groups.length === 1;

    text(32, y, row.id, 16, PALETTE.gray, "center", true, `${id}-number`);
    const keyArea = rect(76, y - 15, 122, 30, tone.fill, "transparent", 6, 0, `${id}-key-area`);
    const keyEl = text(137, y, row.product, productFontSize(row.product, 18.5, 13.6), tone.ink, "center", false, `${id}-key`);
    line([[263, y + 8], [300, y + 8]], PALETTE.yellow, 6, `${id}-underline`, { roughness: 0.26 });
    text(282, y, row.amount, 20, PALETTE.ink, "center", true, `${id}-amount`);

    if (i < rows.length - 1) {
      rule(y + 21.5, 18, 45);
      rule(y + 21.5, 79, 195);
      rule(y + 21.5, 230, 342);
    }

    // Left outer gutter [47..69] and right inter-column gutter [205..236] stay strictly outside key [76..198] and amount [248..316].
    const targetX = centers[group.index];
    let route;
    if (group.index === 0 && groups.length >= 2) {
      const leftTrack = interpolateTrack(47, 69, slot, memberCount, 64);
      route = [
        [82, y],
        [leftTrack, y],
        [leftTrack, groupTopY - 4],
      ];
    } else if (groups.length === 1) {
      const leftTrack = interpolateTrack(47, 69, slot, memberCount, 64);
      const turnY = groupTopY - 17 - (memberCount - 1 - slot) * 5.5;
      const landingX = interpolateTrack(targetX - 54, targetX + 54, slot, memberCount, targetX);
      route = [
        [82, y],
        [leftTrack, y],
        [leftTrack, turnY],
        [landingX, turnY],
        [landingX, groupTopY - 4],
      ];
    } else {
      const rRank = rightRankByRowNumber.get(row.rowNumber) ?? 0;
      const rightChannel = interpolateTrack(236, 205, rRank, rightRows.length, 218);
      const turnY = groupTopY - 17 - (rightRows.length - 1 - rRank) * 5.5;
      const halfSpan = Math.min(28, boxWidth / 2 - 16);
      const landingX = interpolateTrack(
        targetX + halfSpan,
        targetX - halfSpan,
        slot,
        memberCount,
        targetX,
      );
      route = [
        [192, y],
        [rightChannel, y],
        [rightChannel, turnY],
        [landingX, turnY],
        [landingX, groupTopY - 4],
      ];
    }
    arrow(route, tone.ink, `${id}-link`);
    const dotEl = dot(route[0][0], route[0][1], tone.ink, 2.9, `${id}-dot`);
    if (isLeftOrigin && keyEl.x < dotEl.x + dotEl.width + 6) {
      keyEl.x = Math.min(keyArea.x + keyArea.width - keyEl.width - 4, dotEl.x + dotEl.width + 6);
    } else if (!isLeftOrigin && keyEl.x + keyEl.width > dotEl.x - 6) {
      keyEl.x = Math.max(keyArea.x + 4, dotEl.x - 6 - keyEl.width);
    }
  });

  rule(sumRuleY);
  if (mode === "window") {
    text(18, sumRuleY + 19, "SUM(amount) OVER", 15, PALETTE.deep, "left", true, "sum-operator");
    text(342, sumRuleY + 19, "Per partition", 14.2, PALETTE.gray, "right");
    text(18, resultTitleY, `Result (${rows.length} rows)`, 17.5, PALETTE.ink, "left");
    text(342, resultTitleY, "ORDER BY id", 14.5, PALETTE.gray, "right", true);
    rect(17, resultBarY, 326, 28, PALETTE.deep, "transparent", 4);
    text(29, resultBarY + 14, "#", 14.2, PALETTE.white, "center", true);
    text(54, resultBarY + 14, "product", 14.2, PALETTE.white, "left", true);
    text(222, resultBarY + 14, "amount", 14.2, PALETTE.white, "center", true);
    text(333, resultBarY + 14, "over_sum", 14.2, PALETTE.white, "right", true);
  } else {
    text(18, sumRuleY + 19, "SUM(amount)", 16, PALETTE.deep, "left", true, "sum-operator");
    text(342, sumRuleY + 19, "Add within each group", 14.5, PALETTE.gray, "right");
    text(18, resultTitleY, "Result", 19, PALETTE.ink, "left");
    text(342, resultTitleY, `Amounts in ${unit}`, 15, PALETTE.gray, "right");
    rect(17, resultBarY, 326, 28, PALETTE.deep, "transparent", 4);
    text(44, resultBarY + 14, "product", 15, PALETTE.white, "left", true);
    text(307, resultBarY + 14, "SUM(amount)", 15, PALETTE.white, "right", true);
  }

  groups.forEach((group, j) => {
    const tone = GROUP_TONES[j];
    const centerX = centers[j];
    const titleMax = groups.length === 3 ? 17.2 : 19.5;
    const titleMin = groups.length === 3 ? 13.8 : 14.2;
    rect(centerX - boxWidth / 2, groupTopY, boxWidth, 34, tone.fill, "transparent", 8, 0, `group-${j}`);
    text(
      centerX,
      groupTopY + 17,
      group.product,
      productFontSize(group.product, titleMax, titleMin),
      tone.ink,
      "center",
      false,
      `group-name-${j}`,
    );
    text(
      centerX,
      groupTopY + 50,
      formatRowNumbers(group.rowIds, { compact: groups.length === 3 }),
      groups.length === 3 && group.rowIds.length >= 2 ? 13.8 : 14.8,
      PALETTE.gray,
      "center",
      false,
      `group-rows-${j}`,
    );

    const plan = addendPlans[j];
    const longestLine = Math.max(...plan.text.split("\n").map((part) => part.length));
    const sumFontSize = plan.lines > 1 || (groups.length === 3 && longestLine > 7) || longestLine > 11 ? 14 : 20;
    const sumPill = rect(centerX - 27, addendTopY, 54, addendPillHeight, "#fff0bb", "transparent", 5, 0, `sum-pill-${j}`);
    const sumText = text(centerX, addendTopY + addendPillHeight / 2, plan.text, sumFontSize, PALETTE.ink, "center", true, `sum-${j}`);
    sumPill.width = Math.min(boxWidth * 2, Math.max(116, Math.ceil(sumText.width + 24)));
    sumPill.x = centerX * 2 - sumPill.width / 2;

    if (mode === "group") {
      const y = resultBarY + 48 + j * resultRowStep;
      text(44, y, group.product, productFontSize(group.product, 19, 15.5), tone.ink, "left", false, `result-key-${j}`);
      text(278, y, group.sum, 22, PALETTE.ink, "center", true, `result-total-${j}`);
      rule(y + 20);
    }
  });

  if (mode === "window") {
    projection.outputRows.forEach((row, index) => {
      const tone = GROUP_TONES[row.groupIndex];
      const y = resultBarY + 48 + index * resultRowStep;
      text(29, y, row.id, 15, PALETTE.gray, "center", true, `window-row-${row.id}-id`);
      text(
        54,
        y,
        row.product,
        productFontSize(row.product, 17.8, 14.5),
        tone.ink,
        "left",
        false,
        `window-row-${row.id}-key`,
      );
      text(222, y, row.amount, 18, PALETTE.ink, "center", true, `window-row-${row.id}-amount`);
      text(304, y, row.partitionSum, 19.5, PALETTE.ink, "center", true, `window-row-${row.id}-total`);
      rule(y + 19);
    });
  }

  const quality = inspectSceneQuality(scene, { targetDisplayWidth: 320, reportFitOverflow: true });
  return {
    scene,
    projection,
    quality,
    dimensions: { width: 720, height: logicalHeight * 2 },
  };
}

export function parseCliArgs(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    options: {
      variant: { type: "string", default: "groupedSum" },
    },
    strict: true,
    allowPositionals: true,
  });
  if (positionals.length > 1) {
    throw new Error(`Expected at most one <outDir> positional argument, got ${positionals.length}.`);
  }
  const variant = values.variant ?? "groupedSum";
  const config = VARIANT_CONFIG[variant];
  if (!config) {
    throw new Error(
      `Unknown --variant "${variant}". Expected one of: ${Object.keys(VARIANT_CONFIG).join(", ")}`,
    );
  }
  return {
    variant,
    config,
    outDir: positionals[0] ?? "out/grouped-sum-trace",
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { config, outDir } = parseCliArgs(process.argv.slice(2));
  const { scene } = buildGroupedSumScene(config.rows, {
    mode: config.mode,
    title: config.title,
  });
  await scene.export(outDir, { svg: true });
}
