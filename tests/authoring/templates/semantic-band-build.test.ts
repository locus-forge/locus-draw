// flow.band W4/W5: legend, width gates, self-validation and the diagnostics registry.
// Contract: docs/system-design/flow-band/flow-band.md (revision 1.2) — B5, S11,
// E4, E7, E8, R1-R5, A3, A7.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { elementBounds } from "../../../src/authoring/bounds.js";
import { SCENE_EPOCH } from "../../../src/authoring/scene.js";
import { resolveSemanticPalette } from "../../../src/authoring/palette.js";
import {
  BandFlowSpec,
  DEFAULT_MAX_BAND_WIDTH,
  validateBandFlowSpec,
} from "../../../src/authoring/templates/band/schema.js";
import {
  MAX_SCENE_WIDTH,
  buildBandFlowSpec,
  collinearEdgeOverlaps,
} from "../../../src/authoring/templates/band/build.js";
import {
  BAND_DIAGNOSTIC_REGISTRY,
  diagnosticCodeFor,
} from "../../../src/authoring/templates/band/diagnostics.js";
import { legendEntries } from "../../../src/authoring/templates/band/legend.js";

function spec(overrides: Partial<BandFlowSpec> = {}): BandFlowSpec {
  return {
    template: "flow.band",
    title: "LIVE smoke workflow",
    subtitle: "two sequential agent sessions",
    lanes: [
      { id: "operator", label: "OPERATOR" },
      { id: "workflow", label: "WORKFLOW", sublabel: "orchestration and checks" },
      { id: "agents", label: "AGENT SESSIONS" },
    ],
    stages: [{ id: "intake" }, { id: "prepare" }, { id: "run" }],
    nodes: [
      { id: "request", lane: "operator", stage: "intake", type: "actor", title: "Operator request" },
      { id: "check", lane: "workflow", stage: "intake", type: "decision", title: "Input check" },
      { id: "topic", lane: "workflow", stage: "prepare", type: "step", title: "Use supplied topic" },
      { id: "explore", lane: "agents", stage: "run", type: "agent", title: "Agent: explore", status: "risk" },
      { id: "journal", lane: "workflow", stage: "run", type: "artifact", title: "journal.ndjson" },
    ],
    edges: [
      { from: "request", to: "check", label: "optional input" },
      { from: "check", to: "topic", label: "non-empty string" },
      { from: "topic", to: "explore", label: "prompt" },
      { from: "explore", to: "journal", kind: "provenance", label: "agent_start / agent_end" },
    ],
    ...overrides,
  };
}

describe("buildBandFlowSpec — result contract", () => {
  it("R1: a successful build carries scene, metadata and geometry together", () => {
    const result = buildBandFlowSpec(spec());
    expect(result.ok, result.ok ? "" : JSON.stringify(result.diagnostics, null, 2)).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.scene.elements.length).toBeGreaterThan(0);
    expect(result.geometry.errors).toEqual([]);
    expect(result.diagnostics.every((diagnostic) => diagnostic.severity !== "error")).toBe(true);
    expect(result.metadata.edges).toHaveLength(4);
    expect(result.metadata.bands).toHaveLength(1);
  });

  it("binds HTML details and hit areas to the visible actor and decision shapes", () => {
    const result = buildBandFlowSpec(spec());
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));

    const { scene, metadata } = result;
    const { artifact, diagnostics } = scene.renderHtml({
      details: [
        { target: { kind: "node", id: "request" }, details: "Submit a topic." },
        { target: { kind: "node", id: "check" }, details: "Verify the input." },
      ],
    });
    expect(diagnostics).toEqual([]);
    for (const id of ["request", "check"]) {
      const node = metadata.nodes.find((item) => item.id === id)!;
      const binding = scene.getBindings().find((item) => item.target.id === id);
      expect(binding?.anchorId).toBe(node.frameElementId);
      expect(binding?.elementIds).toEqual(node.elementIds);
    }
    const { objects, svg } = artifact.pages[0];
    expect(objects["node:request"].details).toBe("Submit a topic.");
    expect(objects["node:check"].details).toBe("Verify the input.");
    expect(svg).toMatch(/<ellipse[^>]*data-locus-hit="node:request"/);
    expect(svg).toMatch(/<polygon[^>]*data-locus-hit="node:check"/);
  });

  it("A6: two builds of the same spec are byte-identical, clock untouched", () => {
    const first = buildBandFlowSpec(spec());
    const second = buildBandFlowSpec(spec());
    if (!first.ok || !second.ok) {
      throw new Error("build failed");
    }
    expect(first.scene.toJson()).toBe(second.scene.toJson());
    expect(first.scene.elements.every((element) => element.updated === SCENE_EPOCH)).toBe(true);
  });

  it("R5: severity in a build result has one spelling", () => {
    const result = buildBandFlowSpec(spec());
    if (!result.ok) {
      throw new Error("build failed");
    }
    for (const diagnostic of result.diagnostics) {
      expect(["error", "warning"]).toContain(diagnostic.severity);
    }
  });

  it("E9: the author's spec object is never mutated", () => {
    const input = spec();
    const snapshot = JSON.stringify(input);
    buildBandFlowSpec(input);
    expect(JSON.stringify(input)).toBe(snapshot);
  });
});

describe("buildBandFlowSpec — legend (S11)", () => {
  it("explains only what the diagram actually uses, in a fixed order", () => {
    const validation = validateBandFlowSpec(spec());
    if (!validation.ok) {
      throw new Error("spec rejected");
    }
    expect(legendEntries(validation.value)).toEqual([
      "External actor",
      "Agent session",
      "Artifact",
      "Decision",
      "Step",
      "Primary flow",
      "Provenance",
      "Risk",
    ]);
  });

  it("is present by default and absent when switched off", () => {
    const withLegend = buildBandFlowSpec(spec());
    const without = buildBandFlowSpec(spec({ legend: "none" }));
    if (!withLegend.ok || !without.ok) {
      throw new Error("build failed");
    }
    expect(withLegend.metadata.legend?.entries.length).toBeGreaterThan(0);
    expect(without.metadata.legend).toBeUndefined();
    expect(without.scene.elements.length).toBeLessThan(withLegend.scene.elements.length);
  });

  it("counts towards the scene, so switching it off shrinks the drawing", () => {
    const withLegend = buildBandFlowSpec(spec());
    const without = buildBandFlowSpec(spec({ legend: "none" }));
    if (!withLegend.ok || !without.ok) {
      throw new Error("build failed");
    }
    expect(withLegend.scene.bounds().height).toBeGreaterThan(without.scene.bounds().height);
  });

  it("renders a compact horizontal strip within band width with exact swatches", () => {
    const fullSpec = spec({
      palette: "change-diff",
      nodes: [
        { id: "request", lane: "operator", stage: "intake", type: "actor", title: "Operator request", status: "added" },
        { id: "check", lane: "workflow", stage: "intake", type: "decision", title: "Input check", status: "changed" },
        { id: "topic", lane: "workflow", stage: "prepare", type: "step", title: "Use supplied topic", status: "removed" },
        { id: "explore", lane: "agents", stage: "run", type: "agent", title: "Agent: explore", status: "risk" },
        { id: "journal", lane: "workflow", stage: "run", type: "artifact", title: "journal.ndjson" },
      ],
      edges: [
        { from: "request", to: "check", label: "optional input" },
        { from: "check", to: "topic", label: "non-empty string" },
        { from: "topic", to: "explore", label: "prompt" },
        { from: "explore", to: "journal", kind: "provenance", label: "events" },
        { from: "explore", to: "check", kind: "feedback", label: "retry" },
      ],
    });
    const result = buildBandFlowSpec(fullSpec);
    expect(result.ok, result.ok ? "" : JSON.stringify(result.diagnostics, null, 2)).toBe(true);
    if (!result.ok) {
      return;
    }

    const legend = result.metadata.legend!;
    const lastBand = result.metadata.bands[result.metadata.bands.length - 1];
    expect(legend.entries).toHaveLength(12);
    // Compact horizontal multi-column strip: far shorter than 8 stacked 30px rows (306px+)
    // and spans within the last band's width (capped by MAX_SCENE_WIDTH).
    expect(legend.bounds.height).toBeLessThan(150);
    expect(legend.bounds.width).toBeGreaterThan(300);
    expect(legend.bounds.width).toBeLessThanOrEqual(Math.min(lastBand.bounds.width, MAX_SCENE_WIDTH));

    const legendElements = legend.elementIds.map(
      (id) => result.scene.elements.find((element) => element.id === id)!,
    );
    const palette = resolveSemanticPalette("change-diff");

    // Heading defaults to English.
    const texts = legendElements.filter((element) => element.type === "text").map((element) => element.text);
    expect(texts[0]).toBe("Legend");

    // Edge swatches are arrows (not plain lines) with exact styles.
    const arrows = legendElements.filter((element) => element.type === "arrow");
    expect(arrows).toHaveLength(3);
    expect(arrows.map((arrow) => ({
      strokeColor: arrow.strokeColor,
      strokeWidth: arrow.strokeWidth,
      strokeStyle: arrow.strokeStyle,
      endArrowhead: arrow.endArrowhead,
    }))).toEqual([
      { strokeColor: palette.swimlane.primary, strokeWidth: 2, strokeStyle: "solid", endArrowhead: "arrow" },
      { strokeColor: palette.swimlane.neutral, strokeWidth: 1, strokeStyle: "dashed", endArrowhead: "arrow" },
      { strokeColor: palette.swimlane.accent, strokeWidth: 2, strokeStyle: "dashed", endArrowhead: "arrow" },
    ]);

    // Archetype swatches carry semantic soft tint fills and matching shapes.
    const actorSwatch = legendElements.find((element) => element.type === "ellipse");
    expect(actorSwatch).toMatchObject({
      strokeColor: palette.swimlane.neutral,
      backgroundColor: palette.surface.actor,
      fillStyle: "solid",
    });
    const decisionSwatch = legendElements.find((element) => element.type === "diamond");
    expect(decisionSwatch).toMatchObject({
      strokeColor: palette.swimlane.accent,
      backgroundColor: palette.surface.decision,
      fillStyle: "solid",
    });

    // Artifact swatch is a dashed square-corner rect + inset 1px dog-ear fold line.
    const rects = legendElements.filter((element) => element.type === "rectangle");
    const artifactRect = rects.find(
      (rect) => rect.strokeStyle === "dashed" && rect.backgroundColor === palette.surface.artifact,
    );
    expect(artifactRect).toBeDefined();
    expect(artifactRect!.roundness).toBeNull();
    const dogEar = legendElements.find((element) => element.type === "line");
    expect(dogEar).toBeDefined();
    expect(Number(dogEar!.y)).toBe(Number(artifactRect!.y) + 1);
    expect(Number(dogEar!.x) + Number(dogEar!.width)).toBe(
      Number(artifactRect!.x) + Number(artifactRect!.width) - 1,
    );

    // Agent, step, and all four statuses have solid semantic tint fills.
    const fillColors = new Set(rects.map((rect) => rect.backgroundColor));
    expect(fillColors.has(palette.surface.agent)).toBe(true);
    expect(fillColors.has(palette.surface.default)).toBe(true);
    for (const status of ["added", "changed", "removed", "risk"] as const) {
      const statusRect = rects.find(
        (rect) => rect.strokeColor === palette.status[status] && rect.backgroundColor === palette.statusTint[status],
      );
      expect(statusRect, status).toBeDefined();
      expect(statusRect!.fillStyle).toBe("solid");
    }
  });

  it("localizes legend heading and entries deterministically for locale 'ru'", () => {
    const ruSpec = spec({
      locale: "ru",
      nodes: [
        { id: "request", lane: "operator", stage: "intake", type: "actor", title: "Запрос", status: "added" },
        { id: "check", lane: "workflow", stage: "intake", type: "decision", title: "Проверка", status: "changed" },
        { id: "topic", lane: "workflow", stage: "prepare", type: "step", title: "Тема", status: "removed" },
        { id: "explore", lane: "agents", stage: "run", type: "agent", title: "Агент", status: "risk" },
        { id: "journal", lane: "workflow", stage: "run", type: "artifact", title: "journal.ndjson" },
      ],
      edges: [
        { from: "request", to: "check" },
        { from: "check", to: "topic" },
        { from: "topic", to: "explore" },
        { from: "explore", to: "journal", kind: "provenance" },
        { from: "explore", to: "check", kind: "feedback" },
      ],
    });
    const first = buildBandFlowSpec(ruSpec);
    const second = buildBandFlowSpec(ruSpec);
    expect(first.ok, first.ok ? "" : JSON.stringify(first.diagnostics, null, 2)).toBe(true);
    expect(second.ok, second.ok ? "" : JSON.stringify(second.diagnostics, null, 2)).toBe(true);
    if (!first.ok || !second.ok) {
      return;
    }

    expect(first.scene.toJson()).toBe(second.scene.toJson());
    expect(first.metadata.legend?.entries).toEqual([
      "Внешний актор",
      "Сессия агента",
      "Артефакт",
      "Решение",
      "Шаг",
      "Основной поток",
      "Артефактная связь",
      "Возврат",
      "Добавлено",
      "Изменено",
      "Удалено",
      "Риск",
    ]);

    const legendTexts = first.metadata.legend!.elementIds
      .map((id) => first.scene.elements.find((element) => element.id === id)!)
      .filter((element) => element.type === "text")
      .map((element) => element.text);
    expect(legendTexts[0]).toBe("Легенда");
    expect(legendTexts.slice(1)).toEqual(first.metadata.legend!.entries);
  });

  it("keeps every Russian legend swatch and label inside the frame and non-overlapping on a narrow single-stage final band", () => {
    const narrowRu = spec({
      locale: "ru",
      layout: { maxBandWidth: 800 },
      nodes: [
        { id: "request", lane: "operator", stage: "intake", type: "actor", title: "Запрос", status: "added" },
        { id: "check", lane: "workflow", stage: "intake", type: "decision", title: "Проверка", status: "changed" },
        { id: "topic", lane: "workflow", stage: "prepare", type: "step", title: "Тема", status: "removed" },
        { id: "explore", lane: "agents", stage: "run", type: "agent", title: "Агент", status: "risk" },
        { id: "journal", lane: "workflow", stage: "run", type: "artifact", title: "journal.ndjson" },
      ],
      edges: [
        { from: "request", to: "check" },
        { from: "check", to: "topic" },
        { from: "topic", to: "explore" },
        { from: "explore", to: "journal", kind: "provenance" },
        { from: "explore", to: "check", kind: "feedback" },
      ],
    });
    const built = buildBandFlowSpec(narrowRu);
    expect(built.ok, built.ok ? "" : JSON.stringify(built.diagnostics, null, 2)).toBe(true);
    if (!built.ok) return;

    const lastBand = built.metadata.bands[built.metadata.bands.length - 1];
    expect(lastBand.stageIds).toHaveLength(1);
    const legendIds = built.metadata.legend!.elementIds;
    const legendEls = legendIds.map((id) => built.scene.elements.find((e) => e.id === id)!);
    const frame = legendEls[0];
    const frameBounds = elementBounds(frame);
    // Exclude the dog-ear crease line (which intentionally sits inside the artifact swatch).
    const items = legendEls.slice(1).filter((el) => el.type !== "line");
    const itemBounds = items.map(elementBounds);
    for (const b of itemBounds) {
      expect(b.left).toBeGreaterThanOrEqual(frameBounds.left);
      expect(b.right).toBeLessThanOrEqual(frameBounds.right + 0.5);
      expect(b.top).toBeGreaterThanOrEqual(frameBounds.top);
      expect(b.bottom).toBeLessThanOrEqual(frameBounds.bottom + 0.5);
    }
    for (let i = 0; i < itemBounds.length; i += 1) {
      for (let j = i + 1; j < itemBounds.length; j += 1) {
        const a = itemBounds[i];
        const b = itemBounds[j];
        const overlaps = a.left < b.right - 0.5 && a.right > b.left + 0.5
          && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
        expect(overlaps, `legend items ${i} and ${j} overlap`).toBe(false);
      }
    }
  });
});

describe("buildBandFlowSpec — readability warnings are the model's eyes", () => {
  it("reports a card whose text only fits after being shrunk to the minimum", () => {
    const result = buildBandFlowSpec(spec({
      nodes: [
        {
          id: "request",
          lane: "operator",
          stage: "intake",
          type: "actor",
          title: "Operator request with a title long enough to need shrinking twice over",
        },
        { id: "check", lane: "workflow", stage: "intake", type: "decision", title: "Input check" },
        { id: "explore", lane: "agents", stage: "run", type: "agent", title: "Agent: explore" },
      ],
      edges: [{ from: "request", to: "check" }],
    }));
    if (!result.ok) {
      throw new Error(JSON.stringify(result.diagnostics, null, 2));
    }
    const shrunk = result.diagnostics.find((diagnostic) => diagnostic.code === "TEXT_SHRUNK_TO_MIN");
    expect(shrunk).toBeDefined();
    expect(shrunk!.severity).toBe("warning");
    expect(shrunk!.path).toBe("$.nodes[0]");
    expect(shrunk!.hint).toContain("registry action: fix-spec");
  });

  it("a readability warning never fails the build", () => {
    const result = buildBandFlowSpec(spec());
    if (!result.ok) {
      throw new Error("build failed");
    }
    const warnings = result.diagnostics.filter((diagnostic) => diagnostic.severity === "warning");
    for (const warning of warnings) {
      expect(warning.hint).toContain("registry action:");
    }
    expect(result.ok).toBe(true);
  });

  it("detects collinear antiparallel edge overlaps and stays quiet when Stage 3 routes cleanly", () => {
    const clean = buildBandFlowSpec(spec());
    expect(clean.ok).toBe(true);
    if (!clean.ok) {
      return;
    }
    expect(clean.diagnostics.some((d) => d.code === "COLLINEAR_EDGE_OVERLAP")).toBe(false);

    // With Stage 3's orthogonal router + antiparallel side loops, seal <-> verify
    // no longer overlaps collinearly.
    const antiparallel = buildBandFlowSpec(spec({
      nodes: [
        { id: "request", lane: "operator", stage: "intake", type: "actor", title: "Operator request" },
        { id: "seal", lane: "workflow", stage: "prepare", type: "step", title: "Seal package" },
        { id: "verify", lane: "workflow", stage: "prepare", type: "step", title: "Verify package" },
        { id: "explore", lane: "agents", stage: "run", type: "agent", title: "Agent: explore" },
      ],
      edges: [
        { from: "request", to: "seal", label: "input" },
        { from: "seal", to: "verify", label: "sha256" },
        { from: "verify", to: "seal", kind: "feedback", label: "drift / fail" },
        { from: "verify", to: "explore", label: "verified" },
      ],
    }));
    expect(antiparallel.ok, antiparallel.ok ? "" : JSON.stringify(antiparallel.diagnostics, null, 2)).toBe(true);
    if (!antiparallel.ok) {
      return;
    }
    expect(antiparallel.diagnostics.some((d) => d.code === "COLLINEAR_EDGE_OVERLAP")).toBe(false);

    // The detector itself still flags genuinely overlapping antiparallel segments.
    const overlaps = collinearEdgeOverlaps([
      {
        id: "seal->verify",
        path: "$.edges[1]",
        from: "seal",
        to: "verify",
        points: [[726, 361], [726, 421]],
        elementIds: ["e1"],
        bound: true,
      },
      {
        id: "verify->seal",
        path: "$.edges[2]",
        from: "verify",
        to: "seal",
        points: [[726, 421], [726, 361]],
        elementIds: ["e2"],
        bound: true,
      },
    ]);
    expect(overlaps).toEqual([
      { path: "$.edges[1]", first: "seal->verify", second: "verify->seal" },
    ]);
  });

  it("reports SPARSE_BAND_MATRIX on sparse grids and stays quiet on dense matrices", () => {
    const sparseSpec: BandFlowSpec = {
      template: "flow.band",
      title: "Sparse seven-stage pipeline",
      lanes: [
        { id: "owner", label: "Owner" },
        { id: "ml", label: "ML" },
        { id: "eval", label: "Eval" },
        { id: "engine", label: "Engine" },
      ],
      stages: [
        { id: "s1" },
        { id: "s2" },
        { id: "s3" },
        { id: "s4" },
        { id: "s5" },
        { id: "s6" },
        { id: "s7" },
      ],
      nodes: [
        { id: "n1", lane: "owner", stage: "s1", type: "actor", title: "Contract" },
        { id: "n2", lane: "ml", stage: "s1", type: "artifact", title: "Card" },
        { id: "n3", lane: "ml", stage: "s2", type: "step", title: "Preflight" },
        { id: "n4", lane: "ml", stage: "s3", type: "step", title: "Train" },
        { id: "n5", lane: "eval", stage: "s4", type: "step", title: "Replay" },
        { id: "n6", lane: "eval", stage: "s5", type: "step", title: "Package" },
        { id: "n7", lane: "owner", stage: "s6", type: "decision", title: "Pilot gate" },
        { id: "n8", lane: "engine", stage: "s6", type: "step", title: "Profile" },
        { id: "n9", lane: "engine", stage: "s7", type: "artifact", title: "Proof" },
      ],
      edges: [
        { from: "n1", to: "n2" },
        { from: "n2", to: "n3" },
        { from: "n3", to: "n4" },
        { from: "n4", to: "n5" },
        { from: "n5", to: "n6" },
        { from: "n6", to: "n7" },
        { from: "n7", to: "n8" },
        { from: "n8", to: "n9" },
      ],
    };
    const sparse = buildBandFlowSpec(sparseSpec);
    expect(sparse.ok, sparse.ok ? "" : JSON.stringify(sparse.diagnostics, null, 2)).toBe(true);
    if (!sparse.ok) {
      return;
    }
    const warning = sparse.diagnostics.find((d) => d.code === "SPARSE_BAND_MATRIX");
    expect(warning).toBeDefined();
    expect(warning!.severity).toBe("warning");
    expect(warning!.path).toBe("$");
    expect(warning!.message).toContain("9/28");
    expect(warning!.hint).toContain("sequence.interaction");
    expect(warning!.hint).toContain("registry action: fix-spec");

    for (const fixtureName of ["band_flow_spec.json", "band_review_flow_spec.json"]) {
      const fixture = JSON.parse(
        readFileSync(new URL(`../../fixtures/authoring/${fixtureName}`, import.meta.url), "utf8"),
      );
      const dense = buildBandFlowSpec(fixture, { seed: 42 });
      expect(dense.ok).toBe(true);
      if (dense.ok) {
        expect(dense.diagnostics.some((d) => d.code === "SPARSE_BAND_MATRIX"), fixtureName).toBe(false);
      }
    }
  });

  it("reports LOW_READABILITY_SCALE on wide single-band ribbons and stays quiet on compact bands", () => {
    const wideRibbon: BandFlowSpec = {
      template: "flow.band",
      title: "Wide seven-stage single band",
      layout: { maxBandWidth: 2650 },
      lanes: [
        { id: "owner", label: "Owner" },
        { id: "ml", label: "ML" },
      ],
      stages: Array.from({ length: 7 }, (_, index) => ({ id: `s${index}`, label: `Stage ${index + 1}` })),
      nodes: Array.from({ length: 7 }, (_, index) => ({
        id: `n${index}`,
        lane: index % 2 === 0 ? "owner" : "ml",
        stage: `s${index}`,
        type: "step" as const,
        title: `Stage step ${index + 1}`,
        details: ["bounded detail"],
      })),
      edges: Array.from({ length: 6 }, (_, index) => ({
        from: `n${index}`,
        to: `n${index + 1}`,
      })),
    };
    const wideResult = buildBandFlowSpec(wideRibbon);
    expect(wideResult.ok, wideResult.ok ? "" : JSON.stringify(wideResult.diagnostics, null, 2)).toBe(true);
    if (!wideResult.ok) {
      return;
    }
    const warning = wideResult.diagnostics.find((d) => d.code === "LOW_READABILITY_SCALE");
    expect(warning).toBeDefined();
    expect(warning!.severity).toBe("warning");
    expect(warning!.path).toBe("$");
    expect(warning!.hint).toMatch(/reading zoom/i);
    expect(warning!.hint).toMatch(/fixed width/i);
    expect(warning!.hint).toContain("Lower layout.maxBandWidth");
    expect(warning!.hint).toContain("registry action: split");

    // Wrapping the same ribbon into narrower bands restores readable scale.
    const wrappedResult = buildBandFlowSpec({ ...wideRibbon, layout: { maxBandWidth: 1680 } });
    expect(wrappedResult.ok).toBe(true);
    if (wrappedResult.ok) {
      expect(wrappedResult.diagnostics.some((d) => d.code === "LOW_READABILITY_SCALE")).toBe(false);
    }

    for (const fixtureName of ["band_flow_spec.json", "band_review_flow_spec.json"]) {
      const fixture = JSON.parse(
        readFileSync(new URL(`../../fixtures/authoring/${fixtureName}`, import.meta.url), "utf8"),
      );
      const compact = buildBandFlowSpec(fixture, { seed: 42 });
      expect(compact.ok).toBe(true);
      if (compact.ok) {
        expect(compact.diagnostics.some((d) => d.code === "LOW_READABILITY_SCALE"), fixtureName).toBe(false);
      }
    }
  });

  it("exposes tiny scaled edge labels in LOW_READABILITY_SCALE without false warnings on dense fixtures", () => {
    // 5-stage ribbon (~1812px wide): primary text stays readable (~9.9px >= 9.5px at 1280px),
    // but 11px edge labels scale down to ~7.8px (< 8px) and must trigger LOW_READABILITY_SCALE.
    const fiveStageBase: BandFlowSpec = {
      template: "flow.band",
      title: "Five stage edge-label readability",
      layout: { maxBandWidth: 2400 },
      lanes: [
        { id: "owner", label: "Owner" },
        { id: "ml", label: "ML" },
      ],
      stages: Array.from({ length: 5 }, (_, index) => ({ id: `s${index}`, label: `Stage ${index + 1}` })),
      nodes: Array.from({ length: 5 }, (_, index) => ({
        id: `n${index}`,
        lane: index % 2 === 0 ? "owner" : "ml",
        stage: `s${index}`,
        type: "step" as const,
        title: `Stage step ${index + 1}`,
        details: ["bounded detail"],
      })),
      edges: Array.from({ length: 4 }, (_, index) => ({
        from: `n${index}`,
        to: `n${index + 1}`,
      })),
    };
    const unlabeled = buildBandFlowSpec(fiveStageBase);
    expect(unlabeled.ok).toBe(true);
    if (unlabeled.ok) {
      expect(unlabeled.diagnostics.some((d) => d.code === "LOW_READABILITY_SCALE")).toBe(false);
    }

    const labeled = buildBandFlowSpec({
      ...fiveStageBase,
      edges: fiveStageBase.edges.map((edge, index) => ({ ...edge, label: `handoff ${index + 1}` })),
    });
    expect(labeled.ok).toBe(true);
    if (labeled.ok) {
      const warning = labeled.diagnostics.find((d) => d.code === "LOW_READABILITY_SCALE");
      expect(warning).toBeDefined();
      expect(warning!.message).toContain("edge labels scale to");
      expect(warning!.message).toContain("1280px display width");
      expect(warning!.hint).toContain("registry action: split");
    }

    // Wide 7-stage ribbon with labeled edges reports both primary text and edge label scale.
    const wideLabeled = buildBandFlowSpec({
      template: "flow.band",
      title: "Wide seven-stage labeled ribbon",
      layout: { maxBandWidth: 2650 },
      lanes: [
        { id: "owner", label: "Owner" },
        { id: "ml", label: "ML" },
      ],
      stages: Array.from({ length: 7 }, (_, index) => ({ id: `s${index}`, label: `Stage ${index + 1}` })),
      nodes: Array.from({ length: 7 }, (_, index) => ({
        id: `n${index}`,
        lane: index % 2 === 0 ? "owner" : "ml",
        stage: `s${index}`,
        type: "step" as const,
        title: `Stage step ${index + 1}`,
      })),
      edges: Array.from({ length: 6 }, (_, index) => ({
        from: `n${index}`,
        to: `n${index + 1}`,
        label: `handoff ${index + 1}`,
      })),
    });
    expect(wideLabeled.ok).toBe(true);
    if (wideLabeled.ok) {
      const warning = wideLabeled.diagnostics.find((d) => d.code === "LOW_READABILITY_SCALE");
      expect(warning).toBeDefined();
      expect(warning!.message).toContain("primary text scales to");
      expect(warning!.message).toContain("edge labels scale to");
    }

    // Wide heading/subtitle that governs painted viewport width must also expose tiny edge labels,
    // while an identical short-title control stays quiet (no overestimation from reserved heading box).
    const headingBase: Omit<BandFlowSpec, "title"> = {
      template: "flow.band",
      lanes: [
        { id: "a", label: "Lane A" },
        { id: "b", label: "Lane B" },
      ],
      stages: [
        { id: "s1", label: "Stage 1" },
        { id: "s2", label: "Stage 2" },
      ],
      nodes: [
        { id: "n1", lane: "a", stage: "s1", type: "step", title: "Step 1" },
        { id: "n2", lane: "b", stage: "s2", type: "step", title: "Step 2" },
      ],
      edges: [{ from: "n1", to: "n2", label: "Transfer" }],
    };

    // The SVG margins tip the 72- and 73-character examples just below the floor.
    for (const length of [71, 72, 73, 80]) {
      const result = buildBandFlowSpec({ ...headingBase, title: "W".repeat(length) }, { style: "handwritten" });
      if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
      const fitted = 11 * 1280 / result.scene.renderHtml().artifact.pages[0].width;
      const warning = result.diagnostics.find((d) => d.code === "LOW_READABILITY_SCALE");
      expect(Boolean(warning)).toBe(fitted < 8);
      if (warning) expect(warning.message).toContain(`edge labels scale to ${Number(fitted.toFixed(1))}px`);
    }

    const shortTitle = buildBandFlowSpec({ ...headingBase, title: "Example" }, { style: "handwritten" });
    expect(shortTitle.ok, shortTitle.ok ? "" : JSON.stringify(shortTitle.diagnostics, null, 2)).toBe(true);
    if (shortTitle.ok) {
      expect(shortTitle.diagnostics.some((d) => d.code === "LOW_READABILITY_SCALE")).toBe(false);
    }

    const wideSubtitle = buildBandFlowSpec(
      { ...headingBase, title: "Example", subtitle: "\uFF37".repeat(120) },
      { style: "handwritten" },
    );
    expect(wideSubtitle.ok, wideSubtitle.ok ? "" : JSON.stringify(wideSubtitle.diagnostics, null, 2)).toBe(true);
    if (wideSubtitle.ok) {
      const warning = wideSubtitle.diagnostics.find((d) => d.code === "LOW_READABILITY_SCALE");
      expect(warning).toBeDefined();
      expect(warning!.message).toContain("edge labels scale to");
    }
  });

  it("handles shared-endpoint prefix vs later rejoin, interval tolerance, legend exclusion, and 5/12 sparse formatting", () => {
    // 1. Shared-source fan-out trunk is tolerated only on the continuous shared prefix;
    //    diverging and rejoining a shared corridor later is flagged.
    const mkEdge = (id: string, from: string, to: string, points: [number, number][]) => ({
      id,
      path: `$.edges[${id}]`,
      from,
      to,
      points,
      elementIds: [id],
      bound: true as const,
    });
    const fanOutOnly = collinearEdgeOverlaps([
      mkEdge("e1", "a", "b", [[0, 0], [40, 0], [40, 60]]),
      mkEdge("e2", "a", "c", [[0, 0], [40, 0], [40, -60]]),
    ]);
    expect(fanOutOnly).toEqual([]);

    const divergeThenRejoin = collinearEdgeOverlaps([
      mkEdge("e1", "a", "b", [[0, 0], [30, 0], [30, 40], [100, 40]]),
      mkEdge("e2", "a", "c", [[0, 0], [0, 40], [30, 40], [100, 40]]),
    ]);
    expect(divergeThenRejoin).toHaveLength(1);

    // 2. Tolerance evaluated over the common projected interval (both horizontal & vertical).
    expect(collinearEdgeOverlaps([
      mkEdge("e1", "a", "b", [[0, 0], [10, 2]]),
      mkEdge("e2", "c", "d", [[0, 4], [10, 2]]),
    ])).toEqual([]);
    expect(collinearEdgeOverlaps([
      mkEdge("e1", "a", "b", [[0, 0], [2, 10]]),
      mkEdge("e2", "c", "d", [[4, 0], [2, 10]]),
    ])).toEqual([]);
    expect(collinearEdgeOverlaps([
      mkEdge("e1", "a", "b", [[0, 0], [200, 0]]),
      mkEdge("e2", "c", "d", [[0, 0], [20, 0.8]]),
    ])).toHaveLength(1);
    expect(collinearEdgeOverlaps([
      mkEdge("e1", "a", "b", [[0, 0], [0, 200]]),
      mkEdge("e2", "c", "d", [[0, 0], [0.8, 20]]),
    ])).toHaveLength(1);

    // 3. Legend heading does not alter LOW_READABILITY_SCALE between legend:"auto" and "none".
    const sixStage: BandFlowSpec = {
      template: "flow.band",
      title: "Six stage readability boundary",
      layout: { maxBandWidth: 2400 },
      lanes: [{ id: "a", label: "Lane A" }, { id: "b", label: "Lane B" }],
      stages: Array.from({ length: 6 }, (_, i) => ({ id: `s${i}`, label: `S${i}` })),
      nodes: Array.from({ length: 6 }, (_, i) => ({
        id: `n${i}`,
        lane: i % 2 === 0 ? "a" : "b",
        stage: `s${i}`,
        type: "step" as const,
        title: `Step ${i}`,
      })),
      edges: Array.from({ length: 5 }, (_, i) => ({ from: `n${i}`, to: `n${i + 1}` })),
    };
    const withLegend = buildBandFlowSpec({ ...sixStage, legend: "auto" });
    const withoutLegend = buildBandFlowSpec({ ...sixStage, legend: "none" });
    expect(withLegend.ok && withoutLegend.ok).toBe(true);
    if (withLegend.ok && withoutLegend.ok) {
      expect(withLegend.diagnostics.some((d) => d.code === "LOW_READABILITY_SCALE"))
        .toBe(withoutLegend.diagnostics.some((d) => d.code === "LOW_READABILITY_SCALE"));
    }

    // 4. 5/12 occupancy (41.67%) never prints the contradictory "42%, below 42%".
    const fiveOfTwelve: BandFlowSpec = {
      template: "flow.band",
      title: "Five of twelve boundary",
      lanes: [
        { id: "l1", label: "L1" },
        { id: "l2", label: "L2" },
        { id: "l3", label: "L3" },
        { id: "l4", label: "L4" },
      ],
      stages: [{ id: "s1" }, { id: "s2" }, { id: "s3" }],
      nodes: [
        { id: "n1", lane: "l1", stage: "s1", type: "step", title: "N1" },
        { id: "n2", lane: "l2", stage: "s1", type: "step", title: "N2" },
        { id: "n3", lane: "l3", stage: "s2", type: "step", title: "N3" },
        { id: "n4", lane: "l4", stage: "s3", type: "step", title: "N4" },
        { id: "n5", lane: "l2", stage: "s3", type: "step", title: "N5" },
      ],
      edges: [{ from: "n1", to: "n2" }],
    };
    const boundary = buildBandFlowSpec(fiveOfTwelve);
    expect(boundary.ok).toBe(true);
    if (boundary.ok) {
      const sparse = boundary.diagnostics.find((d) => d.code === "SPARSE_BAND_MATRIX");
      expect(sparse).toBeDefined();
      expect(sparse!.message).toContain("5/12");
      expect(sparse!.message).toContain("41.7%");
      expect(sparse!.message).not.toContain("(42%, below 42%)");
    }
  });
});

describe("diagnostics registry (A7)", () => {
  it("every code carries a level, a rationale and exactly one action", () => {
    expect(Object.keys(BAND_DIAGNOSTIC_REGISTRY)).toEqual(expect.arrayContaining([
      "collinear-edge-overlap",
      "sparse-band-matrix",
      "low-readability-scale",
    ]));
    for (const [code, policy] of Object.entries(BAND_DIAGNOSTIC_REGISTRY)) {
      expect(policy.rationale.length, code).toBeGreaterThan(20);
      expect(["fix-spec", "accept", "split", "escalate"]).toContain(policy.action);
      expect(["error", "warning"]).toContain(policy.severity);
    }
  });

  it("errors collapse to one code while every warning keeps its own", () => {
    expect(diagnosticCodeFor("block-overlap")).toBe("GEOMETRY_ERROR");
    expect(diagnosticCodeFor("arrow-through-block")).toBe("GEOMETRY_ERROR");
    expect(diagnosticCodeFor("aspect-ratio")).toBe("ASPECT_RATIO");
    expect(diagnosticCodeFor("edge-through-node")).toBe("EDGE_THROUGH_NODE");
    expect(diagnosticCodeFor("edge-crossings")).toBe("EDGE_CROSSINGS");
    expect(diagnosticCodeFor("text-shrunk-to-min")).toBe("TEXT_SHRUNK_TO_MIN");
    expect(diagnosticCodeFor("label-overlap")).toBe("LABEL_OVERLAP");
    expect(diagnosticCodeFor("collinear-edge-overlap")).toBe("COLLINEAR_EDGE_OVERLAP");
    expect(diagnosticCodeFor("sparse-band-matrix")).toBe("SPARSE_BAND_MATRIX");
    expect(diagnosticCodeFor("low-readability-scale")).toBe("LOW_READABILITY_SCALE");
  });
});

describe("buildBandFlowSpec — width gates (E4)", () => {
  it("keeps DEFAULT_MAX_BAND_WIDTH at 2400", () => {
    expect(DEFAULT_MAX_BAND_WIDTH).toBe(2400);
  });
  it("rejects a scene wider than the hard maximum", () => {
    const wide = spec({
      layout: { maxBandWidth: 2700 },
      stages: Array.from({ length: 8 }, (_, index) => ({ id: `s${index}` })),
      nodes: Array.from({ length: 8 }, (_, index) => ({
        id: `n${index}`,
        lane: index % 2 === 0 ? "operator" : "workflow",
        stage: `s${index}`,
        type: "step" as const,
        title: `Step ${index}`,
      })).concat([
        { id: "agent", lane: "agents", stage: "s0", type: "step" as const, title: "Agent" },
      ]),
      edges: [],
    });
    const result = buildBandFlowSpec(wide);
    // Eight stages at the widest ceiling wrap into bands; the gate proves the drawn
    // scene, not the plan, stays inside the maximum.
    if (result.ok) {
      expect(result.scene.bounds().width).toBeLessThanOrEqual(2700);
      return;
    }
    expect(result.diagnostics.some((diagnostic) => diagnostic.code === "GEOMETRY_ERROR")).toBe(true);
  });
});
