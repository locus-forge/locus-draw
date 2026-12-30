// flow.band W2: layout compiler for `flow.band` — measurement, band wrapping, placement.
// Contract: docs/system-design/flow-band/flow-band.md (revision 1.1) — S8, S10,
// R3, A8 (a)-(e), A6.
import { describe, expect, it } from "vitest";
import { AssetRegistry } from "../../../src/assets/registry.js";
import { elementBounds } from "../../../src/authoring/bounds.js";
import { SCENE_EPOCH, Scene } from "../../../src/authoring/scene.js";
import { BandFlowSpec, validateBandFlowSpec } from "../../../src/authoring/templates/band/schema.js";
import { renderBandLayout } from "../../../src/authoring/templates/band/render.js";

function spec(overrides: Partial<BandFlowSpec> = {}): BandFlowSpec {
  return {
    template: "flow.band",
    title: "LIVE smoke workflow",
    lanes: [
      { id: "operator", label: "OPERATOR" },
      { id: "workflow", label: "WORKFLOW", sublabel: "orchestration and checks" },
      { id: "agents", label: "FULL AGENT SESSIONS" },
    ],
    stages: [{ id: "intake" }, { id: "prepare" }, { id: "run" }],
    nodes: [
      { id: "request", lane: "operator", stage: "intake", type: "actor", title: "Operator request" },
      { id: "check", lane: "workflow", stage: "intake", type: "decision", title: "Input check" },
      { id: "topic", lane: "workflow", stage: "prepare", type: "step", title: "Use supplied topic" },
      { id: "explore", lane: "agents", stage: "run", type: "agent", title: "Agent: explore" },
      { id: "journal", lane: "workflow", stage: "run", type: "artifact", title: "journal.ndjson" },
    ],
    edges: [
      { from: "request", to: "check" },
      { from: "check", to: "topic" },
      { from: "topic", to: "explore" },
    ],
    ...overrides,
  };
}

function render(input: BandFlowSpec) {
  const validation = validateBandFlowSpec(input);
  expect(validation.ok, JSON.stringify(validation.ok ? [] : validation.diagnostics)).toBe(true);
  if (!validation.ok) {
    throw new Error("spec rejected");
  }
  const scene = new Scene({ seed: 42, now: SCENE_EPOCH, assetRegistry: null });
  const result = renderBandLayout(scene, validation.value);
  return { scene, result };
}

describe("renderBandLayout — placement and metadata", () => {
  it("places every node and reports its band, bounds and elements (R2/R3)", () => {
    const { result } = render(spec());
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const { metadata } = result.rendered;
    expect(metadata.nodes).toHaveLength(5);
    for (const node of metadata.nodes) {
      expect(node.band).toBe(0);
      expect(node.elementIds.length).toBeGreaterThan(0);
      expect(node.bounds.width).toBeGreaterThan(0);
      expect(node.bounds.height).toBeGreaterThan(0);
    }
    expect(metadata.nodes.map((node) => node.path)).toEqual([
      "$.nodes[0]",
      "$.nodes[1]",
      "$.nodes[2]",
      "$.nodes[3]",
      "$.nodes[4]",
    ]);
    expect(metadata.stages.map((stage) => stage.id)).toEqual(["intake", "prepare", "run"]);
  });

  it("A8(a): a ribbon that fits stays a single band", () => {
    const { result } = render(spec());
    if (!result.ok) {
      throw new Error("render failed");
    }
    expect(result.rendered.metadata.bands).toHaveLength(1);
    expect(result.rendered.metadata.bands[0].stageIds).toEqual(["intake", "prepare", "run"]);
  });

  it("A8(b): a narrower ceiling wraps the same ribbon into a second band", () => {
    const { result } = render(spec({ layout: { maxBandWidth: 900 } }));
    if (!result.ok) {
      throw new Error("render failed");
    }
    const { bands, nodes } = result.rendered.metadata;
    expect(bands.length).toBeGreaterThan(1);
    expect(bands.flatMap((band) => band.stageIds)).toEqual(["intake", "prepare", "run"]);
    // The second band starts below the first — the wrap is vertical, not a wider scene.
    expect(bands[1].bounds.y).toBeGreaterThan(bands[0].bounds.y + bands[0].bounds.height - 1);
    expect(nodes.find((node) => node.id === "explore")!.band).toBe(bands.length - 1);
  });

  it("S10: a lane with no nodes in a band is not drawn in that band", () => {
    const { result } = render(spec({ layout: { maxBandWidth: 900 } }));
    if (!result.ok) {
      throw new Error("render failed");
    }
    const operator = result.rendered.metadata.lanes.find((lane) => lane.id === "operator")!;
    // `operator` only holds a node in the first stage, so it appears in one band only.
    expect(operator.instances.map((instance) => instance.band)).toEqual([0]);
    const workflow = result.rendered.metadata.lanes.find((lane) => lane.id === "workflow")!;
    expect(workflow.instances.length).toBeGreaterThan(1);
  });

  it("A8(d): a ribbon needing more than three bands is rejected", () => {
    const wide = spec({
      stages: Array.from({ length: 12 }, (_, index) => ({ id: `s${index}` })),
      nodes: Array.from({ length: 12 }, (_, index) => ({
        id: `n${index}`,
        lane: index % 2 === 0 ? "operator" : "workflow",
        stage: `s${index}`,
        type: "step" as const,
        title: `Step ${index}`,
      })).concat([
        { id: "agent", lane: "agents", stage: "s0", type: "step" as const, title: "Agent" },
      ]),
      edges: [],
      layout: { maxBandWidth: 900 },
    });
    const validation = validateBandFlowSpec(wide);
    expect(validation.ok).toBe(true);
    if (!validation.ok) {
      return;
    }
    const scene = new Scene({ seed: 42, now: SCENE_EPOCH, assetRegistry: null });
    const result = renderBandLayout(scene, validation.value);
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.diagnostics[0].code).toBe("BAND_COUNT_EXCEEDED");
    expect(result.diagnostics[0].hint).toContain("Split the flow into views");
  });

  it("A8(c): a ceiling too small for one column reports STAGE_TOO_WIDE", () => {
    const validation = validateBandFlowSpec(spec({ layout: { maxBandWidth: 800 } }));
    if (!validation.ok) {
      throw new Error("spec rejected");
    }
    const narrow = { ...validation.value, layout: { maxBandWidth: 400 } };
    const scene = new Scene({ seed: 42, now: SCENE_EPOCH, assetRegistry: null });
    const result = renderBandLayout(scene, narrow);
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.diagnostics[0].code).toBe("STAGE_TOO_WIDE");
  });
});

describe("renderBandLayout — shapes and determinism", () => {
  it("S6: actor is an ellipse, decision a diamond, the rest stay editable cards", () => {
    const { scene, result } = render(spec());
    if (!result.ok) {
      throw new Error("render failed");
    }
    const frameType = (id: string) => result.rendered.nodeFrames.get(id)!.type;
    expect(frameType("request")).toBe("ellipse");
    expect(frameType("check")).toBe("diamond");
    expect(frameType("topic")).toBe("rectangle");
    expect(frameType("journal")).toBe("rectangle");
    // Every element stays a real Excalidraw element, never a flattened image of a card.
    expect(scene.elements.every((element) => typeof element.type === "string")).toBe(true);
  });

  it("A6: the same spec renders byte-identically without freezing the clock", () => {
    const first = render(spec());
    const second = render(spec());
    expect(first.scene.toJson()).toBe(second.scene.toJson());
    expect(first.scene.elements.every((element) => element.updated === SCENE_EPOCH)).toBe(true);
  });

  it("text measured for the shape stays inside it", () => {
    const { result } = render(spec());
    if (!result.ok) {
      throw new Error("render failed");
    }
    const actor = result.rendered.metadata.nodes.find((node) => node.id === "request")!;
    const decision = result.rendered.metadata.nodes.find((node) => node.id === "check")!;
    // A diamond inscribes a tighter rectangle than an ellipse — so the same short
    // title yields a taller diamond than ellipse.
    expect(decision.bounds.height).toBeGreaterThan(actor.bounds.height);
  });

  it("inscribes diamond/ellipse text strictly inside the shape, centered and without dash bullets", () => {
    const input = spec({
      palette: "c4-blue",
      nodes: [
        {
          id: "n_scope",
          lane: "operator",
          stage: "intake",
          type: "actor",
          title: "Scope and options",
          details: ["Features: A (OHLCV) / B (raw)", "Tickers, target, engine boundary"],
        },
        {
          id: "n_decide",
          lane: "workflow",
          stage: "intake",
          type: "decision",
          title: "Pilot ready?",
          details: ["Sandbox only", "No real funds"],
        },
        {
          id: "n_step",
          lane: "workflow",
          stage: "prepare",
          type: "step",
          status: "risk",
          title: "OHLCV recipe (option A)",
          details: ["Use only the 7 raw_columns fields"],
        },
        {
          id: "n_agent",
          lane: "agents",
          stage: "run",
          type: "agent",
          status: "changed",
          title: "Agent: explore",
          details: ["Runs verification"],
        },
        {
          id: "n_artifact",
          lane: "workflow",
          stage: "run",
          type: "artifact",
          title: "Record in experiments/",
          details: ["Register before results arrive", "tools/experiments.py check"],
        },
      ],
      edges: [
        { from: "n_scope", to: "n_decide" },
        { from: "n_decide", to: "n_step" },
      ],
    });
    const validation = validateBandFlowSpec(input);
    expect(validation.ok).toBe(true);
    if (!validation.ok) return;

    const scene = new Scene({ style: "handwritten", seed: 42, now: SCENE_EPOCH, assetRegistry: null });
    const rendered = renderBandLayout(scene, validation.value);
    expect(rendered.ok).toBe(true);
    if (!rendered.ok) return;

    // 1. Diamond (n_decide): compact height (160..215px instead of 306px), centered, no "- ",
    //    and every text corner satisfies |dx|/(W/2) + |dy|/(H/2) <= 1.
    const decideMeta = rendered.rendered.metadata.nodes.find((node) => node.id === "n_decide")!;
    const decideFrame = rendered.rendered.nodeFrames.get("n_decide")!;
    const decideTexts = decideMeta.elementIds
      .map((id) => scene.elements.find((element) => String(element.id) === id)!)
      .filter((element) => element.type === "text");
    expect(decideFrame.type).toBe("diamond");
    expect(decideFrame.backgroundColor).toBe("#e0f2fe");
    expect(decideFrame.fillStyle).toBe("solid");
    expect(decideMeta.bounds.height).toBeGreaterThanOrEqual(160);
    expect(decideMeta.bounds.height).toBeLessThanOrEqual(215);
    expect(decideTexts).toHaveLength(3);
    for (const [idx, text] of decideTexts.entries()) {
      expect(text.textAlign).toBe("center");
      expect(String(text.text)).not.toMatch(/^- /);
      if (idx > 0) {
        expect(text.strokeColor).toBe("#1e293b");
      }
      const tb = elementBounds(text);
      const cx = decideMeta.bounds.centerX;
      const cy = decideMeta.bounds.centerY;
      const rx = decideMeta.bounds.width / 2;
      const ry = decideMeta.bounds.height / 2;
      for (const [px, py] of [[tb.left, tb.top], [tb.right, tb.top], [tb.left, tb.bottom], [tb.right, tb.bottom]]) {
        const norm = Math.abs(px - cx) / rx + Math.abs(py - cy) / ry;
        expect(norm).toBeLessThanOrEqual(1);
      }
    }

    // 2. Ellipse (n_scope): centered, no "- ", soft tint, and every text corner satisfies
    //    (dx/(W/2))^2 + (dy/(H/2))^2 <= 1.
    const scopeMeta = rendered.rendered.metadata.nodes.find((node) => node.id === "n_scope")!;
    const scopeFrame = rendered.rendered.nodeFrames.get("n_scope")!;
    const scopeTexts = scopeMeta.elementIds
      .map((id) => scene.elements.find((element) => String(element.id) === id)!)
      .filter((element) => element.type === "text");
    expect(scopeFrame.type).toBe("ellipse");
    expect(scopeFrame.backgroundColor).toBe("#f8fafc");
    expect(scopeFrame.fillStyle).toBe("solid");
    for (const [idx, text] of scopeTexts.entries()) {
      expect(text.textAlign).toBe("center");
      expect(String(text.text)).not.toMatch(/^- /);
      if (idx > 0) {
        expect(text.strokeColor).toBe("#1e293b");
      }
      const tb = elementBounds(text);
      const cx = scopeMeta.bounds.centerX;
      const cy = scopeMeta.bounds.centerY;
      const rx = scopeMeta.bounds.width / 2;
      const ry = scopeMeta.bounds.height / 2;
      for (const [px, py] of [[tb.left, tb.top], [tb.right, tb.top], [tb.left, tb.bottom], [tb.right, tb.bottom]]) {
        const norm = ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2;
        expect(norm).toBeLessThanOrEqual(1);
      }
    }

    // 3. Artifact (n_artifact): single dashed card with paper tint #f8fafc and a native line
    //    dog-ear strictly inside bounds and disjoint from all text (no +6px outer rectangle).
    const artifactMeta = rendered.rendered.metadata.nodes.find((node) => node.id === "n_artifact")!;
    const artifactElements = artifactMeta.elementIds.map(
      (id) => scene.elements.find((element) => String(element.id) === id)!,
    );
    const artifactRects = artifactElements.filter((element) => element.type === "rectangle");
    const artifactLines = artifactElements.filter((element) => element.type === "line");
    const artifactTexts = artifactElements.filter((element) => element.type === "text");
    expect(artifactRects).toHaveLength(1);
    expect(artifactRects[0].strokeStyle).toBe("dashed");
    expect(artifactRects[0].backgroundColor).toBe("#f8fafc");
    expect(artifactLines).toHaveLength(1);
    const dogEarBounds = elementBounds(artifactLines[0]);
    expect(dogEarBounds.left).toBeGreaterThan(artifactMeta.bounds.left);
    expect(dogEarBounds.right).toBeLessThan(artifactMeta.bounds.right);
    expect(dogEarBounds.top).toBeGreaterThan(artifactMeta.bounds.top);
    expect(dogEarBounds.bottom).toBeLessThan(artifactMeta.bounds.bottom);
    for (const text of artifactTexts) {
      const tb = elementBounds(text);
      const overlaps = tb.left < dogEarBounds.right && tb.right > dogEarBounds.left
        && tb.top < dogEarBounds.bottom && tb.bottom > dogEarBounds.top;
      expect(overlaps).toBe(false);
    }

    // 4. Status tints and readable dark body text apply on step & agent cards.
    expect(rendered.rendered.nodeFrames.get("n_step")!.backgroundColor).toBe("#f5f3ff");
    expect(rendered.rendered.nodeFrames.get("n_agent")!.backgroundColor).toBe("#fffbeb");
  });

  it("uses pure black body text on high-contrast palette and overrides artifact paper tint with status tint", () => {
    const { scene, result } = render(spec({
      palette: "high-contrast",
      nodes: [
        { id: "request", lane: "operator", stage: "intake", type: "actor", title: "Operator", details: ["Sends request"] },
        { id: "journal", lane: "workflow", stage: "run", type: "artifact", status: "added", title: "journal.ndjson", details: ["Appends events"] },
        { id: "explore", lane: "agents", stage: "run", type: "agent", title: "Agent: explore", details: ["Runs check"] },
      ],
      edges: [{ from: "request", to: "journal" }],
    }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const journalFrame = result.rendered.nodeFrames.get("journal")!;
    expect(journalFrame.backgroundColor).toBe("#ecfdf5");
    expect(journalFrame.strokeStyle).toBe("dashed");
    const journalMeta = result.rendered.metadata.nodes.find((node) => node.id === "journal")!;
    const detailText = journalMeta.elementIds
      .map((id) => scene.elements.find((element) => String(element.id) === id)!)
      .find((element) => element.type === "text" && String(element.text).includes("Appends events"));
    expect(detailText?.strokeColor).toBe("#000000");
  });

  it("vertically centers a short single-line title beside an icon inside actor and decision shapes", () => {
    const validation = validateBandFlowSpec(spec({
      nodes: [
        { id: "request", lane: "operator", stage: "intake", type: "actor", title: "User", icon: "person" },
        { id: "check", lane: "workflow", stage: "intake", type: "decision", title: "Gate", icon: "key" },
        { id: "explore", lane: "agents", stage: "run", type: "agent", title: "Agent: explore" },
      ],
      edges: [{ from: "request", to: "check" }],
    }));
    expect(validation.ok).toBe(true);
    if (!validation.ok) return;
    const scene = new Scene({
      seed: 42,
      now: SCENE_EPOCH,
      assetRegistry: AssetRegistry.bundled("general"),
    });
    const rendered = renderBandLayout(scene, validation.value);
    expect(rendered.ok).toBe(true);
    if (!rendered.ok) return;
    for (const id of ["request", "check"]) {
      const meta = rendered.rendered.metadata.nodes.find((node) => node.id === id)!;
      const els = meta.elementIds.map((elId) => scene.elements.find((element) => String(element.id) === elId)!);
      const iconEl = els.find((el) => el.type === "image")!;
      const titleEl = els.find((el) => el.type === "text")!;
      expect(iconEl).toBeDefined();
      expect(titleEl).toBeDefined();
      const iconBounds = elementBounds(iconEl);
      const titleBounds = elementBounds(titleEl);
      expect(Math.abs(titleBounds.centerY - iconBounds.centerY)).toBeLessThanOrEqual(1);
    }
  });
});
