import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  SALES_CASES,
  buildGroupedSumScene,
  projectGroupedSum,
  projectWindowPartition,
} from "../../skills/locus-draw/assets/common-cases/grouped-sum-trace.mjs";
import {
  OVERLAP_CASES,
  buildCountableOverlapScene,
  evaluateSetOverlap,
} from "../../skills/locus-draw/assets/common-cases/countable-set-overlap.mjs";

const REPO_ROOT = resolve(import.meta.dirname, "../..");

interface SqliteSalesRow {
  id?: number;
  product: string;
  amount: number;
}

async function runSqliteSalesQueries(rows: readonly SqliteSalesRow[]) {
  const normalized = rows.map((row, index) => ({
    id: row.id ?? index + 1,
    product: row.product,
    amount: row.amount,
  }));

  try {
    const sqliteMod = (await import("node:sqlite")) as {
      DatabaseSync: new (path: string) => {
        exec(sql: string): void;
        prepare(sql: string): {
          run(...args: unknown[]): void;
          all(...args: unknown[]): Array<Record<string, unknown>>;
        };
        close(): void;
      };
    };
    const db = new sqliteMod.DatabaseSync(":memory:");
    try {
      db.exec("CREATE TABLE sales(id INTEGER PRIMARY KEY, product TEXT NOT NULL, amount INTEGER NOT NULL)");
      const insert = db.prepare("INSERT INTO sales(id, product, amount) VALUES (?, ?, ?)");
      for (const row of normalized) insert.run(row.id, row.product, row.amount);
      const groupedRows = db
        .prepare("SELECT product, SUM(amount) AS total FROM sales GROUP BY product")
        .all() as Array<{ product: string; total: number }>;
      const windowRows = db
        .prepare(
          "SELECT id, product, amount, SUM(amount) OVER (PARTITION BY product) AS over_sum FROM sales ORDER BY id",
        )
        .all() as Array<{ id: number; product: string; amount: number; over_sum: number }>;
      return {
        grouped: Object.fromEntries(groupedRows.map((item) => [item.product, Number(item.total)])),
        windowRows: windowRows.map((item) => ({
          id: Number(item.id),
          product: String(item.product),
          amount: Number(item.amount),
          overSum: Number(item.over_sum),
        })),
      };
    } finally {
      db.close();
    }
  } catch {
    const pyScript = [
      "import json, sqlite3, sys",
      "rows = json.loads(sys.argv[1])",
      "db = sqlite3.connect(':memory:')",
      "db.execute('CREATE TABLE sales(id INTEGER PRIMARY KEY, product TEXT NOT NULL, amount INTEGER NOT NULL)')",
      "db.executemany('INSERT INTO sales(id, product, amount) VALUES (:id, :product, :amount)', rows)",
      "grouped = dict(db.execute('SELECT product, SUM(amount) FROM sales GROUP BY product'))",
      "window = [{'id': r[0], 'product': r[1], 'amount': r[2], 'overSum': r[3]} for r in db.execute('SELECT id, product, amount, SUM(amount) OVER (PARTITION BY product) FROM sales ORDER BY id')]",
      "print(json.dumps({'grouped': grouped, 'windowRows': window}))",
    ].join("; ");
    const stdout = execFileSync("python3", ["-c", pyScript, JSON.stringify(normalized)], {
      encoding: "utf8",
    });
    return JSON.parse(stdout) as {
      grouped: Record<string, number>;
      windowRows: Array<{ id: number; product: string; amount: number; overSum: number }>;
    };
  }
}

interface MarkedElement {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  fontSize?: number;
  strokeStyle?: string;
  endArrowhead?: string | null;
  points?: Array<[number, number]>;
  groupIds?: string[];
  customData?: {
    exampleId?: string;
    outcomeKind?: string;
  };
}

function marksById(elements: readonly MarkedElement[]): Record<string, MarkedElement> {
  const map: Record<string, MarkedElement> = {};
  for (const el of elements) {
    const key = el.customData?.exampleId;
    if (key) {
      expect(map[key], `duplicate exampleId ${key}`).toBeUndefined();
      map[key] = el;
    }
  }
  return map;
}

function insideRect(rect: MarkedElement, x: number, y: number): boolean {
  return rect.x <= x && x <= rect.x + rect.width && rect.y <= y && y <= rect.y + rect.height;
}

function verifyEnvelopeContainment(
  marks: Record<string, MarkedElement>,
  messages: ReadonlyArray<{ id: number; flagged: boolean; spam: boolean }>,
): boolean {
  const precisionArea = marks["precision-area"];
  const recallArea = marks["recall-area"];
  if (!precisionArea || !recallArea) return false;
  const mailKeys = Object.keys(marks).filter((key) => key.startsWith("mail-"));
  if (mailKeys.length !== messages.length) return false;
  for (const row of messages) {
    const env = marks[`mail-${row.id}`];
    if (!env) return false;
    for (const x of [env.x, env.x + env.width]) {
      for (const y of [env.y, env.y + env.height]) {
        if (insideRect(precisionArea, x, y) !== row.flagged) return false;
        if (insideRect(recallArea, x, y) !== row.spam) return false;
      }
    }
  }
  return true;
}

function assertPhoneLegibilityAndNoTextCollisions(
  elements: readonly MarkedElement[],
  dimensions: { width: number; height: number },
  label: string,
) {
  const texts = elements.filter((el) => el.type === "text");
  expect(texts.length, `${label} text count`).toBeGreaterThan(5);
  const minFontSize = Math.min(...texts.map((el) => el.fontSize ?? 0));
  expect((minFontSize * 320) / dimensions.width, `${label} min label px at 320px`).toBeGreaterThanOrEqual(12);

  for (const t of texts) {
    expect(t.x, `${label} left bound: ${t.text}`).toBeGreaterThan(0);
    expect(t.x + t.width, `${label} right bound: ${t.text}`).toBeLessThan(dimensions.width);
    expect(t.y, `${label} top bound: ${t.text}`).toBeGreaterThan(0);
    expect(t.y + t.height, `${label} bottom bound: ${t.text}`).toBeLessThan(dimensions.height);
  }

  for (let i = 0; i < texts.length; i += 1) {
    for (let j = i + 1; j < texts.length; j += 1) {
      const a = texts[i];
      const b = texts[j];
      const dx = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
      const dy = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
      expect(
        dx <= 0 || dy <= 0,
        `${label} text overlap between "${a.text}" and "${b.text}" (dx=${dx.toFixed(1)}, dy=${dy.toFixed(1)})`,
      ).toBe(true);
    }
  }
}

describe("grouped sums and countable set overlap (T-28)", () => {
  it("routes unhinted quantitative prompts, window functions, and missing denominators in the installed skill", () => {
    const reference = readFileSync(
      resolve(REPO_ROOT, "skills/locus-draw/references/diagrams-js/grouped-sums-and-set-overlap.md"),
      "utf8",
    );
    const readerQuestions = readFileSync(
      resolve(REPO_ROOT, "skills/locus-draw/references/explanations/reader-questions.md"),
      "utf8",
    );
    const callouts = readFileSync(
      resolve(REPO_ROOT, "skills/locus-draw/references/diagrams-js/callouts.md"),
      "utf8",
    );
    const venn = readFileSync(
      resolve(REPO_ROOT, "skills/locus-draw/references/diagrams-js/type-venn.md"),
      "utf8",
    );
    const unitGrid = readFileSync(
      resolve(REPO_ROOT, "skills/locus-draw/references/diagrams-js/type-unit-grid.md"),
      "utf8",
    );
    const index = readFileSync(resolve(REPO_ROOT, "skills/locus-draw/references/index.md"), "utf8");

    expect(index).toContain("(diagrams-js/grouped-sums-and-set-overlap.md)");
    expect(readerQuestions).toContain(
      "(../diagrams-js/grouped-sums-and-set-overlap.md#trace-a-grouped-sum-from-its-keys)",
    );
    expect(readerQuestions).toContain(
      "(../diagrams-js/grouped-sums-and-set-overlap.md#compare-two-rates-that-share-a-numerator)",
    );
    expect(callouts).toContain("(grouped-sums-and-set-overlap.md#trace-a-grouped-sum-from-its-keys)");
    expect(venn).toContain("(grouped-sums-and-set-overlap.md#compare-two-rates-that-share-a-numerator)");
    expect(unitGrid).toContain("(grouped-sums-and-set-overlap.md#compare-two-rates-that-share-a-numerator)");

    expect(reference).toMatch(/inside each grouping key cell/i);
    expect(reference).toMatch(/OVER \(PARTITION BY/i);
    expect(reference).toMatch(/ORDER BY id/i);
    expect(reference).toMatch(/Unknown/);
    expect(reference).toMatch(/leader line/i);
  });

  it("matches SQLite GROUP BY totals, anchors every arrow inside its key cell, and regroups on changedKey and transfer inputs", async () => {
    const cases = [
      {
        name: "groupedSum",
        rows: SALES_CASES.groupedSum,
        expected: { Tea: 150, Coffee: 120 },
        grandTotal: 270,
      },
      {
        name: "changedKey",
        rows: SALES_CASES.changedKey,
        expected: { Tea: 90, Coffee: 180 },
        grandTotal: 270,
      },
      {
        name: "transferCocoaJuice",
        rows: SALES_CASES.transferCocoaJuice,
        expected: { Cocoa: 110, Juice: 40 },
        grandTotal: 150,
      },
    ] as const;

    for (const testCase of cases) {
      const sql = await runSqliteSalesQueries(testCase.rows);
      expect(sql.grouped).toEqual(testCase.expected);

      const projected = projectGroupedSum(testCase.rows);
      expect(projected.grandTotal).toBe(testCase.grandTotal);

      const built = buildGroupedSumScene(testCase.rows);
      const elements = built.scene.elements as unknown as MarkedElement[];
      expect(built.quality.findings.filter((f: { severity: string }) => f.severity === "error")).toEqual([]);
      assertPhoneLegibilityAndNoTextCollisions(elements, built.dimensions, testCase.name);

      const marks = marksById(elements);
      testCase.rows.forEach((row, index) => {
        const prefix = `row-${index + 1}-`;
        const arrow = marks[`${prefix}link`];
        const keyArea = marks[`${prefix}key-area`];
        const amountMark = marks[`${prefix}amount`];
        expect(arrow.type).toBe("arrow");
        expect(arrow.endArrowhead).toBe("triangle");
        expect(marks[`${prefix}number`].text).toBe(String(index + 1));
        expect(marks[`${prefix}key`].text).toBe(row.product);
        expect(amountMark.text).toBe(String(row.amount));

        const start = arrow.points![0];
        const end = arrow.points!.at(-1)!;
        const startX = arrow.x + start[0];
        const startY = arrow.y + start[1];
        const endX = arrow.x + end[0];
        const endY = arrow.y + end[1];

        // Arrow origin must sit inside the product key cell and outside the amount column.
        expect(insideRect(keyArea, startX, startY), `${testCase.name} row ${index + 1} key origin`).toBe(true);
        expect(insideRect(amountMark, startX, startY), `${testCase.name} row ${index + 1} not amount`).toBe(false);

        const groupSlot = ["0", "1", "2"].find((slot) => marks[`group-name-${slot}`]?.text === row.product);
        expect(groupSlot).toBeDefined();
        const groupBox = marks[`group-${groupSlot}`];
        expect(insideRect(groupBox, endX, endY + 12), `${testCase.name} row ${index + 1} destination`).toBe(true);

        const expectedTerms = testCase.rows
          .filter((item) => item.product === row.product)
          .map((item) => String(item.amount))
          .join(" + ");
        expect(marks[`sum-${groupSlot}`].text).toBe(expectedTerms);
        expect(marks[`result-key-${groupSlot}`].text).toBe(row.product);
        expect(marks[`result-total-${groupSlot}`].text).toBe(String(sql.grouped[row.product]));
      });
    }
  });

  it("retains every input row in input order for a window partition counterexample", async () => {
    const sql = await runSqliteSalesQueries(SALES_CASES.windowPartition);
    expect(sql.windowRows).toEqual([
      { id: 1, product: "Tea", amount: 90, overSum: 150 },
      { id: 2, product: "Coffee", amount: 120, overSum: 120 },
      { id: 3, product: "Tea", amount: 60, overSum: 150 },
    ]);

    const projected = projectWindowPartition(SALES_CASES.windowPartition);
    expect(projected.outputRows).toHaveLength(SALES_CASES.windowPartition.length);

    const built = buildGroupedSumScene(SALES_CASES.windowPartition, { mode: "window" });
    const elements = built.scene.elements as unknown as MarkedElement[];
    expect(built.quality.findings.filter((f: { severity: string }) => f.severity === "error")).toEqual([]);
    assertPhoneLegibilityAndNoTextCollisions(elements, built.dimensions, "windowPartition");

    const marks = marksById(elements);
    sql.windowRows.forEach((row) => {
      expect(marks[`window-row-${row.id}-id`].text).toBe(String(row.id));
      expect(marks[`window-row-${row.id}-key`].text).toBe(row.product);
      expect(marks[`window-row-${row.id}-amount`].text).toBe(String(row.amount));
      expect(marks[`window-row-${row.id}-total`].text).toBe(String(row.overSum));
    });
    expect(marks["result-key-0"]).toBeUndefined();
  });

  it("places each observation once in exact set regions, handles counterfactuals and transfer counts, and leaves missing denominators unknown", () => {
    const completeCases = [
      {
        name: "spamOverlap",
        messages: OVERLAP_CASES.spamOverlap,
        precisionFraction: "9 / (9 + 1) = 9/10 =",
        precisionResult: "90%",
        recallFraction: "9 / (9 + 3) = 9/12 =",
        recallResult: "75%",
      },
      {
        name: "removedFlag",
        messages: OVERLAP_CASES.removedFlag,
        precisionFraction: "9 / (9 + 0) = 9/9 =",
        precisionResult: "100%",
        recallFraction: "9 / (9 + 3) = 9/12 =",
        recallResult: "75%",
      },
      {
        name: "transferFiveMessages",
        messages: OVERLAP_CASES.transferFiveMessages,
        precisionFraction: "2 / (2 + 2) = 2/4 =",
        precisionResult: "50%",
        recallFraction: "2 / (2 + 1) = 2/3 =",
        recallResult: "66.7%",
      },
    ] as const;

    for (const testCase of completeCases) {
      const built = buildCountableOverlapScene(testCase.messages);
      const elements = built.scene.elements as unknown as MarkedElement[];
      expect(built.quality.findings.filter((f: { severity: string }) => f.severity === "error")).toEqual([]);
      assertPhoneLegibilityAndNoTextCollisions(elements, built.dimensions, testCase.name);

      const marks = marksById(elements);
      expect(verifyEnvelopeContainment(marks, testCase.messages), `${testCase.name} envelope regions`).toBe(true);
      expect(marks["precision-area"].strokeStyle).not.toBe("dashed");
      expect(marks["recall-area"].strokeStyle).toBe("dashed");
      expect(marks["precision-fraction"].text).toBe(testCase.precisionFraction);
      expect(marks["precision-result"].text).toBe(testCase.precisionResult);
      expect(marks["recall-fraction"].text).toBe(testCase.recallFraction);
      expect(marks["recall-result"].text).toBe(testCase.recallResult);

      // Verify non-color outcome cues and grouped editability on every envelope.
      for (const msg of testCase.messages) {
        const env = marks[`mail-${msg.id}`];
        expect(env.groupIds?.length).toBe(1);
        const expectedOutcome = msg.flagged && msg.spam
          ? "hit"
          : msg.flagged && !msg.spam
            ? "extra"
            : !msg.flagged && msg.spam
              ? "miss"
              : "regular";
        expect(env.customData?.outcomeKind).toBe(expectedOutcome);
      }

      if (testCase.name === "removedFlag") {
        // Solid flagged set strictly nests inside dashed actual-spam set when false alarms drop to 0.
        const p = marks["precision-area"];
        const r = marks["recall-area"];
        expect(insideRect(r, p.x, p.y)).toBe(true);
        expect(insideRect(r, p.x + p.width, p.y + p.height)).toBe(true);
      }
      if (testCase.name === "transferFiveMessages") {
        // Recall (2/3) exceeds precision (2/4); visible ID summaries appear on the canvas.
        expect(built.evaluation.recall.value!).toBeGreaterThan(built.evaluation.precision.value);
        const allText = elements.filter((e) => e.type === "text").map((e) => e.text).join(" | ");
        expect(allText).toContain("#2, #4");
        expect(allText).toContain("#1, #3");
        expect(allText).toContain("#5");
      }
    }

    // Negative sensitivity probe: moving a single envelope into the wrong region or duplicating an intersection mark fails.
    const baseline = buildCountableOverlapScene(OVERLAP_CASES.spamOverlap);
    const baselineMarks = marksById(baseline.scene.elements as unknown as MarkedElement[]);
    const wrongRegionMarks = {
      ...baselineMarks,
      "mail-1": {
        ...baselineMarks["mail-1"],
        x: baselineMarks["mail-2"].x,
        y: baselineMarks["mail-2"].y,
      },
    };
    expect(verifyEnvelopeContainment(wrongRegionMarks, OVERLAP_CASES.spamOverlap)).toBe(false);
    const duplicateMark = {
      ...baselineMarks,
      "mail-2-copy": { ...baselineMarks["mail-2"] },
    };
    expect(verifyEnvelopeContainment(duplicateMark, OVERLAP_CASES.spamOverlap)).toBe(false);

    // Missing denominator refusal: 10 flagged, 9 actual spam, unflagged misses uncounted -> recall stays Unknown.
    const summaryOnly = evaluateSetOverlap({
      flaggedCount: 10,
      truePositiveCount: 9,
      actualPositiveCount: null,
    });
    expect(summaryOnly.precision.percentText).toBe("90%");
    expect(summaryOnly.recall.value).toBeNull();
    expect(summaryOnly.recall.denominator).toBeNull();
    expect(summaryOnly.recall.percentText).toBe("Unknown");

    const missingBuilt = buildCountableOverlapScene(OVERLAP_CASES.missingDenominator);
    const missingElements = missingBuilt.scene.elements as unknown as MarkedElement[];
    expect(missingBuilt.quality.findings.filter((f: { severity: string }) => f.severity === "error")).toEqual([]);
    assertPhoneLegibilityAndNoTextCollisions(missingElements, missingBuilt.dimensions, "missingDenominator");
    const missingMarks = marksById(missingElements);
    expect(missingMarks["recall-area"]).toBeUndefined();
    expect(missingMarks["uncounted-spam-area"]?.strokeStyle).toBe("dashed");
    expect(missingMarks["uncounted-spam-mark"]?.text).toBe("?");
    expect(missingMarks["precision-result"].text).toBe("90%");
    expect(missingMarks["recall-result"].text).toBe("Unknown");
    expect(Object.keys(missingMarks).filter((k) => k.startsWith("mail-"))).toHaveLength(10);
  });
});
