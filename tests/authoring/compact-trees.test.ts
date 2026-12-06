import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AssetRegistry,
  Scene,
  SCENE_EPOCH,
  inspectSceneQuality,
  layout,
  writeTreeSpecDiagram,
} from "../../src/index.js";

const SAMPLE_ROOT: layout.TreeNodeSpec = {
  id: "ship",
  title: "Ship billing v2",
  iconId: "model_deployment",
  note: "Target: Q3 cutover",
  children: [
    {
      id: "migrate",
      title: "Migrate payment data",
      iconId: "etl_pipeline_dag",
      note: "Zero-downtime dual write",
      children: [
        { id: "backfill", title: "Backfill invoice records", iconId: "audit_log", note: "2.4M rows · batch", status: "done" },
        { id: "ledger", title: "Verify ledger totals", iconId: "compliance_scale", note: "0.00 diff vs v1", status: "done" },
        { id: "tax", title: "Reconcile tax rates", iconId: "signal_quality_magnifier", note: "EU VAT + US rules", status: "active" },
      ],
    },
    {
      id: "harden",
      title: "Harden checkout flow",
      iconId: "guardrails",
      note: "99.95% payment SLA",
      children: [
        { id: "webhooks", title: "Retry failed webhooks", iconId: "model_refresh", note: "5 attempts · backoff", status: "done" },
        { id: "dups", title: "Guard duplicate charges", iconId: "kill_switch", note: "Idempotency key", status: "active" },
        { id: "throttle", title: "Throttle burst traffic", iconId: "optimization_sliders", note: "Cap 2k req/s", status: "queued" },
      ],
    },
    {
      id: "rollout",
      title: "Roll out safely",
      iconId: "agent_planner",
      note: "Staged traffic ramp",
      children: [
        { id: "canary", title: "Enable 5% canary", iconId: "experiment_flask", note: "24h soak · US-East", status: "queued" },
        { id: "budget", title: "Watch error budget", iconId: "monitoring_dashboard", note: "Alert burn > 2x", status: "queued" },
        { id: "rollback", title: "Keep instant rollback", iconId: "rollback_version", note: "Flag < 30s flip", status: "queued" },
      ],
    },
  ],
};

function stripIconsAndNotes(node: layout.TreeNodeSpec): layout.TreeNodeSpec {
  return {
    id: node.id,
    title: node.title,
    status: node.status,
    children: node.children?.map(stripIconsAndNotes),
  };
}

describe("compact tree layouts and quality checks", () => {
  it("defaults iconless horizontalTree to open-leaf without requiring iconId", () => {
    const scene = new Scene({ style: "handwritten", seed: 11, now: SCENE_EPOCH });
    const diagram = layout.horizontalTree(scene, { root: stripIconsAndNotes(SAMPLE_ROOT) }, { x: 24, y: 24 });

    expect(Object.keys(diagram.nodes)).toHaveLength(13);
    // Open leaves use a dot + text (no rectangle frame)
    expect(diagram.nodes.backfill.elements.some((e) => e.type === "rectangle")).toBe(false);
    expect(diagram.nodes.backfill.elements.some((e) => e.type === "ellipse")).toBe(true);
    // Branches remain framed pills with uniform column width
    expect(diagram.nodes.migrate.elements.some((e) => e.type === "rectangle")).toBe(true);
    expect(diagram.nodes.migrate.bounds.width).toBeCloseTo(diagram.nodes.rollout.bounds.width);

    const report = inspectSceneQuality(scene, { nodeCount: 13 });
    expect(report.ok).toBe(true);
    expect(report.score).toBeGreaterThanOrEqual(90);
    expect(diagram.bounds.width * diagram.bounds.height).toBeLessThan(450_000);
  });

  it("supports leafStyle: 'pill' and optional inline SVG icons in compact horizontal trees", () => {
    const scene = new Scene({
      style: "handwritten",
      seed: 12,
      now: SCENE_EPOCH,
      assetRegistry: AssetRegistry.bundled(),
    });
    const diagram = layout.horizontalTree(
      scene,
      { root: SAMPLE_ROOT },
      { x: 24, y: 24, nodeStyle: "open-leaf", leafStyle: "pill", icons: "branches" },
    );

    expect(diagram.nodes.backfill.elements.some((e) => e.type === "rectangle")).toBe(true);
    // Branch icons placed, leaf icons omitted under icons: "branches"
    expect(diagram.nodes.ship.elements.some((e) => e.type === "image")).toBe(true);
    expect(diagram.nodes.migrate.elements.some((e) => e.type === "image")).toBe(true);
    expect(diagram.nodes.backfill.elements.some((e) => e.type === "image")).toBe(false);
    expect(diagram.nodes.backfill.bounds.height).toBeLessThanOrEqual(42);
  });

  it("renders redesigned slim-card nodes with top-left icon spanning title and note", () => {
    const scene = new Scene({
      style: "handwritten",
      seed: 13,
      now: SCENE_EPOCH,
      assetRegistry: AssetRegistry.bundled(),
    });
    const diagram = layout.horizontalTree(
      scene,
      { root: SAMPLE_ROOT },
      { x: 24, y: 24, nodeStyle: "slim-card" },
    );

    expect(diagram.nodes.backfill.bounds.height).toBeLessThanOrEqual(66);
    expect(diagram.nodes.backfill.elements.some((e) => e.type === "image")).toBe(true);
    // Icon sits to the left of both title and note
    const img = diagram.nodes.backfill.elements.find((e) => e.type === "image")!;
    const texts = diagram.nodes.backfill.elements.filter((e) => e.type === "text");
    expect(texts).toHaveLength(2);
    expect(Number(img.x)).toBeLessThan(Number(texts[0].x));
    expect(Number(img.x)).toBeLessThan(Number(texts[1].x));

    const report = inspectSceneQuality(scene, { nodeCount: 13, annotatedCards: true });
    expect(report.ok).toBe(true);
    expect(report.metrics.redundantDescriptionPairs).toBe(0);
  });

  it("lays out top-down wbsTree with hanging leaf spines and bottom-corridor secondary edge", () => {
    const scene = new Scene({ style: "handwritten", seed: 14, now: SCENE_EPOCH });
    const diagram = layout.wbsTree(scene, {
      root: stripIconsAndNotes(SAMPLE_ROOT),
      secondaryEdges: [{ from: "ledger", to: "canary", label: "before canary" }],
    }, { x: 24, y: 24 });

    expect(Object.keys(diagram.nodes)).toHaveLength(13);
    // Depth-1 branches sit in one horizontal row below root
    expect(diagram.nodes.migrate.bounds.top).toBeCloseTo(diagram.nodes.harden.bounds.top);
    expect(diagram.nodes.harden.bounds.top).toBeCloseTo(diagram.nodes.rollout.bounds.top);
    expect(diagram.nodes.migrate.bounds.top).toBeGreaterThan(diagram.nodes.ship.bounds.bottom);
    // Leaves stack vertically under their parent branch
    expect(diagram.nodes.ledger.bounds.top).toBeGreaterThan(diagram.nodes.backfill.bounds.bottom);
    expect(diagram.nodes.ledger.bounds.left).toBeCloseTo(diagram.nodes.backfill.bounds.left);
    expect(diagram.secondaryEdges).toHaveLength(1);
    expect(diagram.secondaryEdges[0].label).toBeDefined();
  });

  it("lays out narrow indentedTaskTree with native status glyphs and progress rollups", () => {
    const scene = new Scene({ style: "handwritten", seed: 15, now: SCENE_EPOCH });
    const diagram = layout.indentedTaskTree(scene, { root: stripIconsAndNotes(SAMPLE_ROOT) }, { x: 24, y: 24 });

    expect(Object.keys(diagram.nodes)).toHaveLength(13);
    expect(diagram.bounds.width).toBeLessThanOrEqual(700);
    // No raster images — pure native vector glyphs
    expect(scene.elements.some((e) => e.type === "image")).toBe(false);
    const texts = scene.elements.filter((e) => e.type === "text").map((e) => String(e.text));
    expect(texts).toContain("3/9 done");
    expect(texts).toContain("2/3");

    const report = inspectSceneQuality(scene, { nodeCount: 13 });
    expect(report.ok).toBe(true);
    expect(report.score).toBeGreaterThanOrEqual(90);
  });

  it("supports iconless open-leaf, wbs-tree, and indented-task-tree in writeTreeSpecDiagram", () => {
    const tmp = mkdtempSync(join(tmpdir(), "locus-draw-compact-tree-"));
    for (const family of ["horizontal-tree", "wbs-tree", "indented-task-tree"] as const) {
      const out = join(tmp, `${family}.excalidraw`);
      const res = writeTreeSpecDiagram({
        title: `Test ${family}`,
        layout: family,
        root: stripIconsAndNotes(SAMPLE_ROOT),
      }, out);
      expect(res.layout).toBe(family);
      expect(res.elements).toBeGreaterThan(20);
      const parsed = JSON.parse(readFileSync(out, "utf8")) as { type: string };
      expect(parsed.type).toBe("excalidraw");
    }
  });

  it("flags redundant descriptions and bloated cards via inspectSceneQuality", () => {
    const scene = new Scene({
      style: "handwritten",
      seed: 16,
      now: SCENE_EPOCH,
      assetRegistry: AssetRegistry.bundled(),
    });
    layout.horizontalTree(scene, {
      root: {
        id: "root",
        title: "Ship billing v2",
        iconId: "model_deployment",
        bullets: ["Ship billing v2 release"],
        children: [
          {
            id: "a",
            title: "Backfill invoice records",
            iconId: "audit_log",
            bullets: ["Backfill past invoice records"],
          },
          {
            id: "b",
            title: "Verify ledger totals",
            iconId: "compliance_scale",
            bullets: ["Verify ledger totals match"],
          },
          {
            id: "c",
            title: "Reconcile tax rates",
            iconId: "signal_quality_magnifier",
            bullets: ["Reconcile tax rate calculations"],
          },
        ],
      },
    }, { x: 24, y: 24, nodeStyle: "card", nodeWidth: 360, nodeHeight: 120 });

    const report = inspectSceneQuality(scene, { nodeCount: 4 });
    expect(report.ok).toBe(false);
    expect(report.findings.some((f) => f.code === "DESCRIPTION_REPEATS_TITLE")).toBe(true);
    expect(report.findings.some((f) => f.code === "AREA_PER_NODE")).toBe(true);
  });
});
