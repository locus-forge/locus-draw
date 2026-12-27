import { describe, expect, it } from "vitest";
import {
  AssetRegistry,
  SCENE_EPOCH,
  Scene,
  diagram,
  inspectSceneQuality,
  layout,
  nodeCard,
  textBox,
} from "../../src/index.js";

function makeCanvasScene(width: number, height: number, fontSize = 14): Scene {
  const scene = new Scene({ seed: 201, now: SCENE_EPOCH });
  scene.rect(0, 0, width, height);
  scene.text(24, 140, "Core Node", { size: fontSize, width: 120 });
  return scene;
}

describe("inspectSceneQuality fixed-frame budget and fit overflow", () => {
  it.each([[300, 4000], [4000, 300]])("keeps an open %i by %i canvas at reading scale", (width, height) => {
    const scene = makeCanvasScene(width, height);
    const report = inspectSceneQuality(scene, { nodeCount: 5 });
    expect(report.ok).toBe(true);
    expect(report.metrics.effectiveFontAtTargetWidth).toBe(14);
    expect(report.findings.some(f => f.code === "ASPECT_RATIO_EXTREME")).toBe(false);
    expect(report.findings.find(f => f.code === "AREA_PER_NODE")?.severity).toBe("warn");
    const fixed = inspectSceneQuality(scene, { targetDisplayWidth: 700, targetDisplayHeight: 500 });
    expect(fixed.findings.some(f => f.code === "ASPECT_RATIO_EXTREME")).toBe(true);
    expect(fixed.findings.some(f => f.code === "EFFECTIVE_READABILITY_FLOOR")).toBe(true);
    const oneAxis = inspectSceneQuality(scene, width > height ? { targetDisplayHeight: 500 } : { targetDisplayWidth: 700 });
    expect(oneAxis.ok).toBe(true);
    expect(oneAxis.metrics.effectiveFontAtTargetWidth).toBe(14);
    expect(oneAxis.findings.some(f => f.code === "ASPECT_RATIO_EXTREME")).toBe(false);
  });

  it("accounts for targetDisplayHeight in aspect-preserving readability scaling", () => {
    const scene = makeCanvasScene(1600, 1200, 14);

    // 1600x900 display frame: height scale = 900/1200 = 0.75 -> 14 * 0.75 = 10.5px (warn, height-limited)
    const slideReport = inspectSceneQuality(scene, {
      targetDisplayWidth: 1600,
      targetDisplayHeight: 900,
      nodeCount: 20,
    });
    expect(slideReport.metrics.effectiveFontAtTargetWidth).toBe(10.5);
    const slideFinding = slideReport.findings.find((f) => f.code === "EFFECTIVE_READABILITY_FLOOR");
    expect(slideFinding?.severity).toBe("warn");
    expect(slideFinding?.message).toContain("height-limited");
    expect(slideFinding?.suggestion).toContain("vertical height");
    expect(slideFinding?.details).toMatchObject({
      targetWidth: 1600,
      targetHeight: 900,
      limitingAxis: "height",
    });

    // 728x409.5 display frame: height scale = 409.5/1200 = 0.34125 -> 14 * 0.34125 = 4.8px (fail, height-limited)
    const scaledPaneReport = inspectSceneQuality(scene, {
      targetDisplayWidth: 728,
      targetDisplayHeight: 409.5,
      nodeCount: 20,
    });
    expect(scaledPaneReport.metrics.effectiveFontAtTargetWidth).toBe(4.8);
    const scaledFinding = scaledPaneReport.findings.find((f) => f.code === "EFFECTIVE_READABILITY_FLOOR");
    expect(scaledFinding?.severity).toBe("fail");
    expect(scaledFinding?.details).toMatchObject({ limitingAxis: "height" });

    const heightOnly = inspectSceneQuality(scene, { targetDisplayHeight: 900, nodeCount: 20 });
    expect(heightOnly.metrics.effectiveFontAtTargetWidth).toBe(10.5);
    expect(() => inspectSceneQuality(scene, { targetDisplayWidth: 0 })).toThrow(/targetDisplayWidth/);

    // Explicit width (728) + targetDisplayHeight 900: width scale 728/1600 = 0.455 < 900/1200 -> 14 * 0.455 = 6.4px (width-limited)
    const widthLimitedReport = inspectSceneQuality(scene, {
      targetDisplayWidth: 728,
      targetDisplayHeight: 900,
      nodeCount: 20,
    });
    expect(widthLimitedReport.metrics.effectiveFontAtTargetWidth).toBe(6.4);
    const widthFinding = widthLimitedReport.findings.find((f) => f.code === "EFFECTIVE_READABILITY_FLOOR");
    expect(widthFinding?.severity).toBe("fail");
    expect(widthFinding?.details).toMatchObject({ limitingAxis: "width" });
    expect(widthFinding?.message).not.toContain("height-limited");
    // Unrounded scaling avoids wrong-axis selection near rounding boundaries (40.49x40.1 in 32.15x32 is width-limited).
    const fractionalScene = new Scene({ seed: 205, now: SCENE_EPOCH });
    fractionalScene.rect(0, 0, 40.49, 40.1);
    fractionalScene.text(2, 20, "Tag", { size: 14, width: 30 });
    const fractionalReport = inspectSceneQuality(fractionalScene, {
      targetDisplayWidth: 32.15,
      targetDisplayHeight: 32,
      nodeCount: 1,
    });
    expect(fractionalReport.metrics.effectiveFontAtTargetWidth).toBe(11.1);
    const fractionalFinding = fractionalReport.findings.find((f) => f.code === "EFFECTIVE_READABILITY_FLOOR");
    expect(fractionalFinding?.severity).toBe("warn");
    expect(fractionalFinding?.details).toMatchObject({ limitingAxis: "width" });
    expect(fractionalFinding?.message).not.toContain("height-limited");
  });

  it("enforces frameBudget against unrounded scene dimensions independently of display scaling", () => {
    const within = makeCanvasScene(1600, 900, 16);
    const passReport = inspectSceneQuality(within, {
      targetDisplayWidth: 1600,
      targetDisplayHeight: 900,
      frameBudget: { maxWidth: 1600, maxHeight: 900 },
      nodeCount: 40,
    });
    expect(passReport.findings.some((f) => f.code === "FRAME_BUDGET_EXCEEDED")).toBe(false);
    expect(passReport.ok).toBe(true);

    // Small fractional overflow (900.04 > 900) keeps positive overage and non-contradictory message.
    const fractionalOverflow = makeCanvasScene(1200, 900.04, 16);
    const heightFail = inspectSceneQuality(fractionalOverflow, {
      targetDisplayWidth: 1200,
      frameBudget: { maxWidth: 1600, maxHeight: 900 },
      nodeCount: 40,
    });
    const budgetFinding = heightFail.findings.find((f) => f.code === "FRAME_BUDGET_EXCEEDED");
    expect(budgetFinding).toBeDefined();
    expect(budgetFinding?.severity).toBe("fail");
    expect(heightFail.ok).toBe(false);
    expect(budgetFinding?.message).toContain("height 900.04px > 900px");
    expect(budgetFinding?.details).toMatchObject({
      height: 900.04,
      maxWidth: 1600,
      maxHeight: 900,
      widthOverflowPx: 0,
      heightOverflowPx: 0.04,
    });
    expect(Number(budgetFinding?.details?.heightOverflowPx)).toBeGreaterThan(0);
    // frameBudget stays independent of display scaling (readability uses targetDisplayWidth: 1200 -> scale 1).
    expect(heightFail.metrics.effectiveFontAtTargetWidth).toBe(16);

    const widthFail = inspectSceneQuality(makeCanvasScene(1650, 800, 16), {
      targetDisplayWidth: 1650,
      frameBudget: { maxWidth: 1600 },
      nodeCount: 40,
    });
    const widthBudgetFinding = widthFail.findings.find((f) => f.code === "FRAME_BUDGET_EXCEEDED");
    expect(widthBudgetFinding?.severity).toBe("fail");
    expect(widthBudgetFinding?.details).toMatchObject({
      maxWidth: 1600,
      widthOverflowPx: 50,
    });
    expect(widthBudgetFinding?.suggestion).toContain("horizontal width");

    const bothFail = inspectSceneQuality(makeCanvasScene(1700, 960, 16), {
      targetDisplayWidth: 1700,
      frameBudget: { maxWidth: 1600, maxHeight: 900 },
      nodeCount: 40,
    });
    expect(bothFail.findings.find((f) => f.code === "FRAME_BUDGET_EXCEEDED")?.details).toMatchObject({
      widthOverflowPx: 100,
      heightOverflowPx: 60,
    });
  });

  it("rejects non-finite or non-positive targetDisplayHeight and frameBudget bounds", () => {
    const empty = new Scene({ seed: 202, now: SCENE_EPOCH });
    for (const bad of [0, -10, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => inspectSceneQuality(empty, { targetDisplayHeight: bad })).toThrow(RangeError);
      expect(() => inspectSceneQuality(empty, { frameBudget: { maxWidth: bad } })).toThrow(RangeError);
      expect(() => inspectSceneQuality(empty, { frameBudget: { maxHeight: bad } })).toThrow(RangeError);
    }
  });

  it("keeps default inspectSceneQuality reports unchanged on overflowing scenes and reports fit overflow when opted in", () => {
    const scene = new Scene({ seed: 203, now: SCENE_EPOCH, assetRegistry: AssetRegistry.bundled() });
    const card = nodeCard(scene, {
      id: "tight-card",
      title: "Tight Card",
      x: 20,
      y: 20,
      width: 120,
      bullets: ["A deliberately very long bullet description that cannot fit in two lines inside 120px width"],
      bulletMaxLines: 1,
    });
    expect(card.overflowed).toBe(true);

    const box = textBox(scene, 20, 180, "A very long textBox paragraph that overflows its narrow single line budget", {
      id: "tight-box",
      width: 90,
      maxLines: 1,
      size: 14,
      minSize: 12,
    });
    expect(box.overflowed).toBe(true);

    // Title-only iconPanel branch overflow (titleWidth = 4px < single character width at minSize 13px)
    layout.iconPanel(scene, 180, 20, 40, 80, {
      title: "Overflow",
      iconId: "tool_call",
      bullets: [],
    });

    // Bullets iconPanel branch overflow (icon wider than innerWidth)
    layout.iconPanel(scene, 260, 20, 80, 80, {
      title: "Narrow",
      iconId: "tool_call",
      iconSize: 64,
      bullets: ["Item"],
    });

    // Build an identical plain-element clone (no WeakMap overflow metadata) to assert exact default equality.
    const plainClone = JSON.parse(JSON.stringify(scene.toObject())) as {
      elements: Array<Record<string, unknown>>;
      files?: Record<string, { dataURL?: string }>;
    };
    const defaultReport = inspectSceneQuality(scene, { nodeCount: 6 });
    const plainReport = inspectSceneQuality(plainClone, { nodeCount: 6 });
    expect(defaultReport).toEqual(plainReport);
    expect(defaultReport.findings.some((f) => f.code === "CONTENT_FIT_OVERFLOW")).toBe(false);

    // Serialized Excalidraw JSON stays clean with no internal overflow keys.
    for (const el of plainClone.elements) {
      expect("overflowed" in el).toBe(false);
      expect("fitOverflow" in el).toBe(false);
    }

    // Opt-in reportFitOverflow surfaces all four overflowed fitted elements cleanly (including via scene.toObject()).
    const optedIn = inspectSceneQuality(scene, { nodeCount: 6, reportFitOverflow: true });
    const optedInViaObject = inspectSceneQuality(scene.toObject(), { nodeCount: 6, reportFitOverflow: true });
    expect(optedIn).toEqual(optedInViaObject);

    const overflowFinding = optedIn.findings.find((f) => f.code === "CONTENT_FIT_OVERFLOW");
    expect(overflowFinding).toBeDefined();
    expect(overflowFinding?.severity).toBe("warn");
    expect(overflowFinding?.details?.overflowedCount).toBe(4);
    expect(String(overflowFinding?.details?.ids).split(", ")).toEqual([
      "tight-card",
      "tight-box",
      "iconPanel.title",
      "iconPanel",
    ]);
    expect(optedIn.score).toBe(Math.max(0, defaultReport.score - 10));
  });

  it("reports card maxHeight overflow from diagram annotation cards when reportFitOverflow is enabled", () => {
    const scene = new Scene({ seed: 204, now: SCENE_EPOCH });
    diagram.flow(scene, {
      nodes: {
        a: { title: "Ingest" },
        b: { title: "Index" },
      },
      edges: [{ from: "a", to: "b", label: "batch" }],
      notes: {
        "capped-note": {
          attachTo: "a",
          side: "bottom",
          title: "Retention Policy",
          items: [
            { text: "Line one with operational constraints" },
            { text: "Line two with retention details" },
            { text: "Line three with compliance audit trail" },
          ],
          maxHeight: 50,
        },
      },
    }).layout();

    const defaultReport = inspectSceneQuality(scene);
    expect(defaultReport.findings.some((f) => f.code === "CONTENT_FIT_OVERFLOW")).toBe(false);

    const optedIn = inspectSceneQuality(scene, { reportFitOverflow: true });
    const overflowFinding = optedIn.findings.find((f) => f.code === "CONTENT_FIT_OVERFLOW");
    expect(overflowFinding).toBeDefined();
    expect(overflowFinding?.severity).toBe("warn");
    expect(String(overflowFinding?.details?.ids)).toContain("capped-note");
    expect(String(overflowFinding?.details?.firstWarning)).toContain("maxHeight");
  });

  it("does not trigger sequence readability on non-sequence diagrams with vertical dashed guides or 18px entry headers", () => {
    // Vertical dashed guides + arrow + 10px caption must match solid guides identically.
    const buildGuided = (dashed: boolean) => {
      const scene = new Scene({ seed: 1, now: SCENE_EPOCH });
      scene.rect(0, 0, 160, 70);
      scene.text(18, 24, "Intake", { size: 16 });
      scene.rect(740, 0, 160, 70);
      scene.text(755, 24, "Archive", { size: 16 });
      scene.line([[80, 90], [80, 500]], { dashed });
      scene.line([[820, 90], [820, 500]], { dashed });
      scene.arrow([[80, 160], [820, 160]]);
      scene.text(300, 180, "Optional guide annotation", { size: 10 });
      return inspectSceneQuality(scene, { targetDisplayWidth: 728, nodeCount: 8 });
    };
    const solidReport = buildGuided(false);
    const dashedReport = buildGuided(true);
    expect(dashedReport).toEqual(solidReport);
    expect(dashedReport.metrics.minPrimaryFontSize).toBe(16);
    expect(dashedReport.findings.some((f) => f.code === "EFFECTIVE_READABILITY_FLOOR")).toBe(false);

    // Cross-zone diagram with vertical dashed zone dividers and an 11px edge label preserves base score & primary font.
    const crossZone = new Scene({ seed: 42, now: SCENE_EPOCH });
    crossZone.rect(20, 20, 120, 54);
    crossZone.rect(340, 245, 120, 54);
    crossZone.text(35, 41, "Component A", { size: 16 });
    crossZone.text(352, 262, "Component B", { size: 16 });
    crossZone.line([[160, 40], [160, 300]], { dashed: true });
    crossZone.line([[320, 40], [320, 300]], { dashed: true });
    crossZone.arrow([[140, 70], [340, 245]]);
    crossZone.text(188, 140, "Cross-zone edge", { size: 11 });
    const crossZoneReport = inspectSceneQuality(crossZone.toObject(), { targetDisplayWidth: 400 });
    expect(crossZoneReport.metrics.minPrimaryFontSize).toBe(16);
    expect(crossZoneReport.score).toBe(90);
    expect(crossZoneReport.findings.some((f) => f.code === "EFFECTIVE_READABILITY_FLOOR")).toBe(false);

    // Unboxed 18px entry stage at the top of an ordinary diagram retains its primary-font warning.
    const entryStage = new Scene({ seed: 2, now: SCENE_EPOCH });
    entryStage.text(20, 20, "Entry stage", { size: 18 });
    entryStage.rect(20, 100, 1180, 300);
    entryStage.text(40, 140, "Core step", { size: 22 });
    const entryReport = inspectSceneQuality(entryStage, { targetDisplayWidth: 728, nodeCount: 4 });
    expect(entryReport.metrics.minPrimaryFontSize).toBe(18);
    expect(entryReport.findings.find((f) => f.code === "EFFECTIVE_READABILITY_FLOOR")?.severity).toBe("warn");
  });
});
