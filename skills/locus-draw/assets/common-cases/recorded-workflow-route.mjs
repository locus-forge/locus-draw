// Purpose: Trace a recorded workflow run with a parallel join, a retry loop and a selected next step.
// Output format: Editable scene, PNG and optional interactive HTML
// Composition: Fixed workflow graph projected from an ordered sequential run record
// Authored with: Locus Draw 0.13.0
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Scene, SCENE_EPOCH, assertNativeBindings, layout, nodeCard } from "@locus-forge/locus-draw";

export const WORKFLOW_GRAPH = Object.freeze({
  steps: Object.freeze([
    { id: "figures", label: "Step 4 · Prepare figures" },
    { id: "notes", label: "Step 5 · Draft method notes" },
    { id: "check", label: "Step 6 · Check the report", join: "all", decision: "exclusive" },
    { id: "edit", label: "Revise the report" },
    { id: "diagnose", label: "Inspect source figures" },
    { id: "reviewer", label: "Step 7 · Review the result" },
  ]),
  edges: Object.freeze([
    { id: "figures_ready", from: "figures", to: "check", condition: "Figures ready" },
    { id: "notes_ready", from: "notes", to: "check", condition: "Notes ready" },
    { id: "revise", from: "check", to: "edit", condition: "Units missing" },
    { id: "investigate", from: "check", to: "diagnose", condition: "Figures disagree" },
    { id: "review", from: "check", to: "reviewer", condition: "Figures confirmed" },
    { id: "recheck", from: "edit", to: "check", condition: "Revision ready", isReturn: true },
  ]),
});

const joinInputs = Object.freeze([
  { step: "figures", status: "done", result: "verified" },
  { edge: "figures_ready", reason: "Charts exported" },
  { step: "notes", status: "done", result: "complete" },
  { edge: "notes_ready", reason: "Methods documented" },
]);

const negativeUnrouted = Object.freeze([
  ...joinInputs,
  { step: "check", attempt: 1, status: "done", result: "needs_changes" },
]);

const correction = Object.freeze([
  ...negativeUnrouted,
  { edge: "revise", reason: "The units are missing" },
  { step: "edit", status: "done", result: "updated" },
  { edge: "recheck", reason: "The revised report is ready" },
]);

const secondVisit = Object.freeze([
  ...correction,
  { step: "check", attempt: 2, status: "done", result: "confirmed" },
]);

const selectedNext = Object.freeze([
  ...secondVisit,
  { edge: "review", reason: "The figures now agree" },
]);

const startedReview = Object.freeze([
  ...selectedNext,
  { step: "reviewer", status: "in_progress" },
]);

export const SNAPSHOTS = Object.freeze({
  neutral: Object.freeze([]),
  negativeUnrouted,
  correction,
  secondVisit,
  selectedNext,
  startedReview,
  twoRetries: Object.freeze([
    ...correction,
    { step: "check", attempt: 2, status: "done", result: "needs_changes" },
    { edge: "revise", reason: "Caption range still stale" },
    { step: "edit", attempt: 2, status: "done", result: "captions_fixed" },
    { edge: "recheck", reason: "Captions now match tables" },
    { step: "check", attempt: 3, status: "done", result: "confirmed" },
    { edge: "review", reason: "The figures now agree" },
  ]),
  partialIncomplete: Object.freeze([
    { step: "figures", status: "done", result: "verified" },
    { edge: "figures_ready", reason: "Charts exported" },
    { step: "check", attempt: 2, status: "done", result: "confirmed" },
    { edge: "review", reason: "The figures now agree" },
  ]),
});

const UNSTARTED_STEP_STATUSES = new Set(["ready", "planned", "queued", "pending", "waiting"]);
const ACTIVE_STEP_STATUSES = new Set(["in_progress", "done"]);

export function projectWorkflowRun(graph, events, { partial = false } = {}) {
  const stepDefs = new Map(graph.steps.map((step) => [step.id, step]));
  const edgeDefs = new Map(graph.edges.map((edge) => [edge.id, edge]));
  if (stepDefs.size !== graph.steps.length) throw new Error("Duplicate workflow step ID.");
  if (edgeDefs.size !== graph.edges.length) throw new Error("Duplicate workflow edge ID.");

  const stepVisits = new Map(graph.steps.map((step) => [step.id, []]));
  const edgeOccurrences = new Map(graph.edges.map((edge) => [edge.id, []]));
  const pendingEdgesByTarget = new Map(graph.steps.map((step) => [step.id, []]));
  const unusedVisitsByEdge = new Map(graph.edges.map((edge) => [edge.id, []]));
  const resolvedExclusiveVisits = new Set();
  const rejectedEdges = new Set();

  let visitOrder = 0;
  let transitionOrder = 0;
  let lastCompletedStepId = null;

  for (const event of events) {
    if (event && typeof event.step === "string") {
      const def = stepDefs.get(event.step);
      if (!def) throw new Error(`Unknown workflow step "${event.step}".`);
      const status = event.status ?? "done";
      if (UNSTARTED_STEP_STATUSES.has(status)) {
        // Unstarted host queue/registration records never fabricate an actual run start or arrival.
        continue;
      }
      if (!ACTIVE_STEP_STATUSES.has(status)) {
        throw new Error(`Unsupported workflow step status "${status}" on step "${def.id}".`);
      }

      if (partial) {
        // A later visit to step S in a partial slice proves any earlier pending choice leaving S is no longer active.
        for (const outEdge of graph.edges) {
          if (outEdge.from !== def.id) continue;
          for (const occ of edgeOccurrences.get(outEdge.id)) {
            if (occ.arrivedVisit === null) {
              occ.arrivedVisit = "partial";
              const targetPending = pendingEdgesByTarget.get(outEdge.to);
              const idx = targetPending.indexOf(occ);
              if (idx >= 0) targetPending.splice(idx, 1);
            }
          }
        }
      }

      const visits = stepVisits.get(def.id);
      const latestVisit = visits.at(-1);
      if (
        status === "done" &&
        latestVisit?.status === "in_progress" &&
        (event.attempt === undefined || event.attempt === latestVisit.attempt)
      ) {
        latestVisit.status = "done";
        if (event.result !== undefined) latestVisit.result = event.result;
        lastCompletedStepId = def.id;
        continue;
      }

      visitOrder += 1;
      const attempt = event.attempt ?? visits.length + 1;
      visits.push({
        visit: visitOrder,
        attempt,
        status,
        result: event.result ?? null,
      });
      for (const occ of pendingEdgesByTarget.get(def.id)) {
        occ.arrivedVisit = visitOrder;
      }
      pendingEdgesByTarget.set(def.id, []);
      if (status === "done") lastCompletedStepId = def.id;
      continue;
    }

    if (event && typeof event.edge === "string") {
      const edge = edgeDefs.get(event.edge);
      if (!edge) throw new Error(`Unknown workflow edge "${event.edge}".`);
      const declaredOwner = event.decision ?? event.from;
      if (declaredOwner !== undefined && declaredOwner !== edge.from) {
        throw new Error(
          `Edge "${edge.id}" leaves "${edge.from}", contradicting declared decision/source "${declaredOwner}".`,
        );
      }
      if (event.status !== undefined && event.status !== "rejected" && event.status !== "selected" && event.status !== "traversed") {
        throw new Error(`Unsupported workflow edge status "${event.status}" on edge "${edge.id}".`);
      }
      if (event.status === "rejected") {
        rejectedEdges.add(edge.id);
        continue;
      }

      const sourceVisits = stepVisits.get(edge.from);
      const completedSourceVisits = sourceVisits.filter((item) => item.status === "done");
      if (!partial && completedSourceVisits.length === 0) {
        throw new Error(`Edge "${edge.id}" leaves "${edge.from}" before "${edge.from}" completed.`);
      }
      const sourceDef = stepDefs.get(edge.from);
      if (!partial && sourceDef?.decision === "exclusive" && lastCompletedStepId !== edge.from) {
        throw new Error(
          `Edge "${edge.id}" leaves decision "${edge.from}", but active completed step is "${lastCompletedStepId ?? "none"}".`,
        );
      }

      const latestCompleted = completedSourceVisits.at(-1) ?? null;
      const sourceAttempt = latestCompleted?.attempt ?? null;
      if (sourceDef?.decision === "exclusive" && latestCompleted !== null) {
        const visitKey = `${edge.from}#${latestCompleted.visit}`;
        if (resolvedExclusiveVisits.has(visitKey)) {
          throw new Error(
            `Exclusive decision "${edge.from}" already recorded an outgoing choice on visit #${latestCompleted.visit} (attempt ${latestCompleted.attempt}).`,
          );
        }
        resolvedExclusiveVisits.add(visitKey);
      }

      transitionOrder += 1;
      const record = {
        order: transitionOrder,
        reason: event.reason ?? null,
        sourceAttempt,
        arrivedVisit: null,
      };
      edgeOccurrences.get(edge.id).push(record);
      pendingEdgesByTarget.get(edge.to).push(record);

      if (sourceDef?.decision === "exclusive" && sourceAttempt !== null) {
        for (const sibling of graph.edges) {
          if (sibling.from === edge.from && sibling.id !== edge.id) {
            const list = unusedVisitsByEdge.get(sibling.id);
            if (!list.includes(sourceAttempt)) list.push(sourceAttempt);
          }
        }
      }
      continue;
    }

    throw new Error("Workflow run entry must declare either a step or an edge.");
  }

  const edges = {};
  for (const edge of graph.edges) {
    const occs = edgeOccurrences.get(edge.id);
    const unusedAttempts = unusedVisitsByEdge.get(edge.id);
    const traversed = occs.filter((item) => item.arrivedVisit !== null);
    const selected = occs.filter((item) => item.arrivedVisit === null);
    let state = "possible";
    let caption = "Possible";

    if (selected.length > 0) {
      state = "selected";
      const tags = occs.map((item) => `#${item.order}`).join(", ");
      caption = traversed.length > 0 ? `Traversed + Selected (${tags})` : `Selected (${tags})`;
    } else if (traversed.length > 0) {
      state = "traversed";
      caption = `Traversed (${traversed.map((item) => `#${item.order}`).join(", ")})`;
    } else if (rejectedEdges.has(edge.id)) {
      state = "unused";
      caption = "Unused (rejected)";
    } else if (unusedAttempts.length > 0) {
      state = "unused";
      const label = unusedAttempts.length === 1
        ? `visit ${unusedAttempts[0]}`
        : `visits ${unusedAttempts.join(", ")}`;
      caption = `Unused (${label})`;
    } else if (partial) {
      const targetVisited = stepVisits.get(edge.to).length > 0;
      const sourceVisited = stepVisits.get(edge.from).length > 0;
      if (targetVisited || !sourceVisited) {
        state = "unknown";
        caption = "Unknown";
      }
    }

    edges[edge.id] = Object.freeze({
      ...edge,
      state,
      caption,
      occurrences: Object.freeze(occs.map((item) => Object.freeze({ ...item }))),
      unusedAttempts: Object.freeze([...unusedAttempts]),
    });
  }

  const steps = {};
  for (const step of graph.steps) {
    const visits = stepVisits.get(step.id);
    const prereqEdges = graph.edges.filter((edge) => edge.to === step.id && !edge.isReturn);
    const incomingAll = graph.edges.filter((edge) => edge.to === step.id);
    const pendingIncoming = incomingAll.filter((edge) =>
      edges[edge.id].occurrences.some((occ) => occ.arrivedVisit === null),
    );
    const pendingReturn = pendingIncoming.some((edge) => Boolean(edge.isReturn));

    let joinState = null;
    let joinNote = null;
    if (prereqEdges.length > 1) {
      const satisfiedCount = prereqEdges.filter((edge) => edges[edge.id].occurrences.length > 0).length;
      const unknownCount = prereqEdges.filter((edge) => edges[edge.id].state === "unknown").length;
      if (!step.join) {
        joinState = "uncertain";
        joinNote = `Join rule unstated (${satisfiedCount}/${prereqEdges.length} inputs recorded)`;
      } else if (step.join === "all") {
        if (satisfiedCount === prereqEdges.length) {
          joinState = "satisfied";
          joinNote = `Join (all): ${satisfiedCount}/${prereqEdges.length} inputs ready`;
        } else if (partial && unknownCount > 0) {
          joinState = "unknown";
          joinNote = `Join (all): ${satisfiedCount}/${prereqEdges.length} recorded · rest unknown`;
        } else {
          joinState = "waiting";
          joinNote = `Join (all): waiting (${satisfiedCount}/${prereqEdges.length} inputs)`;
        }
      } else if (step.join === "any") {
        if (satisfiedCount >= 1) {
          joinState = "satisfied";
          joinNote = `Join (any): satisfied (${satisfiedCount}/${prereqEdges.length} inputs)`;
        } else if (partial && unknownCount > 0) {
          joinState = "unknown";
          joinNote = `Join (any): 0/${prereqEdges.length} recorded · rest unknown`;
        } else {
          joinState = "waiting";
          joinNote = `Join (any): waiting (0/${prereqEdges.length} inputs)`;
        }
      }
    }

    const latest = visits.at(-1) ?? null;
    const joinReadyForNext =
      pendingReturn || (joinState !== "waiting" && joinState !== "uncertain" && joinState !== "unknown");
    let status = "possible";
    let badge = "Not run";

    if (latest?.status === "in_progress") {
      status = "in_progress";
      badge = "In progress";
    } else if (pendingIncoming.length > 0 && joinReadyForNext) {
      status = "next";
      badge = visits.length > 0 ? `Next (attempt ${visits.length + 1})` : "Next";
    } else if (latest?.status === "done") {
      status = "done";
      badge = visits.length > 1 ? `Done (${visits.length} visits)` : `Done${latest.result ? ` · ${latest.result}` : ""}`;
    } else if (joinState === "waiting") {
      status = "waiting";
      badge = "Waiting on join";
    } else if (joinState === "uncertain") {
      status = "unknown";
      badge = "Join rule unstated";
    } else if (joinState === "unknown" || (partial && visits.length === 0)) {
      status = "unknown";
      badge = "Unknown";
    }

    const visitLines = visits.map((item) => {
      const outcome = item.result ? ` · ${item.result}` : "";
      return `Visit #${item.visit} (attempt ${item.attempt}): ${item.status}${outcome}`;
    });

    steps[step.id] = Object.freeze({
      ...step,
      status,
      badge,
      visits: Object.freeze(visits.map((item) => Object.freeze({ ...item }))),
      visitLines: Object.freeze(visitLines),
      joinState,
      joinNote,
    });
  }

  return Object.freeze({ steps: Object.freeze(steps), edges: Object.freeze(edges) });
}

const STEP_PALETTE = Object.freeze({
  in_progress: { color: "#1d4ed8", backgroundColor: "#dbeafe", role: "primary" },
  next: { color: "#9a3412", backgroundColor: "#ffedd5", role: "warning" },
  done: { color: "#166534", backgroundColor: "#dcfce7", role: "accent" },
  waiting: { color: "#475569", backgroundColor: "#f1f5f9", role: "neutral" },
  unknown: { color: "#64748b", backgroundColor: "#f8fafc", role: "muted" },
  possible: { color: "#334155", backgroundColor: "#f8fafc", role: "neutral" },
});

const EDGE_PALETTE = Object.freeze({
  selected: { color: "#c2410c", strokeWidth: 2.6, dashed: false, role: "warning" },
  traversed: { color: "#1e40af", strokeWidth: 2.2, dashed: false, role: "primary" },
  unused: { color: "#64748b", strokeWidth: 1.5, dashed: true, role: "muted" },
  unknown: { color: "#64748b", strokeWidth: 1.5, dashed: true, role: "muted" },
  possible: { color: "#475569", strokeWidth: 1.6, dashed: true, role: "neutral" },
});

export function buildRecordedWorkflowScene(
  events = SNAPSHOTS.selectedNext,
  {
    graph = WORKFLOW_GRAPH,
    partial = false,
    title = "Recorded workflow route",
    subtitle = "Ordered visits and confirmed starts",
  } = {},
) {
  const projection = projectWorkflowRun(graph, events, { partial });
  const scene = new Scene({ style: "handwritten", seed: 33, now: SCENE_EPOCH, background: "#ffffff" });

  const heading = scene.text(36, 20, title, { size: 22, color: "#0f172a", textRole: "title" });
  const subheading = scene.text(36, 52, subtitle, { size: 14, color: "#475569" });

  const details = [];
  const makeStep = (id, x, y, width = 276) => {
    const view = projection.steps[id];
    const tone = STEP_PALETTE[view.status] ?? STEP_PALETTE.possible;
    const bullets = [
      `Status: ${view.badge}`,
      ...(view.joinNote ? [view.joinNote] : []),
      ...(view.visitLines.length > 0 ? view.visitLines : ["No recorded visits"]),
    ];
    const card = nodeCard(scene, {
      id: view.id,
      title: view.label,
      bullets,
      x,
      y,
      width,
      titleSize: 18,
      bulletSize: 13,
      color: tone.color,
      backgroundColor: tone.backgroundColor,
    });
    card.block.withSemanticId({
      kind: "node",
      id: view.id,
      title: view.label,
      role: tone.role,
      statusLabel: view.badge,
      kindLabel: view.decision === "exclusive" ? "Decision check" : "Workflow step",
    });
    details.push({
      target: { kind: "node", id: view.id },
      summary: `${view.badge}${view.joinNote ? ` — ${view.joinNote}` : ""}`,
      detailsFormat: "commonmark-v1",
      details: view.visitLines.length > 0
        ? view.visitLines.map((line) => `- ${line}`).join("\n")
        : "No visits recorded in this run slice.",
    });
    return card;
  };

  const centerX = 660;
  const figures = makeStep("figures", centerX - 332, 96, 268);
  const notes = makeStep("notes", centerX + 64, 96, 268);
  const checkY = Math.max(figures.bounds.bottom, notes.bounds.bottom) + 136;
  const check = makeStep("check", centerX - 156, checkY, 312);
  const diagnose = makeStep("diagnose", 36, check.bounds.top + 16, 252);
  const edit = makeStep("edit", check.bounds.right + 216, check.bounds.top - 8, 268);
  const reviewerY = Math.max(check.bounds.bottom, diagnose.bounds.bottom, edit.bounds.bottom) + 124;
  const reviewer = makeStep("reviewer", centerX - 144, reviewerY, 288);

  const cards = { figures, notes, check, edit, diagnose, reviewer };
  const obstacles = [heading, subheading, ...Object.values(cards).map((card) => card.block)];
  const connectEdge = (edgeId, routeOpts) => {
    const view = projection.edges[edgeId];
    const paint = EDGE_PALETTE[view.state] ?? EDGE_PALETTE.possible;
    const routed = layout.connectRouted(scene, cards[view.from].block, cards[view.to].block, {
      bindings: true,
      color: paint.color,
      strokeWidth: paint.strokeWidth,
      dashed: paint.dashed,
      label: `${view.condition}\n[${view.caption}]`,
      labelSize: 13,
      labelWidth: routeOpts.labelWidth ?? 156,
      obstacles,
      ...routeOpts,
    });
    if (routed.label) obstacles.push(routed.label);
    const elementIds = [routed.arrow.id, ...(routed.label ? [routed.label.id] : [])];
    scene.registerBinding({
      target: { kind: "edge", id: view.id },
      title: `${view.from} → ${view.to} (${view.condition})`,
      elementIds,
      anchorId: routed.arrow.id,
      role: paint.role,
      statusLabel: view.caption,
      kindLabel: view.isReturn ? "Return transition" : "Workflow transition",
      endpoints: { from: view.from, to: view.to },
    });
    details.push({
      target: { kind: "edge", id: view.id },
      summary: `${view.condition} — ${view.caption}`,
      detailsFormat: "commonmark-v1",
      details: view.occurrences.length > 0
        ? view.occurrences
            .map((occ) => `- Occurrence #${occ.order}: ${occ.reason ?? "Recorded transition"}`)
            .join("\n")
        : `Branch state: **${view.caption}**.`,
    });
    return routed;
  };

  connectEdge("figures_ready", {
    from: "bottom",
    to: { side: "top", slot: 0.2 },
    labelWidth: 146,
  });
  connectEdge("notes_ready", {
    from: "bottom",
    to: { side: "top", slot: 0.8 },
    labelWidth: 146,
  });
  connectEdge("investigate", {
    from: { side: "left", slot: 0.5 },
    to: { side: "right", slot: 0.5 },
    labelWidth: 148,
  });
  connectEdge("revise", {
    from: { side: "right", slot: 0.3 },
    to: { side: "left", slot: 0.3 },
    labelWidth: 148,
  });
  connectEdge("recheck", {
    from: { side: "bottom", slot: 0.5 },
    to: { side: "right", slot: 0.8 },
    path: "orthogonal",
    labelOnLine: false,
    labelWidth: 154,
  });
  connectEdge("review", {
    from: "bottom",
    to: "top",
    labelWidth: 156,
  });

  assertNativeBindings(scene.elements, { requireBoundArrows: true });
  return { scene, projection, details };
}

function parseCliArgs(argv) {
  let snapshotName = "selectedNext";
  let outDir = "out/recorded-workflow-route";
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--snapshot") {
      snapshotName = argv[++i] ?? "";
    } else {
      outDir = argv[i];
    }
  }
  const events = SNAPSHOTS[snapshotName];
  if (!events) {
    throw new Error(`Unknown --snapshot "${snapshotName}". Expected one of: ${Object.keys(SNAPSHOTS).join(", ")}`);
  }
  return {
    snapshotName,
    events,
    partial: snapshotName === "partialIncomplete",
    outDir,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { events, partial, outDir } = parseCliArgs(process.argv.slice(2));
  const { scene } = buildRecordedWorkflowScene(events, { partial });
  await scene.export(outDir);
}
