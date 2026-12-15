import { describe, expect, it } from "vitest";
import { Bounds, Scene, assertNativeBindings, diagram, layout } from "../../src/index.js";
import { type ElementLike, type PointTuple, elementBounds, inflateBounds, polylineIntersectsBounds } from "../../src/authoring/bounds.js";

function absolute(element: ElementLike): PointTuple[] {
  return (element.points as PointTuple[]).map(([x, y]) => [Number(element.x) + x, Number(element.y) + y]);
}

function card(scene: Scene, x: number, y: number) {
  const frame = scene.rect(x, y, 100, 60);
  return scene.group([frame]).withBindingTarget(frame);
}

describe("return connectors", () => {
  const route: PointTuple[] = [[100, 290], [136, 290], [136, 30], [100, 30]];

  it.each(["arrow", "line"] as const)("softens a tall %s without overshoot or a reversed approach", (kind) => {
    const scene = new Scene();
    const element = scene[kind](route);
    const points = absolute(element);
    expect(points[0]).toEqual([100, 290]);
    expect(points.at(-1)).toEqual([100, 30]);
    expect(points[1][1]).toBe(290);
    expect(points.at(-2)![1]).toBe(30);
    expect(points.length).toBeGreaterThan(4);
    expect(points).not.toContainEqual([136, 290]);
    expect(points).not.toContainEqual([136, 30]);
    expect(points.some(([x]) => x === 136)).toBe(true);
    for (const [i, [x, y]] of points.entries()) {
      expect(x).toBeGreaterThanOrEqual(100);
      expect(x).toBeLessThanOrEqual(136);
      if (i) expect(y).toBeLessThanOrEqual(points[i - 1][1]);
    }
    expect(elementBounds(element)).toEqual(new Bounds(100, 30, 36, 260));
    expect(absolute(JSON.parse(scene.toJson()).elements[0])).toEqual(points);
  });

  it("preserves square corners, explicit splines, straight runs and closed geometry", () => {
    const scene = new Scene();
    for (const style of [{ roundness: null }, { cornerRadius: 0 }, { corner_radius: 0 }, { roundness: { type: 2 } }]) {
      const arrow = scene.arrow(route, style);
      expect(absolute(arrow)).toEqual(route);
      expect(arrow.roundness).toEqual(style.roundness ?? null);
    }
    const closed = [...route, route[0]];
    expect(absolute(scene.line(closed))).toEqual(closed);
    expect(absolute(scene.arrow([[30, 50], [10, 50]]))).toEqual([[30, 50], [10, 50]]);
  });

  it.each([
    ["right", 0, 260, [100, 290], [100, 30], 0, 1],
    ["left", 0, -260, [0, -230], [0, 30], 0, -1],
    ["top", 260, 0, [310, 0], [50, 0], 1, -1],
    ["bottom", -260, 0, [-210, 60], [50, 60], 1, 1],
  ] as const)("routes outside both %s ports and keeps the bound ends in travel order", (side, x, y, start, end, axis, sign) => {
    const scene = new Scene();
    const source = card(scene, x, y);
    const target = card(scene, 0, 0);
    const ports = { from: side, to: side, bindings: true };
    const { arrow, points } = layout.connectRouted(scene, source, target, ports);
    expect(points[0]).toEqual(start);
    expect(points.at(-1)).toEqual(end);
    expect(points.length).toBeGreaterThan(4);
    expect(sign * (points[1][axis] - start[axis])).toBeGreaterThan(0);
    expect(sign * (points.at(-2)![axis] - end[axis])).toBeGreaterThan(0);
    expect(arrow).toMatchObject({
      startBinding: { elementId: source.bindingTarget!.id }, endBinding: { elementId: target.bindingTarget!.id },
      startArrowhead: null, endArrowhead: "arrow",
    });
    assertNativeBindings(scene.elements);
    const sharp = layout.connect(scene, source, target, { ...ports, cornerRadius: 0 });
    expect(absolute(sharp)).toHaveLength(4);
    expect(absolute(layout.connect(scene, source, target, { ...ports, path: "straight" }))).toEqual([start, end]);
  });

  it.each(["auto", "orthogonal", "outer"] as const)("respects offset slots, obstacles and the radius on a %s return", (path) => {
    const scene = new Scene();
    const source = card(scene, 50, 260);
    const target = card(scene, 0, 0);
    const { points, arrow } = layout.connectRouted(scene, source, target, {
      path, from: { side: "right", slot: 0.75 }, to: { side: "right", slot: 0.25 },
      cornerRadius: 8, outerGap: 32, obstacles: [new Bounds(100, 120, 90, 50)],
    });
    expect(points.slice(0, 2)).toEqual([[150, 305], [214, 305]]);
    expect(points.slice(-2)).toEqual([[214, 15], [100, 15]]);
    expect(Math.max(...points.map(([x]) => x))).toBe(222);
    expect(absolute(arrow)).toHaveLength(points.length);
  });

  it.each([
    { name: "wide gap", obstacles: [new Bounds(140, 245, 100, 70)] },
    { name: "narrow gap", obstacles: [new Bounds(120, 240, 80, 80)] },
    { name: "distant obstacle spanning both cards", obstacles: [new Bounds(140, 240, 80, 80), new Bounds(0, 700, 250, 40)] },
  ])("uses a free return lane when the outer exit is blocked ($name)", ({ obstacles }) => {
    const scene = new Scene();
    const { points } = layout.connectRouted(scene, card(scene, 0, 260), card(scene, 0, 0), {
      from: "right", to: "right", obstacles,
    });
    expect(points[1][0]).toBeGreaterThan(100);
    expect(points.at(-2)![0]).toBeGreaterThan(100);
    for (const obstacle of obstacles) {
      expect(polylineIntersectsBounds(points, inflateBounds(obstacle, 6))).toBe(false);
    }
  });

  it.each(["right", "left", "top", "bottom"] as const)("bypasses the nearer card when both %s ports face along the same line", (side) => {
    const scene = new Scene();
    const horizontal = side === "left" || side === "right";
    const a = card(scene, 0, 0);
    const b = horizontal ? card(scene, 200, 0) : card(scene, 0, 160);
    for (const [source, target] of [[a, b], [b, a]]) {
      const { points } = layout.connectRouted(scene, source, target, { from: side, to: side });
      expect(points.length).toBeGreaterThan(6);
      for (const block of [a, b]) {
        expect(polylineIntersectsBounds(points, inflateBounds(block.bounds, -1))).toBe(false);
      }
    }
  });

  it("keeps a feedback lane outside the cards in diagram.flow and reports the rendered bends", () => {
    const scene = new Scene();
    const flow = diagram.flow(scene, {});
    flow.node("review", { title: "Review" }).node("revise", { title: "Revise" });
    flow.row("first", ["review"]).row("second", ["revise"]);
    flow.edge("revise", "review", { lane: "outer", kind: "feedback" });
    const { nodes, edges, edgeArrows } = flow.layout();
    const { points } = edges[0];
    expect(points[0]).toEqual(nodes.revise.anchors.right);
    expect(points.at(-1)).toEqual(nodes.review.anchors.right);
    expect(points.length).toBeGreaterThan(4);
    const rendered = absolute(edgeArrows[0]);
    expect(rendered).toHaveLength(points.length);
    for (const [i, [x, y]] of points.entries()) {
      expect(rendered[i][0]).toBeCloseTo(x);
      expect(rendered[i][1]).toBeCloseTo(y);
    }
  });
});
