import { describe, expect, it } from "vitest";
import { layout, Scene, translate, type PointTuple } from "../../src/index.js";

function parseHitRect(svg: string, key: string): { x: number; y: number; width: number; height: number } {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`<rect[^>]*data-locus-hit="${escaped}"[^>]*>`).exec(svg);
  expect(match).toBeTruthy();
  const num = (attr: string) => Number(new RegExp(`\\b${attr}="([^"]+)"`).exec(match![0])![1]);
  return { x: num("x"), y: num("y"), width: num("width"), height: num("height") };
}

function parseEdgeHitStart(svg: string, key: string): PointTuple {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`<g[^>]*data-locus-hit="${escaped}"[^>]*>([\\s\\S]*?)<\\/g><\\/g>`).exec(svg);
  expect(match).toBeTruthy();
  const tr = /translate\(([-\d.]+)[,\s]+([-\d.]+)\)/.exec(match![1]);
  const path = /\bd="M\s*([-\d.]+)\s+([-\d.]+)/.exec(match![1]);
  expect(path).toBeTruthy();
  return [Number(path![1]) + (tr ? Number(tr[1]) : 0), Number(path![2]) + (tr ? Number(tr[2]) : 0)];
}

function arrowStart(arrow: Record<string, unknown>): PointTuple {
  const pts = arrow.points as PointTuple[];
  return [Number(arrow.x) + pts[0][0], Number(arrow.y) + pts[0][1]];
}

function expectShifted(after: PointTuple, before: PointTuple, dx: number, dy: number, digits = 5): void {
  expect(after[0] - before[0]).toBeCloseTo(dx, digits);
  expect(after[1] - before[1]).toBeCloseTo(dy, digits);
}

describe("timeline frame refresh", () => {
  it.each(["direct", "window", "aligned-window", "nested-section-window"] as const)(
    "refreshes timelineTree ports, slices, arrows, and connections in %s mode with round-trip safety",
    (mode) => {
      const scene = new Scene({ target: "t3-html", seed: 11 });
      const sideRect = scene.rect(920, 40, 140, 48);
      const sideText = scene.text(934, 54, "Independent", { size: 13 });
      const sideBlock = scene.group([sideRect, sideText]).withBindingTarget(sideRect).withSemanticId({
        kind: "node",
        id: "side-box",
        title: "Independent",
      });
      const extTarget = layout.dotNode(scene, [950, 320], { id: "outside", title: "Next step", labelPlacement: "right" });

      const tree = layout.timelineTree(scene, {
        branches: [
          { id: "main", label: "Main", style: "chain" },
          { id: "steps", label: "Steps", style: "ladder" },
          { id: "opts", label: "Options", style: "list" },
        ],
        nodes: [
          { id: "m1", title: "Start", branch: "main", time: "2026-04-01", status: "done" },
          { id: "m2", title: "Build", branch: "main", time: "2026-04-02", parents: ["m1"], status: "done" },
          { id: "l1", title: "Step 1", branch: "steps", time: "2026-04-03", parents: ["m1"], status: "done" },
          { id: "l2", title: "Step 2", branch: "steps", time: "2026-04-03", parents: ["l1"], status: "done" },
          { id: "l3", title: "Step 3", branch: "steps", time: "2026-04-03", parents: ["l2"], status: "active" },
          { id: "p1", title: "Trial A", branch: "opts", time: "2026-04-03", parents: ["m1"], status: "accepted" },
          { id: "p2", title: "Trial B", branch: "opts", time: "2026-04-03", parents: ["m1"], status: "killed" },
          { id: "m3", title: "Release", branch: "main", time: "2026-04-08", parents: ["m2", "l3", "p1"], status: "accepted", labelPlacement: "right" },
        ],
        axis: { mode: "slice", showGaps: true },
        legend: [{ label: "Main", color: "#1971c2" }, { label: "Steps", color: "#2f9e44" }],
      });

      const preExt = layout.branchCurve(scene, tree.nodes.m1, extTarget, { kind: "fork" });
      const preExtInitialStart = arrowStart(preExt.arrow);

      const wrapped = mode === "direct" ? tree.block : layout.windowFrame(scene, tree.block, { title: "Milestones" });
      const outer = mode === "nested-section-window"
        ? layout.section(scene, {
            title: "Outer",
            x: 0,
            y: 0,
            children: [layout.section(scene, { title: "Inner", x: 0, y: 0, children: [wrapped] })],
          })
        : wrapped;

      const snapshot = () => {
        const rendered = scene.renderHtml({ layout: "popover" });
        const svg = rendered.artifact.pages[0].svg;
        const m3Hit = parseHitRect(svg, "node:m3");
        const sideHit = parseHitRect(svg, "node:side-box");
        return {
          diagnostics: rendered.diagnostics,
          m3Dot: [Number(tree.nodes.m3.dot.x) + Number(tree.nodes.m3.dot.width) / 2, Number(tree.nodes.m3.dot.y) + Number(tree.nodes.m3.dot.height) / 2] as PointTuple,
          m3Center: [...tree.nodes.m3.center] as PointTuple,
          m3Exit: [...tree.nodes.m3.exit.point] as PointTuple,
          m3Label: [tree.nodes.m3.labelBounds!.x, tree.nodes.m3.labelBounds!.y] as PointTuple,
          l3Exit: [...tree.nodes.l3.exit.point] as PointTuple,
          p1Exit: [...tree.nodes.p1.exit.point] as PointTuple,
          p1Via0: [...tree.nodes.p1.exit.via![0]] as PointTuple,
          forkEntry: [...tree.forks[0].entry] as PointTuple,
          forkExit: [...tree.forks[0].exit] as PointTuple,
          ladderStart: [...tree.forks[0].edges[0].points[0]] as PointTuple,
          ladderEnd: [...tree.forks[0].edges[1].points.at(-1)!] as PointTuple,
          treeEdgeEnd: [...tree.edges.at(-1)!.points.at(-1)!] as PointTuple,
          firstSliceX: tree.slices[0].x,
          legendTop: tree.legend!.bounds.top,
          treeOrigin: [tree.block.bounds.left, tree.block.bounds.top] as PointTuple,
          sideOrigin: [sideBlock.bounds.left, sideBlock.bounds.top] as PointTuple,
          m3HitOrigin: [m3Hit.x, m3Hit.y] as PointTuple,
          sideHitOrigin: [sideHit.x, sideHit.y] as PointTuple,
        };
      };

      const initial = snapshot();
      expect(initial.diagnostics).toEqual([]);
      expectShifted(initial.m3Center, initial.m3Dot, 0, 0);

      const moveDx = mode === "aligned-window" ? 0 : 130;
      const moveDy = 80;
      if (mode === "aligned-window") {
        layout.alignTop(outer, outer.bounds.top + moveDy);
      } else {
        translate(outer, moveDx, moveDy);
      }

      const moved = snapshot();
      expect(moved.diagnostics).toEqual([]);
      expectShifted(moved.m3Dot, initial.m3Dot, moveDx, moveDy);
      expectShifted(moved.m3Center, moved.m3Dot, 0, 0);
      for (const key of [
        "m3Exit", "m3Label", "l3Exit", "p1Exit", "p1Via0",
        "forkEntry", "forkExit", "ladderStart", "ladderEnd", "treeEdgeEnd", "treeOrigin",
      ] as const) {
        expectShifted(moved[key], initial[key], moveDx, moveDy);
      }
      expectShifted(moved.m3HitOrigin, initial.m3HitOrigin, moveDx, moveDy, 1);
      expect(moved.firstSliceX - initial.firstSliceX).toBeCloseTo(moveDx, 5);
      expect(moved.legendTop - initial.legendTop).toBeCloseTo(moveDy, 5);

      // Independent stationary elements and pre-existing external connectors stay in place.
      expectShifted(moved.sideOrigin, initial.sideOrigin, 0, 0);
      expectShifted(moved.sideHitOrigin, initial.sideHitOrigin, 0, 0, 1);
      expectShifted(arrowStart(preExt.arrow), preExtInitialStart, 0, 0);

      // Saved Excalidraw geometry of existing internal edges matches their refreshed polylines.
      for (const edge of tree.edges) {
        expectShifted(arrowStart(edge.arrow), edge.points[0], 0, 0, 4);
      }

      // New branchCurves attach cleanly to moved chain, ladder, and list nodes.
      const movedLinks = [
        { key: "edge:m3--outside", from: tree.nodes.m3, link: layout.branchCurve(scene, tree.nodes.m3, extTarget, { kind: "fork" }) },
        { key: "edge:l3--outside", from: tree.nodes.l3, link: layout.branchCurve(scene, tree.nodes.l3, extTarget, { kind: "fork" }) },
        { key: "edge:p1--outside", from: tree.nodes.p1, link: layout.branchCurve(scene, tree.nodes.p1, extTarget, { kind: "fork" }) },
      ];
      const savedExcal = JSON.parse(scene.toJson()) as {
        elements: Array<{ id: string; x: number; y: number; points?: PointTuple[]; startBinding?: { elementId: string } }>;
      };
      const renderedMoved = scene.renderHtml({ layout: "popover" });
      expect(renderedMoved.diagnostics).toEqual([]);
      for (const { key, from, link } of movedLinks) {
        expectShifted(link.points[0], from.exit.point, 0, 0, 4);
        const savedArrow = savedExcal.elements.find((el) => el.id === String(link.arrow.id))!;
        expectShifted([savedArrow.x + savedArrow.points![0][0], savedArrow.y + savedArrow.points![0][1]], from.exit.point, 0, 0, 4);
        expect(savedArrow.startBinding?.elementId).toBe(String(from.exit.anchor.bindingTarget!.id));
        expectShifted(parseEdgeHitStart(renderedMoved.artifact.pages[0].svg, key), from.exit.point, 0, 0, 1);
      }

      // Round-trip translation back to original coordinates avoids double-shifting.
      translate(outer, -moveDx, -moveDy);
      const returned = snapshot();
      for (const key of ["m3Dot", "m3Center", "m3Exit", "forkEntry", "ladderEnd", "treeEdgeEnd"] as const) {
        expectShifted(returned[key], initial[key], 0, 0);
      }
      expect(returned.firstSliceX).toBeCloseTo(initial.firstSliceX, 5);
      const backTarget = layout.dotNode(scene, [950, 420], { id: "after-return", title: "Return target" });
      const backLink = layout.branchCurve(scene, tree.nodes.m2, backTarget, { kind: "fork" });
      expectShifted(backLink.points[0], tree.nodes.m2.exit.point, 0, 0, 4);
    },
  );

  it.each(["ladder", "list"] as const)(
    "refreshes standalone %s forkList metadata inside windowFrame and section with round-trip safety",
    (style) => {
      const scene = new Scene({ target: "t3-html", seed: 12 });
      const fork = layout.forkList(
        scene,
        [60, 80],
        [
          { id: "r1", title: "Row 1" },
          { id: "r2", title: "Row 2" },
          { id: "r3", title: "Row 3", outgoing: true },
        ],
        { style },
      );
      const win = layout.windowFrame(scene, fork.block, { title: `Fork ${style}` });
      const outer = layout.section(scene, { title: "Wrapper", x: 0, y: 0, children: [win] });

      const beforeEntry: PointTuple = [...fork.entry];
      const beforeExit: PointTuple = [...fork.exit];
      const beforeRow3Exit: PointTuple = [...fork.items.r3.exit.point];
      const beforeEdgeStarts = fork.edges.map((edge): PointTuple => [...edge.points[0]]);

      translate(outer, 95, 65);
      layout.alignTop(outer, outer.bounds.top + 35);
      const netDx = 95;
      const netDy = 100;

      expectShifted(fork.entry, beforeEntry, netDx, netDy);
      expectShifted(fork.exit, beforeExit, netDx, netDy);
      expectShifted(fork.items.r3.exit.point, beforeRow3Exit, netDx, netDy);
      fork.edges.forEach((edge, index) => {
        expectShifted(edge.points[0], beforeEdgeStarts[index], netDx, netDy);
        expectShifted(arrowStart(edge.arrow), edge.points[0], 0, 0, 4);
      });

      const ext = layout.dotNode(scene, [680, 260], { id: "ext", title: "External" });
      const link = layout.branchCurve(scene, fork.items.r3, ext, { kind: "fork" });
      expectShifted(link.points[0], fork.items.r3.exit.point, 0, 0, 4);

      translate(outer, -netDx, -netDy);
      expectShifted(fork.entry, beforeEntry, 0, 0);
      expectShifted(fork.exit, beforeExit, 0, 0);
      expectShifted(fork.items.r3.exit.point, beforeRow3Exit, 0, 0);
      expect(scene.renderHtml({ layout: "popover" }).diagnostics).toEqual([]);
    },
  );
});
