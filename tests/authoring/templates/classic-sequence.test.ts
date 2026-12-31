import { describe, expect, it } from "vitest";
import { buildDiagramSpec, inspectSceneQuality, validateDiagramSpec, type SequenceInteractionSpec } from "../../../src/index.js";

const trace: SequenceInteractionSpec = {
  template: "sequence.interaction",
  presentation: "classic",
  title: "Sequence · Reserving a seat",
  participants: [
    { id: "client", name: "Client" },
    { id: "api", name: "Reservation API" },
    { id: "stock", name: "Inventory" },
  ],
  messages: [
    { id: "reserve", from: "client", to: "api", label: "Reserve seat" },
    { id: "check", from: "api", to: "api", label: "Check request" },
    { id: "hold", from: "api", to: "stock", label: "[valid] Hold seat" },
    { id: "token", from: "stock", to: "api", label: "Hold token", kind: "return" },
    { id: "number", from: "api", to: "client", label: "Reservation number", kind: "return" },
    { id: "notify", from: "stock", to: "client", label: "Publish availability", kind: "async" },
  ],
  phases: [
    { id: "book", beforeMessage: "reserve", label: "Booking" },
    { id: "publish", beforeMessage: "notify", label: "Availability updates" },
  ],
};

function build(spec = trace, style: "default" | "handwritten" = "default") {
  const result = buildDiagramSpec(spec, { style });
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return result;
}

describe("classic sequence presentation", () => {
  it("uses text, lines and tips that still distinguish messages without color", () => {
    const { scene, metadata } = build();
    expect(metadata.presentation).toBe("classic");
    const { elements } = scene.toObject();
    const text = elements.filter((e) => e.type === "text");
    expect(text.every((e) => e.fontFamily === 2)).toBe(true);
    expect(elements.every((e) => e.roughness === 0)).toBe(true);
    expect(text.map((e) => e.text).join(" ")).toMatch(/call.*return.*async/is);
    expect(elements.filter((e) => e.type === "arrow")).toHaveLength(trace.messages.length);
    const element = (id: string) => elements.find((e) => e.id === id)!;
    expect(metadata.participants[0].bounds.width).toBeLessThan(metadata.participants[1].bounds.width);
    for (const { lifeline, bounds } of metadata.participants) {
      expect(element(lifeline.elementId)).toMatchObject({ strokeStyle: "dashed", y: bounds.bottom });
      expect(bounds.width).toBeLessThan(220);
    }
    for (const [i, message] of metadata.messages.entries()) {
      const { from, to, kind = "call", label } = trace.messages[i];
      expect(message).toMatchObject({ from, to, label, kind });
      const [arrow, caption] = message.elementIds.map(element);
      expect(arrow).toMatchObject({
        type: "arrow", endArrowhead: kind === "async" ? "arrow" : "triangle",
        strokeStyle: kind === "return" ? "dashed" : "solid",
      });
      expect(caption.text).toBe(`${i + 1}. ${label}`);
      expect(message.elementIds).toHaveLength(2);
      expect(caption.fontSize).toBeGreaterThanOrEqual(14);
      const [first, last] = [message.points[0], message.points.at(-1)!];
      expect(first[0]).toBe(metadata.participants.find((p) => p.id === from)!.bounds.centerX);
      expect(last[0]).toBe(metadata.participants.find((p) => p.id === to)!.bounds.centerX);
      if (from === to) expect(last[1]).toBeGreaterThan(first[1]);
      if (i) expect(first[1]).toBeGreaterThan(metadata.messages[i - 1].points.at(-1)![1]);
      for (const { bounds } of metadata.participants) {
        expect(bounds.centerX <= message.labelBounds.left || bounds.centerX >= message.labelBounds.right).toBe(true);
      }
    }
    for (const phase of metadata.phases!) {
      expect(phase.bounds.bottom).toBeLessThan(metadata.messages.find((m) => m.id === phase.beforeMessage)!.labelBounds.top);
    }
  });

  it("retains filled and open tips in standalone SVG and propagates readability checks", () => {
    const { scene } = build();
    const { artifact, diagnostics } = scene.renderHtml();
    expect(diagnostics).toEqual([]);
    const { svg } = artifact.pages[0];
    const tips = svg.match(/<path [^>]*data-ld-arrowhead="end"[^>]*>/g) ?? [];
    expect(tips).toHaveLength(trace.messages.length);
    expect(tips.filter(tip => tip.includes('fill="none"'))).toHaveLength(1);
    expect(svg).toContain("[valid] Hold seat");
    expect(svg).toContain("Vertical dashes = lifeline");
    for (const input of [scene, scene.toObject(), scene.toSnapshot()]) {
      const report = inspectSceneQuality(input, { targetDisplayWidth: 320 });
      expect(report.findings).toContainEqual(expect.objectContaining({
        code: "EFFECTIVE_READABILITY_FLOOR", severity: "fail",
        details: expect.objectContaining({ effectiveMessageFont: expect.any(Number) }),
      }));
    }
  });

  it("keeps the key out of the node word budget without hiding long labels", () => {
    const { scene } = build();
    const findings = (input: Parameters<typeof inspectSceneQuality>[0] = scene) =>
      inspectSceneQuality(input).findings.map(({ code }) => code);
    expect(findings()).not.toContain("LABEL_WORD_BUDGET");
    expect(findings(JSON.parse(scene.toJson()))).not.toContain("LABEL_WORD_BUDGET");
    const callLess = build({
      ...trace,
      messages: [
        { id: "r1", from: "api", to: "client", label: "Status payload", kind: "return" },
        { id: "a1", from: "stock", to: "client", label: "Publish event", kind: "async" },
      ],
      phases: [],
    });
    expect(findings(JSON.parse(callLess.scene.toJson()))).not.toContain("LABEL_WORD_BUDGET");
    scene.text(10, scene.bounds().bottom + 30, "An extra long and repetitive label that should still be reviewed", { size: 16 });
    expect(findings()).toContain("LABEL_WORD_BUDGET");
    expect(findings(JSON.parse(scene.toJson()))).toContain("LABEL_WORD_BUDGET");
  });

  it("honors handwritten style without changing arrow meanings", () => {
    const { scene } = build(trace, "handwritten");
    expect(scene.elements.filter((e) => e.type === "text").every((e) => e.fontFamily === 5)).toBe(true);
    expect(scene.elements.filter((e) => e.type === "arrow").map((e) => e.endArrowhead))
      .toEqual(["triangle", "triangle", "triangle", "triangle", "triangle", "arrow"]);
  });

  it("retains the original layout when the presentation is omitted", () => {
    const { presentation, ...original } = trace;
    const { scene, metadata } = build({ ...original, messages: trace.messages.slice(0, 5), phases: [] });
    expect(metadata).not.toHaveProperty("presentation");
    expect(metadata.participants[0].bounds.width).toBe(280);
    expect(scene.elements.filter((e) => e.type === "arrow").every((e) => e.endArrowhead === "arrow")).toBe(true);
    expect(scene.elements.filter((e) => e.type === "text").every((e) => e.fontFamily === 5)).toBe(true);
  });

  it("rejects unsupported branching instead of drawing a false total order", () => {
    const invalid = buildDiagramSpec({ ...trace, alt: [{ when: "valid", messages: ["hold"] }] });
    expect(invalid.ok).toBe(false);
    expect(invalid.diagnostics).toContainEqual(expect.objectContaining({ code: "UNKNOWN_FIELD", path: "$.alt" }));
    expect(invalid).not.toHaveProperty("scene");
  });

  it("rejects unknown presentations and message kinds at their source", () => {
    const validation = validateDiagramSpec({ ...trace, presentation: "ink",
      messages: [{ ...trace.messages[0], kind: "event" }] });
    expect(validation.ok).toBe(false);
    expect(validation.diagnostics.map(({ path }) => path)).toEqual(expect.arrayContaining(["$.presentation", "$.messages[0].kind"]));
  });
});
