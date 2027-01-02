import { mkdtemp, readFile, rm } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";
import {
  Scene,
  inspectSceneQuality,
  layout,
  measureText,
  textBox,
} from "../../src/index.js";

const REPO_ROOT = resolve(import.meta.dirname, "../..");
const readSkillFile = (relPath: string) =>
  readFileSync(resolve(REPO_ROOT, "skills/locus-draw", relPath), "utf8");

function hasForbiddenNumericLabel(raw?: string): boolean {
  const text = String(raw ?? "").replace(/\s+/g, " ").trim();
  if (/\b(?:NaN|undefined|null)\b/.test(text)) return true;
  for (const [token] of text.matchAll(/(?<![\w.\-−])[-−]\d+(?:\.\d+)?(?![0-9xXbBoO]|\.\d)/g)) {
    if (Number(token.replace("−", "-")) === 0) return true;
  }
  return false;
}

interface SeriesInput {
  id: string;
  name: string;
  color: string;
  mark: "rect" | "diamond" | "ellipse";
  dashed?: boolean;
  values: Array<number | null>;
  summaryMetrics: string;
}

interface CategoricalChartInput {
  title: string;
  subtitle: string;
  categories: string[];
  yTicks: number[];
  yUnitLabel: string;
  xAxisLabel: string;
  railTitle: string;
  railMetricHeader: string;
  series: SeriesInput[];
}

const SECOND_DATASET: CategoricalChartInput = {
  title: "Retrieval accuracy across query modes",
  subtitle: "2027 RAG benchmark · 5 ordered modes",
  categories: [
    "Zero-shot",
    "Few-shot",
    "BM25 + rerank",
    "Hybrid graph",
    "Iterative verify",
  ],
  yTicks: [50, 60, 70, 80, 90, 100],
  yUnitLabel: "Pass rate (%)",
  xAxisLabel: "Evaluation mode",
  railTitle: "Across all modes",
  railMetricHeader: "Pass % · p95 latency · evaluated",
  series: [
    {
      id: "nemotron-long",
      name: "Nemotron-Super-49B-Instruct-v1.5 (Q4_K_M)",
      color: "#284FBB",
      mark: "rect",
      values: [71.2, 77.4, null, 86.5, 91.0],
      summaryMetrics: "81.5 · 1.8 s · 16/20",
    },
    {
      id: "qwen-coder",
      name: "Qwen2.5-Coder-32B",
      color: "#027A66",
      mark: "diamond",
      values: [66.0, 73.5, 78.4, 84.1, 88.7],
      summaryMetrics: "78.1 · 1.1 s · 20/20",
    },
    {
      id: "llama-distill",
      name: "Llama-3.3-70B-Distill",
      color: "#853DA3",
      mark: "ellipse",
      dashed: true,
      values: [69.5, 75.0, 80.2, 83.0, 85.4],
      summaryMetrics: "78.6 · 2.4 s · 20/20",
    },
  ],
};

function buildCategoricalMetricLineChart(data: CategoricalChartInput) {
  const scene = new Scene({ style: "handwritten", seed: 42, background: "#FFFFFF" });
  const ink = "#182536";
  const secondary = "#445467";
  const grid = "#D8DFE6";
  const axisInk = "#94A3B8";
  const metrics = "handwritten" as const;

  const leftPad = 24;
  const titleSize = 28;
  const subtitleSize = 16;
  const axisTitleSize = 15;
  const tickSize = 14;
  const categorySize = 15;

  const titleEl = scene.text(leftPad, 18, data.title, { size: titleSize, color: ink });
  const subtitleTop = 18 + measureText(data.title, { size: titleSize, metrics }).height + 6;
  scene.text(leftPad, subtitleTop, data.subtitle, { size: subtitleSize, color: secondary });
  const headerRuleY = Math.ceil(
    subtitleTop + measureText(data.subtitle, { size: subtitleSize, metrics }).height + 12,
  );

  // Measure Y-tick labels and Y-axis unit header before placing the top gridline.
  const tickColWidth = Math.ceil(
    Math.max(...data.yTicks.map((t) => measureText(String(t), { size: tickSize, metrics }).width)) + 6,
  );
  const plotLeft = leftPad + tickColWidth + 12;
  const categoryStep = 112;
  const categoryXs = data.categories.map((_, idx) => plotLeft + 28 + idx * categoryStep);
  const plotRight = categoryXs[categoryXs.length - 1] + 28;

  const yUnitBounds = measureText(data.yUnitLabel, { size: axisTitleSize, metrics });
  const tickSampleBounds = measureText(String(data.yTicks[data.yTicks.length - 1]), {
    size: tickSize,
    metrics,
  });
  const yUnitTop = headerRuleY + 14;
  const yUnitEl = scene.text(plotLeft, yUnitTop, data.yUnitLabel, {
    size: axisTitleSize,
    color: secondary,
  });

  // Match type-line.md: yUnitTop <= topTickY - tickBounds.height / 2 - unitBounds.height - 12.
  const topTickY = Math.ceil(
    yUnitTop + yUnitBounds.height + tickSampleBounds.height / 2 + 12,
  );
  const plotHeight = 240;
  const baseY = topTickY + plotHeight;
  const yMin = Math.min(...data.yTicks);
  const yMax = Math.max(...data.yTicks);
  const valueY = (v: number) => baseY - ((v - yMin) / (yMax - yMin)) * plotHeight;

  const yTickLabelEls = [];
  const yGridlineEls = [];
  for (const tick of data.yTicks) {
    const y = valueY(tick);
    const labelH = measureText(String(tick), { size: tickSize, metrics }).height;
    const tickEl = scene.text(leftPad, y - labelH / 2, String(tick), {
      size: tickSize,
      color: secondary,
      width: tickColWidth,
      align: "right",
    });
    yTickLabelEls.push(tickEl);
    const gridEl = scene.line(
      [
        [plotLeft, y],
        [plotRight, y],
      ],
      {
        color: tick === yMin ? axisInk : grid,
        strokeWidth: tick === yMin ? 1.4 : 1,
        roughness: 0,
        roundness: null,
      },
    );
    yGridlineEls.push(gridEl);
  }

  // Evenly spaced ordered categories with measured clearance for the X-axis title below ticks.
  const categoryLabelWidth = categoryStep - 12;
  const xTickLabelEls = [];
  let maxCategoryBottom = baseY;
  data.categories.forEach((label, idx) => {
    const cx = categoryXs[idx];
    scene.line(
      [
        [cx, baseY],
        [cx, baseY + 7],
      ],
      { color: axisInk, strokeWidth: 1.4, roughness: 0, roundness: null },
    );
    const box = textBox(scene, cx - categoryLabelWidth / 2, baseY + 12, label, {
      width: categoryLabelWidth,
      size: categorySize,
      minSize: 14,
      maxLines: 2,
      color: ink,
      align: "center",
      metrics,
    });
    xTickLabelEls.push(box.element);
    maxCategoryBottom = Math.max(maxCategoryBottom, box.bounds.bottom);
  });

  const xAxisLabelWidth = plotRight - plotLeft;
  const xAxisTitleTop = Math.ceil(maxCategoryBottom + 12);
  const xAxisEl = scene.text(plotLeft, xAxisTitleTop, data.xAxisLabel, {
    size: axisTitleSize,
    color: secondary,
    width: xAxisLabelWidth,
    align: "center",
  });

  // Plot series polylines, splitting across null missing observations without bridging or zero-filling.
  const segmentsBySeries = new Map<string, Array<ReturnType<Scene["line"]>>>();
  const markersBySeries = new Map<string, Array<ReturnType<Scene["rect"]>>>();

  const placeMarker = (cx: number, cy: number, s: SeriesInput) => {
    const size = s.mark === "rect" ? 10 : 9;
    const el = scene[s.mark](cx - size / 2, cy - size / 2, size, size, {
      color: s.color,
      strokeWidth: 2,
    });
    Object.assign(el, {
      backgroundColor: "#FFFFFF",
      fillStyle: "solid",
      roughness: 0,
      roundness: null,
    });
    return el;
  };

  for (const s of data.series) {
    const createdSegments: Array<ReturnType<Scene["line"]>> = [];
    let activeRun: Array<[number, number]> = [];
    for (let i = 0; i <= s.values.length; i += 1) {
      const value = i < s.values.length ? s.values[i] : null;
      if (value !== null && Number.isFinite(value)) {
        activeRun.push([categoryXs[i], valueY(value)]);
      } else {
        if (activeRun.length > 1) {
          const seg = scene.line(activeRun, {
            color: s.color,
            strokeWidth: 2.6,
            dashed: Boolean(s.dashed),
            roughness: 0,
            roundness: null,
          });
          createdSegments.push(seg);
        }
        activeRun = [];
      }
    }
    segmentsBySeries.set(s.id, createdSegments);

    const createdMarkers = [];
    s.values.forEach((value, idx) => {
      if (value !== null && Number.isFinite(value)) {
        createdMarkers.push(placeMarker(categoryXs[idx], valueY(value), s));
      }
    });
    markersBySeries.set(s.id, createdMarkers);
  }

  // Right-hand per-series metric rail with a shared metric-order header and layout.column stacking.
  const railDividerX = plotRight + 24;
  const railX = railDividerX + 22;
  const swatchWidth = 36;
  const longestNameTokenWidth = Math.max(
    ...data.series.flatMap((s) =>
      s.name.split(/\s+/).map((tok) => Math.ceil(measureText(tok, { size: 17, metrics }).width + 12)),
    ),
  );
  const railNameWidth = Math.max(
    220,
    longestNameTokenWidth,
    ...data.series.map((s) => Math.ceil(measureText(s.summaryMetrics, { size: 15, metrics }).width)),
  );
  const railTextWidth = Math.max(
    swatchWidth + railNameWidth,
    Math.ceil(measureText(data.railMetricHeader, { size: 15, metrics }).width),
  );

  const railHeaderTitle = scene.text(0, 0, data.railTitle, { size: 20, color: ink });
  const railTitleH = measureText(data.railTitle, { size: 20, metrics }).height;
  const railMetricHeaderEl = scene.text(0, railTitleH + 4, data.railMetricHeader, {
    size: 15,
    color: secondary,
  });
  const headerBlock = scene.group([railHeaderTitle, railMetricHeaderEl]);

  const seriesNameBoxes: Array<ReturnType<typeof textBox>> = [];
  const seriesBlocks = data.series.map((s) => {
    const nameBox = textBox(scene, swatchWidth, 0, s.name, {
      width: railNameWidth,
      size: 17,
      minSize: 15,
      maxLines: 2,
      color: s.color,
      metrics,
    });
    seriesNameBoxes.push(nameBox);
    const swatchY = Math.round(
      Math.min(12, nameBox.bounds.height / 2),
    );
    const swatch = scene.line(
      [
        [0, swatchY],
        [26, swatchY],
      ],
      {
        color: s.color,
        strokeWidth: 2.6,
        dashed: Boolean(s.dashed),
        roughness: 0,
        roundness: null,
      },
    );
    const swatchMarker = placeMarker(13, swatchY, s);
    const metricEl = scene.text(swatchWidth, nameBox.bounds.height + 4, s.summaryMetrics, {
      size: 15,
      color: ink,
    });
    return scene.group([swatch, swatchMarker, nameBox.element, metricEl]);
  });

  const railStack = layout.column([headerBlock, ...seriesBlocks], {
    x: railX,
    y: yUnitTop,
    gap: 16,
    align: "start",
  });

  const rightEdge = Math.ceil(Math.max(railX + railTextWidth, railStack.bounds.right));
  const bottomEdge = Math.ceil(
    Math.max(
      xAxisTitleTop + measureText(data.xAxisLabel, { size: axisTitleSize, metrics }).height,
      railStack.bounds.bottom,
    ),
  );
  scene.line(
    [
      [leftPad, headerRuleY],
      [rightEdge, headerRuleY],
    ],
    { color: grid, strokeWidth: 1, roughness: 0, roundness: null },
  );
  scene.line(
    [
      [railDividerX, yUnitTop],
      [railDividerX, bottomEdge],
    ],
    { color: grid, strokeWidth: 1, roughness: 0, roundness: null },
  );

  return {
    scene,
    titleEl,
    yUnitEl,
    xAxisEl,
    yTickLabelEls,
    yGridlineEls,
    xTickLabelEls,
    railMetricHeaderEl,
    seriesNameBoxes,
    segmentsBySeries,
    markersBySeries,
    topTickY,
    categoryXs,
  };
}

describe("line-chart label guidance and second-dataset evaluation (T-19)", () => {
  it("keeps type-line.md within the 4-section skill contract while documenting axis clearance, gaps, and shared metric headers", () => {
    const typeLine = readSkillFile("references/diagrams-js/type-line.md");
    const headings = [...typeLine.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
    expect(headings).toEqual([
      "When to use it",
      "Related types",
      "Minimal source",
      "Limits",
    ]);

    expect(typeLine).toContain("`null`");
    expect(typeLine).toContain("`(outerWidth - outerStroke - innerWidth - innerStroke) / 2`");
    expect(typeLine).toContain('`typeof v === "number" && Number.isFinite(v)`');
    expect(typeLine).toContain("`values.at(-1)`");
    expect(typeLine).toContain("`measureText(text, { size, metrics })`");
    expect(typeLine).toContain("`topTickY - tickBounds.height / 2 - unitBounds.height - 12`");
    expect(typeLine).toContain("`layout.column`");

    const checksDoc = readSkillFile("references/diagrams-js/checks.md");
    expect(checksDoc).toContain('`element.type === "rectangle"`');
    expect(checksDoc).toContain("`scene.rect()`");
  });

  it("lays out a second categorical dataset with a long series name and missing observation on the first pass without overlaps", () => {
    const longSeries = SECOND_DATASET.series[0];
    expect(longSeries.name.length).toBeGreaterThanOrEqual(32);
    expect(longSeries.values).toContain(null);

    const built = buildCategoricalMetricLineChart(SECOND_DATASET);
    const { scene } = built;

    // 1. Y-axis unit header clears above both the top gridline and top tick label by >= 10 px.
    const yUnitBottom = (built.yUnitEl.y as number) + (built.yUnitEl.height as number);
    const topTickLabel = built.yTickLabelEls[built.yTickLabelEls.length - 1];
    expect(built.topTickY - yUnitBottom).toBeGreaterThanOrEqual(10);
    expect((topTickLabel.y as number) - yUnitBottom).toBeGreaterThanOrEqual(10);

    // 2. X-axis title clears below every category tick label by >= 10 px.
    for (const tickLabel of built.xTickLabelEls) {
      const tickBottom = (tickLabel.y as number) + (tickLabel.height as number);
      expect((built.xAxisEl.y as number) - tickBottom).toBeGreaterThanOrEqual(10);
    }

    // 3. No pair of text elements overlaps anywhere in the scene.
    const textEls = scene.elements.filter((el) => el.type === "text");
    for (let i = 0; i < textEls.length; i += 1) {
      for (let j = i + 1; j < textEls.length; j += 1) {
        const a = textEls[i];
        const b = textEls[j];
        const overlapsX =
          (a.x as number) < (b.x as number) + (b.width as number) - 1 &&
          (a.x as number) + (a.width as number) - 1 > (b.x as number);
        const overlapsY =
          (a.y as number) < (b.y as number) + (b.height as number) - 1 &&
          (a.y as number) + (a.height as number) - 1 > (b.y as number);
        expect(
          overlapsX && overlapsY,
          `Text overlap between "${String(a.text)}" and "${String(b.text)}"`,
        ).toBe(false);
      }
    }

    // 4. Missing observation breaks the polyline into two segments instead of bridging or zero-filling.
    const nemotronSegments = built.segmentsBySeries.get("nemotron-long")!;
    const nemotronMarkers = built.markersBySeries.get("nemotron-long")!;
    expect(nemotronSegments).toHaveLength(2);
    expect(nemotronMarkers).toHaveLength(4);
    const missingCategoryX = built.categoryXs[2];
    for (const marker of nemotronMarkers) {
      const centerX = (marker.x as number) + (marker.width as number) / 2;
      expect(centerX).not.toBe(missingCategoryX);
    }
    expect(built.segmentsBySeries.get("qwen-coder")).toHaveLength(1);
    expect(built.markersBySeries.get("qwen-coder")).toHaveLength(5);

    // 5. scene.rect() markers serialize with type === "rectangle" (never "rect").
    expect(scene.elements.some((el) => (el.type as string) === "rect")).toBe(false);
    expect(nemotronMarkers.every((el) => el.type === "rectangle")).toBe(true);

    // 6. Shared metric-order header makes every right-rail metric row unambiguous and legible at 960 px viewing width.
    expect(built.seriesNameBoxes.every((box) => !box.overflowed)).toBe(true);
    expect(textEls.filter((el) => hasForbiddenNumericLabel(String(el.text)))).toEqual([]);
    const allTexts = textEls.map((el) => String(el.text).replace(/\s+/g, " ").trim());
    expect(allTexts).toContain("Pass % · p95 latency · evaluated");
    expect(allTexts).toContain("Nemotron-Super-49B-Instruct-v1.5 (Q4_K_M)");

    const quality = inspectSceneQuality(scene, {
      targetDisplayWidth: 960,
      reportFitOverflow: true,
    });
    expect(quality.ok, JSON.stringify(quality.findings)).toBe(true);
    expect(
      quality.findings.filter((f) =>
        ["TEXT_WIDTH_OVERFLOW", "EFFECTIVE_READABILITY_FLOOR"].includes(f.code),
      ),
    ).toEqual([]);
  });

  it("exports the second-dataset scene, PNG, and SVG cleanly on the first browserless pass", async () => {
    const dir = await mkdtemp(join(tmpdir(), "t19-line-chart-"));
    try {
      const { scene } = buildCategoricalMetricLineChart(SECOND_DATASET);
      const outDir = join(dir, "retrieval-accuracy");
      await scene.export(outDir, { renderer: "resvg", svg: true });

      const rawScene = JSON.parse(await readFile(join(outDir, "scene.excalidraw"), "utf8")) as {
        type: string;
        elements: Array<{ type: string; text?: string }>;
      };
      expect(rawScene.type).toBe("excalidraw");
      expect(rawScene.elements.filter((el) => el.type === "rectangle").length).toBeGreaterThanOrEqual(5);

      const svg = await readFile(join(outDir, "scene.svg"), "utf8");
      expect(svg).toContain("<svg");
      expect(svg).toContain("<path");

      const pngBytes = await readFile(join(outDir, "scene.png"));
      const png = PNG.sync.read(pngBytes);
      expect(png.width).toBeGreaterThan(800);
      expect(png.height).toBeGreaterThan(350);

      const diagnostics = JSON.parse(await readFile(join(outDir, "diagnostics.json"), "utf8")) as {
        checks: { renderer: string; pngBytes: number };
        diagnostics: unknown[];
      };
      expect(diagnostics.checks.renderer).toBe("resvg");
      expect(diagnostics.checks.pngBytes).toBe(pngBytes.length);
      expect(diagnostics.diagnostics).toEqual([]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("distinguishes unequal time intervals, real zero, missing/final slots, and rendered concentric rings without distorting time", async () => {
    const isFiniteReading = (v: number | null): v is number =>
      typeof v === "number" && Number.isFinite(v);
    const days = [0, 1, 5, 8, 12] as const;
    const series = [
      {
        id: "support",
        name: "Support queue",
        color: "#B45309",
        mark: "ellipse" as const,
        dashed: true,
        values: [32, 29, 25, 21, 18] as Array<number | null>,
      },
      {
        id: "billing",
        name: "Billing queue",
        color: "#284FBB",
        mark: "rect" as const,
        dashed: false,
        values: [12, 14, null, 16, 18] as Array<number | null>,
      },
      {
        id: "audit",
        name: "Audit queue",
        color: "#027A66",
        mark: "diamond" as const,
        dashed: false,
        values: [8, 0, 6, 18, null] as Array<number | null>,
      },
      {
        id: "archive",
        name: "Archive queue",
        color: "#64748B",
        mark: "ellipse" as const,
        dashed: false,
        values: [null, null, null, null, null] as Array<number | null>,
      },
    ];

    type SerializedEl = {
      id: string;
      type: string;
      x: number;
      y: number;
      width: number;
      height: number;
      strokeColor: string;
      backgroundColor?: string;
      strokeWidth?: number;
      strokeStyle?: string;
      fillStyle?: string;
      text?: string;
      groupIds?: string[];
      points?: Array<[number, number]>;
    };

    const buildQueueTimeScene = (innerStroke: number) => {
      const scene = new Scene({ style: "handwritten", seed: 73, background: "#FFFFFF" });
      scene.text(24, 16, "Open tickets over elapsed days", { size: 24, color: "#182536" });
      const [plotLeft, plotWidth, topTickY, plotHeight] = [64, 480, 92, 240];
      const baseY = topTickY + plotHeight;
      const vx = (day: number) => plotLeft + (day / 12) * plotWidth;
      const vy = (val: number) => baseY - (val / 40) * plotHeight;

      for (const tick of [0, 10, 20, 30, 40]) {
        scene.text(20, vy(tick) - 8, String(tick), {
          size: 14,
          color: "#445467",
          width: 32,
          align: "right",
        });
        scene.line(
          [
            [plotLeft, vy(tick)],
            [plotLeft + plotWidth, vy(tick)],
          ],
          {
            color: tick === 0 ? "#94A3B8" : "#D8DFE6",
            strokeWidth: tick === 0 ? 1.4 : 1,
            roughness: 0,
            roundness: null,
          },
        );
      }
      for (const day of days) {
        scene.line(
          [
            [vx(day), baseY],
            [vx(day), baseY + 6],
          ],
          { color: "#94A3B8", strokeWidth: 1.4, roughness: 0, roundness: null },
        );
        scene.text(vx(day) - 14, baseY + 10, String(day), {
          size: 14,
          color: "#182536",
          width: 28,
          align: "center",
        });
      }
      scene.text(plotLeft, baseY + 34, "Elapsed days", {
        size: 15,
        color: "#445467",
        width: plotWidth,
        align: "center",
      });

      const finalSlot = (vals: Array<number | null>) => {
        const last = vals.at(-1) ?? null;
        return isFiniteReading(last) ? last : null;
      };
      const finalTieCounts = new Map<number, number>();
      for (const s of series) {
        const fin = finalSlot(s.values);
        if (fin !== null) finalTieCounts.set(fin, (finalTieCounts.get(fin) ?? 0) + 1);
      }

      const railX = plotLeft + plotWidth + 68;
      const blocks = series.map((s) => {
        const fin = finalSlot(s.values);
        const valid = s.values.filter(isFiniteReading);
        const finLabel =
          fin === null ? "missing" : `${fin}${(finalTieCounts.get(fin) ?? 0) > 1 ? " (tie)" : ""}`;
        const meanLabel = valid.length
          ? (valid.reduce((acc, cur) => acc + cur, 0) / valid.length).toFixed(1)
          : "n/a";
        const name = textBox(scene, 0, 0, s.name, {
          width: 170,
          size: 15,
          minSize: 14,
          maxLines: 1,
          color: s.color,
          metrics: "handwritten",
        });
        const row = scene.text(
          0,
          name.bounds.height + 3,
          `${finLabel} · ${meanLabel} · ${valid.length}/${s.values.length}`,
          { size: 14, color: "#182536" },
        );
        return scene.group([name.element, row]);
      });

      layout.column(
        [scene.group([scene.text(0, 0, "Day 12 · Avg · Obs", { size: 14, color: "#445467" })]), ...blocks],
        { x: railX, y: topTickY, gap: 16, align: "start" },
      );

      // Polylines split at null without bridging or plotting 0.
      for (const s of series) {
        let run: Array<[number, number]> = [];
        for (let i = 0; i <= days.length; i += 1) {
          const val = i < days.length ? s.values[i] : null;
          if (isFiniteReading(val)) {
            run.push([vx(days[i]), vy(val)]);
          } else {
            if (run.length > 1) {
              scene.line(run, {
                color: s.color,
                strokeWidth: 2.5,
                dashed: s.dashed,
                roughness: 0,
                roundness: null,
              });
            }
            run = [];
          }
        }
      }

      // Data-driven point grouping: coincident points on the numeric time axis render concentrically
      // (hollow white-filled outer square drawn before solid inner dot) at exact (x, y).
      const pointBuckets = new Map<string, Array<(typeof series)[number]>>();
      days.forEach((day, idx) => {
        for (const s of series) {
          const val = s.values[idx];
          if (!isFiniteReading(val)) continue;
          const key = `${day}:${val}`;
          const bucket = pointBuckets.get(key) ?? [];
          bucket.push(s);
          pointBuckets.set(key, bucket);
        }
      });

      for (const [key, bucket] of pointBuckets) {
        const [day, val] = key.split(":").map(Number);
        const [cx, cy] = [vx(day), vy(val)];
        if (bucket.length === 1) {
          const s = bucket[0];
          const sz = s.mark === "ellipse" ? 8 : 10;
          Object.assign(
            scene[s.mark](cx - sz / 2, cy - sz / 2, sz, sz, { color: s.color, strokeWidth: 2 }),
            {
              backgroundColor: s.mark === "ellipse" ? s.color : "#FFFFFF",
              fillStyle: "solid",
              roughness: 0,
              roundness: null,
            },
          );
        } else {
          const hollowOwner = bucket.find((s) => !s.dashed) ?? bucket[0];
          const filledOwner = bucket.find((s) => s !== hollowOwner) ?? bucket[1];
          Object.assign(
            scene.rect(cx - 9, cy - 9, 18, 18, { color: hollowOwner.color, strokeWidth: 2 }),
            { backgroundColor: "#FFFFFF", fillStyle: "solid", roughness: 0, roundness: null },
          );
          Object.assign(
            scene.ellipse(cx - 3, cy - 3, 6, 6, { color: filledOwner.color, strokeWidth: innerStroke }),
            { backgroundColor: filledOwner.color, fillStyle: "solid", roughness: 0, roundness: null },
          );
        }
      }

      // Separate staggered leaders to the summary rail only for finite final slots.
      let leaderRank = 0;
      series.forEach((s, idx) => {
        const fin = finalSlot(s.values);
        if (fin === null) return;
        const elbowX = vx(12) + 20 + leaderRank * 14;
        const yOffset = leaderRank === 0 ? -4 : 4;
        leaderRank += 1;
        const targetY = blocks[idx].bounds.top + 10;
        scene.line(
          [
            [vx(12) + 12, vy(fin) + yOffset],
            [elbowX, vy(fin) + yOffset],
            [elbowX, targetY],
            [railX - 8, targetY],
          ],
          {
            color: s.color,
            strokeWidth: 1.5,
            strokeStyle: "dotted",
            roughness: 0,
            roundness: null,
          },
        );
      });

      return scene;
    };

    const clearGapPerSide = (outer: SerializedEl, inner: SerializedEl) => {
      expect(typeof outer.strokeWidth).toBe("number");
      expect(typeof inner.strokeWidth).toBe("number");
      expect(outer.backgroundColor).toBe("#FFFFFF");
      expect(outer.fillStyle).toBe("solid");
      expect(inner.backgroundColor).toBe(inner.strokeColor);
      expect(inner.fillStyle).toBe("solid");
      return Math.min(
        (outer.width - outer.strokeWidth! - inner.width - inner.strokeWidth!) / 2,
        (outer.height - outer.strokeWidth! - inner.height - inner.strokeWidth!) / 2,
      );
    };

    const measureRenderedRing = async (dir: string, scene: Scene, outer: SerializedEl) => {
      await scene.export(dir, { renderer: "resvg", svg: true });
      const svg = await readFile(join(dir, "scene.svg"), "utf8");
      const png = PNG.sync.read(await readFile(join(dir, "scene.png")));
      const vbMatch = svg.match(/viewBox="([^"]+)"/);
      expect(vbMatch).not.toBeNull();
      const [vbX, vbY, vbW, vbH] = vbMatch![1].trim().split(/\s+/).map(Number);
      const [scaleX, scaleY] = [png.width / vbW, png.height / vbH];

      const rectPathCoords = [...svg.matchAll(/<path\b([^>]*)>/gi)]
        .map((tag) => tag[1])
        .filter((attrs) => /\bfill="#ffffff"/i.test(attrs) && /\bstroke="#284fbb"/i.test(attrs))
        .map((attrs) =>
          attrs.match(
            /\bd="M\s+([-0-9.]+)\s+([-0-9.]+)\s+L\s+([-0-9.]+)\s+([-0-9.]+)\s+L\s+([-0-9.]+)\s+([-0-9.]+)\s+L\s+([-0-9.]+)\s+([-0-9.]+)\s+Z"/i,
          ),
        )
        .filter((m): m is RegExpMatchArray => m !== null);
      const outerPath = rectPathCoords.find(
        (m) =>
          Math.abs(Math.abs(Number(m[3]) - Number(m[1])) - outer.width) < 0.5 &&
          Math.abs(Math.abs(Number(m[6]) - Number(m[2])) - outer.height) < 0.5,
      );
      expect(outerPath).toBeDefined();
      const cx = Math.round((((Number(outerPath![1]) + Number(outerPath![3])) / 2) - vbX) * scaleX);
      const cy = Math.round((((Number(outerPath![2]) + Number(outerPath![6])) / 2) - vbY) * scaleY);

      const lumaAt = (x: number, y: number) => {
        const idx = (y * png.width + x) * 4;
        const a = png.data[idx + 3] / 255;
        const r = png.data[idx] * a + 255 * (1 - a);
        const g = png.data[idx + 1] * a + 255 * (1 - a);
        const b = png.data[idx + 2] * a + 255 * (1 - a);
        return Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
      };

      const maxRadius = Math.ceil((outer.width / 2) * scaleX) - 1;
      const rays = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const;
      const brightPerRay = rays.map(([dx, dy]) => {
        let count = 0;
        for (let r = 2; r <= maxRadius; r += 1) {
          if (lumaAt(cx + dx * r, cy + dy * r) >= 220) count += 1;
        }
        return count;
      });
      return { centerLuma: lumaAt(cx, cy), brightPerRay };
    };

    const dir = await mkdtemp(join(tmpdir(), "line-coincident-probe-"));
    try {
      const recommendedScene = buildQueueTimeScene(1.5);
      const raw = JSON.parse(recommendedScene.toJson()) as { elements: SerializedEl[] };
      const norm = (s?: string) => String(s ?? "").replace(/\s+/g, " ").trim();
      const absPts = (el: SerializedEl) =>
        (el.points ?? []).map(([dx, dy]) => [el.x + dx, el.y + dy] as const);

      const texts = raw.elements.filter((e) => e.type === "text");
      const lines = raw.elements.filter((e) => e.type === "line");
      const gridlines = lines
        .filter((l) => {
          const p = absPts(l);
          return p.length === 2 && Math.abs(p[0][1] - p[1][1]) < 0.5 && p[1][0] - p[0][0] >= 300;
        })
        .sort((a, b) => a.y - b.y);
      expect(gridlines).toHaveLength(5);
      const [gridLeft, gridRight] = [absPts(gridlines[0])[0][0], absPts(gridlines[0])[1][0]];
      const serializedBaseY = gridlines[gridlines.length - 1].y;
      const markers = raw.elements.filter(
        (e) =>
          ["rectangle", "diamond", "ellipse"].includes(e.type) &&
          e.x + e.width / 2 <= gridRight + 12,
      );

      // 1. Proportional unequal time intervals (1:4:3:4) on numeric X axis without horizontal jitter.
      const supportM = markers
        .filter((m) => m.strokeColor === "#B45309")
        .sort((a, b) => a.x - b.x);
      const sXs = supportM.map((m) => m.x + m.width / 2);
      expect(supportM).toHaveLength(5);
      const dx01 = sXs[1] - sXs[0];
      expect((sXs[2] - sXs[1]) / dx01).toBeCloseTo(4, 3);
      expect((sXs[3] - sXs[2]) / dx01).toBeCloseTo(3, 3);
      expect((sXs[4] - sXs[3]) / dx01).toBeCloseTo(4, 3);

      // 2. Interior day-5 null splits Billing; Audit plots real 0 on baseline and omits trailing null day-12 marker & leader; Archive (all null) plots nothing.
      const billingSegs = lines.filter(
        (l) =>
          l.strokeColor === "#284FBB" &&
          l.strokeStyle !== "dotted" &&
          absPts(l).every(([px]) => px >= gridLeft - 1 && px <= gridRight + 1),
      );
      expect(billingSegs).toHaveLength(2);
      for (const seg of billingSegs) {
        const xs = absPts(seg).map(([px]) => px);
        expect(Math.min(...xs) < sXs[2] && Math.max(...xs) > sXs[2]).toBe(false);
      }

      const billingM = markers
        .filter((m) => m.strokeColor === "#284FBB")
        .sort((a, b) => a.x - b.x);
      const auditM = markers
        .filter((m) => m.strokeColor === "#027A66")
        .sort((a, b) => a.x - b.x);
      const archiveM = markers.filter((m) => m.strokeColor === "#64748B");
      expect(billingM).toHaveLength(4);
      expect(billingM.some((m) => Math.abs(m.x + m.width / 2 - sXs[2]) < 10)).toBe(false);
      expect(auditM).toHaveLength(4);
      expect(auditM[1].x + auditM[1].width / 2).toBeCloseTo(sXs[1], 2);
      expect(auditM[1].y + auditM[1].height / 2).toBeCloseTo(serializedBaseY, 2);
      expect(auditM.some((m) => Math.abs(m.x + m.width / 2 - sXs[4]) < 10)).toBe(false);
      expect(archiveM).toHaveLength(0);

      // 3. Separate non-colinear leaders exist only for the two finite final-slot series.
      const leaders = lines.filter((l) => l.strokeStyle === "dotted");
      expect(leaders).toHaveLength(2);
      expect(leaders.some((l) => ["#027A66", "#64748B"].includes(l.strokeColor))).toBe(false);
      const leaderElbowXs = leaders.map((l) => absPts(l)[1][0]);
      expect(Math.abs(leaderElbowXs[0] - leaderElbowXs[1])).toBeGreaterThanOrEqual(10);

      // 4. Stroke-adjusted concentric clear gap (4.25 px at strokes 2 & 1.5; 3.5 px at inner stroke 3) + real rendered PNG white ring.
      const [outer, inner] = [billingM[billingM.length - 1], supportM[supportM.length - 1]];
      expect(outer.x + outer.width / 2).toBeCloseTo(inner.x + inner.width / 2, 3);
      expect(outer.y + outer.height / 2).toBeCloseTo(inner.y + inner.height / 2, 3);
      expect(raw.elements.indexOf(outer)).toBeLessThan(raw.elements.indexOf(inner));
      expect(clearGapPerSide(outer, inner)).toBeCloseTo(4.25, 3);
      expect(clearGapPerSide(outer, inner)).toBeGreaterThanOrEqual(4);

      const narrowerScene = buildQueueTimeScene(3);
      const narrowerRaw = JSON.parse(narrowerScene.toJson()) as { elements: SerializedEl[] };
      const vOuter = narrowerRaw.elements.find(
        (e) => e.type === "rectangle" && e.width === 18 && e.strokeColor === "#284FBB",
      )!;
      const vInner = narrowerRaw.elements.find(
        (e) => e.type === "ellipse" && e.width === 6 && e.strokeColor === "#B45309",
      )!;
      expect(clearGapPerSide(vOuter, vInner)).toBeCloseTo(3.5, 3);
      expect(clearGapPerSide(vOuter, vInner)).toBeLessThan(4);

      const renderedRecommended = await measureRenderedRing(
        join(dir, "recommended"),
        recommendedScene,
        outer,
      );
      const renderedNarrower = await measureRenderedRing(
        join(dir, "narrower"),
        narrowerScene,
        vOuter,
      );
      expect(renderedRecommended.centerLuma).toBeLessThan(140);
      expect(Math.min(...renderedRecommended.brightPerRay)).toBeGreaterThanOrEqual(3);
      expect(
        renderedRecommended.brightPerRay.reduce((a, b) => a + b, 0),
      ).toBeGreaterThan(renderedNarrower.brightPerRay.reduce((a, b) => a + b, 0));

      // 5. Summary rows, ticks, and headers reflect values.at(-1), real 0 in Audit's mean (8.0), and n/a for all-null Archive without NaN or negative zero.
      for (const bad of [
        "-0.0",
        "Day 12 · Avg -0.0 · Obs",
        "-0",
        "-0.00",
        "−0.0",
        "(-0.0)",
        "-0.0%",
        "NaN",
        "Avg undefined",
        "null",
      ]) {
        expect(hasForbiddenNumericLabel(bad), `Expected "${bad}" to be rejected`).toBe(true);
      }
      for (const valid of [
        "0",
        "0.0",
        "-0.01",
        "-10.0",
        "-0.001",
        "v1-0.0",
        "1.0-0.0",
        "2027-01-02",
      ]) {
        expect(hasForbiddenNumericLabel(valid), `Expected "${valid}" to be allowed`).toBe(false);
      }

      expect(texts.filter((t) => hasForbiddenNumericLabel(t.text)).map((t) => norm(t.text))).toEqual(
        [],
      );
      const yTickTexts = texts
        .filter((t) => t.x < gridLeft && t.y >= gridlines[0].y - 16 && t.y <= serializedBaseY)
        .sort((a, b) => b.y - a.y)
        .map((t) => norm(t.text));
      const xTickTexts = texts
        .filter((t) => t.y > serializedBaseY && t.y < serializedBaseY + 28)
        .sort((a, b) => a.x - b.x)
        .map((t) => norm(t.text));
      expect(yTickTexts).toEqual(["0", "10", "20", "30", "40"]);
      expect(xTickTexts).toEqual(["0", "1", "5", "8", "12"]);
      expect(texts.map((t) => norm(t.text))).toContain("Day 12 · Avg · Obs");

      for (const [label, expected] of Object.entries({
        "Support queue": "18 (tie) · 25.0 · 5/5",
        "Billing queue": "18 (tie) · 15.0 · 4/5",
        "Audit queue": "missing · 8.0 · 4/5",
        "Archive queue": "missing · n/a · 0/5",
      })) {
        const nameEl = texts.find((t) => norm(t.text) === label)!;
        const gids = new Set(nameEl.groupIds ?? []);
        const metricRow = texts.find(
          (t) => t.id !== nameEl.id && (t.groupIds ?? []).some((g) => gids.has(g)),
        );
        expect(norm(metricRow?.text)).toBe(expected);
      }

      const quality = inspectSceneQuality(recommendedScene, {
        targetDisplayWidth: 960,
        reportFitOverflow: true,
      });
      expect(quality.ok, JSON.stringify(quality.findings)).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
