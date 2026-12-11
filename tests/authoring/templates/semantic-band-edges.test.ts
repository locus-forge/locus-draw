// flow.band W3: typed edges, fail-closed routing and native bindings for `flow.band`.
// Contract: docs/system-design/flow-band/flow-band.md (revision 1.1) — S7, E5,
// E7, E8, A4, A8(e).
import { describe, expect, it } from "vitest";
import { SCENE_EPOCH, Scene } from "../../../src/authoring/scene.js";
import { Bounds, PointTuple, polylineIntersectsBounds } from "../../../src/authoring/bounds.js";
import { validateNativeBindings } from "../../../src/authoring/bindings.js";
import { BandFlowSpec, validateBandFlowSpec } from "../../../src/authoring/templates/band/schema.js";
import { renderBandLayout } from "../../../src/authoring/templates/band/render.js";
import { isStrictlyOrthogonal, renderBandEdges } from "../../../src/authoring/templates/band/edges.js";
import { buildBandFlowSpec, collinearEdgeOverlaps } from "../../../src/authoring/templates/band/build.js";

function spec(overrides: Partial<BandFlowSpec> = {}): BandFlowSpec {
  return {
    template: "flow.band",
    title: "LIVE smoke workflow",
    lanes: [
      { id: "operator", label: "OPERATOR" },
      { id: "workflow", label: "WORKFLOW" },
      { id: "agents", label: "AGENT SESSIONS" },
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
      { from: "request", to: "check", label: "optional input" },
      { from: "check", to: "topic", label: "non-empty string" },
      { from: "topic", to: "explore", label: "prompt" },
      { from: "explore", to: "journal", kind: "provenance", label: "agent_start / agent_end" },
      { from: "explore", to: "check", kind: "feedback", label: "retry" },
    ],
    ...overrides,
  };
}

function build(input: BandFlowSpec) {
  const validation = validateBandFlowSpec(input);
  expect(validation.ok, JSON.stringify(validation.ok ? [] : validation.diagnostics)).toBe(true);
  if (!validation.ok) {
    throw new Error("spec rejected");
  }
  const scene = new Scene({ seed: 42, now: SCENE_EPOCH, assetRegistry: null });
  const layout = renderBandLayout(scene, validation.value);
  if (!layout.ok) {
    throw new Error(`layout failed: ${layout.diagnostics[0].code}`);
  }
  const edges = renderBandEdges(scene, validation.value, layout.rendered);
  return { scene, layout: layout.rendered, edges };
}

describe("renderBandEdges — relationships and bindings", () => {
  it("routes every edge and reports its geometry (R2)", () => {
    const { edges } = build(spec());
    expect(edges.ok, edges.ok ? "" : edges.diagnostics.map((d) => d.message).join("; ")).toBe(true);
    if (!edges.ok) {
      return;
    }
    expect(edges.edges).toHaveLength(5);
    expect(edges.edges.map((edge) => edge.path)).toEqual([
      "$.edges[0]",
      "$.edges[1]",
      "$.edges[2]",
      "$.edges[3]",
      "$.edges[4]",
    ]);
    for (const edge of edges.edges) {
      expect(edge.points.length).toBeGreaterThanOrEqual(2);
      expect(edge.bound).toBe(true);
      expect(edge.labelBounds).toBeDefined();
    }
  });

  it("A4: every arrow is natively bound, including to the ellipse and the diamond", () => {
    const { scene } = build(spec());
    const bindings = validateNativeBindings(scene.elements);
    expect(bindings.valid, JSON.stringify(bindings.issues)).toBe(true);

    const arrows = scene.elements.filter((element) => element.type === "arrow");
    expect(arrows).toHaveLength(5);
    for (const arrow of arrows) {
      expect(arrow.startBinding).toBeTruthy();
      expect(arrow.endBinding).toBeTruthy();
    }
    const boundTypes = new Set(
      arrows.flatMap((arrow) =>
        [arrow.startBinding, arrow.endBinding].map((binding) => {
          const id = (binding as { elementId: string }).elementId;
          return scene.elements.find((element) => element.id === id)!.type;
        })
      ),
    );
    expect(boundTypes.has("ellipse")).toBe(true);
    expect(boundTypes.has("diamond")).toBe(true);
  });

  it("S7: kind drives the stroke — provenance is thin and dashed, feedback is dashed", () => {
    const { scene, edges } = build(spec());
    if (!edges.ok) {
      throw new Error("edges failed");
    }
    const arrowFor = (index: number) =>
      scene.elements.find((element) => element.id === edges.edges[index].elementIds[0])!;
    expect(arrowFor(0).strokeStyle).toBe("solid");
    expect(arrowFor(3).strokeStyle).toBe("dashed");
    expect(arrowFor(3).strokeWidth).toBe(1);
    expect(arrowFor(4).strokeStyle).toBe("dashed");
    expect(arrowFor(4).strokeWidth).toBe(2);
  });

  it("A6: edges render byte-identically across builds", () => {
    expect(build(spec()).scene.toJson()).toBe(build(spec()).scene.toJson());
  });
});

describe("renderBandEdges — fail-closed routing (E5)", () => {
  it("no rendered edge crosses a node it does not belong to", () => {
    const { layout, edges } = build(spec());
    if (!edges.ok) {
      throw new Error(edges.diagnostics[0].message);
    }
    for (const [index, edge] of edges.edges.entries()) {
      const { from, to } = spec().edges[index];
      for (const [id, bounds] of layout.nodeBounds) {
        if (id === from || id === to) {
          continue;
        }
        const inner = new Bounds(
          bounds.x + 2,
          bounds.y + 2,
          bounds.width - 4,
          bounds.height - 4,
        );
        expect(
          polylineIntersectsBounds(edge.points, inner),
          `${from} -> ${to} crosses ${id}`,
        ).toBe(false);
      }
    }
  });

  it("A8(e): when every strategy is blocked the diagram is still produced, with a warning", () => {
    // A wall spanning the whole band: no strategy can avoid it. Refusing to draw would
    // leave the author with nothing, so the least-bad route is kept and reported.
    const validation = validateBandFlowSpec(spec());
    if (!validation.ok) {
      throw new Error("spec rejected");
    }
    const scene = new Scene({ seed: 42, now: SCENE_EPOCH, assetRegistry: null });
    const layout = renderBandLayout(scene, validation.value);
    if (!layout.ok) {
      throw new Error("layout failed");
    }
    const band = layout.rendered.metadata.bands[0].bounds;
    const walled = {
      ...layout.rendered,
      nodeBounds: new Map(layout.rendered.nodeBounds).set(
        "wall",
        new Bounds(band.x, band.y, band.width, band.height),
      ),
    };
    const blocked = renderBandEdges(scene, validation.value, walled);
    expect(blocked.ok).toBe(true);
    if (!blocked.ok) {
      return;
    }
    expect(blocked.edges).toHaveLength(5);
    expect(blocked.warnings.length).toBeGreaterThan(0);
    const first = blocked.warnings[0];
    expect(first.code).toBe("edge-through-node");
    expect(first.path).toBe("$.edges[0]");
    expect(first.message).toContain("wall");
    expect(first.message).toContain("routing strategies were tried");
    expect(first.hint).toContain("stage or lane");
    expect(first.ids).toContain("wall");
  });

  it("a clean layout produces no crossing warnings at all", () => {
    const { edges } = build(spec());
    if (!edges.ok) {
      throw new Error(edges.diagnostics[0].message);
    }
    expect(edges.warnings).toEqual([]);
  });
});

function hasCollinearSegmentOverlap(a: PointTuple[], b: PointTuple[]): boolean {
  const eps = 1e-6;
  for (let i = 0; i < a.length - 1; i += 1) {
    const a1 = a[i];
    const a2 = a[i + 1];
    const aVert = Math.abs(a1[0] - a2[0]) < eps;
    const aHoriz = Math.abs(a1[1] - a2[1]) < eps;
    for (let j = 0; j < b.length - 1; j += 1) {
      const b1 = b[j];
      const b2 = b[j + 1];
      if (aVert && Math.abs(b1[0] - b2[0]) < eps && Math.abs(a1[0] - b1[0]) <= 4) {
        const ov = Math.min(Math.max(a1[1], a2[1]), Math.max(b1[1], b2[1]))
          - Math.max(Math.min(a1[1], a2[1]), Math.min(b1[1], b2[1]));
        if (ov > 4) return true;
      }
      if (aHoriz && Math.abs(b1[1] - b2[1]) < eps && Math.abs(a1[1] - b1[1]) <= 4) {
        const ov = Math.min(Math.max(a1[0], a2[0]), Math.max(b1[0], b2[0]))
          - Math.max(Math.min(a1[0], a2[0]), Math.min(b1[0], b2[0]));
        if (ov > 4) return true;
      }
    }
  }
  return false;
}

function boundsOverlap(a: Bounds, b: Bounds): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

describe("renderBandEdges — grid-aware orthogonal routing (E6)", () => {
  function multiStageSpec(): BandFlowSpec {
    return {
      template: "flow.band",
      title: "Multi-lane pipeline with diagonal jumps and antiparallel feedback",
      layout: { maxBandWidth: 2650 },
      lanes: [
        { id: "owner", label: "OWNER" },
        { id: "ml", label: "ML" },
        { id: "eval", label: "EVAL" },
        { id: "engine", label: "ENGINE" },
      ],
      stages: [
        { id: "train", label: "Train" },
        { id: "replay", label: "Replay" },
        { id: "build", label: "Build" },
        { id: "decide", label: "Decide" },
        { id: "deliver", label: "Deliver" },
      ],
      nodes: [
        { id: "n_pkg4", lane: "ml", stage: "train", type: "artifact", title: "Package v4" },
        { id: "n_replay", lane: "eval", stage: "replay", type: "step", title: "Replay" },
        { id: "n_seal", lane: "eval", stage: "build", type: "step", title: "Seal package" },
        { id: "n_verify_pred", lane: "eval", stage: "build", type: "step", title: "Verify prediction" },
        { id: "n_decide", lane: "owner", stage: "decide", type: "decision", title: "Pilot gate" },
        { id: "n_pin", lane: "engine", stage: "deliver", type: "step", title: "Pin profile" },
        { id: "n_admit", lane: "engine", stage: "deliver", type: "step", title: "Admit signal" },
      ],
      edges: [
        { from: "n_pkg4", to: "n_replay", label: "OOF + v4" },
        { from: "n_replay", to: "n_seal" },
        { from: "n_seal", to: "n_verify_pred", label: "expected_sha256" },
        { from: "n_verify_pred", to: "n_seal", kind: "feedback", label: "drift / fail" },
        { from: "n_verify_pred", to: "n_decide", label: "bind/score OK" },
        { from: "n_decide", to: "n_pin", label: "pilot approved" },
        { from: "n_pin", to: "n_admit" },
      ],
    };
  }

  it("exposes structured grid coordinates and corridors on RenderedBandLayout", () => {
    const { layout } = build(multiStageSpec());
    expect(layout.grid.bands).toHaveLength(1);
    const band = layout.grid.bands[0];
    expect(band.stageColumns).toHaveLength(5);
    expect(band.stageGutters).toHaveLength(6);
    expect(band.laneRows).toHaveLength(4);
    expect(band.laneGutters).toHaveLength(5);

    expect(layout.grid.nodes.get("n_seal")).toEqual({
      band: 0,
      laneIndex: 2,
      stageIndex: 2,
      cellIndex: 0,
      cellCount: 2,
    });
    expect(layout.grid.nodes.get("n_verify_pred")).toEqual({
      band: 0,
      laneIndex: 2,
      stageIndex: 2,
      cellIndex: 1,
      cellCount: 2,
    });
  });

  it("routes every edge strictly orthogonally, including diagonal multi-lane jumps", () => {
    const { scene, edges } = build(multiStageSpec());
    expect(edges.ok).toBe(true);
    if (!edges.ok) return;

    expect(edges.warnings).toEqual([]);
    for (const edge of edges.edges) {
      expect(isStrictlyOrthogonal(edge.points), `${edge.from} -> ${edge.to}`).toBe(true);
      for (let i = 0; i < edge.points.length - 1; i += 1) {
        const dx = Math.abs(edge.points[i + 1][0] - edge.points[i][0]);
        const dy = Math.abs(edge.points[i + 1][1] - edge.points[i][1]);
        expect(dx === 0 || dy === 0, `${edge.from} -> ${edge.to} seg ${i}`).toBe(true);
      }
    }

    // Native bindings and determinism stay 100% valid.
    const bindings = validateNativeBindings(scene.elements);
    expect(bindings.valid, JSON.stringify(bindings.issues)).toBe(true);
    expect(build(multiStageSpec()).scene.toJson()).toBe(scene.toJson());
  });

  it("routes antiparallel primary + feedback pairs as non-overlapping side loops with disjoint labels", () => {
    const { edges } = build(multiStageSpec());
    expect(edges.ok).toBe(true);
    if (!edges.ok) return;

    const forward = edges.edges.find((e) => e.from === "n_seal" && e.to === "n_verify_pred")!;
    const reverse = edges.edges.find((e) => e.from === "n_verify_pred" && e.to === "n_seal")!;

    // Forward stays direct vertical (2 points); reverse feedback routes as a 4-point side loop.
    expect(forward.points).toHaveLength(2);
    expect(reverse.points.length).toBeGreaterThanOrEqual(4);
    expect(hasCollinearSegmentOverlap(forward.points, reverse.points)).toBe(false);

    expect(forward.labelBounds).toBeDefined();
    expect(reverse.labelBounds).toBeDefined();
    expect(boundsOverlap(forward.labelBounds!, reverse.labelBounds!)).toBe(false);
  });

  it("spreads multiple edges sharing a node side onto distinct port coordinates (allocatePortSlots)", () => {
    const fanSpec: BandFlowSpec = {
      template: "flow.band",
      title: "Fan-out port spreading",
      lanes: [
        { id: "top", label: "TOP" },
        { id: "mid", label: "MID" },
        { id: "bot", label: "BOT" },
      ],
      stages: [{ id: "s1" }, { id: "s2" }],
      nodes: [
        { id: "hub", lane: "mid", stage: "s1", type: "step", title: "Router" },
        { id: "a", lane: "top", stage: "s2", type: "actor", title: "Target A" },
        { id: "b", lane: "mid", stage: "s2", type: "decision", title: "Target B" },
        { id: "c", lane: "bot", stage: "s2", type: "step", title: "Target C" },
      ],
      edges: [
        { from: "hub", to: "a" },
        { from: "hub", to: "b" },
        { from: "hub", to: "c" },
      ],
    };

    const { scene, edges } = build(fanSpec);
    expect(edges.ok).toBe(true);
    if (!edges.ok) return;

    const startYs = edges.edges.map((edge) => edge.points[0][1]);
    // Ordered top-to-bottom matching target vertical order, and strictly distinct.
    expect(startYs[0]).toBeLessThan(startYs[1]);
    expect(startYs[1]).toBeLessThan(startYs[2]);
    expect(new Set(startYs).size).toBe(3);

    for (const edge of edges.edges) {
      expect(isStrictlyOrthogonal(edge.points)).toBe(true);
    }
    expect(validateNativeBindings(scene.elements).valid).toBe(true);
  });

  it("keeps native bindings valid and aligned with endpoints when multiple edges fan out from an ellipse or diamond", () => {
    const shapesFan: BandFlowSpec = {
      template: "flow.band",
      title: "Shape fan-out",
      lanes: [
        { id: "l1", label: "L1" },
        { id: "l2", label: "L2" },
      ],
      stages: [{ id: "s1" }, { id: "s2" }, { id: "s3" }],
      nodes: [
        { id: "actor", lane: "l1", stage: "s1", type: "actor", title: "Actor" },
        { id: "gate", lane: "l1", stage: "s2", type: "decision", title: "Decision" },
        { id: "side", lane: "l2", stage: "s2", type: "step", title: "Side step" },
        { id: "ok", lane: "l1", stage: "s3", type: "step", title: "Success" },
        { id: "alt", lane: "l2", stage: "s3", type: "step", title: "Fallback" },
      ],
      edges: [
        { from: "actor", to: "gate", label: "main" },
        { from: "actor", to: "side", label: "branch" },
        { from: "gate", to: "ok", label: "yes" },
        { from: "gate", to: "alt", label: "no" },
      ],
    };

    const { scene, layout, edges } = build(shapesFan);
    expect(edges.ok).toBe(true);
    if (!edges.ok) return;

    // Fan-out from ellipse (actor) and diamond (gate) both use distinct start coordinates.
    const actorStarts = edges.edges.filter((e) => e.from === "actor").map((e) => e.points[0]);
    const gateStarts = edges.edges.filter((e) => e.from === "gate").map((e) => e.points[0]);
    expect(actorStarts[0][1]).not.toBe(actorStarts[1][1]);
    expect(gateStarts[0][1]).not.toBe(gateStarts[1][1]);

    for (const edge of edges.edges) {
      expect(isStrictlyOrthogonal(edge.points)).toBe(true);
      const arrow = scene.elements.find((el) => String(el.id) === edge.elementIds[0])!;
      const startBinding = arrow.startBinding as { elementId: string; fixedPoint: [number, number] };
      const fromBounds = layout.nodeBounds.get(edge.from)!;
      const expectedFx = (edge.points[0][0] - fromBounds.x) / fromBounds.width;
      const expectedFy = (edge.points[0][1] - fromBounds.y) / fromBounds.height;
      expect(Math.abs(startBinding.fixedPoint[0] - expectedFx)).toBeLessThanOrEqual(1e-3);
      expect(Math.abs(startBinding.fixedPoint[1] - expectedFy)).toBeLessThanOrEqual(1e-3);
    }
    const bindings = validateNativeBindings(scene.elements);
    expect(bindings.valid, JSON.stringify(bindings.issues)).toBe(true);
  });

  it.each(["default", "handwritten"] as const)("keeps the %s retry label clear of an unlabeled approval path", (style) => {
    const result = buildBandFlowSpec({
      template: "flow.band",
      title: "Release a package",
      layout: { maxBandWidth: 1280 },
      lanes: [{ id: "team", label: "Release team" }, { id: "ci", label: "Build service" }],
      stages: [{ id: "prepare" }, { id: "verify" }, { id: "ship" }],
      nodes: [
        { id: "request", type: "actor", lane: "team", stage: "prepare", title: "Release owner" },
        { id: "changes", type: "artifact", lane: "ci", stage: "prepare", title: "Release manifest" },
        { id: "review", type: "decision", lane: "team", stage: "ship", title: "Approve build?" },
        { id: "pack", type: "step", lane: "ci", stage: "verify", title: "Build archive", details: ["Bundle sources and assets"] },
        { id: "check", type: "step", lane: "ci", stage: "verify", title: "Test archive", details: ["Install in a clean project"] },
        { id: "notes", type: "step", lane: "team", stage: "ship", title: "Publish notes" },
        { id: "publish", type: "artifact", lane: "ci", stage: "ship", title: "Published package" },
      ],
      edges: [
        { from: "request", to: "changes" }, { from: "changes", to: "pack" },
        { from: "pack", to: "check", label: "Archive" },
        { from: "check", to: "pack", kind: "feedback", label: "Retry" },
        { from: "check", to: "review" }, { from: "review", to: "notes", label: "Approve" },
        { from: "notes", to: "publish" },
      ],
    }, { style, seed: 42 });
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
    const retry = result.metadata.edges.find(e => e.from === "check" && e.to === "pack")!;
    const box = retry.labelBounds!;
    for (const edge of result.metadata.edges) {
      expect(polylineIntersectsBounds(edge.points, box), edge.id).toBe(false);
    }
    expect(Math.min(Math.abs(box.right - retry.points[1][0]), Math.abs(box.left - retry.points[1][0]))).toBeLessThan(10);
    expect(validateNativeBindings(result.scene.elements).valid).toBe(true);
  });

  it("routes wrapped multi-band flows strictly orthogonally without cutting through endpoint cards or overlapping antiparallel pairs", () => {
    const wrapped = build(spec({
      layout: { maxBandWidth: 900 },
      edges: [
        { from: "request", to: "check", label: "optional input" },
        { from: "check", to: "topic", label: "non-empty string" },
        { from: "topic", to: "explore", label: "prompt" },
        { from: "explore", to: "topic", kind: "feedback", label: "retry across bands" },
        { from: "explore", to: "journal", kind: "provenance", label: "agent_start / agent_end" },
      ],
    }));
    expect(wrapped.edges.ok).toBe(true);
    if (!wrapped.edges.ok) return;

    expect(wrapped.layout.metadata.bands.length).toBeGreaterThan(1);
    for (const edge of wrapped.edges.edges) {
      expect(isStrictlyOrthogonal(edge.points), `${edge.from} -> ${edge.to}`).toBe(true);
      const fromBounds = wrapped.layout.nodeBounds.get(edge.from)!;
      const toBounds = wrapped.layout.nodeBounds.get(edge.to)!;
      const fromInner = new Bounds(fromBounds.x + 2, fromBounds.y + 2, fromBounds.width - 4, fromBounds.height - 4);
      const toInner = new Bounds(toBounds.x + 2, toBounds.y + 2, toBounds.width - 4, toBounds.height - 4);
      // Neither the departure segment nor the arrival segment may cut back through its own card interior.
      expect(
        polylineIntersectsBounds([edge.points[0], edge.points[1]], fromInner),
        `${edge.from} -> ${edge.to} departure cuts through ${edge.from}`,
      ).toBe(false);
      expect(
        polylineIntersectsBounds(
          [edge.points[edge.points.length - 2], edge.points[edge.points.length - 1]],
          toInner,
        ),
        `${edge.from} -> ${edge.to} arrival cuts through ${edge.to}`,
      ).toBe(false);
    }
    const bindings = validateNativeBindings(wrapped.scene.elements);
    expect(bindings.valid, JSON.stringify(bindings.issues)).toBe(true);
    expect(collinearEdgeOverlaps(wrapped.edges.edges)).toEqual([]);
  });

  it("separates antiparallel vertical corridor runs on the 900px four-step wrapped retry flow", () => {
    const fourStepWrapped: BandFlowSpec = {
      template: "flow.band",
      title: "Stage handoffs across bands",
      layout: { maxBandWidth: 900 },
      lanes: [{ id: "ops", label: "Operations" }, { id: "team", label: "Team" }],
      stages: Array.from({ length: 4 }, (_, index) => ({ id: `s${index}`, label: `Stage ${index}` })),
      nodes: Array.from({ length: 4 }, (_, index) => ({
        id: `n${index}`,
        lane: index % 2 === 0 ? "ops" : "team",
        stage: `s${index}`,
        type: "step",
        title: `Work ${index}`,
      })),
      edges: [
        { from: "n0", to: "n1" },
        { from: "n1", to: "n2", label: "Forward" },
        { from: "n2", to: "n1", kind: "feedback", label: "Retry" },
        { from: "n2", to: "n3" },
      ],
    };

    const result = buildBandFlowSpec(fourStepWrapped);
    expect(result.ok, result.ok ? "" : JSON.stringify(result.diagnostics, null, 2)).toBe(true);
    if (!result.ok) return;

    expect(result.metadata.bands.map((band) => band.stageIds)).toEqual([["s0", "s1"], ["s2", "s3"]]);
    expect(result.diagnostics.some((d) => d.code === "COLLINEAR_EDGE_OVERLAP")).toBe(false);
    expect(result.diagnostics.some((d) => d.code === "EDGE_CROSSINGS")).toBe(false);
    expect(collinearEdgeOverlaps(result.metadata.edges)).toEqual([]);

    const forward = result.metadata.edges.find((e) => e.from === "n1" && e.to === "n2")!;
    const retry = result.metadata.edges.find((e) => e.from === "n2" && e.to === "n1")!;
    expect(forward.bound).toBe(true);
    expect(retry.bound).toBe(true);
    expect(isStrictlyOrthogonal(forward.points)).toBe(true);
    expect(isStrictlyOrthogonal(retry.points)).toBe(true);

    // Every edge preserves endpoint departure/arrival clearance and valid native bindings.
    const nodeBoundsById = new Map(result.metadata.nodes.map((node) => [node.id, node.bounds]));
    for (const edge of result.metadata.edges) {
      expect(isStrictlyOrthogonal(edge.points), edge.id).toBe(true);
      const fromBounds = nodeBoundsById.get(edge.from)!;
      const toBounds = nodeBoundsById.get(edge.to)!;
      const fromInner = new Bounds(fromBounds.x + 2, fromBounds.y + 2, fromBounds.width - 4, fromBounds.height - 4);
      const toInner = new Bounds(toBounds.x + 2, toBounds.y + 2, toBounds.width - 4, toBounds.height - 4);
      expect(polylineIntersectsBounds([edge.points[0], edge.points[1]], fromInner), edge.id).toBe(false);
      expect(
        polylineIntersectsBounds([edge.points[edge.points.length - 2], edge.points[edge.points.length - 1]], toInner),
        edge.id,
      ).toBe(false);
    }
    const bindings = validateNativeBindings(result.scene.elements);
    expect(bindings.valid, JSON.stringify(bindings.issues)).toBe(true);
  });

  it("separates cross-band fan-in and antiparallel feedback vertical runs across three 800px bands", () => {
    const threeBandFanIn: BandFlowSpec = {
      template: "flow.band",
      title: "Three-band fan-in with retries",
      layout: { maxBandWidth: 800 },
      lanes: [
        { id: "la", label: "Lane A" },
        { id: "lb", label: "Lane B" },
        { id: "lc", label: "Lane C" },
      ],
      stages: [
        { id: "s0", label: "Stage 0" },
        { id: "s1", label: "Stage 1" },
        { id: "s2", label: "Stage 2" },
      ],
      nodes: [
        { id: "A", lane: "la", stage: "s0", type: "step", title: "Step A" },
        { id: "B", lane: "lb", stage: "s1", type: "step", title: "Step B" },
        { id: "C", lane: "lc", stage: "s2", type: "step", title: "Step C" },
      ],
      edges: [
        { from: "A", to: "C", label: "from A" },
        { from: "B", to: "C", label: "from B" },
        { from: "C", to: "A", kind: "feedback", label: "retry A" },
        { from: "C", to: "B", kind: "feedback", label: "retry B" },
      ],
    };

    const result = buildBandFlowSpec(threeBandFanIn);
    expect(result.ok, result.ok ? "" : JSON.stringify(result.diagnostics, null, 2)).toBe(true);
    if (!result.ok) return;

    expect(result.metadata.bands.map((band) => band.stageIds)).toEqual([["s0"], ["s1"], ["s2"]]);
    expect(result.diagnostics.some((d) => d.code === "COLLINEAR_EDGE_OVERLAP")).toBe(false);
    expect(result.diagnostics.some((d) => d.code === "EDGE_CROSSINGS")).toBe(false);
    expect(result.diagnostics.some((d) => d.code === "EDGE_THROUGH_NODE")).toBe(false);
    expect(collinearEdgeOverlaps(result.metadata.edges)).toEqual([]);

    const nodeBoundsById = new Map(result.metadata.nodes.map((node) => [node.id, node.bounds]));
    for (const edge of result.metadata.edges) {
      expect(edge.bound, edge.id).toBe(true);
      expect(isStrictlyOrthogonal(edge.points), edge.id).toBe(true);
      const fromBounds = nodeBoundsById.get(edge.from)!;
      const toBounds = nodeBoundsById.get(edge.to)!;
      const fromInner = new Bounds(fromBounds.x + 2, fromBounds.y + 2, fromBounds.width - 4, fromBounds.height - 4);
      const toInner = new Bounds(toBounds.x + 2, toBounds.y + 2, toBounds.width - 4, toBounds.height - 4);
      expect(polylineIntersectsBounds([edge.points[0], edge.points[1]], fromInner), edge.id).toBe(false);
      expect(
        polylineIntersectsBounds([edge.points[edge.points.length - 2], edge.points[edge.points.length - 1]], toInner),
        edge.id,
      ).toBe(false);
    }
    const bindings = validateNativeBindings(result.scene.elements);
    expect(bindings.valid, JSON.stringify(bindings.issues)).toBe(true);
  });
});
