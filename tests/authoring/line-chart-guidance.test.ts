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

export const SECOND_DATASET: CategoricalChartInput = {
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

export function buildCategoricalMetricLineChart(data: CategoricalChartInput) {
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

  // Clear both the top gridline and the centered top tick label by >= 14 px on the first pass.
  const topTickY = Math.ceil(
    yUnitTop + yUnitBounds.height + tickSampleBounds.height / 2 + 14,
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
  const xAxisTitleTop = Math.ceil(maxCategoryBottom + 14);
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

    expect(typeLine).toContain("ordered");
    expect(typeLine).toContain("`null`");
    expect(typeLine).toContain("`measureText(text, { size, metrics })`");
    expect(typeLine).toContain("shared column");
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
      expect(rawScene.elements.some((el) => el.type === "rect")).toBe(false);
      expect(rawScene.elements.filter((el) => el.type === "rectangle").length).toBeGreaterThanOrEqual(5);
      const exportedTexts = rawScene.elements
        .filter((el) => el.type === "text" && typeof el.text === "string")
        .map((el) => el.text!.replace(/\s+/g, " ").trim());
      expect(exportedTexts).toContain("Pass % · p95 latency · evaluated");
      expect(exportedTexts).toContain("Pass rate (%)");
      expect(exportedTexts).toContain("Nemotron-Super-49B-Instruct-v1.5 (Q4_K_M)");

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
});
