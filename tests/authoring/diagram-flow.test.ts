import { describe, expect, it } from "vitest";
import { AssetRegistry, Colors, Scene, diagram } from "../../src/index.js";
import { elementBounds } from "../../src/authoring/bounds.js";

describe("diagram.flow GraphSpec API", () => {
  it("builds a long-named two-row flow from named nodes, rows, notes, edges, and overrides", () => {
    const scene = new Scene({ seed: 20260629, assetRegistry: AssetRegistry.bundled() });
    const g = diagram.flow(scene, {
      title: "Document publishing - one release pass",
      subtitle: "Style check first, then optional editorial review for PUBLISH requests.",
      theme: diagram.theme({
        base: "mono-blue",
        accents: { risk: "#b45309", changed: "#7c3aed" },
      }),
      defaults: {
        node: { width: 300, strict: true },
        edge: { label: { width: 160, maxLines: 2, overflow: "ellipsis" } },
        layout: { preset: "two-row-flow", columnGap: 84, rowGap: 104 },
      },
    });

    g.node("draftStore", { title: "DraftStore", bullets: ["per author / folder"] });
    g.node("styleLintRunner", { title: "StyleLintRunner", bullets: ["async_check", "spelling pass"] });
    g.node("lintReport", { title: "collect_lint_report", bullets: ["issues -> report"] });
    g.node("publishRequest", { title: "PublishRequest", bullets: ["PUBLISH or HOLD", "target site"] });
    g.node("publishDocument", {
      title: "publish_document_with_optional_review",
      role: "changed",
      bullets: ["PUBLISH -> queue review", "max_pages_per_batch"],
    });
    g.node("siteDeploymentGateway", {
      title: "SiteDeploymentGateway",
      role: "risk",
      bullets: ["single deployer", "cache purge"],
    });

    g.row("check", ["draftStore", "styleLintRunner", "lintReport"]);
    g.row("release", ["siteDeploymentGateway", "publishDocument", "publishRequest"]);
    g.edge("draftStore", "styleLintRunner", { label: "drafts" });
    g.edge("styleLintRunner", "lintReport", { label: "async check" });
    g.edge("lintReport", "publishRequest", { label: "report input", direction: "top-down" });
    g.edge("publishRequest", "publishDocument", { label: "PUBLISH request", direction: "right-to-left" });
    g.edge("publishDocument", "siteDeploymentGateway", {
      label: "deploy",
      kind: "risk",
      direction: "right-to-left",
    });
    g.note("publishOnly", {
      title: "PUBLISH-only",
      bullets: ["HOLD stays in the draft store", "pages over limit -> split"],
      width: 300,
    }).attachTo("publishDocument", { side: "bottom", dx: 36 });
    g.note("auditTrail", {
      title: "audit trail",
      bullets: ["review id in DeployRecord.meta", "lint run status"],
      width: 290,
    }).attachTo("siteDeploymentGateway", { side: "bottom", dx: -36 });
    g.annotation("annotation", {
      items: [
        { text: "normal flow", role: "default" },
        { text: "changed integration", role: "changed" },
        { text: "deployment", role: "risk" },
        { text: "notes and audit", role: "note" },
      ],
    });
    g.applyOverrides({
      nodes: {
        publishDocument: { width: 340 },
        auditTrail: { dy: 12 },
      },
      edges: {
        "publishDocument->siteDeploymentGateway": {
          labelOffset: { dx: -12 },
        },
      },
    });

    const result = g.layout();
    const health = g.assertHealthy();

    expect(health.ok).toBe(true);
    expect(result.validation.errors).toHaveLength(0);
    expect(Object.keys(result.nodes)).toEqual([
      "draftStore",
      "styleLintRunner",
      "lintReport",
      "siteDeploymentGateway",
      "publishDocument",
      "publishRequest",
    ]);
    expect(Object.keys(result.notes)).toEqual(["publishOnly", "auditTrail", "annotation"]);
    expect(result.noteConnectors).toHaveLength(2);
    expect(result.nodes.publishDocument.bounds.width).toBe(340);
    expect(result.notes.annotation.bounds.left).toBeGreaterThan(result.notes.auditTrail.bounds.left);
    expect(result.notes.annotation.bounds.width).toBeLessThanOrEqual(190);
    expect(result.notes.annotation.bounds.height).toBeLessThanOrEqual(110);
    expect(result.notes.publishOnly.block.elements.filter((element) => element.type === "line")).toHaveLength(3);
    expect(result.notes.auditTrail.block.elements.filter((element) => element.type === "line")).toHaveLength(3);
    expect(result.notes.annotation.block.elements.some((element) => element.type === "line")).toBe(false);
    expect(result.edges.map((edge) => edge.id)).toContain("publishDocument->siteDeploymentGateway");
    expect(scene.elements.some((element) => element.type === "text" && String(element.text).includes("PUBLISH"))).toBe(true);
    expect(scene.elements.some((element) => element.type === "text" && String(element.text).includes(" - normal flow"))).toBe(false);
    expect(scene.elements.some((element) => element.type === "text" && element.text === "normal flow" && element.strokeColor === Colors.default)).toBe(true);
    expect(scene.elements.some((element) => element.type === "text" && element.text === "changed integration" && element.strokeColor === Colors.changed)).toBe(true);
    expect(scene.elements.some((element) => element.type === "text" && element.text === "deployment" && element.strokeColor === Colors.risk)).toBe(true);
    expect(scene.elements.some((element) => element.type === "text" && element.text === "normal flow" && element.fontSize === 11)).toBe(true);
  });

  it("accepts a data-only GraphSpec and auto-splits two-row-flow nodes", () => {
    const scene = new Scene({ seed: 20260630 });
    const result = diagram.flow(scene, {
      defaults: {
        node: { width: 260 },
        layout: { preset: "two-row-flow", columnGap: 64, rowGap: 84 },
      },
      nodes: {
        a: { title: "Source", bullets: ["input"] },
        b: { title: "Transform", bullets: ["normalize"] },
        c: { title: "Validate", bullets: ["risk gate"] },
        d: { title: "Sink", bullets: ["output"] },
      },
      edges: [
        { from: "a", to: "b", label: "feed" },
        { from: "b", to: "c", label: "check" },
        { from: "c", to: "d", label: "write" },
      ],
      notes: {
        n1: { title: "note", bullets: ["attached by id"], attachTo: "c", side: "right" },
      },
    }).layout();

    expect(result.validation.ok).toBe(true);
    expect(Object.keys(result.nodes)).toEqual(["a", "b", "c", "d"]);
    expect(result.nodes.c.bounds.top).toBeGreaterThan(result.nodes.a.bounds.bottom);
    expect(result.notes.n1.bounds.left).toBeGreaterThan(result.nodes.c.bounds.right);
    expect(result.noteConnectors).toHaveLength(1);
    expect(result.edges).toHaveLength(3);
  });

  it("keeps short annotation rows single-line and uses a compact frame", () => {
    const scene = new Scene({ seed: 20260701 });
    const result = diagram.flow(scene, {
      nodes: {
        source: { title: "Source", bullets: ["small node"] },
      },
      annotations: {
        annotation: {
          title: "legend",
          items: [
            { text: "normal flow", role: "default" },
            { text: "changed path", role: "changed" },
          ],
        },
      },
    }).layout();

    const annotation = result.notes.annotation;
    const rowTexts = annotation.texts
      .map((element) => String(element.text ?? ""))
      .filter((text) => text !== "legend");

    expect(result.validation.ok).toBe(true);
    expect(annotation.bounds.width).toBeLessThan(190);
    expect(rowTexts).toEqual(["normal flow", "changed path"]);
    expect(rowTexts.some((text) => text.includes("\n"))).toBe(false);
    for (const text of annotation.texts) {
      const bounds = elementBounds(text);
      expect(bounds.right).toBeLessThanOrEqual(annotation.bounds.right + 1);
      expect(bounds.bottom).toBeLessThanOrEqual(annotation.bounds.bottom + 1);
    }
  });

  it("wraps long annotation rows and grows height without escaping the frame", () => {
    const scene = new Scene({ seed: 20260702 });
    const result = diagram.flow(scene, {
      defaults: { layout: { strictNoOverlap: false } },
      nodes: {
        source: { title: "Source", bullets: ["small node"] },
      },
      annotations: {
        annotation: {
          title: "review",
          maxWidth: 180,
          items: [
            {
              text: "HOLD requests stay in the draft store while PUBLISH review keeps the audit trail attached",
              role: "note",
            },
          ],
        },
      },
    }).layout();

    const annotation = result.notes.annotation;
    const longRow = annotation.texts.find((element) => String(element.text ?? "").includes("HOLD"));

    expect(result.validation.errors).toHaveLength(0);
    expect(annotation.bounds.width).toBeLessThanOrEqual(180);
    expect(annotation.bounds.height).toBeGreaterThan(70);
    expect(String(longRow?.text ?? "")).toContain("\n");
    for (const text of annotation.texts) {
      const bounds = elementBounds(text);
      expect(bounds.left).toBeGreaterThanOrEqual(annotation.bounds.left - 1);
      expect(bounds.right).toBeLessThanOrEqual(annotation.bounds.right + 1);
      expect(bounds.bottom).toBeLessThanOrEqual(annotation.bounds.bottom + 1);
    }
  });

  it("honors explicit annotation width", () => {
    const scene = new Scene({ seed: 20260703 });
    const result = diagram.flow(scene, {
      nodes: {
        source: { title: "Source", bullets: ["small node"] },
      },
      annotations: {
        annotation: {
          width: 260,
          items: ["explicit width"],
        },
      },
    }).layout();

    expect(result.validation.ok).toBe(true);
    expect(result.notes.annotation.bounds.width).toBe(260);
  });

  it("throws a strict error when annotation content cannot fit the max height", () => {
    const scene = new Scene({ seed: 20260704 });
    const g = diagram.flow(scene, {
      nodes: {
        source: { title: "Source", bullets: ["small node"] },
      },
      annotations: {
        annotation: {
          maxWidth: 140,
          maxHeight: 40,
          strict: true,
          items: [
            "this intentionally long annotation must wrap into more rows than the strict height allows",
          ],
        },
      },
    });

    expect(() => g.layout()).toThrowError(/annotation/);
  });

  it("uses consistent handwritten metrics when measuring and placing edge labels", () => {
    const scene = new Scene({ style: "handwritten", seed: 20260705 });
    const result = diagram.flow(scene, {
      defaults: {
        edge: { label: { width: 145, maxLines: 2 } },
      },
      nodes: {
        a: { title: "Billing", bullets: ["creates invoice"] },
        b: { title: "Ledger", bullets: ["records entry"] },
      },
      edges: [
        { from: "a", to: "b", label: "Billing service status" },
      ],
    }).layout();

    expect(result.validation.ok).toBe(true);
    const labelElement = result.edgeLabels[0];
    expect(labelElement).toBeTruthy();
    expect(String(labelElement.text)).toBe("Billing service status");
    const labelBounds = elementBounds(labelElement);
    const cardTop = Math.min(result.nodes.a.bounds.top, result.nodes.b.bounds.top);
    expect(cardTop - labelBounds.bottom).toBeCloseTo(18, 5);
  });
});
