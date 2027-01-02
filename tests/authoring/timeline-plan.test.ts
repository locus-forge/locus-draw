import { describe, expect, it } from "vitest";
import { planTimeline } from "../../src/authoring/timeline/plan.js";
import type { MeasureGroup, TimelineGroup, TimelinePlan } from "../../src/authoring/timeline/plan-types.js";
import type { Footprint, TimelineNode, TimelineTreeSpec } from "../../src/authoring/timeline/types.js";

const mockMeasure: MeasureGroup = (nodes, branch, placement) => {
  if (branch.style === "list" || branch.style === "ladder") {
    const rowStep = 24;
    const indent = branch.style === "ladder" ? (nodes.length - 1) * 14 : 0;
    const maxLabel = Math.max(...nodes.map(node => (node.label ?? node.title).length * 7));
    const totalSpan = Math.max(0, nodes.length - 1) * rowStep;
    const above = branch.inline ? 10 : totalSpan / 2 + 10;
    const below = branch.inline ? totalSpan + 10 : totalSpan / 2 + 10;
    return {
      left: 14,
      right: indent + 18 + maxLabel,
      above,
      below,
    };
  }

  const label = nodes[0].label ?? nodes[0].title;
  const halfWidth = Math.max(12, Math.ceil((label.length * 7) / 2));
  if (placement === "right") {
    return { left: 10, right: 14 + label.length * 7, above: 10, below: 10 };
  }
  return {
    left: halfWidth,
    right: halfWidth,
    above: placement === "above" ? 26 : 10,
    below: placement === "below" ? 26 : 10,
  };
};

function groupOf(plan: TimelinePlan, nodeId: string): TimelineGroup {
  const found = plan.groups.find(group => group.nodes.some(node => node.id === nodeId));
  if (!found) throw new Error(`Missing group for node "${nodeId}".`);
  return found;
}

function assertPlanInvariants(spec: TimelineTreeSpec, plan: TimelinePlan, minLaneGap = 24, minColGap = 36): void {
  // 1. Every node appears in exactly one group.
  const seen = new Map<string, TimelineGroup>();
  for (const group of plan.groups) {
    for (const node of group.nodes) {
      expect(seen.has(node.id), `node ${node.id} duplicated`).toBe(false);
      seen.set(node.id, group);
    }
  }
  expect(seen.size).toBe(spec.nodes.length);

  // 2. Plan groups are strictly ordered by (column, lane) with no cell collision.
  for (let i = 1; i < plan.groups.length; i++) {
    const prev = plan.groups[i - 1];
    const curr = plan.groups[i];
    const ordered = prev.column < curr.column || (prev.column === curr.column && prev.lane < curr.lane);
    expect(ordered, `groups[${i - 1}] and groups[${i}] out of order or stacked`).toBe(true);
  }

  // 3. Every dependency edge is preserved with zero dropped or invented internal edges.
  for (const node of spec.nodes) {
    const target = seen.get(node.id)!;
    for (const parentId of node.parents ?? []) {
      const source = seen.get(parentId)!;
      if (source === target) {
        expect(source.branch.style).toBe("ladder");
        const pIdx = source.nodes.findIndex(item => item.id === parentId);
        const cIdx = source.nodes.findIndex(item => item.id === node.id);
        expect(cIdx, `ladder edge ${parentId} -> ${node.id} must be consecutive`).toBe(pIdx + 1);
      } else {
        expect(source.column, `edge ${parentId} -> ${node.id} must go left-to-right`).toBeLessThan(target.column);
      }
    }
  }

  // 4. Every ladder step corresponds to a real parent -> child edge (zero invented edges).
  for (const group of plan.groups) {
    if (group.branch.style === "ladder") {
      for (let i = 1; i < group.nodes.length; i++) {
        const prev = group.nodes[i - 1];
        const curr = group.nodes[i];
        expect(curr.parents ?? [], `ladder invented edge ${prev.id} -> ${curr.id}`).toContain(prev.id);
      }
    }
  }

  // 5. True vertical gap between consecutive lane envelopes >= minLaneGap.
  const lanes = [...new Set(plan.groups.map(group => group.lane))].sort((a, b) => a - b);
  const laneBounds = lanes.map(lane => {
    const members = plan.groups.filter(group => group.lane === lane);
    return {
      lane,
      top: Math.min(...members.map(group => group.at[1] - group.size.above)),
      bottom: Math.max(...members.map(group => group.at[1] + group.size.below)),
    };
  });
  for (let i = 1; i < laneBounds.length; i++) {
    expect(laneBounds[i].top - laneBounds[i - 1].bottom).toBeGreaterThanOrEqual(minLaneGap);
  }

  // 6. True horizontal gap between consecutive column footprints >= minColGap.
  const cols = [...new Set(plan.groups.map(group => group.column))].sort((a, b) => a - b);
  const colBounds = cols.map(col => {
    const members = plan.groups.filter(group => group.column === col);
    return {
      col,
      left: Math.min(...members.map(group => group.at[0] - group.size.left)),
      right: Math.max(...members.map(group => group.at[0] + group.size.right)),
    };
  });
  for (let i = 1; i < colBounds.length; i++) {
    expect(colBounds[i].left - colBounds[i - 1].right).toBeGreaterThanOrEqual(minColGap);
  }

  // 7. Every footprint sits cleanly inside [0, width] x [header, height] with zero pairwise overlap.
  const headerBottom = plan.slices.length > 0 ? 32 : 0;
  for (const group of plan.groups) {
    expect(group.at[0] - group.size.left).toBeGreaterThanOrEqual(0);
    expect(group.at[0] + group.size.right).toBeLessThanOrEqual(plan.width);
    expect(group.at[1] - group.size.above).toBeGreaterThanOrEqual(headerBottom);
    expect(group.at[1] + group.size.below).toBeLessThanOrEqual(plan.height);
  }
  for (let i = 0; i < plan.groups.length; i++) {
    const a = plan.groups[i];
    for (let j = i + 1; j < plan.groups.length; j++) {
      const b = plan.groups[j];
      const separated =
        a.at[0] + a.size.right <= b.at[0] - b.size.left
        || b.at[0] + b.size.right <= a.at[0] - a.size.left
        || a.at[1] + a.size.below <= b.at[1] - b.size.above
        || b.at[1] + b.size.below <= a.at[1] - a.size.above;
      expect(separated, `groups ${i} and ${j} overlap`).toBe(true);
    }
  }
}

describe("planTimeline", () => {
  describe("topological mode and slice header sizing", () => {
    it("lays out an undated DAG deterministically without a 32px slice header", () => {
      const spec: TimelineTreeSpec = {
        branches: [{ id: "main", label: "Main" }, { id: "feat", label: "Feature" }],
        nodes: [
          { id: "m0", title: "Start" },
          { id: "f1", title: "Prototype", branch: "feat", parents: ["m0"] },
          { id: "m1", title: "Checkpoint", parents: ["m0"] },
          { id: "m2", title: "Release", parents: ["m1", "f1"] },
        ],
      };

      const first = planTimeline(spec, mockMeasure);
      const second = planTimeline(spec, mockMeasure);
      expect(first).toEqual(second);
      expect(first.slices).toEqual([]);
      assertPlanInvariants(spec, first);

      expect(groupOf(first, "m0").column).toBe(0);
      expect(groupOf(first, "m1").column).toBe(1);
      expect(groupOf(first, "f1").column).toBe(1);
      expect(groupOf(first, "m2").column).toBe(2);

      // Compare height with an equivalent single-slice dated graph: slice mode adds exactly the 32px header.
      const datedSpec: TimelineTreeSpec = {
        ...spec,
        nodes: spec.nodes.map(node => ({ ...node, time: "2026-01-01" })),
      };
      const dated = planTimeline(datedSpec, mockMeasure);
      assertPlanInvariants(datedSpec, dated);
      expect(dated.slices).toHaveLength(1);
      expect(dated.height - first.height).toBe(32);

      const minTopNone = Math.min(...first.groups.map(group => group.at[1] - group.size.above));
      const minTopSlice = Math.min(...dated.groups.map(group => group.at[1] - group.size.above));
      expect(minTopNone).toBeLessThan(32);
      expect(minTopSlice - minTopNone).toBe(32);
    });

    it("handles a single node and disconnected roots without stacking on the same lane", () => {
      const single: TimelineTreeSpec = { nodes: [{ id: "only", title: "Only step" }] };
      const singlePlan = planTimeline(single, mockMeasure);
      assertPlanInvariants(single, singlePlan);
      expect(singlePlan.groups).toHaveLength(1);
      expect(singlePlan.lanes).toEqual({ main: 0 });

      const disconnected: TimelineTreeSpec = {
        nodes: [
          { id: "r1", title: "Root A" },
          { id: "r2", title: "Root B" },
          { id: "s1", title: "Side Root", branch: "side" },
        ],
      };
      const discPlan = planTimeline(disconnected, mockMeasure);
      assertPlanInvariants(disconnected, discPlan);
      expect(groupOf(discPlan, "r1").column).not.toBe(groupOf(discPlan, "r2").column);
      expect(groupOf(discPlan, "s1").column).toBe(0);
      expect(discPlan.lanes.side).not.toBe(discPlan.lanes.main);
    });
  });

  describe("dated slices, chronological sorting, custom slices and +Nd gaps", () => {
    it("sorts ISO days chronologically, formats labels, and emits compact +Nd gaps", () => {
      const spec: TimelineTreeSpec = {
        nodes: [
          { id: "d", title: "Ship", time: "2026-01-10", parents: ["c"] },
          { id: "a", title: "Kickoff", time: "2026-01-01" },
          { id: "c", title: "Review", time: "2026-01-06", parents: ["b"] },
          { id: "b", title: "Build", time: "2026-01-02", parents: ["a"] },
        ],
      };
      const plan = planTimeline(spec, mockMeasure);
      assertPlanInvariants(spec, plan);

      expect(plan.slices.map(slice => slice.label)).toEqual(["Jan 1", "Jan 2", "Jan 6", "Jan 10"]);
      expect(plan.slices.map(slice => slice.gapDays)).toEqual([undefined, undefined, 3, 3]);
      expect(plan.slices[0].x).toBe(0);
      expect(plan.slices[1].x).toBe(plan.slices[0].x + plan.slices[0].width);
      expect(plan.slices[2].x).toBeGreaterThan(plan.slices[1].x + plan.slices[1].width);
      expect(plan.slices[3].x).toBeGreaterThan(plan.slices[2].x + plan.slices[2].width);
      expect(plan.width).toBe(plan.slices[3].x + plan.slices[3].width);

      // Disabling showGaps removes gapDays and collapses slice bands back together.
      const noGaps = planTimeline({ ...spec, axis: { mode: "slice", showGaps: false } }, mockMeasure);
      assertPlanInvariants(spec, noGaps);
      expect(noGaps.slices.every(slice => slice.gapDays === undefined)).toBe(true);
      for (let i = 1; i < noGaps.slices.length; i++) {
        expect(noGaps.slices[i].x).toBe(noGaps.slices[i - 1].x + noGaps.slices[i - 1].width);
      }
      expect(noGaps.width).toBeLessThan(plan.width);
    });

    it("formats multi-year dates, ISO weeks, and ISO months cleanly", () => {
      const crossYear: TimelineTreeSpec = {
        nodes: [
          { id: "a", title: "Year end", time: "2025-12-30" },
          { id: "b", title: "New year", time: "2026-01-02", parents: ["a"] },
        ],
      };
      const crossPlan = planTimeline(crossYear, mockMeasure);
      expect(crossPlan.slices.map(s => s.label)).toEqual(["Dec 30 '25", "Jan 2 '26"]);
      expect(crossPlan.slices[1].gapDays).toBe(2);

      const weeks: TimelineTreeSpec = {
        nodes: [
          { id: "b", title: "W3", time: "2026-W03", parents: ["a"] },
          { id: "a", title: "W1", time: "2026-W01" },
        ],
      };
      const weekPlan = planTimeline(weeks, mockMeasure);
      expect(weekPlan.slices.map(s => s.label)).toEqual(["W01", "W03"]);
      expect(weekPlan.slices[1].gapDays).toBeUndefined();

      const months: TimelineTreeSpec = {
        nodes: [
          { id: "a", title: "Jan", time: "2026-01" },
          { id: "b", title: "Mar", time: "2026-03", parents: ["a"] },
        ],
      };
      expect(planTimeline(months, mockMeasure).slices.map(s => s.label)).toEqual(["Jan 2026", "Mar 2026"]);
    });

    it("respects explicit custom slices and infers custom slice order from dependencies", () => {
      const explicit: TimelineTreeSpec = {
        axis: { mode: "slice", slices: ["Discovery", "Unused", "Architecture & Implementation", "Launch"] },
        nodes: [
          { id: "a", title: "Scope", time: "Discovery" },
          { id: "b", title: "Build", time: "Architecture & Implementation", parents: ["a"] },
          { id: "c", title: "Go live", time: "Launch", parents: ["b"] },
        ],
      };
      const explicitPlan = planTimeline(explicit, mockMeasure);
      assertPlanInvariants(explicit, explicitPlan);
      expect(explicitPlan.slices.map(slice => slice.label)).toEqual([
        "Discovery",
        "Architecture & Implementation",
        "Launch",
      ]);
      // Long slice title widens its slice band to keep the header readable.
      expect(explicitPlan.slices[1].width).toBeGreaterThan(200);

      // Inferred custom slices order by dependency even when child is listed first.
      const inferred: TimelineTreeSpec = {
        nodes: [
          { id: "c", title: "Done", time: "Phase C", parents: ["b"] },
          { id: "b", title: "Work", time: "Phase B", parents: ["a"] },
          { id: "a", title: "Init", time: "Phase A" },
        ],
      };
      const inferredPlan = planTimeline(inferred, mockMeasure);
      assertPlanInvariants(inferred, inferredPlan);
      expect(inferredPlan.slices.map(slice => slice.label)).toEqual(["Phase A", "Phase B", "Phase C"]);
    });
  });

  describe("intra-slice order alignment and anti-stacking", () => {
    it("steps distinct orders left-to-right and aligns shared orders across branches", () => {
      const spec: TimelineTreeSpec = {
        branches: [{ id: "main" }, { id: "alpha" }, { id: "beta" }],
        nodes: [
          { id: "m0", title: "Prep", time: "2026-01-01" },
          { id: "m1", title: "Gate 1", time: "2026-01-01", parents: ["m0"], order: 1 },
          { id: "m2", title: "Gate 2", time: "2026-01-01", parents: ["m1"], order: 2 },
          { id: "a1", title: "Alpha 1", branch: "alpha", time: "2026-01-01", order: 1 },
          { id: "a2", title: "Alpha 2", branch: "alpha", time: "2026-01-01", parents: ["a1"], order: 2 },
          { id: "b2", title: "Beta 2", branch: "beta", time: "2026-01-01", order: 2 },
        ],
      };
      const plan = planTimeline(spec, mockMeasure);
      assertPlanInvariants(spec, plan);

      expect(groupOf(plan, "m0").column).toBe(0);
      expect(groupOf(plan, "m1").column).toBe(groupOf(plan, "a1").column);
      expect(groupOf(plan, "m1").column).toBeGreaterThan(groupOf(plan, "m0").column);
      expect(groupOf(plan, "m2").column).toBe(groupOf(plan, "a2").column);
      expect(groupOf(plan, "m2").column).toBe(groupOf(plan, "b2").column);
      expect(groupOf(plan, "m2").column).toBeGreaterThan(groupOf(plan, "m1").column);
    });

    it("keeps later orders strictly right of multi-step earlier orders and never stacks same-branch items", () => {
      const spec: TimelineTreeSpec = {
        branches: [{ id: "main" }, { id: "side" }],
        nodes: [
          { id: "m1", title: "M1", time: "2026-01-01", order: 1 },
          { id: "m2", title: "M2", time: "2026-01-01", parents: ["m1"], order: 1 },
          { id: "s1", title: "S1", branch: "side", time: "2026-01-01", order: 2 },
          { id: "s2", title: "S2", branch: "side", time: "2026-01-01", order: 2 },
        ],
      };
      const plan = planTimeline(spec, mockMeasure);
      assertPlanInvariants(spec, plan);

      expect(groupOf(plan, "m1").column).toBe(0);
      expect(groupOf(plan, "m2").column).toBe(1);
      expect(groupOf(plan, "s1").column).toBe(2);
      expect(groupOf(plan, "s2").column).toBe(3);
    });
  });

  describe("lane modes, branch styles, and safe inline placement", () => {
    it("reuses free intervals in compact mode, fans up/down in tree style, and pins trunk top in git style", () => {
      const sequentialSpec: TimelineTreeSpec = {
        branches: [{ id: "main" }, { id: "exp1" }, { id: "exp2" }],
        nodes: [
          { id: "m0", title: "M0" },
          { id: "e1", title: "Exp 1", branch: "exp1", parents: ["m0"] },
          { id: "m1", title: "M1", parents: ["m0", "e1"] },
          { id: "e2", title: "Exp 2", branch: "exp2", parents: ["m1"] },
          { id: "m2", title: "M2", parents: ["m1", "e2"] },
        ],
      };

      const compactTree = planTimeline(sequentialSpec, mockMeasure);
      assertPlanInvariants(sequentialSpec, compactTree);
      expect(compactTree.lanes.main).toBe(0);
      expect(compactTree.lanes.exp1).toBe(-1);
      expect(compactTree.lanes.exp2).toBe(-1);

      const dedicated = planTimeline({ ...sequentialSpec, laneMode: "branch" }, mockMeasure);
      assertPlanInvariants(sequentialSpec, dedicated);
      expect(dedicated.lanes.main).toBe(0);
      expect(dedicated.lanes.exp1).toBe(-1);
      expect(dedicated.lanes.exp2).toBe(1);

      const concurrentSpec: TimelineTreeSpec = {
        branches: [{ id: "main" }, { id: "a" }, { id: "b" }, { id: "c" }, { id: "subA" }],
        nodes: [
          { id: "m0", title: "Root" },
          { id: "a1", title: "A1", branch: "a", parents: ["m0"] },
          { id: "b1", title: "B1", branch: "b", parents: ["m0"] },
          { id: "c1", title: "C1", branch: "c", parents: ["m0"] },
          { id: "sa1", title: "Sub A", branch: "subA", parents: ["a1"] },
          { id: "m1", title: "Merge", parents: ["m0", "a1", "b1", "c1", "sa1"] },
        ],
      };

      const treePlan = planTimeline(concurrentSpec, mockMeasure);
      assertPlanInvariants(concurrentSpec, treePlan);
      expect(treePlan.lanes.main).toBe(0);
      expect(treePlan.lanes.a).toBe(-1);
      expect(treePlan.lanes.b).toBe(1);
      // Sub-branch stays on its parent's negative side instead of crossing trunk.
      expect(treePlan.lanes.subA).toBeLessThan(treePlan.lanes.a);
      expect(Math.sign(treePlan.lanes.c)).not.toBe(0);

      const gitPlan = planTimeline({ ...concurrentSpec, branchStyle: "git" }, mockMeasure);
      assertPlanInvariants(concurrentSpec, gitPlan);
      expect(gitPlan.lanes.main).toBe(0);
      for (const [branchId, lane] of Object.entries(gitPlan.lanes)) {
        if (branchId !== "main") expect(lane).toBeGreaterThan(0);
      }
      const trunkY = groupOf(gitPlan, "m0").at[1];
      for (const group of gitPlan.groups) {
        if (group.lane > 0) expect(group.at[1]).toBeGreaterThan(trunkY);
      }
    });

    it("keeps overlapping fork spans off the same compact lane", () => {
      const spec: TimelineTreeSpec = {
        branches: [{ id: "main" }, { id: "short" }, { id: "long" }],
        nodes: [
          { id: "m0", title: "Start" },
          { id: "m1", title: "Mid", parents: ["m0"] },
          { id: "s1", title: "Short", branch: "short", parents: ["m0"] },
          { id: "l1", title: "Long", branch: "long", parents: ["m0", "m1"] },
        ],
      };
      const plan = planTimeline(spec, mockMeasure);
      assertPlanInvariants(spec, plan);
      expect(plan.lanes.short).not.toBe(plan.lanes.long);
    });

    it("places inline list/ladder on trunk or parent branch when safe, and falls back when blocked", () => {
      // Safe pass-through inline list on trunk.
      const safeTrunk: TimelineTreeSpec = {
        branches: [
          { id: "main" },
          { id: "trials", style: "list", inline: true },
          { id: "parallel", style: "chain" },
        ],
        nodes: [
          { id: "m0", title: "Baseline" },
          { id: "t1", title: "Trial A", branch: "trials", parents: ["m0"] },
          { id: "t2", title: "Trial B", branch: "trials", parents: ["m0"] },
          { id: "t3", title: "Trial C", branch: "trials", parents: ["m0"] },
          { id: "p1", title: "Parallel track", branch: "parallel", parents: ["m0"] },
          { id: "m2", title: "Winner", parents: ["t1", "p1"] },
        ],
      };
      const safePlan = planTimeline(safeTrunk, mockMeasure);
      assertPlanInvariants(safeTrunk, safePlan);
      expect(safePlan.lanes.trials).toBe(0);
      expect(groupOf(safePlan, "t1").branch.inline).toBe(true);
      expect(groupOf(safePlan, "t1").placement).toBe("right");

      // Blocked by a trunk node occupying the same column -> moves to side lane with inline: false.
      const blockedByNode: TimelineTreeSpec = {
        branches: [{ id: "main" }, { id: "trials", style: "list", inline: true }],
        nodes: [
          { id: "m0", title: "Start" },
          { id: "m1", title: "Trunk step", parents: ["m0"] },
          { id: "t1", title: "Trial A", branch: "trials", parents: ["m0"] },
          { id: "t2", title: "Trial B", branch: "trials", parents: ["m0"] },
          { id: "m2", title: "Merge", parents: ["m1", "t1"] },
        ],
      };
      const blockedNodePlan = planTimeline(blockedByNode, mockMeasure);
      assertPlanInvariants(blockedByNode, blockedNodePlan);
      expect(blockedNodePlan.lanes.trials).not.toBe(0);
      expect(groupOf(blockedNodePlan, "t1").branch.inline).toBe(false);

      // Blocked by a direct trunk edge jumping across the candidate column -> moves off trunk.
      const blockedByJump: TimelineTreeSpec = {
        branches: [{ id: "main" }, { id: "dead", style: "list", inline: true }],
        nodes: [
          { id: "m0", title: "Start", time: "2026-01-01" },
          { id: "d1", title: "Dead A", branch: "dead", parents: ["m0"], time: "2026-01-02" },
          { id: "d2", title: "Dead B", branch: "dead", parents: ["m0"], time: "2026-01-02" },
          { id: "m2", title: "Next", parents: ["m0"], time: "2026-01-03" },
        ],
      };
      const blockedJumpPlan = planTimeline(blockedByJump, mockMeasure);
      assertPlanInvariants(blockedByJump, blockedJumpPlan);
      expect(blockedJumpPlan.lanes.dead).not.toBe(0);
      expect(groupOf(blockedJumpPlan, "d1").branch.inline).toBe(false);

      // Safe inline ladder on a non-trunk parent branch (lane != 0).
      const safeOnParent: TimelineTreeSpec = {
        branches: [
          { id: "main" },
          { id: "feat" },
          { id: "iters", style: "ladder", inline: true },
        ],
        nodes: [
          { id: "m0", title: "M0" },
          { id: "m1", title: "M1", parents: ["m0"] },
          { id: "m2", title: "M2", parents: ["m1"] },
          { id: "m3", title: "M3", parents: ["m2"] },
          { id: "f0", title: "Feat start", branch: "feat", parents: ["m0"] },
          { id: "i1", title: "Iter 1", branch: "iters", parents: ["f0"] },
          { id: "i2", title: "Iter 2", branch: "iters", parents: ["i1"] },
          { id: "f2", title: "Feat done", branch: "feat", parents: ["i2"] },
        ],
      };
      const parentInlinePlan = planTimeline(safeOnParent, mockMeasure);
      assertPlanInvariants(safeOnParent, parentInlinePlan);
      expect(parentInlinePlan.lanes.feat).toBe(-1);
      expect(parentInlinePlan.lanes.iters).toBe(-1);
      expect(groupOf(parentInlinePlan, "i1").branch.inline).toBe(true);
      expect(groupOf(parentInlinePlan, "i1").nodes.map(n => n.id)).toEqual(["i1", "i2"]);

      // Dedicated laneMode: "branch" keeps inline branch on its own lane with inline: false.
      const branchModeInline = planTimeline({ ...safeTrunk, laneMode: "branch" }, mockMeasure);
      assertPlanInvariants(safeTrunk, branchModeInline);
      expect(branchModeInline.lanes.trials).not.toBe(0);
      expect(groupOf(branchModeInline, "t1").branch.inline).toBe(false);
    });

    it("keeps implicit main as trunk when branches only declare side overrides and honors explicit trunk order", () => {
      const implicitMain: TimelineTreeSpec = {
        branches: [{ id: "trials", style: "list", inline: true }],
        nodes: [
          { id: "m0", title: "Start" },
          { id: "t1", title: "Trial 1", branch: "trials", parents: ["m0"] },
          { id: "t2", title: "Trial 2", branch: "trials", parents: ["m0"] },
          { id: "m1", title: "Finish", parents: ["t1"] },
        ],
      };
      const implicitPlan = planTimeline(implicitMain, mockMeasure);
      assertPlanInvariants(implicitMain, implicitPlan);
      expect(implicitPlan.lanes).toEqual({ main: 0, trials: 0 });
      expect(groupOf(implicitPlan, "t1").branch.inline).toBe(true);

      const explicitTrunk: TimelineTreeSpec = {
        branches: [{ id: "release" }, { id: "main" }],
        nodes: [
          { id: "r0", title: "Release 1", branch: "release" },
          { id: "m0", title: "Hotfix", branch: "main", parents: ["r0"] },
        ],
      };
      const explicitPlan = planTimeline(explicitTrunk, mockMeasure);
      assertPlanInvariants(explicitTrunk, explicitPlan);
      expect(explicitPlan.lanes.release).toBe(0);
      expect(explicitPlan.lanes.main).not.toBe(0);
    });

    it("ignores node times when axis.mode is explicitly none and does not mutate caller input", () => {
      const spec: TimelineTreeSpec = {
        axis: { mode: "none" },
        branches: [{ id: "main" }, { id: "side", style: "list" }],
        nodes: [
          { id: "a", title: "A", time: "2026-01-05" },
          { id: "b", title: "B", branch: "side", time: "2026-01-01", parents: ["a"] },
          { id: "c", title: "C", branch: "side", time: "2026-01-01", parents: ["a"] },
        ],
      };
      const snapshot = structuredClone(spec);
      const plan = planTimeline(spec, mockMeasure);
      assertPlanInvariants(spec, plan);
      expect(plan.slices).toEqual([]);
      expect(spec).toEqual(snapshot);
    });
  });

  describe("list and ladder grouping hard cases (zero dropped or invented edges)", () => {
    it("preserves true dependency order inside a ladder even when input or order hints are reversed", () => {
      const spec: TimelineTreeSpec = {
        branches: [{ id: "main" }, { id: "lad", style: "ladder" }],
        nodes: [
          { id: "m0", title: "Root", time: "2026-01-01" },
          { id: "s3", title: "Step 3", branch: "lad", time: "2026-01-02", parents: ["s2"], order: 1 },
          { id: "s1", title: "Step 1", branch: "lad", time: "2026-01-02", parents: ["m0"], order: 3 },
          { id: "s2", title: "Step 2", branch: "lad", time: "2026-01-02", parents: ["s1"], order: 2 },
        ],
      };
      const plan = planTimeline(spec, mockMeasure);
      assertPlanInvariants(spec, plan);

      const ladder = groupOf(plan, "s1");
      expect(ladder.nodes.map(node => node.id)).toEqual(["s1", "s2", "s3"]);
    });

    it("splits a ladder instead of dropping skip edges, forks, detours, diamonds, or inventing edges", () => {
      const cases: Array<{ name: string; nodes: TimelineNode[] }> = [
        {
          name: "skip edge",
          nodes: [
            { id: "a", title: "A", branch: "lad", time: "2026-01-01" },
            { id: "b", title: "B", branch: "lad", time: "2026-01-01", parents: ["a"] },
            { id: "c", title: "C", branch: "lad", time: "2026-01-01", parents: ["a", "b"] },
          ],
        },
        {
          name: "fork inside ladder",
          nodes: [
            { id: "a", title: "A", branch: "lad", time: "2026-01-01" },
            { id: "b", title: "B", branch: "lad", time: "2026-01-01", parents: ["a"] },
            { id: "c", title: "C", branch: "lad", time: "2026-01-01", parents: ["a"] },
          ],
        },
        {
          name: "disconnected ladder nodes",
          nodes: [
            { id: "m0", title: "M0", time: "2026-01-01" },
            { id: "a", title: "A", branch: "lad", time: "2026-01-02", parents: ["m0"] },
            { id: "b", title: "B", branch: "lad", time: "2026-01-02", parents: ["m0"] },
          ],
        },
        {
          name: "external detour around ladder",
          nodes: [
            { id: "a", title: "A", branch: "lad", time: "2026-01-01" },
            { id: "x", title: "Main detour", branch: "main", time: "2026-01-01", parents: ["a"] },
            { id: "b", title: "B", branch: "lad", time: "2026-01-01", parents: ["a", "x"] },
          ],
        },
        {
          name: "diamond inside ladder",
          nodes: [
            { id: "a", title: "A", branch: "lad", time: "2026-01-01" },
            { id: "b", title: "B", branch: "lad", time: "2026-01-01", parents: ["a"] },
            { id: "c", title: "C", branch: "lad", time: "2026-01-01", parents: ["a"] },
            { id: "d", title: "D", branch: "lad", time: "2026-01-01", parents: ["b", "c"] },
          ],
        },
      ];

      for (const testCase of cases) {
        const spec: TimelineTreeSpec = {
          branches: [{ id: "main" }, { id: "lad", style: "ladder" }],
          nodes: testCase.nodes,
        };
        const plan = planTimeline(spec, mockMeasure);
        assertPlanInvariants(spec, plan);
      }
    });

    it("splits a list when internal or detour dependencies exist in the same slice", () => {
      const spec: TimelineTreeSpec = {
        branches: [{ id: "main" }, { id: "exp", style: "list" }],
        nodes: [
          { id: "a1", title: "Wave 1A", branch: "exp", time: "2026-01-01", order: 1 },
          { id: "a2", title: "Wave 1B", branch: "exp", time: "2026-01-01", order: 2 },
          { id: "m1", title: "Sync", branch: "main", time: "2026-01-01", parents: ["a1"] },
          { id: "b1", title: "Wave 2A", branch: "exp", time: "2026-01-01", parents: ["a2", "m1"] },
          { id: "b2", title: "Wave 2B", branch: "exp", time: "2026-01-01", parents: ["a1"] },
        ],
      };
      const plan = planTimeline(spec, mockMeasure);
      assertPlanInvariants(spec, plan);

      expect(groupOf(plan, "a1")).toBe(groupOf(plan, "a2"));
      expect(groupOf(plan, "a1").nodes.map(n => n.id)).toEqual(["a1", "a2"]);
      expect(groupOf(plan, "a1").column).toBeLessThan(groupOf(plan, "m1").column);
      expect(groupOf(plan, "m1").column).toBeLessThan(groupOf(plan, "b1").column);
      expect(groupOf(plan, "a1").column).toBeLessThan(groupOf(plan, "b2").column);
    });

    it("breaks cross-branch mutual dependency cycles between lists and ladders without dropping edges", () => {
      // List L1 <-> List L2 cross-dependency in one slice.
      const listCycle: TimelineTreeSpec = {
        branches: [{ id: "main" }, { id: "l1", style: "list" }, { id: "l2", style: "list" }],
        nodes: [
          { id: "m0", title: "Root", time: "2026-01-01" },
          { id: "a1", title: "A1", branch: "l1", time: "2026-01-02", parents: ["m0"] },
          { id: "b2", title: "B2", branch: "l2", time: "2026-01-02", parents: ["m0"] },
          { id: "b1", title: "B1", branch: "l2", time: "2026-01-02", parents: ["a1"] },
          { id: "a2", title: "A2", branch: "l1", time: "2026-01-02", parents: ["b2"] },
        ],
      };
      assertPlanInvariants(listCycle, planTimeline(listCycle, mockMeasure));

      // Ladder L1 (a1 -> a2) + List L2 ({b1, b2}) with a2 -> b1 and b2 -> a1: preserves ladder intact.
      const ladderListCycle: TimelineTreeSpec = {
        branches: [{ id: "main" }, { id: "lad", style: "ladder" }, { id: "lst", style: "list" }],
        nodes: [
          { id: "b2", title: "B2", branch: "lst", time: "2026-01-01" },
          { id: "a1", title: "A1", branch: "lad", time: "2026-01-01", parents: ["b2"] },
          { id: "a2", title: "A2", branch: "lad", time: "2026-01-01", parents: ["a1"] },
          { id: "b1", title: "B1", branch: "lst", time: "2026-01-01", parents: ["a2"] },
        ],
      };
      const ladderListPlan = planTimeline(ladderListCycle, mockMeasure);
      assertPlanInvariants(ladderListCycle, ladderListPlan);
      expect(groupOf(ladderListPlan, "a1")).toBe(groupOf(ladderListPlan, "a2"));

      // Two mutually crossing ladders: a1 -> a2, b1 -> b2, a1 -> b2, b1 -> a2.
      const twoLadderCycle: TimelineTreeSpec = {
        branches: [{ id: "lad1", style: "ladder" }, { id: "lad2", style: "ladder" }],
        nodes: [
          { id: "a1", title: "A1", branch: "lad1", time: "2026-01-01" },
          { id: "b1", title: "B1", branch: "lad2", time: "2026-01-01" },
          { id: "a2", title: "A2", branch: "lad1", time: "2026-01-01", parents: ["a1", "b1"] },
          { id: "b2", title: "B2", branch: "lad2", time: "2026-01-01", parents: ["b1", "a1"] },
        ],
      };
      assertPlanInvariants(twoLadderCycle, planTimeline(twoLadderCycle, mockMeasure));
    });
  });

  describe("measured footprint envelopes and routing clearances", () => {
    it("respects asymmetric measured footprints with >=24px lane gaps and >=36px column gaps", () => {
      const customMeasure: MeasureGroup = (nodes, branch) => {
        if (branch.style === "list") {
          return { left: 22, right: 240, above: 80, below: 95 };
        }
        return { left: 55, right: 65, above: 34, below: 18 };
      };
      const spec: TimelineTreeSpec = {
        branches: [{ id: "main" }, { id: "wide", style: "list" }, { id: "lower" }],
        nodes: [
          { id: "m0", title: "M0", time: "2026-01-01" },
          { id: "w1", title: "Wide item 1", branch: "wide", time: "2026-01-01", parents: ["m0"] },
          { id: "w2", title: "Wide item 2", branch: "wide", time: "2026-01-01", parents: ["m0"] },
          { id: "l1", title: "Lower", branch: "lower", time: "2026-01-01", parents: ["m0"] },
          { id: "m1", title: "M1", time: "2026-01-02", parents: ["w1", "l1"] },
        ],
      };
      const plan = planTimeline(spec, customMeasure);
      assertPlanInvariants(spec, plan, 24, 36);

      // Every group footprint stays inside its own slice band.
      const slice0 = plan.slices[0];
      const slice1 = plan.slices[1];
      for (const id of ["m0", "w1", "l1"]) {
        const g = groupOf(plan, id);
        expect(g.at[0] - g.size.left).toBeGreaterThanOrEqual(slice0.x);
        expect(g.at[0] + g.size.right).toBeLessThanOrEqual(slice0.x + slice0.width);
      }
      const gM1 = groupOf(plan, "m1");
      expect(gM1.at[0] - gM1.size.left).toBeGreaterThanOrEqual(slice1.x);
      expect(gM1.at[0] + gM1.size.right).toBeLessThanOrEqual(slice1.x + slice1.width);
    });
  });

  describe("validation of duplicates, cycles, unknown parents, and inconsistent inputs", () => {
    it("rejects empty nodes, duplicates, self-parents, unknown parents, and cycles", () => {
      expect(() => planTimeline({ nodes: [] }, mockMeasure)).toThrow(/non-empty/i);
      expect(() => planTimeline({ nodes: [{ id: "  ", title: "Blank" }] }, mockMeasure)).toThrow(/id/i);
      expect(() => planTimeline({ nodes: [{ id: "a", title: "  " }] }, mockMeasure)).toThrow(/title/i);
      expect(() =>
        planTimeline({ nodes: [{ id: "a", title: "A" }, { id: "a", title: "A2" }] }, mockMeasure),
      ).toThrow(/duplicate node/i);
      expect(() =>
        planTimeline(
          {
            branches: [{ id: "main" }, { id: "main" }],
            nodes: [{ id: "a", title: "A" }],
          },
          mockMeasure,
        ),
      ).toThrow(/duplicate branch/i);
      expect(() =>
        planTimeline({ nodes: [{ id: "a", title: "A", parents: ["a"] }] }, mockMeasure),
      ).toThrow(/itself/i);
      expect(() =>
        planTimeline({ nodes: [{ id: "a", title: "A" }, { id: "b", title: "B", parents: ["a", "a"] }] }, mockMeasure),
      ).toThrow(/duplicate parent/i);
      expect(() =>
        planTimeline({ nodes: [{ id: "a", title: "A", parents: ["missing"] }] }, mockMeasure),
      ).toThrow(/unknown parent/i);
      expect(() =>
        planTimeline(
          {
            nodes: [
              { id: "a", title: "A", parents: ["c"] },
              { id: "b", title: "B", parents: ["a"] },
              { id: "c", title: "C", parents: ["b"] },
            ],
          },
          mockMeasure,
        ),
      ).toThrow(/cycle/i);
    });

    it("rejects inconsistent axis, time formats, calendar dates, slice inversions, order inversions, and bad footprints", () => {
      // Slice mode without times, or partial times.
      expect(() =>
        planTimeline({ axis: { mode: "slice" }, nodes: [{ id: "a", title: "A" }] }, mockMeasure),
      ).toThrow(/missing time/i);
      expect(() =>
        planTimeline(
          {
            nodes: [
              { id: "a", title: "A", time: "2026-01-01" },
              { id: "b", title: "B", parents: ["a"] },
            ],
          },
          mockMeasure,
        ),
      ).toThrow(/missing time/i);

      // axis.slices paired with mode: "none", or node time absent from axis.slices.
      expect(() =>
        planTimeline({ axis: { mode: "none", slices: ["S1"] }, nodes: [{ id: "a", title: "A" }] }, mockMeasure),
      ).toThrow(/axis\.slices/i);
      expect(() =>
        planTimeline(
          {
            axis: { mode: "slice", slices: ["S1", "S2"] },
            nodes: [{ id: "a", title: "A", time: "S3" }],
          },
          mockMeasure,
        ),
      ).toThrow(/not listed in axis\.slices/i);

      // Invalid calendar dates/weeks/months.
      expect(() =>
        planTimeline({ nodes: [{ id: "a", title: "A", time: "2026-02-29" }] }, mockMeasure),
      ).toThrow(/invalid iso date/i);
      expect(() =>
        planTimeline({ nodes: [{ id: "a", title: "A", time: "2026-W54" }] }, mockMeasure),
      ).toThrow(/invalid iso week/i);
      expect(() =>
        planTimeline({ nodes: [{ id: "a", title: "A", time: "2026-13" }] }, mockMeasure),
      ).toThrow(/invalid iso month/i);

      // Mixed ISO and custom times without explicit axis.slices.
      expect(() =>
        planTimeline(
          {
            nodes: [
              { id: "a", title: "A", time: "2026-01-01" },
              { id: "b", title: "B", time: "Later", parents: ["a"] },
            ],
          },
          mockMeasure,
        ),
      ).toThrow(/inconsistent time formats/i);

      // Chronological inversion: parent later than child.
      expect(() =>
        planTimeline(
          {
            nodes: [
              { id: "a", title: "Parent", time: "2026-01-05" },
              { id: "b", title: "Child", time: "2026-01-02", parents: ["a"] },
            ],
          },
          mockMeasure,
        ),
      ).toThrow(/chronological inversion/i);

      // Cyclic inferred custom slices (S1 -> S2 -> S1).
      expect(() =>
        planTimeline(
          {
            nodes: [
              { id: "a", title: "A", time: "S1" },
              { id: "b", title: "B", time: "S2", parents: ["a"] },
              { id: "c", title: "C", time: "S1", parents: ["b"] },
            ],
          },
          mockMeasure,
        ),
      ).toThrow(/cyclic dependencies across slices/i);

      // Contradictory intra-slice order on parent -> child.
      expect(() =>
        planTimeline(
          {
            nodes: [
              { id: "a", title: "A", time: "2026-01-01", order: 2 },
              { id: "b", title: "B", time: "2026-01-01", parents: ["a"], order: 1 },
            ],
          },
          mockMeasure,
        ),
      ).toThrow(/inconsistent order/i);

      // Invalid order value and invalid measured footprint.
      expect(() =>
        planTimeline({ nodes: [{ id: "a", title: "A", order: Number.NaN }] }, mockMeasure),
      ).toThrow(/invalid order/i);
      const badMeasure: MeasureGroup = () => ({ left: -5, right: 10, above: 10, below: 10 } as Footprint);
      expect(() => planTimeline({ nodes: [{ id: "a", title: "A" }] }, badMeasure)).toThrow(/footprint\.left/i);
    });
  });
});
