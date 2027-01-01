import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import {
  SALES_CASES,
  buildGroupedSumScene,
  parseCliArgs as parseGroupedCliArgs,
  projectGroupedSum,
  projectWindowPartition,
} from "../../skills/locus-draw/assets/common-cases/grouped-sum-trace.mjs";
import {
  OVERLAP_CASES,
  buildCountableOverlapScene,
  evaluateSetOverlap,
  formatIdSummary,
  parseCliArgs as parseOverlapCliArgs,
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

function assertGroupedArrowsClearKeyAndAmountColumns(
  marks: Record<string, MarkedElement>,
  rowCount: number,
  label: string,
) {
  const keyAreas = Array.from({ length: rowCount }, (_, idx) => marks[`row-${idx + 1}-key-area`]);
  const amountMarks = Array.from({ length: rowCount }, (_, idx) => marks[`row-${idx + 1}-amount`]);

  for (let i = 1; i <= rowCount; i += 1) {
    const arrow = marks[`row-${i}-link`];
    const ownKey = marks[`row-${i}-key-area`];
    const pts = arrow.points!.map(([px, py]) => [arrow.x + px, arrow.y + py] as const);

    // Origin sits inside its own key cell; final segment points strictly downward into its destination group.
    expect(insideRect(ownKey, pts[0][0], pts[0][1]), `${label} row ${i} key origin`).toBe(true);
    const prev = pts.at(-2)!;
    const tip = pts.at(-1)!;
    expect(tip[0], `${label} row ${i} vertical final approach`).toBe(prev[0]);
    expect(tip[1] - prev[1], `${label} row ${i} downward arrowhead`).toBeGreaterThanOrEqual(10);

    // Vertical gutter segments never slice through any row's key cell or amount label.
    for (let s = 1; s < pts.length - 1; s += 1) {
      const [x1, y1] = pts[s];
      const [x2, y2] = pts[s + 1];
      if (x1 === x2 && y2 !== y1) {
        const minY = Math.min(y1, y2);
        const maxY = Math.max(y1, y2);
        for (const box of [...keyAreas, ...amountMarks]) {
          const overlapsX = x1 >= box.x && x1 <= box.x + box.width;
          const overlapsY = maxY > box.y && minY < box.y + box.height;
          expect(overlapsX && overlapsY, `${label} row ${i} vertical shaft crosses ${box.text ?? box.id}`).toBe(false);
        }
      }
    }
  }
}

describe("grouped sums and countable set overlap (T-28)", () => {
  it("routes unhinted quantitative prompts and executes both reference JS snippets without overlaps or 320px floor warnings", () => {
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

    const jsBlocks = [...reference.matchAll(/^```js\n([\s\S]*?)\n```$/gm)].map((m) => m[1]);
    expect(jsBlocks).toHaveLength(2);

    const tempDir = mkdtempSync(join(tmpdir(), "draw-t28-ref-snippets-"));
    try {
      const distEntryUrl = pathToFileURL(resolve(REPO_ROOT, "src/index.ts")).href;
      // Verify both reference snippets build with 720px width, >=12px at 320px, and zero text collisions.
      jsBlocks.forEach((snippet, idx) => {
        const outPath = join(tempDir, `out-${idx}`);
        const rewritten = snippet
          .replace('"@locus-forge/locus-draw"', JSON.stringify(pathToFileURL(resolve(REPO_ROOT, "dist/index.js")).href))
          .replace("inspectSceneQuality(scene, { targetDisplayWidth: 320 });", `const q = inspectSceneQuality(scene, { targetDisplayWidth: 320 }); if (q.findings.some((f) => f.code === "EFFECTIVE_READABILITY_FLOOR" || f.severity === "error")) throw new Error(JSON.stringify(q.findings));`)
          .replace(/await scene\.export\("[^"]+",\s*\{\s*svg:\s*true\s*\}\);/, `await scene.export(${JSON.stringify(outPath)}, { renderer: "resvg", svg: true });`);
        expect(distEntryUrl).toContain("src/index.ts");
        const scriptFile = join(tempDir, `snippet-${idx}.mjs`);
        writeFileSync(scriptFile, rewritten, "utf8");
        execFileSync(process.execPath, [scriptFile], { cwd: tempDir });

        const exportedScene = JSON.parse(readFileSync(join(outPath, "scene.excalidraw"), "utf8")) as {
          elements: MarkedElement[];
        };
        const png = readFileSync(join(outPath, "scene.png"));
        const width = png.readUInt32BE(16);
        const height = png.readUInt32BE(20);
        expect(width, `snippet ${idx} width`).toBe(720);
        assertPhoneLegibilityAndNoTextCollisions(exportedScene.elements, { width, height }, `ref-snippet-${idx}`);
      });
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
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
      assertGroupedArrowsClearKeyAndAmountColumns(marks, testCase.rows.length, testCase.name);

      testCase.rows.forEach((row, index) => {
        const prefix = `row-${index + 1}-`;
        const arrow = marks[`${prefix}link`];
        const keyArea = marks[`${prefix}key-area`];
        const amountMark = marks[`${prefix}amount`];
        expect(arrow.type).toBe("arrow");
        expect(arrow.endArrowhead).toBe("triangle");
        expect(marks[`${prefix}number`].text).toBe(String(row.id));
        expect(marks[`${prefix}key`].text).toBe(row.product);
        expect(amountMark.text).toBe(String(row.amount));

        const start = arrow.points![0];
        const end = arrow.points!.at(-1)!;
        const startX = arrow.x + start[0];
        const startY = arrow.y + start[1];
        const endX = arrow.x + end[0];
        const endY = arrow.y + end[1];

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
        expect(marks[`sum-${groupSlot}`].text?.replace(/\s*\n\s*/g, " ")).toBe(expectedTerms);
        expect(marks[`result-key-${groupSlot}`].text).toBe(row.product);
        expect(marks[`result-total-${groupSlot}`].text).toBe(String(sql.grouped[row.product]));
      });
    }
  });

  it("retains every input row ordered by id for window partitions (including unsorted row ids)", async () => {
    const unsortedSales = [
      { id: 3, product: "Tea", amount: 60 },
      { id: 1, product: "Tea", amount: 90 },
      { id: 2, product: "Coffee", amount: 120 },
    ];
    for (const [label, rows] of [
      ["windowPartition", SALES_CASES.windowPartition],
      ["unsortedWindowIds", unsortedSales],
    ] as const) {
      const sql = await runSqliteSalesQueries(rows);
      expect(sql.windowRows).toEqual([
        { id: 1, product: "Tea", amount: 90, overSum: 150 },
        { id: 2, product: "Coffee", amount: 120, overSum: 120 },
        { id: 3, product: "Tea", amount: 60, overSum: 150 },
      ]);

      const projected = projectWindowPartition(rows);
      expect(projected.outputRows.map((r) => r.id)).toEqual([1, 2, 3]);

      const built = buildGroupedSumScene(rows, { mode: "window" });
      const elements = built.scene.elements as unknown as MarkedElement[];
      expect(built.quality.findings.filter((f: { severity: string }) => f.severity === "error")).toEqual([]);
      assertPhoneLegibilityAndNoTextCollisions(elements, built.dimensions, label);

      const marks = marksById(elements);
      assertGroupedArrowsClearKeyAndAmountColumns(marks, rows.length, label);
      sql.windowRows.forEach((row) => {
        expect(marks[`window-row-${row.id}-id`].text).toBe(String(row.id));
        expect(marks[`window-row-${row.id}-key`].text).toBe(row.product);
        expect(marks[`window-row-${row.id}-amount`].text).toBe(String(row.amount));
        expect(marks[`window-row-${row.id}-total`].text).toBe(String(row.overSum));
      });
      expect(marks["result-key-0"]).toBeUndefined();
    }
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
        const p = marks["precision-area"];
        const r = marks["recall-area"];
        expect(insideRect(r, p.x, p.y)).toBe(true);
        expect(insideRect(r, p.x + p.width, p.y + p.height)).toBe(true);
      }
      if (testCase.name === "transferFiveMessages") {
        expect(built.evaluation.recall.value!).toBeGreaterThan(built.evaluation.precision.value);
        const allText = elements.filter((e) => e.type === "text").map((e) => e.text).join(" | ");
        expect(allText).toContain("#2, #4");
        expect(allText).toContain("#1, #3");
        expect(allText).toContain("#5");
      }
    }

    // Negative sensitivity probe: misplaced or duplicated envelopes fail containment.
    const baseline = buildCountableOverlapScene(OVERLAP_CASES.spamOverlap);
    const baselineMarks = marksById(baseline.scene.elements as unknown as MarkedElement[]);
    expect(
      verifyEnvelopeContainment(
        {
          ...baselineMarks,
          "mail-1": {
            ...baselineMarks["mail-1"],
            x: baselineMarks["mail-2"].x,
            y: baselineMarks["mail-2"].y,
          },
        },
        OVERLAP_CASES.spamOverlap,
      ),
    ).toBe(false);
    expect(
      verifyEnvelopeContainment(
        { ...baselineMarks, "mail-2-copy": { ...baselineMarks["mail-2"] } },
        OVERLAP_CASES.spamOverlap,
      ),
    ).toBe(false);

    // Missing denominator refusal: both count descriptors and message lists with unknown unflagged spam.
    const summaryOnly = evaluateSetOverlap({
      flaggedCount: 10,
      truePositiveCount: 9,
      actualPositiveCount: null,
    });
    expect(summaryOnly.precision.percentText).toBe("90%");
    expect(summaryOnly.recall.value).toBeNull();
    expect(summaryOnly.recall.denominator).toBeNull();
    expect(summaryOnly.recall.percentText).toBe("Unknown");

    const partialWithNullUnflagged = buildCountableOverlapScene({
      messages: [
        { id: 1, flagged: true, spam: false },
        { id: 2, flagged: true, spam: true },
        { id: 3, flagged: false, spam: null as unknown as boolean },
      ],
      unflaggedSpamKnown: false,
    });
    expect(partialWithNullUnflagged.evaluation.flaggedCount).toBe(2);
    expect(partialWithNullUnflagged.evaluation.recall.percentText).toBe("Unknown");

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

  it("holds gutter clearance, 4-corner containment, 320px legibility, and CLI strictness across valid boundary extremes", () => {
    const groupedBoundaryCases = [
      {
        label: "sixRowsSingleGroupLargeAmounts",
        mode: "group" as const,
        rows: [1, 2, 3, 4, 5, 6].map((id) => ({ id, product: "Green Tea", amount: 1200 + id * 50 })),
      },
      {
        label: "sixRowsTwoGroupsFiveToOne",
        mode: "group" as const,
        rows: [
          { id: 1, product: "Black Tea", amount: 950 },
          { id: 2, product: "Espresso", amount: 1450 },
          { id: 3, product: "Black Tea", amount: 800 },
          { id: 4, product: "Black Tea", amount: 1100 },
          { id: 5, product: "Black Tea", amount: 640 },
          { id: 6, product: "Black Tea", amount: 720 },
        ],
      },
      {
        label: "sixRowsThreeLongKeys",
        mode: "group" as const,
        rows: [
          { id: 1, product: "Cold Brew", amount: 1250 },
          { id: 2, product: "Matcha Tea", amount: 980 },
          { id: 3, product: "Hot Cocoa", amount: 760 },
          { id: 4, product: "Cold Brew", amount: 1150 },
          { id: 5, product: "Hot Cocoa", amount: 840 },
          { id: 6, product: "Cold Brew", amount: 690 },
        ],
      },
      {
        label: "sixRowsWindowLongKeys",
        mode: "window" as const,
        rows: [
          { id: 1, product: "Green Tea", amount: 4500 },
          { id: 2, product: "Hot Cocoa", amount: 3200 },
          { id: 3, product: "Cold Brew", amount: 2800 },
          { id: 4, product: "Green Tea", amount: 5100 },
          { id: 5, product: "Hot Cocoa", amount: 4900 },
          { id: 6, product: "Green Tea", amount: 3900 },
        ],
      },
      {
        label: "twoPlusTwoPlusTwoThreeGroupsTwoDigitIds",
        mode: "group" as const,
        rows: [
          { id: 10, product: "Decaf Coffee", amount: 9999 },
          { id: 20, product: "Matcha Latte", amount: 9999 },
          { id: 30, product: "Hot Espresso", amount: 9999 },
          { id: 40, product: "Decaf Coffee", amount: 9999 },
          { id: 50, product: "Matcha Latte", amount: 9999 },
          { id: 60, product: "Hot Espresso", amount: 9999 },
        ],
      },
      {
        label: "sixFourDigitAddendsTwelveCharKey",
        mode: "group" as const,
        rows: [1, 2, 3, 4, 5, 6].map((id) => ({ id, product: "Decaf Coffee", amount: 9999 })),
      },
    ];

    for (const item of groupedBoundaryCases) {
      const built = buildGroupedSumScene(item.rows, { mode: item.mode });
      const elements = built.scene.elements as unknown as MarkedElement[];
      assertPhoneLegibilityAndNoTextCollisions(elements, built.dimensions, item.label);
      const marks = marksById(elements);
      assertGroupedArrowsClearKeyAndAmountColumns(marks, item.rows.length, item.label);

      // Verify origin dots never overlap row key text, and key/group/sum texts fit inside their boxes/pills.
      for (let r = 1; r <= item.rows.length; r += 1) {
        const dotEl = marks[`row-${r}-dot`];
        const keyEl = marks[`row-${r}-key`];
        const keyArea = marks[`row-${r}-key-area`];
        const dx = Math.min(dotEl.x + dotEl.width, keyEl.x + keyEl.width) - Math.max(dotEl.x, keyEl.x);
        const dy = Math.min(dotEl.y + dotEl.height, keyEl.y + keyEl.height) - Math.max(dotEl.y, keyEl.y);
        expect(dx <= 0 || dy <= 0, `${item.label} row ${r} dot overlaps key text`).toBe(true);
        expect(keyEl.x >= keyArea.x && keyEl.x + keyEl.width <= keyArea.x + keyArea.width, `${item.label} row ${r} key fits key-area`).toBe(true);
      }
      for (let g = 0; g < built.projection.groups.length; g += 1) {
        const groupBox = marks[`group-${g}`];
        const groupTitle = marks[`group-name-${g}`];
        const sumPill = marks[`sum-pill-${g}`];
        const sumText = marks[`sum-${g}`];
        expect(groupTitle.x >= groupBox.x && groupTitle.x + groupTitle.width <= groupBox.x + groupBox.width, `${item.label} group ${g} title fits`).toBe(true);
        expect(sumText.x >= sumPill.x && sumText.x + sumText.width <= sumPill.x + sumPill.width, `${item.label} sum ${g} fits pill`).toBe(true);
      }
    }

    const overlapBoundaryCases = [
      {
        label: "fourteenHitsTwoDigitFractions",
        messages: Array.from({ length: 20 }, (_, i) => ({
          id: (i + 1) * 2,
          flagged: i < 16,
          spam: i >= 2 && i < 18,
        })),
      },
      {
        label: "manyFalseAlarmsMissesAndRegulars",
        messages: [
          ...Array.from({ length: 6 }, (_, i) => ({ id: i + 1, flagged: true, spam: false })),
          ...Array.from({ length: 4 }, (_, i) => ({ id: i + 7, flagged: true, spam: true })),
          ...Array.from({ length: 5 }, (_, i) => ({ id: i + 11, flagged: false, spam: true })),
          ...Array.from({ length: 5 }, (_, i) => ({ id: i + 16, flagged: false, spam: false })),
        ],
      },
      {
        label: "nestedSubsetWithEightRegularsAndSixMisses",
        messages: [
          ...Array.from({ length: 6 }, (_, i) => ({ id: i + 1, flagged: true, spam: true })),
          ...Array.from({ length: 6 }, (_, i) => ({ id: i + 7, flagged: false, spam: true })),
          ...Array.from({ length: 8 }, (_, i) => ({ id: i + 13, flagged: false, spam: false })),
        ],
      },
      {
        label: "tenNonContiguousTwoDigitHitsWithNeighbors",
        messages: [
          ...[10, 12, 14, 16, 18, 20, 22, 24, 26, 28].map((id) => ({ id, flagged: true, spam: true })),
          ...[11, 13, 15, 17].map((id) => ({ id, flagged: true, spam: false })),
          ...[19, 21, 23, 25].map((id) => ({ id, flagged: false, spam: true })),
          ...[27, 29].map((id) => ({ id, flagged: false, spam: false })),
        ],
      },
    ];

    for (const item of overlapBoundaryCases) {
      const built = buildCountableOverlapScene(item.messages);
      const elements = built.scene.elements as unknown as MarkedElement[];
      assertPhoneLegibilityAndNoTextCollisions(elements, built.dimensions, item.label);
      const marks = marksById(elements);
      expect(verifyEnvelopeContainment(marks, item.messages), `${item.label} containment`).toBe(true);

      // Verify hit-label stays strictly inside both precision-area and recall-area and overlaps no envelope.
      const hitLabel = marks["hit-label"];
      const pArea = marks["precision-area"];
      const rArea = marks["recall-area"];
      expect(hitLabel.x >= Math.max(pArea.x, rArea.x), `${item.label} hit-label left bound`).toBe(true);
      expect(hitLabel.x + hitLabel.width <= Math.min(pArea.x + pArea.width, rArea.x + rArea.width), `${item.label} hit-label right bound`).toBe(true);
      for (const msg of item.messages) {
        const env = marks[`mail-${msg.id}`];
        const dx = Math.min(hitLabel.x + hitLabel.width, env.x + env.width) - Math.max(hitLabel.x, env.x);
        const dy = Math.min(hitLabel.y + hitLabel.height, env.y + env.height) - Math.max(hitLabel.y, env.y);
        expect(dx <= 0 || dy <= 0, `${item.label} hit-label overlaps mail-${msg.id}`).toBe(true);
      }
    }

    expect(formatIdSummary([10, 8, 9])).toBe("#8–10");
    expect(formatIdSummary([2, 4, 6, 8, 10, 12, 14, 16])).toBe("#2, #4 +6");
    expect(parseGroupedCliArgs(["--variant=changedKey", "out/custom"]).variant).toBe("changedKey");
    expect(parseOverlapCliArgs(["--variant=removedFlag", "out/custom"]).variant).toBe("removedFlag");
    expect(() => parseGroupedCliArgs(["--unknown-flag"])).toThrow();
    expect(() => parseOverlapCliArgs(["--help"])).toThrow();
  });
});
