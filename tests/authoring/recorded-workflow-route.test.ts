import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { inspectSceneQuality } from "../../src/index.js";
import {
  SNAPSHOTS,
  WORKFLOW_GRAPH,
  buildRecordedWorkflowScene,
  projectWorkflowRun,
} from "../../skills/locus-draw/assets/common-cases/recorded-workflow-route.mjs";

const REPO_ROOT = resolve(import.meta.dirname, "../..");
const readSkillFile = (relPath: string) =>
  readFileSync(resolve(REPO_ROOT, "skills/locus-draw", relPath), "utf8");

function sceneTexts(scene: { elements: Array<{ type: string; text?: string }> }): string[] {
  return scene.elements
    .filter((el) => el.type === "text" && typeof el.text === "string")
    .map((el) => el.text!.replace(/\s+/g, " ").trim());
}

describe("recorded workflow routes skill guidance and projection (T-33)", () => {
  it("routes recorded-run questions from flowchart authoring while keeping static sketches single-file", () => {
    const flowchartCraft = readSkillFile("references/composition-types/craft-flowchart.md");
    const modularGuide = readSkillFile("references/diagrams-js/modular-architecture.md");
    const branchingType = readSkillFile("references/diagrams-js/type-branching-process.md");
    const refIndex = readSkillFile("references/index.md");
    const routeGuide = readSkillFile("references/diagrams-js/recorded-workflow-routes.md");

    expect(flowchartCraft).toContain("Keep a static process explanation in one file");
    expect(flowchartCraft).toContain("../diagrams-js/recorded-workflow-routes.md");
    expect(modularGuide).toContain("recorded-workflow-routes.md");
    expect(branchingType).toContain("recorded-workflow-routes.md");
    expect(refIndex).toContain("diagrams-js/recorded-workflow-routes.md");

    // Verify fast-exit for simple static diagrams, return-edge flag in guide, and host handoffs
    expect(routeGuide).toContain('Static process ("Sketch three approval steps")');
    expect(routeGuide).toContain('id: "recheck", from: "edit", to: "check", condition: "Revised report ready", isReturn: true');
    expect(routeGuide).toContain("## Host integration handoffs");
    expect(routeGuide).toContain("skills/locus-map/references/scene-and-profiles.md");
    expect(routeGuide).toContain("locus-roadmap");
    expect(routeGuide).toContain("prediction-research-manager");
  });

  it("handles unstarted host statuses without fabricating visits and merges in_progress -> done in place", () => {
    // Unstarted queue/roadmap statuses keep Step 7 Next and review Selected
    for (const unstarted of ["ready", "planned", "queued", "pending", "waiting"]) {
      const proj = projectWorkflowRun(WORKFLOW_GRAPH, [
        ...SNAPSHOTS.selectedNext,
        { step: "reviewer", status: unstarted },
      ]);
      expect(proj.steps.reviewer.status).toBe("next");
      expect(proj.steps.reviewer.badge).toBe("Next");
      expect(proj.steps.reviewer.visits).toHaveLength(0);
      expect(proj.edges.review.caption).toBe("Selected (#5)");
    }

    // Completing an already started step updates the visit in place instead of adding a second retry visit
    const completed = projectWorkflowRun(WORKFLOW_GRAPH, [
      ...SNAPSHOTS.startedReview,
      { step: "reviewer", status: "done", result: "approved" },
    ]);
    expect(completed.steps.reviewer.visits).toHaveLength(1);
    expect(completed.steps.reviewer.badge).toBe("Done · approved");
    expect(completed.steps.reviewer.visitLines).toEqual([
      "Visit #6 (attempt 1): done · approved",
    ]);

    expect(() =>
      projectWorkflowRun(WORKFLOW_GRAPH, [
        ...SNAPSHOTS.selectedNext,
        { step: "reviewer", status: "mystery_state" },
      ]),
    ).toThrow(/Unsupported workflow step status/);
  });

  it("refuses contradictory dual exits on one exclusive visit and wrong declared decision owners", () => {
    expect(() =>
      projectWorkflowRun(WORKFLOW_GRAPH, [
        ...SNAPSHOTS.negativeUnrouted,
        { edge: "revise", reason: "First choice" },
        { edge: "review", reason: "Contradictory second choice on same visit" },
      ]),
    ).toThrow(/already recorded an outgoing choice on visit #3/);

    expect(() =>
      projectWorkflowRun(
        WORKFLOW_GRAPH,
        [
          ...SNAPSHOTS.negativeUnrouted,
          { decision: "check", edge: "recheck", reason: "Mismatched owner" },
        ],
        { partial: true },
      ),
    ).toThrow(/contradicting declared decision\/source "check"/);
  });

  it("distinguishes all six successive snapshots in visible text without relying on color", () => {
    const neutral = buildRecordedWorkflowScene(SNAPSHOTS.neutral);
    expect(neutral.projection.steps.check.badge).toBe("Waiting on join");
    expect(neutral.projection.edges.revise.caption).toBe("Possible");
    expect(neutral.projection.edges.review.caption).toBe("Possible");

    // Negative finished check with no recorded choice leaves all exits Possible
    const negativeUnrouted = buildRecordedWorkflowScene(SNAPSHOTS.negativeUnrouted);
    expect(negativeUnrouted.projection.steps.check.badge).toBe("Done · needs_changes");
    expect(negativeUnrouted.projection.edges.revise.caption).toBe("Possible");
    expect(negativeUnrouted.projection.edges.investigate.caption).toBe("Possible");
    expect(negativeUnrouted.projection.edges.review.caption).toBe("Possible");

    // Correction marks unused siblings for visit 1 only and selects return to check
    const correction = buildRecordedWorkflowScene(SNAPSHOTS.correction);
    expect(correction.projection.edges.revise.caption).toBe("Traversed (#3)");
    expect(correction.projection.edges.investigate.caption).toBe("Unused (visit 1)");
    expect(correction.projection.edges.review.caption).toBe("Unused (visit 1)");
    expect(correction.projection.edges.recheck.caption).toBe("Selected (#4)");
    expect(correction.projection.steps.check.badge).toBe("Next (attempt 2)");

    // Second visit preserves the first visit in order on the same card
    const secondVisit = buildRecordedWorkflowScene(SNAPSHOTS.secondVisit);
    const secondTexts = sceneTexts(secondVisit.scene);
    expect(secondTexts.some((t) => t.includes("Visit #3 (attempt 1): done · needs_changes"))).toBe(true);
    expect(secondTexts.some((t) => t.includes("Visit #5 (attempt 2): done · confirmed"))).toBe(true);

    // Selected review keeps Step 7 as Next (not In progress) and leaves no stale Active arrow
    const selectedNext = buildRecordedWorkflowScene(SNAPSHOTS.selectedNext);
    const selectedTexts = sceneTexts(selectedNext.scene);
    expect(selectedNext.projection.steps.reviewer.badge).toBe("Next");
    expect(selectedNext.projection.edges.review.caption).toBe("Selected (#5)");
    expect(selectedNext.projection.edges.investigate.caption).toBe("Unused (visits 1, 2)");
    expect(selectedTexts.some((t) => t.includes("Status: Next"))).toBe(true);
    expect(selectedTexts.some((t) => t.includes("Status: In progress"))).toBe(false);
    for (const priorId of ["figures_ready", "notes_ready", "revise", "recheck"]) {
      expect(selectedNext.projection.edges[priorId].state).toBe("traversed");
      expect(selectedNext.projection.edges[priorId].caption).not.toMatch(/Selected|Active/i);
    }

    // Only a start record promotes Step 7 to In progress
    const started = buildRecordedWorkflowScene(SNAPSHOTS.startedReview);
    const startedTexts = sceneTexts(started.scene);
    expect(started.projection.steps.reviewer.badge).toBe("In progress");
    expect(started.projection.edges.review.caption).toBe("Traversed (#5)");
    expect(startedTexts.some((t) => t.includes("Status: In progress"))).toBe(true);

    // Scene quality and interactive HTML bindings pass cleanly
    const quality = inspectSceneQuality(selectedNext.scene.toSnapshot());
    expect(quality.ok).toBe(true);
    expect(quality.score).toBeGreaterThanOrEqual(90);
    const htmlResult = selectedNext.scene.renderHtml({ details: selectedNext.details });
    expect(htmlResult.diagnostics).toEqual([]);
    expect(Object.keys(htmlResult.artifact.pages[0].objects)).toHaveLength(12);
  });

  it("keeps missing entries Unknown in partial records instead of fabricating transitions or premature Next badges", () => {
    const partial = buildRecordedWorkflowScene(SNAPSHOTS.partialIncomplete, { partial: true });
    expect(partial.projection.steps.notes.status).toBe("unknown");
    expect(partial.projection.steps.notes.badge).toBe("Unknown");
    expect(partial.projection.edges.notes_ready.state).toBe("unknown");
    expect(partial.projection.edges.notes_ready.caption).toBe("Unknown");
    expect(partial.projection.steps.check.joinNote).toContain("rest unknown");

    // Partial slice with 1/2 join:all inputs leaves unvisited check Unknown rather than promoting to Next
    const halfJoinPartial = projectWorkflowRun(
      WORKFLOW_GRAPH,
      [
        { step: "figures", status: "done" },
        { edge: "figures_ready" },
      ],
      { partial: true },
    );
    expect(halfJoinPartial.steps.check.joinState).toBe("unknown");
    expect(halfJoinPartial.steps.check.status).toBe("unknown");
    expect(halfJoinPartial.steps.check.badge).toBe("Unknown");

    // Partial slice omitting intermediate edit step retires earlier outgoing revise choice once check runs attempt 2
    const omittedEditPartial = projectWorkflowRun(
      WORKFLOW_GRAPH,
      [
        { step: "check", attempt: 1, status: "done", result: "needs_changes" },
        { edge: "revise", reason: "Units missing" },
        { step: "check", attempt: 2, status: "done", result: "confirmed" },
        { edge: "review", reason: "Figures confirmed" },
      ],
      { partial: true },
    );
    expect(omittedEditPartial.edges.revise.state).toBe("traversed");
    expect(omittedEditPartial.steps.edit.status).toBe("unknown");
    expect(omittedEditPartial.edges.review.state).toBe("selected");
    expect(omittedEditPartial.steps.reviewer.badge).toBe("Next");
  });

  it("distinguishes one versus two returns over identical edge sets, stays declaration-order invariant, and refuses invalid edges", () => {
    const oneReturn = buildRecordedWorkflowScene(SNAPSHOTS.selectedNext);
    const twoReturns = buildRecordedWorkflowScene(SNAPSHOTS.twoRetries);

    const traversedSet = (proj: typeof oneReturn.projection) =>
      Object.values(proj.edges)
        .filter((e) => e.occurrences.length > 0)
        .map((e) => e.id)
        .sort();
    expect(traversedSet(oneReturn.projection)).toEqual(traversedSet(twoReturns.projection));

    // Displayed histories differ in attempt counts, visit lines, and transition occurrence numbers
    expect(oneReturn.projection.steps.check.badge).toBe("Done (2 visits)");
    expect(twoReturns.projection.steps.check.badge).toBe("Done (3 visits)");
    expect(oneReturn.projection.edges.revise.caption).toBe("Traversed (#3)");
    expect(twoReturns.projection.edges.revise.caption).toBe("Traversed (#3, #5)");
    expect(oneReturn.projection.edges.recheck.caption).toBe("Traversed (#4)");
    expect(twoReturns.projection.edges.recheck.caption).toBe("Traversed (#4, #6)");

    // Reordering declarations does not change projected state
    const reversedGraph = {
      steps: [...WORKFLOW_GRAPH.steps].reverse(),
      edges: [...WORKFLOW_GRAPH.edges].reverse(),
    };
    expect(projectWorkflowRun(reversedGraph, SNAPSHOTS.twoRetries)).toEqual(twoReturns.projection);

    // Unknown edge or edge from the wrong decision throws instead of highlighting a bogus route
    expect(() =>
      projectWorkflowRun(WORKFLOW_GRAPH, [
        ...SNAPSHOTS.negativeUnrouted,
        { edge: "unknown_branch", reason: "Invented" },
      ]),
    ).toThrow(/Unknown workflow edge/);

    expect(() =>
      projectWorkflowRun(WORKFLOW_GRAPH, [
        ...SNAPSHOTS.negativeUnrouted,
        { edge: "recheck", reason: "Leaves edit before edit ran" },
      ]),
    ).toThrow(/leaves "edit" before "edit" completed/);

    expect(() =>
      projectWorkflowRun(WORKFLOW_GRAPH, [
        ...SNAPSHOTS.secondVisit,
        { step: "figures", status: "done" },
        { edge: "review", reason: "Wrong active decision" },
      ]),
    ).toThrow(/active completed step is "figures"/);
  });

  it("evaluates parallel join: all, join: any with rejected alternatives, and unstated join rules", () => {
    // One input cannot satisfy join: "all"
    const oneInputOnly = projectWorkflowRun(WORKFLOW_GRAPH, [
      { step: "figures", status: "done" },
      { edge: "figures_ready" },
    ]);
    expect(oneInputOnly.steps.check.status).toBe("waiting");
    expect(oneInputOnly.steps.check.joinNote).toBe("Join (all): waiting (1/2 inputs)");

    // Under join: "any", a rejected alternative does not block a valid merge
    const anyJoinGraph = {
      steps: [
        { id: "fast_probe", label: "Fast probe" },
        { id: "full_scan", label: "Full scan" },
        { id: "merge", label: "Synthesize evidence", join: "any" },
      ],
      edges: [
        { id: "fast_ok", from: "fast_probe", to: "merge", condition: "Probe sufficient" },
        { id: "scan_ok", from: "full_scan", to: "merge", condition: "Full scan ready" },
      ],
    };
    const anyProjected = projectWorkflowRun(anyJoinGraph, [
      { edge: "fast_ok", status: "rejected" },
      { step: "full_scan", status: "done" },
      { edge: "scan_ok", reason: "Fallback completed" },
    ]);
    expect(anyProjected.edges.fast_ok.caption).toBe("Unused (rejected)");
    expect(anyProjected.steps.merge.joinState).toBe("satisfied");
    expect(anyProjected.steps.merge.status).toBe("next");
    expect(anyProjected.steps.merge.badge).toBe("Next");

    // Absent join rule states uncertainty explicitly
    const unstatedJoinGraph = {
      steps: [
        { id: "a", label: "Branch A" },
        { id: "b", label: "Branch B" },
        { id: "join_step", label: "Shared step" },
      ],
      edges: [
        { id: "a_to_j", from: "a", to: "join_step", condition: "A done" },
        { id: "b_to_j", from: "b", to: "join_step", condition: "B done" },
      ],
    };
    const unstated = projectWorkflowRun(unstatedJoinGraph, [
      { step: "a", status: "done" },
      { edge: "a_to_j" },
    ]);
    expect(unstated.steps.join_step.joinState).toBe("uncertain");
    expect(unstated.steps.join_step.badge).toBe("Join rule unstated");
    expect(unstated.steps.join_step.joinNote).toContain("Join rule unstated");
  });
});
