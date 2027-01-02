import { describe, expect, it } from "vitest";
import {
  assertNativeBindings,
  polylineIntersectsBounds,
  Bounds,
  layout,
  Scene,
  type ElementLike,
  type TimelineStatus,
  type TimelineTreeSpec,
} from "../../src/index.js";

const ALL_STATUSES: readonly TimelineStatus[] = [
  "accepted",
  "done",
  "active",
  "inconclusive",
  "killed",
  "planned",
];

function elementBox(element: ElementLike): Bounds {
  return new Bounds(
    Number(element.x ?? 0),
    Number(element.y ?? 0),
    Number(element.width ?? 0),
    Number(element.height ?? 0),
  );
}

function boundsOverlap(a: Bounds, b: Bounds, tolerance = 0.5): boolean {
  return (
    a.left + tolerance < b.right &&
    b.left + tolerance < a.right &&
    a.top + tolerance < b.bottom &&
    b.top + tolerance < a.bottom
  );
}

function assertNoOverlaps(boxes: readonly { id: string; bounds: Bounds }[]): void {
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i];
      const b = boxes[j];
      expect(
        boundsOverlap(a.bounds, b.bounds),
        `Expected '${a.id}' and '${b.id}' not to overlap`,
      ).toBe(false);
    }
  }
}

function assertSerializedNativeBindings(scene: Scene, requireBoundArrows = true): void {
  const serialized = JSON.parse(scene.toJson()) as { elements: ElementLike[] };
  assertNativeBindings(serialized.elements, { requireBoundArrows });
  if (!requireBoundArrows) return;

  const byId = new Map(serialized.elements.map((el) => [String(el.id), el]));
  const arrows = serialized.elements.filter((el) => el.type === "arrow" && el.isDeleted === false);
  for (const arrow of arrows) {
    const startId = (arrow.startBinding as { elementId?: string } | null)?.elementId;
    const endId = (arrow.endBinding as { elementId?: string } | null)?.elementId;
    expect(startId).toBeTruthy();
    expect(endId).toBeTruthy();
    for (const targetId of [startId!, endId!]) {
      const target = byId.get(targetId);
      expect(target).toBeDefined();
      expect(target?.boundElements).toEqual(
        expect.arrayContaining([{ id: arrow.id, type: "arrow" }]),
      );
    }
  }
}

describe("timeline primitives", () => {
  it("renders all six dotNode statuses with circle binding targets, edge ports, and label placements", () => {
    const scene = new Scene();
    const nodes = ALL_STATUSES.map((status, index) =>
      layout.dotNode(scene, [80 + index * 170, 120], {
        id: `status-${status}`,
        label: `Step ${status}`,
        sublabel: "detail",
        code: `S${index + 1}`,
        status,
      }),
    );

    for (const [index, status] of ALL_STATUSES.entries()) {
      const node = nodes[index];
      const dotBox = elementBox(node.dot);
      expect(node.center).toEqual([80 + index * 170, 120]);
      expect(node.dot.type).toBe("ellipse");
      expect(node.elements).toContain(node.dot);
      expect(node.bindingTarget).toBe(node.dot);
      expect(node.entry.anchor.bindingTarget).toBe(node.dot);
      expect(node.exit.anchor.bindingTarget).toBe(node.dot);
      expect(node.entry.id).toBe(`status-${status}`);
      expect(node.exit.id).toBe(`status-${status}`);
      expect(node.entry.point[0]).toBeCloseTo(dotBox.left, 4);
      expect(node.entry.point[1]).toBeCloseTo(node.center[1], 4);
      expect(node.exit.point[0]).toBeCloseTo(dotBox.right, 4);
      expect(node.exit.point[1]).toBeCloseTo(node.center[1], 4);
      expect(node.labelBounds).toBeDefined();
      expect(boundsOverlap(dotBox, node.labelBounds!)).toBe(false);
    }

    const doneNode = nodes[ALL_STATUSES.indexOf("done")];
    const plannedNode = nodes[ALL_STATUSES.indexOf("planned")];
    expect(plannedNode.dot.strokeStyle).not.toBe(doneNode.dot.strokeStyle);

    const placementScene = new Scene();
    const above = layout.dotNode(placementScene, [100, 120], { label: "Above", labelPlacement: "above" });
    const below = layout.dotNode(placementScene, [260, 120], { label: "Below", labelPlacement: "below" });
    const right = layout.dotNode(placementScene, [420, 120], { label: "Right", labelPlacement: "right" });
    const bare = layout.dotNode(placementScene, [580, 120], { status: "done" });

    expect(above.labelBounds!.bottom).toBeLessThanOrEqual(elementBox(above.dot).top + 0.5);
    expect(below.labelBounds!.top).toBeGreaterThanOrEqual(elementBox(below.dot).bottom - 0.5);
    expect(right.labelBounds!.left).toBeGreaterThanOrEqual(elementBox(right.dot).right - 0.5);
    expect(bare.labelBounds).toBeUndefined();
  });

  it("renders merge and deadEnd dotNode variants while preserving the circle binding target", () => {
    const plainScene = new Scene();
    const plain = layout.dotNode(plainScene, [100, 100], { id: "plain", status: "done" });
    const killed = layout.dotNode(plainScene, [240, 100], { id: "killed", status: "killed" });

    const variantScene = new Scene();
    const merged = layout.dotNode(variantScene, [100, 100], { id: "merged", status: "accepted", merge: true });
    const deadEnd = layout.dotNode(variantScene, [240, 100], { id: "dead", status: "killed", deadEnd: true });

    expect(merged.elements.length).toBeGreaterThan(plain.elements.length);
    expect(merged.bindingTarget).toBe(merged.dot);
    expect(merged.entry.anchor.bindingTarget).toBe(merged.dot);

    expect(deadEnd.elements.length).toBeGreaterThan(killed.elements.length);
    expect(deadEnd.bindingTarget).toBe(deadEnd.dot);
    expect(deadEnd.center).toEqual([240, 100]);
  });

  it("aligns list labels and sublabels beside ordinary dots, active halos and merge rings", () => {
    const scene = new Scene({ target: "html" });
    const list = layout.forkList(scene, [150, 90], [
      { id: "first", title: "Baseline", sublabel: "Reference" },
      { id: "second", title: "Launch", status: "active" },
      { id: "third", title: "Combine", merge: true },
    ]);
    const left = list.items.third.labelBounds!.left;
    for (const row of Object.values(list.items)) {
      expect(row.labelBounds!.left).toBeCloseTo(left);
      for (const label of row.elements.filter(element => element.type === "text")) {
        expect(label.x).toBeCloseTo(left);
      }
      expect(row.exit.point[0]).toBeGreaterThan(row.labelBounds!.right);
    }
  });

  it("renders forkList list mode with standalone vs connected spines, inline alignment, and pass-through rows", () => {
    const items = [
      { id: "a", label: "Keep index", status: "accepted" as const, outgoing: true },
      { id: "b", label: "Drop cache", status: "killed" as const, deadEnd: true, outgoing: false },
      { id: "c", label: "Add retry", status: "active" as const, outgoing: true },
    ];

    const standaloneScene = new Scene();
    const standalone = layout.forkList(standaloneScene, [140, 180], items, {
      style: "list",
      connected: false,
    });
    const standaloneStrokes = standaloneScene.elements.filter(
      (el) => el.type === "line" || el.type === "arrow",
    ).length;

    expect(standalone.edges).toHaveLength(0);
    expect(Object.keys(standalone.items)).toEqual(["a", "b", "c"]);

    const rowDots: { id: string; bounds: Bounds }[] = [];
    const rowLabels: { id: string; bounds: Bounds }[] = [];
    for (const id of ["a", "b", "c"] as const) {
      const row = standalone.items[id];
      const dotBox = elementBox(row.dot);
      const target = row.bindingTarget;
      expect(target?.type).toBe("rectangle");
      expect(target?.strokeColor).toBe("transparent");
      expect(row.elements).toContain(target);
      const targetBox = elementBox(target!);
      expect(targetBox.left).toBeLessThanOrEqual(dotBox.left + 0.5);
      expect(targetBox.right).toBeGreaterThanOrEqual(row.labelBounds!.right - 0.5);
      expect(row.entry.point[0]).toBeCloseTo(targetBox.left, 4);
      expect(row.exit.point[0]).toBeCloseTo(targetBox.right, 4);
      expect(row.entry.via?.length).toBeGreaterThan(0);
      rowDots.push({ id: `dot:${id}`, bounds: dotBox });
      rowLabels.push({ id: `label:${id}`, bounds: row.labelBounds! });
    }
    assertNoOverlaps(rowDots);
    assertNoOverlaps(rowLabels);

    // Only outgoing rows get right-spine exit bends; terminating rows do not.
    expect(standalone.items.a.exit.via?.length).toBeGreaterThan(0);
    expect(standalone.items.c.exit.via?.length).toBeGreaterThan(0);
    expect(standalone.items.b.exit.via ?? []).toHaveLength(0);
    expect(standalone.items.a.exit.via!.at(-1)![0]).toBeCloseTo(
      standalone.items.c.exit.via!.at(-1)![0],
      4,
    );

    // Connected mode suppresses decorative list spine strokes and binds cleanly with branchCurve.
    const connectedScene = new Scene();
    const start = layout.dotNode(connectedScene, [40, 180], { id: "start", label: "Start" });
    const connected = layout.forkList(connectedScene, [140, 180], items, {
      style: "list",
      connected: true,
    });
    const connectedStrokes = connectedScene.elements.filter(
      (el) => el.type === "line" || el.type === "arrow",
    ).length;
    expect(connectedStrokes).toBeLessThan(standaloneStrokes);

    const end = layout.dotNode(connectedScene, [440, 180], { id: "end", label: "Merge", merge: true });
    for (const id of ["a", "b", "c"] as const) {
      layout.branchCurve(connectedScene, start, connected.items[id], { kind: "fork" });
    }
    layout.branchCurve(connectedScene, connected.items.a, end, { kind: "merge" });
    layout.branchCurve(connectedScene, connected.items.c, end, { kind: "merge" });
    assertSerializedNativeBindings(connectedScene, true);

    // Left spine works independently when no rows are outgoing.
    const deadListScene = new Scene();
    const deadList = layout.forkList(
      deadListScene,
      [140, 180],
      [
        { id: "d1", label: "Spike A", outgoing: false },
        { id: "d2", label: "Spike B", outgoing: false },
      ],
      { style: "list", connected: true },
    );
    expect(deadList.items.d1.entry.via?.length).toBeGreaterThan(0);
    expect(deadList.items.d1.exit.via ?? []).toHaveLength(0);
    expect(deadList.items.d2.exit.via ?? []).toHaveLength(0);

    // Inline aligns the first row with the trunk origin; default centers the stack around it.
    const inlineScene = new Scene();
    const inline = layout.forkList(inlineScene, [140, 180], items, { style: "list", inline: true });
    expect(inline.items.a.center[1]).toBeCloseTo(180, 1);
    expect(standalone.items.a.center[1]).toBeLessThan(180);
    expect(standalone.items.c.center[1]).toBeGreaterThan(180);
  });

  it("renders forkList ladder mode with native bound sequential elbow edges", () => {
    const scene = new Scene();
    const ladder = layout.forkList(
      scene,
      [120, 140],
      [
        { id: "s1", label: "Prepare fixture", sublabel: "Reference run", status: "done" },
        { id: "s2", label: "Run benchmark", status: "active" },
        { id: "s3", label: "Verify latency", status: "planned" },
      ],
      { style: "ladder", connected: true },
    );

    expect(ladder.edges).toHaveLength(2);
    const gap = ladder.edges[0].points[0][1] - elementBox(ladder.items.s1.dot).bottom;
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThanOrEqual(3);
    expect(ladder.items.s1.center[1]).toBeLessThan(ladder.items.s2.center[1]);
    expect(ladder.items.s2.center[1]).toBeLessThan(ladder.items.s3.center[1]);
    expect(ladder.edges[0].arrow).toMatchObject({
      type: "arrow",
      startArrowhead: null,
      endArrowhead: null,
      startBinding: { elementId: ladder.items.s1.bindingTarget?.id },
      endBinding: { elementId: ladder.items.s2.bindingTarget?.id },
    });
    expect(ladder.edges[1].arrow).toMatchObject({
      type: "arrow",
      startArrowhead: null,
      endArrowhead: null,
      startBinding: { elementId: ladder.items.s2.bindingTarget?.id },
      endBinding: { elementId: ladder.items.s3.bindingTarget?.id },
    });
    assertNoOverlaps([
      { id: "s1", bounds: ladder.items.s1.labelBounds! },
      { id: "s2", bounds: ladder.items.s2.labelBounds! },
      { id: "s3", bounds: ladder.items.s3.labelBounds! },
    ]);
    assertSerializedNativeBindings(scene, true);
  });

  it("routes branchCurve across nodes, ports, waypoints, statuses, and plain points", () => {
    const scene = new Scene();
    const a = layout.dotNode(scene, [60, 100], { id: "a", label: "A" });
    const b = layout.dotNode(scene, [260, 100], { id: "b", label: "B" });
    const c = layout.dotNode(scene, [260, 220], { id: "c", label: "C" });
    const d = layout.dotNode(scene, [460, 100], { id: "d", label: "D", merge: true });

    const straight = layout.branchCurve(scene, a, b, { kind: "straight" });
    const fork = layout.branchCurve(scene, a.exit, c.entry, { kind: "fork", status: "planned" });
    const corridor = layout.branchCurve(scene, a, d, {
      kind: "corridor",
      corridorY: 270,
      via: [[130, 100], [130, 270], [390, 270], [390, 100]],
    });
    const merge = layout.branchCurve(scene, c, d, { kind: "merge", color: "#2f9e44" });

    for (const edge of [straight, fork, corridor, merge]) {
      expect(edge.arrow.type).toBe("arrow");
      expect(edge.arrow.startArrowhead).toBeNull();
      expect(edge.arrow.endArrowhead).toBeNull();
    }
    expect(straight.points[0]).toEqual(a.exit.point);
    expect(straight.points.at(-1)).toEqual(b.entry.point);
    expect(fork.arrow.strokeStyle).not.toBe("solid");
    expect(corridor.points.some(([, y]) => Math.abs(y - 270) < 2)).toBe(true);
    assertSerializedNativeBindings(scene, true);

    const plainScene = new Scene();
    const unbound = layout.branchCurve(plainScene, [20, 40], [180, 120], { kind: "fork" });
    expect(unbound.points[0]).toEqual([20, 40]);
    expect(unbound.points.at(-1)).toEqual([180, 120]);
    assertNativeBindings(plainScene.elements);
  });

  it("renders timeBands with a 32-unit header, full band height, and gapDays marker", () => {
    const plainScene = new Scene();
    const plainBands = layout.timeBands(
      plainScene,
      [
        { label: "Jan 1", x: 40, width: 180 },
        { label: "Jan 2", x: 250, width: 200 },
      ],
      { y: 24, height: 260 },
    );

    const scene = new Scene();
    const bands = layout.timeBands(
      scene,
      [
        { label: "Jan 1", x: 40, width: 180 },
        { label: "Jan 8", x: 250, width: 200, gapDays: 6 },
      ],
      { y: 24, height: 260 },
    );

    expect(bands.bounds.top).toBeCloseTo(24, 4);
    expect(bands.bounds.height).toBeCloseTo(260, 4);
    expect(bands.elements.length).toBeGreaterThan(plainBands.elements.length);

    const texts = bands.elements.filter((el) => el.type === "text");
    const jan1 = texts.find((el) => String(el.text).includes("Jan 1"));
    const jan8 = texts.find((el) => String(el.text).includes("Jan 8"));
    expect(jan1).toBeDefined();
    expect(jan8).toBeDefined();
    for (const headerLabel of [jan1!, jan8!]) {
      const box = elementBox(headerLabel);
      expect(box.top).toBeGreaterThanOrEqual(24);
      expect(box.bottom).toBeLessThanOrEqual(24 + 32);
    }

    const gapLabel = texts.find((el) => /6/.test(String(el.text)));
    expect(gapLabel).toBeDefined();
  });
});

function assertCleanTimelineScene(scene: Scene, result: ReturnType<typeof layout.timelineTree>): void {
  assertNoOverlaps(
    Object.entries(result.nodes).map(([id, node]) => ({ id: `dot:${id}`, bounds: elementBox(node.dot) })),
  );
  const textElements = scene.elements
    .filter((el) => el.type === "text" && String(el.text ?? "").trim().length > 0)
    .map((el, idx) => ({ id: `text:${idx}:${String(el.text)}`, bounds: elementBox(el) }));
  assertNoOverlaps(textElements);
  assertSerializedNativeBindings(scene, true);
}

describe("timelineTree composition", () => {
  it("lays out crowded chain, parallel list, sequential ladder with parent links, gaps, and legend cleanly", () => {
    const spec: TimelineTreeSpec = {
      branches: [
        { id: "main", label: "Main", color: "#1971c2", style: "chain" },
        { id: "explore", label: "Explore", color: "#e8590c", style: "list" },
        { id: "steps", label: "Rollout steps", color: "#2f9e44", style: "ladder" },
      ],
      nodes: [
        { id: "m1", title: "Kickoff", branch: "main", time: "2026-01-01", status: "done" },
        { id: "m2", title: "Benchmark", branch: "main", time: "2026-01-02", parents: ["m1"], status: "done" },
        { id: "m3", title: "Audit", branch: "main", time: "2026-01-03", parents: ["m2"], status: "done" },
        { id: "m4", title: "Freeze API", branch: "main", time: "2026-01-04", parents: ["m3"], status: "done" },
        { id: "p1", title: "Batch index", branch: "explore", time: "2026-01-03", parents: ["m2"], status: "accepted" },
        { id: "p2", title: "Custom cache", branch: "explore", time: "2026-01-03", parents: ["m2"], status: "killed" },
        { id: "p3", title: "Bloom filter", branch: "explore", time: "2026-01-03", parents: ["m2"], status: "inconclusive" },
        { id: "l1", title: "Canary 10%", branch: "steps", time: "2026-01-04", parents: ["m2"], status: "done" },
        { id: "l2", title: "Canary 50%", branch: "steps", time: "2026-01-04", parents: ["l1"], status: "active" },
        { id: "merge", title: "Ship v2", branch: "main", time: "2026-01-12", parents: ["m4", "p1", "l2"], status: "accepted" },
        { id: "plan", title: "Archive v1", branch: "main", time: "2026-01-14", parents: ["merge"], status: "planned" },
      ],
      axis: { mode: "slice", showGaps: true },
      legend: [
        { label: "Main", color: "#1971c2" },
        { label: "Explore", color: "#e8590c" },
        { label: "Rollout steps", color: "#2f9e44" },
      ],
    };

    const scene = new Scene();
    const result = layout.timelineTree(scene, spec);

    expect(Object.keys(result.nodes)).toHaveLength(spec.nodes.length);
    expect(result.forks).toHaveLength(2);
    expect(result.slices.length).toBeGreaterThan(0);
    expect(result.slices.some((slice) => (slice.gapDays ?? 0) > 0)).toBe(true);
    expect(result.legend).toBeDefined();

    // Chain and DAG progression stay left-to-right.
    expect(result.nodes.m1.center[0]).toBeLessThan(result.nodes.m2.center[0]);
    expect(result.nodes.m2.center[0]).toBeLessThan(result.nodes.m3.center[0]);
    expect(result.nodes.m3.center[0]).toBeLessThan(result.nodes.m4.center[0]);
    expect(result.nodes.m4.center[0]).toBeLessThan(result.nodes.merge.center[0]);
    expect(result.nodes.p1.center[0]).toBeLessThan(result.nodes.merge.center[0]);
    expect(result.nodes.l2.center[0]).toBeLessThan(result.nodes.merge.center[0]);
    expect(result.nodes.merge.center[0]).toBeLessThan(result.nodes.plan.center[0]);

    // Explicit sequence parent link inside a ladder is not drawn twice.
    const ladderLinks = result.edges.filter(
      (edge) =>
        (edge.arrow.startBinding as { elementId?: string } | null)?.elementId === result.nodes.l1.bindingTarget?.id &&
        (edge.arrow.endBinding as { elementId?: string } | null)?.elementId === result.nodes.l2.bindingTarget?.id,
    );
    expect(ladderLinks).toHaveLength(1);

    // Legend sits below the diagram content.
    const lowestNodeBottom = Math.max(...Object.values(result.nodes).map((n) => n.bounds.bottom));
    expect(result.legend!.bounds.top).toBeGreaterThanOrEqual(lowestNodeBottom);

    // Connectors are painted before dots.
    const lastArrowIndex = Math.max(...result.edges.map((e) => scene.elements.indexOf(e.arrow)));
    const firstDotIndex = Math.min(...Object.values(result.nodes).map((n) => scene.elements.indexOf(n.dot)));
    expect(lastArrowIndex).toBeLessThan(firstDotIndex);

    // No overlapping dots/text and every native binding survives JSON serialization.
    assertCleanTimelineScene(scene, result);
  });

  it("orders sibling nodes using explicit order values", () => {
    const scene = new Scene();
    const result = layout.timelineTree(scene, {
      branches: [
        { id: "main", label: "Main", style: "chain" },
        { id: "opts", label: "Options", style: "list" },
      ],
      nodes: [
        { id: "late", title: "Second step", branch: "main", time: "Day 1", order: 2 },
        { id: "early", title: "First step", branch: "main", time: "Day 1", order: 1 },
        { id: "optB", title: "Option B", branch: "opts", time: "Day 2", parents: ["late"], order: 2 },
        { id: "optA", title: "Option A", branch: "opts", time: "Day 2", parents: ["late"], order: 1 },
      ],
      axis: { mode: "slice" },
    });

    expect(result.nodes.early.center[0]).toBeLessThan(result.nodes.late.center[0]);
    expect(result.nodes.optA.center[1]).toBeLessThan(result.nodes.optB.center[1]);
    assertSerializedNativeBindings(scene, true);
  });

  it("differentiates compact vs branch laneMode and tree vs git branchStyle", () => {
    const disjointSpec: TimelineTreeSpec = {
      branches: [
        { id: "main", label: "Main", style: "chain" },
        { id: "early", label: "Early spike", style: "chain" },
        { id: "late", label: "Late spike", style: "chain" },
      ],
      nodes: [
        { id: "n1", title: "Init", branch: "main", time: "W1" },
        { id: "e1", title: "Spike 1", branch: "early", time: "W2", parents: ["n1"] },
        { id: "n2", title: "Milestone", branch: "main", time: "W3", parents: ["n1", "e1"] },
        { id: "l1", title: "Spike 2", branch: "late", time: "W4", parents: ["n2"] },
        { id: "n3", title: "Finish", branch: "main", time: "W5", parents: ["n2", "l1"] },
      ],
      axis: { mode: "slice" },
    };

    const branchScene = new Scene();
    const byBranch = layout.timelineTree(branchScene, { ...disjointSpec, laneMode: "branch" });
    const compactScene = new Scene();
    const compact = layout.timelineTree(compactScene, { ...disjointSpec, laneMode: "compact" });

    expect(byBranch.lanes.early).not.toBe(byBranch.lanes.late);
    expect(new Set(Object.values(compact.lanes)).size).toBeLessThan(
      new Set(Object.values(byBranch.lanes)).size,
    );
    expect(compact.block.bounds.height).toBeLessThanOrEqual(byBranch.block.bounds.height);
    assertCleanTimelineScene(branchScene, byBranch);
    assertCleanTimelineScene(compactScene, compact);

    const parallelSpec: TimelineTreeSpec = {
      branches: [
        { id: "main", label: "Main", style: "chain" },
        { id: "b1", label: "Branch A", style: "chain" },
        { id: "b2", label: "Branch B", style: "chain" },
      ],
      nodes: [
        { id: "root", title: "Root", branch: "main", time: "W1" },
        { id: "a1", title: "Work A", branch: "b1", time: "W2", parents: ["root"] },
        { id: "b1n", title: "Work B", branch: "b2", time: "W2", parents: ["root"] },
        { id: "end", title: "Merge", branch: "main", time: "W3", parents: ["root", "a1", "b1n"] },
      ],
      axis: { mode: "slice" },
      laneMode: "branch",
    };

    const treeScene = new Scene();
    const tree = layout.timelineTree(treeScene, { ...parallelSpec, branchStyle: "tree" });
    const gitScene = new Scene();
    const git = layout.timelineTree(gitScene, { ...parallelSpec, branchStyle: "git" });

    const treeOffsets = [tree.lanes.b1 - tree.lanes.main, tree.lanes.b2 - tree.lanes.main];
    expect(Math.min(...treeOffsets)).toBeLessThan(0);
    expect(Math.max(...treeOffsets)).toBeGreaterThan(0);

    const gitOffsets = [git.lanes.b1 - git.lanes.main, git.lanes.b2 - git.lanes.main];
    expect(gitOffsets.every((offset) => offset > 0) || gitOffsets.every((offset) => offset < 0)).toBe(true);
    assertCleanTimelineScene(treeScene, tree);
    assertCleanTimelineScene(gitScene, git);
  });

  it("keeps the outgoing edge outside a right-hand label and its sublabel", () => {
    const scene = new Scene();
    const { nodes, edges } = layout.timelineTree(scene, {
      nodes: [
        { id: "a", title: "Long right label", sublabel: "Sample group", labelPlacement: "right" },
        { id: "b", title: "Next check", parents: ["a"] },
      ],
    });
    const [edge] = edges;
    expect(edge.points[0][0]).toBeGreaterThan(nodes.a.labelBounds!.right);
    expect(polylineIntersectsBounds(edge.points, nodes.a.labelBounds!)).toBe(false);
    expect(nodes.a.elements).toContain(nodes.a.exit.anchor.bindingTarget);
    assertNativeBindings(scene.elements, { requireBoundArrows: true });
    expect(scene.renderHtml().diagnostics).toEqual([]);
  });

  it("moves nodes, row ports, legend and native routes together as a composed block", () => {
    const scene = new Scene();
    const other = scene.rect(1, 2, 30, 40);
    const tree = layout.timelineTree(scene, {
      branches: [{ id: "main" }, { id: "steps", style: "ladder" }],
      nodes: [
        { id: "start", title: "Start", time: "Day 1" },
        { id: "a", title: "Gate", parents: ["start"], time: "Day 2", branch: "steps" },
        { id: "b", title: "Deploy", parents: ["a"], time: "Day 2", branch: "steps" },
      ],
      legend: [{ label: "Steps" }],
    });
    const before = tree.block.elements.map(e => [Number(e.x), Number(e.y)]);
    const port = tree.nodes.b.entry.point;
    const starts = tree.edges.map(e => [...e.points[0]]);
    const left = tree.slices[0].x;
    tree.block.translated(100, 20);
    expect(other).toMatchObject({ x: 1, y: 2 });
    tree.block.elements.forEach((e, i) => {
      expect(e.x).toBeCloseTo(before[i][0] + 100);
      expect(e.y).toBeCloseTo(before[i][1] + 20);
    });
    expect(tree.slices[0].x).toBe(left + 100);
    expect(tree.nodes.b.entry.point).toEqual([port[0] + 100, port[1] + 20]);
    tree.edges.forEach((e, i) => expect(e.points[0]).toEqual([starts[i][0] + 100, starts[i][1] + 20]));
    assertNativeBindings(scene.elements, { requireBoundArrows: true });
  });

  it("supports axis mode none without emitting time bands", () => {
    const scene = new Scene();
    const result = layout.timelineTree(scene, {
      nodes: [
        { id: "a", title: "Draft" },
        { id: "b", title: "Review", parents: ["a"] },
        { id: "c", title: "Publish", parents: ["b"] },
      ],
      axis: { mode: "none" },
    });

    expect(result.slices).toEqual([]);
    expect(result.nodes.a.center[0]).toBeLessThan(result.nodes.b.center[0]);
    expect(result.nodes.b.center[0]).toBeLessThan(result.nodes.c.center[0]);
    assertCleanTimelineScene(scene, result);
  });

  it("isolates two side-by-side timeline trees with distinct node IDs and shared branch IDs in serialized JSON and popover HTML, and rejects colliding node IDs before mutating the scene", () => {
    interface SerializedPopoverObject {
      title: string;
      code?: string;
      summary?: string;
      details?: string;
      breadcrumb?: string[];
      tags?: string[];
      links?: Array<{ label: string; href: string }>;
    }
    const parsePopoverData = (html: string) => {
      const match = /<script type="application\/json" class="ld-data">([\s\S]*?)<\/script>/.exec(html);
      expect(match).toBeTruthy();
      return JSON.parse(match![1]) as {
        objects: Record<string, SerializedPopoverObject>;
        adjacency: Record<string, string[]>;
      };
    };
    const extractHitKeys = (html: string): Set<string> =>
      new Set([...html.matchAll(/data-locus-hit="([^"]+)"/g)].map((m) => m[1]));

    const sharedBranches: TimelineTreeSpec["branches"] = [
      { id: "main", label: "Main", color: "#2563eb", style: "chain" },
      { id: "trials", label: "Trials", color: "#0f766e", style: "list" },
    ];

    // 1. Distinct node IDs across two side-by-side timeline trees (reusing branch IDs) stay isolated in serialized Excalidraw JSON and popover HTML.
    const distinctScene = new Scene({ seed: 10 });
    const alpha = layout.timelineTree(distinctScene, {
      branches: sharedBranches,
      nodes: [
        {
          id: "alpha-start",
          title: "Alpha Baseline",
          branch: "main",
          code: "A-1",
          summary: "Alpha baseline run",
          details: "Recorded initial baseline.",
          tags: ["alpha"],
          links: [{ label: "Spec", href: "#alpha-spec" }],
          time: "2026-04-01",
        },
        {
          id: "alpha-opt",
          title: "Alpha Option",
          branch: "trials",
          code: "A-2",
          summary: "Alpha candidate",
          details: "Tested batch index.",
          time: "2026-04-02",
          parents: ["alpha-start"],
          status: "accepted",
        },
        {
          id: "alpha-ship",
          title: "Alpha Release",
          branch: "main",
          code: "A-3",
          summary: "Alpha release",
          time: "2026-04-04",
          parents: ["alpha-start", "alpha-opt"],
          status: "active",
        },
      ],
    });
    const beta = layout.timelineTree(distinctScene, {
      branches: sharedBranches,
      nodes: [
        {
          id: "beta-start",
          title: "Beta Baseline",
          branch: "main",
          code: "B-1",
          summary: "Beta baseline run",
          details: "Recorded second baseline.",
          tags: ["beta"],
          links: [{ label: "Notes", href: "#beta-notes" }],
          time: "2026-05-01",
        },
        {
          id: "beta-opt",
          title: "Beta Option",
          branch: "trials",
          code: "B-2",
          summary: "Beta candidate",
          details: "Tested query cache.",
          time: "2026-05-02",
          parents: ["beta-start"],
          status: "accepted",
        },
        {
          id: "beta-ship",
          title: "Beta Release",
          branch: "main",
          code: "B-3",
          summary: "Beta release",
          time: "2026-05-04",
          parents: ["beta-start", "beta-opt"],
          status: "active",
        },
      ],
    });
    beta.block.translated(Math.ceil(alpha.block.bounds.right) + 80, 0);

    expect(alpha.block.bounds.right).toBeLessThan(beta.block.bounds.left);
    assertSerializedNativeBindings(distinctScene, true);
    const serializedJson = JSON.parse(distinctScene.toJson()) as { elements: ElementLike[] };
    const serializedTexts = serializedJson.elements
      .filter((el) => el.type === "text" && el.isDeleted === false)
      .map((el) => String(el.text ?? ""));
    for (const title of [
      "Alpha Baseline",
      "Alpha Option",
      "Alpha Release",
      "Beta Baseline",
      "Beta Option",
      "Beta Release",
    ]) {
      expect(serializedTexts).toContain(title);
    }

    expect(distinctScene.renderHtml({ layout: "popover" }).diagnostics).toEqual([]);
    const distinctHtml = distinctScene.toHtml({ layout: "popover" });
    const distinctHits = extractHitKeys(distinctHtml);
    const distinctData = parsePopoverData(distinctHtml);

    for (const key of [
      "node:alpha-start",
      "node:alpha-opt",
      "node:alpha-ship",
      "node:beta-start",
      "node:beta-opt",
      "node:beta-ship",
    ]) {
      expect(distinctHits.has(key)).toBe(true);
    }
    expect(distinctData.objects["node:alpha-start"]).toMatchObject({
      title: "Alpha Baseline",
      code: "A-1",
      summary: "Alpha baseline run",
      details: "Recorded initial baseline.",
      tags: ["alpha"],
      links: [{ label: "Spec", href: "#alpha-spec" }],
      breadcrumb: ["Main"],
    });
    expect(distinctData.objects["node:beta-start"]).toMatchObject({
      title: "Beta Baseline",
      code: "B-1",
      summary: "Beta baseline run",
      details: "Recorded second baseline.",
      tags: ["beta"],
      links: [{ label: "Notes", href: "#beta-notes" }],
      breadcrumb: ["Main"],
    });
    expect(distinctData.objects["node:alpha-opt"]).toMatchObject({
      title: "Alpha Option",
      code: "A-2",
      summary: "Alpha candidate",
      breadcrumb: ["Trials"],
    });
    expect(distinctData.objects["node:beta-opt"]).toMatchObject({
      title: "Beta Option",
      code: "B-2",
      summary: "Beta candidate",
      breadcrumb: ["Trials"],
    });
    for (const alphaKey of ["node:alpha-start", "node:alpha-opt", "node:alpha-ship"]) {
      expect(distinctData.adjacency[alphaKey].every((neighbor) => !neighbor.includes("beta-"))).toBe(true);
    }
    for (const betaKey of ["node:beta-start", "node:beta-opt", "node:beta-ship"]) {
      expect(distinctData.adjacency[betaKey].every((neighbor) => !neighbor.includes("alpha-"))).toBe(true);
    }

    // 2. Duplicate node IDs across two trees in one Scene throw before mutating elements, bindings, JSON, or HTML export.
    const collidingScene = new Scene({ seed: 10 });
    layout.timelineTree(collidingScene, {
      branches: sharedBranches,
      nodes: [
        { id: "start", title: "Alpha Baseline", branch: "main", code: "A-1", summary: "Alpha start", time: "2026-04-01" },
        { id: "opt", title: "Alpha Option", branch: "trials", code: "A-2", summary: "Alpha trial", time: "2026-04-02", parents: ["start"] },
        { id: "ship", title: "Alpha Release", branch: "main", code: "A-3", summary: "Alpha release", time: "2026-04-04", parents: ["start", "opt"] },
      ],
    });
    const elementsBefore = collidingScene.elements.length;
    const bindingsBefore = structuredClone(collidingScene.getBindings());
    const jsonBefore = collidingScene.toJson();
    const htmlBefore = collidingScene.toHtml({ layout: "popover" });

    expect(() =>
      layout.timelineTree(collidingScene, {
        branches: sharedBranches,
        nodes: [
          { id: "start", title: "Beta Baseline", branch: "main", code: "B-1", summary: "Beta start", time: "2026-05-01" },
          { id: "opt", title: "Beta Option", branch: "trials", code: "B-2", summary: "Beta trial", time: "2026-05-02", parents: ["start"] },
          { id: "beta-only", title: "Beta Followup", branch: "main", code: "B-3", summary: "Beta followup", time: "2026-05-04", parents: ["start", "opt"] },
        ],
      }),
    ).toThrow(/Timeline node id already exists in scene.*"start", "opt"/);

    expect(collidingScene.elements).toHaveLength(elementsBefore);
    expect(collidingScene.getBindings()).toEqual(bindingsBefore);
    expect(collidingScene.toJson()).toBe(jsonBefore);
    expect(collidingScene.renderHtml({ layout: "popover" }).diagnostics).toEqual([]);
    const htmlAfter = collidingScene.toHtml({ layout: "popover" });
    expect(htmlAfter).toBe(htmlBefore);
    const cleanData = parsePopoverData(htmlAfter);
    expect(cleanData.objects["node:beta-only"]).toBeUndefined();
    expect(cleanData.adjacency["node:start"]).not.toContain("node:beta-only");
    expect(cleanData.adjacency["node:opt"]).not.toContain("node:beta-only");

    // 3. Duplicate node ID within a single tree still rejects before mutating the scene.
    expect(() =>
      layout.timelineTree(collidingScene, {
        nodes: [
          { id: "dup", title: "First", time: "2026-06-01" },
          { id: "dup", title: "Second", time: "2026-06-02" },
        ],
      }),
    ).toThrow('Duplicate node id "dup".');
    expect(collidingScene.elements).toHaveLength(elementsBefore);
    expect(collidingScene.getBindings()).toEqual(bindingsBefore);
    expect(collidingScene.toJson()).toBe(jsonBefore);
  });

  it.each(["binding", "block"] as const)("rejects an existing %s node before modifying the scene", (kind) => {
    const scene = new Scene({ seed: 10 });
    const dot = scene.ellipse(10, 10, 10, 10);
    const target = { kind: "node", id: "saved" } as const;
    if (kind === "binding") {
      scene.registerBinding({ target, title: "Saved", elementIds: [String(dot.id)] });
    } else {
      scene.group([dot]).withSemanticId({ ...target, title: "Saved" });
    }
    const initialJson = scene.toJson();
    const initialHtml = scene.toHtml({ layout: "popover" });
    const initialBindings = structuredClone(scene.getBindings());
    expect(() =>
      layout.timelineTree(scene, {
        nodes: [
          { id: "new-node", title: "New", time: "2026-04-02" },
          { id: "saved", title: "Reused", time: "2026-04-03", parents: ["new-node"] },
        ],
      }),
    ).toThrow(/Timeline node id already exists in scene.*"saved"/);
    expect(scene.toJson()).toBe(initialJson);
    expect(scene.toHtml({ layout: "popover" })).toBe(initialHtml);
    expect(scene.getBindings()).toEqual(initialBindings);
  });

  it("keeps node IDs distinct from area, edge, and branch IDs in serialized HTML", () => {
    const scene = new Scene({ seed: 10 });
    const areaShape = scene.ellipse(10, 10, 10, 10);
    scene.group([areaShape]).withSemanticId({ kind: "area", id: "shared", title: "Group" });
    const edgeShape = scene.ellipse(30, 10, 10, 10);
    scene.registerBinding({ target: { kind: "edge", id: "shared" }, title: "Link", elementIds: [String(edgeShape.id)] });
    layout.timelineTree(scene, {
      branches: [{ id: "shared", label: "Track", style: "chain", color: "#2563eb" }],
      nodes: [{ id: "shared", title: "Stage", code: "S-1", summary: "Shared ID in node namespace", time: "2026-04-02", branch: "shared" }],
    });
    const { diagnostics } = scene.renderHtml({ layout: "popover" });
    expect(diagnostics).toEqual([]);
    const html = scene.toHtml({ layout: "popover" });
    const match = /<script type="application\/json" class="ld-data">([\s\S]*?)<\/script>/.exec(html);
    expect(match).toBeTruthy();
    const parsed = JSON.parse(match![1]) as {
      objects: Record<string, { title: string; code?: string; summary?: string; breadcrumb?: string[] }>;
    };
    expect(parsed.objects["node:shared"]).toMatchObject({
      title: "Stage",
      code: "S-1",
      summary: "Shared ID in node namespace",
      breadcrumb: ["Track"],
    });
    expect(parsed.objects["area:shared"].title).toBe("Group");
    expect(parsed.objects["edge:shared"].title).toBe("Link");
  });

  it("scans occupied edges once per timelineTree or ladder forkList while observing key changes and keeping distinct HTML hit areas", () => {
    const scene = new Scene({ target: "t3-html", seed: 10 });
    for (let i = 0; i < 6; i += 1) {
      const bg = scene.rect(20 + i * 30, 500, 24, 18);
      scene.group([bg]).withBindingTarget(bg).withSemanticId({ kind: "node", id: `bg-${i}`, title: `BG ${i}` });
    }

    const renamedLine = scene.line([[20, 320], [180, 320]]);
    const renamedBlock = scene.group([renamedLine]).withBindingTarget(renamedLine).withSemanticId({
      kind: "edge",
      id: "old--edge",
      title: "Original Edge Key",
    });
    const sceneLadderLine = scene.line([[20, 350], [180, 350]]);
    scene.registerBinding({
      target: { kind: "edge", id: "step1--step2" },
      title: "Pre-existing Scene Ladder Edge",
      elementIds: [String(sceneLadderLine.id)],
      anchorId: String(sceneLadderLine.id),
    });
    const legendLine = scene.line([[20, 380], [180, 380]]);
    scene.group([legendLine]).withBindingTarget(legendLine).withSemanticId({
      kind: "edge",
      id: "a--b--c",
      title: "Legend a--b--c",
    });

    // Rename old--edge -> c--d before building the tree.
    renamedBlock.withSemanticId({
      kind: "edge",
      id: "c--d",
      title: "Renamed Block Edge",
      content: { summary: "Renamed before tree" },
    });

    function measureScans<T>(run: () => T): { result: T; elementPasses: number; elementVisits: number; bindingReads: number } {
      let elementPasses = 0;
      let elementVisits = 0;
      let bindingReads = 0;
      const rawElements = scene.elements;
      scene.elements = new Proxy(rawElements, {
        get(target, prop, receiver) {
          if (prop === Symbol.iterator) {
            return function* () {
              elementPasses += 1;
              for (const item of target) {
                elementVisits += 1;
                yield item;
              }
            };
          }
          return Reflect.get(target, prop, receiver);
        },
      });
      const rawGetBindings = scene.getBindings.bind(scene);
      scene.getBindings = () => {
        bindingReads += 1;
        return rawGetBindings();
      };
      try {
        return { result: run(), elementPasses, elementVisits, bindingReads };
      } finally {
        scene.elements = rawElements;
        scene.getBindings = rawGetBindings;
      }
    }

    const elementsBeforeTree = scene.elements.length;
    const treeScan = measureScans(() =>
      layout.timelineTree(scene, {
        branches: [
          { id: "main", label: "Main", style: "chain", lane: 0 },
          { id: "steps", label: "Steps", style: "ladder", lane: 1 },
        ],
        nodes: [
          { id: "a--b", branch: "main", title: "AB", time: "2026-04-01" },
          { id: "c", branch: "main", title: "C", time: "2026-04-02", parents: ["a--b"] },
          { id: "a", branch: "main", title: "A", time: "2026-04-03", parents: ["c"] },
          { id: "b--c", branch: "main", title: "BC", time: "2026-04-04", parents: ["a"] },
          { id: "d", branch: "main", title: "D", time: "2026-04-05", parents: ["c"] },
          { id: "step1", branch: "steps", title: "Step 1", time: "2026-04-03", parents: ["c"] },
          { id: "step2", branch: "steps", title: "Step 2", time: "2026-04-03", parents: ["step1"] },
          { id: "step3", branch: "steps", title: "Step 3", time: "2026-04-03", parents: ["step2"] },
        ],
      }),
    );
    expect(treeScan.elementPasses).toBe(1);
    expect(treeScan.elementVisits).toBe(elementsBeforeTree);
    expect(treeScan.bindingReads).toBe(1);

    const elementsBeforeLadder = scene.elements.length;
    const ladderScan = measureScans(() =>
      layout.forkList(
        scene,
        [60, 560],
        [
          { id: "l-a--b", label: "Step AB", status: "done" },
          { id: "c-step", label: "Step C", status: "done" },
          { id: "l-a", label: "Step A", status: "done" },
          { id: "b--c-step", label: "Step BC", status: "done" },
        ],
        { style: "ladder", connected: true },
      ),
    );
    expect(ladderScan.elementPasses).toBe(1);
    expect(ladderScan.elementVisits).toBe(elementsBeforeLadder);
    expect(ladderScan.bindingReads).toBe(1);

    const listElementsBefore = scene.elements.length;
    const listScan = measureScans(() =>
      layout.forkList(
        scene,
        [320, 560],
        [
          { id: "list-1", label: "L1", status: "done" },
          { id: "list-2", label: "L2", status: "done" },
        ],
        { style: "list", connected: true },
      ),
    );
    expect(listScan.elementPasses).toBe(0);
    expect(listScan.elementVisits).toBe(0);
    expect(listScan.bindingReads).toBe(0);
    expect(scene.elements.length).toBeGreaterThan(listElementsBefore);

    // Standalone ladder forkList with two distinct pairs generating the same occupied base ID ("a--b--c").
    const standaloneLadderScene = new Scene({ target: "t3-html", seed: 11 });
    const standaloneLegend = standaloneLadderScene.line([[0, 300], [100, 300]]);
    standaloneLadderScene.group([standaloneLegend]).withSemanticId({ kind: "edge", id: "a--b--c", title: "Legend" });
    layout.forkList(
      standaloneLadderScene,
      [60, 80],
      [
        { id: "a--b", label: "Build", status: "done" },
        { id: "c", label: "Check", status: "done" },
        { id: "a", label: "Review", status: "done" },
        { id: "b--c", label: "Ship", status: "done" },
      ],
      { style: "ladder", connected: true },
    );
    expect(standaloneLadderScene.renderHtml({ layout: "popover" }).diagnostics).toEqual([]);
    const standaloneHtml = standaloneLadderScene.toHtml({ layout: "popover" });
    const standaloneData = JSON.parse(/<script type="application\/json" class="ld-data">([\s\S]*?)<\/script>/.exec(standaloneHtml)![1]) as {
      objects: Record<string, { title: string }>;
      adjacency: Record<string, string[]>;
      edgeEndpoints: Record<string, [string, string]>;
    };
    const standaloneHits = [...standaloneHtml.matchAll(/data-locus-hit="([^"]+)"/g)].map((m) => m[1]);
    const standaloneFallbacks = Object.keys(standaloneData.edgeEndpoints).filter((k) => k.startsWith("edge:a--b--c-"));
    expect(standaloneData.objects["edge:a--b--c"]?.title).toBe("Legend");
    expect(standaloneFallbacks).toHaveLength(2);
    expect(standaloneHits).toEqual(expect.arrayContaining(["edge:a--b--c", ...standaloneFallbacks]));
    expect(standaloneFallbacks.map((k) => standaloneData.edgeEndpoints[k]).sort()).toEqual([
      ["node:a", "node:b--c"],
      ["node:a--b", "node:c"],
    ]);

    // Vacated old--edge is reused by standalone branchCurve, and an external key change between standalone curves is observed.
    const oldFrom = layout.dotNode(scene, [20, 720], { id: "old", title: "Old" });
    const oldTo = layout.dotNode(scene, [180, 720], { id: "edge", title: "Edge" });
    layout.branchCurve(scene, oldFrom, oldTo, { kind: "straight" });
    const repeatOld = layout.branchCurve(scene, oldFrom, oldTo, { kind: "fork" });

    const midLine = scene.line([[240, 720], [360, 720]]);
    const midBlock = scene.group([midLine]).withBindingTarget(midLine).withSemanticId({
      kind: "edge",
      id: "temp--key",
      title: "Temporary Mid Edge",
    });
    const m1 = layout.dotNode(scene, [240, 760], { id: "m1", title: "M1" });
    const m2 = layout.dotNode(scene, [360, 760], { id: "m2", title: "M2" });
    midBlock.withSemanticId({
      kind: "edge",
      id: "m1--m2",
      title: "Renamed Between Curves",
    });
    const midCurve = layout.branchCurve(scene, m1, m2, { kind: "straight" });

    expect(scene.renderHtml({ layout: "popover" }).diagnostics).toEqual([]);
    const html = scene.toHtml({ layout: "popover" });
    expect(scene.toHtml({ layout: "popover" })).toBe(html);
    const data = JSON.parse(/<script type="application\/json" class="ld-data">([\s\S]*?)<\/script>/.exec(html)![1]) as {
      objects: Record<string, { title: string; summary?: string }>;
      adjacency: Record<string, string[]>;
      edgeEndpoints: Record<string, [string, string]>;
    };
    const hits = [...html.matchAll(/data-locus-hit="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(hits).size).toBe(hits.length);

    const tree = treeScan.result;
    const findTreeEdge = (fromId: string, toId: string) =>
      tree.edges.find(
        (edge) =>
          (edge.arrow.startBinding as { elementId?: string } | null)?.elementId === tree.nodes[fromId].bindingTarget?.id
          && (edge.arrow.endBinding as { elementId?: string } | null)?.elementId === tree.nodes[toId].bindingTarget?.id,
      )!;
    const cdFallback = `edge:c--d-${String(findTreeEdge("c", "d").arrow.id)}`;
    const ladderFallback = `edge:step1--step2-${String(findTreeEdge("step1", "step2").arrow.id)}`;
    const abToCFallback = `edge:a--b--c-${String(findTreeEdge("a--b", "c").arrow.id)}`;
    const aToBcFallback = `edge:a--b--c-${String(findTreeEdge("a", "b--c").arrow.id)}`;
    const repeatOldFallback = `edge:old--edge-${String(repeatOld.arrow.id)}`;
    const midFallback = `edge:m1--m2-${String(midCurve.arrow.id)}`;

    expect(abToCFallback).not.toBe(aToBcFallback);
    expect(data.objects["edge:c--d"]).toMatchObject({ title: "Renamed Block Edge", summary: "Renamed before tree" });
    expect(data.objects[cdFallback]?.title).toBe("c → d");
    expect(data.objects["edge:step1--step2"]?.title).toBe("Pre-existing Scene Ladder Edge");
    expect(data.objects[ladderFallback]?.title).toBe("step1 → step2");
    expect(data.objects["edge:step2--step3"]?.title).toBe("step2 → step3");
    expect(data.objects["edge:a--b--c"]?.title).toBe("Legend a--b--c");
    expect(data.objects[abToCFallback]?.title).toBe("a--b → c");
    expect(data.objects[aToBcFallback]?.title).toBe("a → b--c");
    expect(data.objects["edge:old--edge"]?.title).toBe("old → edge");
    expect(data.objects[repeatOldFallback]?.title).toBe("old → edge");
    expect(data.objects["edge:m1--m2"]?.title).toBe("Renamed Between Curves");
    expect(data.objects[midFallback]?.title).toBe("m1 → m2");

    for (const key of [
      "edge:c--d",
      cdFallback,
      "edge:step1--step2",
      ladderFallback,
      "edge:step2--step3",
      "edge:a--b--c",
      abToCFallback,
      aToBcFallback,
      "edge:old--edge",
      repeatOldFallback,
      "edge:m1--m2",
      midFallback,
    ]) {
      expect(hits).toContain(key);
    }
    expect(data.adjacency["edge:c--d"]).toEqual([]);
    expect(data.edgeEndpoints[cdFallback]).toEqual(["node:c", "node:d"]);
    expect(data.adjacency["node:c"]).toEqual(expect.arrayContaining([cdFallback, "node:d"]));
    expect(data.adjacency["node:step1"]).toEqual(expect.arrayContaining([ladderFallback, "node:step2"]));
    expect(data.edgeEndpoints[abToCFallback]).toEqual(["node:a--b", "node:c"]);
    expect(data.edgeEndpoints[aToBcFallback]).toEqual(["node:a", "node:b--c"]);
  });
});
