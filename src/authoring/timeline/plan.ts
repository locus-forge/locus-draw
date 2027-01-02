import type {
  GroupDraft, MeasureGroup, NormalizedBranch, NodeRecord, SliceMeta, SolvedGraph, TimelineGroup, TimelinePlan,
} from "./plan-types.js";
import { solveTimelineGraph } from "./plan-graph.js";
import type { Footprint, TimeSlice, TimelineBranch, TimelineTreeSpec } from "./types.js";

const SLICE_HEADER_HEIGHT = 32;
const LANE_GAP = 28;
const COLUMN_GAP = 40;
const SLICE_PAD_X = 20;
const SLICE_GAP_WIDTH = 36;
const OUTER_PAD_X = 20;
const TOP_PAD = 16;
const BOTTOM_PAD = 18;
const MIN_SLICE_WIDTH = 80;

interface BranchSpan {
  branch: NormalizedBranch;
  groups: GroupDraft[];
  nodeCols: Set<number>;
  nodeMinCol: number;
  nodeMaxCol: number;
  spanMinCol: number;
  spanMaxCol: number;
}

interface LaneState {
  offset: number;
  branches: BranchSpan[];
  groups: GroupDraft[];
  occupiedCols: Set<number>;
}

/**
 * Pure deterministic solver for branching timelines.
 * Assigns slices, groups, columns, signed lanes, label placements, and measured coordinates
 * without writing to any scene.
 */
export function planTimeline(spec: TimelineTreeSpec, measure: MeasureGroup): TimelinePlan {
  if (typeof measure !== "function") {
    throw new Error("planTimeline requires a measure function.");
  }

  const graph = solveTimelineGraph(spec);
  const { laneByBranch, inlineApplied } = assignLanes(graph);
  const measuredGroups = measureGroups(graph, laneByBranch, inlineApplied, measure);
  const { slices, width, height } = placeGroups(graph, measuredGroups);

  measuredGroups.sort((a, b) => a.column - b.column || a.lane - b.lane);

  const lanes: Record<string, number> = Object.fromEntries(
    graph.branches.map(branch => [branch.id, laneByBranch.get(branch.id)!]),
  );

  return {
    groups: measuredGroups,
    slices,
    width,
    height,
    lanes,
  };
}

function assignLanes(graph: SolvedGraph): {
  laneByBranch: Map<string, number>;
  inlineApplied: Set<string>;
} {
  const spans = computeBranchSpans(graph);
  const laneByBranch = new Map<string, number>();
  const inlineApplied = new Set<string>();
  const laneStates = new Map<number, LaneState>();

  const ensureLane = (offset: number): LaneState => {
    let state = laneStates.get(offset);
    if (!state) {
      state = { offset, branches: [], groups: [], occupiedCols: new Set() };
      laneStates.set(offset, state);
    }
    return state;
  };

  const attachBranch = (state: LaneState, span: BranchSpan) => {
    state.branches.push(span);
    for (const group of span.groups) {
      state.groups.push(group);
      state.occupiedCols.add(group.column);
    }
    laneByBranch.set(span.branch.id, state.offset);
  };

  // First active branch always anchors the trunk at signed offset 0.
  const trunkSpan = spans[0];
  attachBranch(ensureLane(0), trunkSpan);
  if (trunkSpan.branch.inline) inlineApplied.add(trunkSpan.branch.id);

  const rest = spans.slice(1).sort(
    (a, b) => a.nodeMinCol - b.nodeMinCol || a.spanMinCol - b.spanMinCol || a.branch.orderIdx - b.branch.orderIdx,
  );

  let trunkSideFlip = -1;
  for (const span of rest) {
    const parentBranchId = findAnchorParentBranch(span, graph, laneByBranch);
    const parentLane = parentBranchId !== null ? laneByBranch.get(parentBranchId)! : 0;

    if (graph.laneMode === "compact" && span.branch.inline) {
      const targetState = ensureLane(parentLane);
      if (canPlaceInline(targetState, span, parentBranchId, graph)) {
        attachBranch(targetState, span);
        inlineApplied.add(span.branch.id);
        continue;
      }
    }

    const candidates = buildCandidateOffsets(graph.branchStyle, parentLane, trunkSideFlip, rest.length + 4);
    let chosenOffset: number | undefined;

    if (graph.laneMode === "compact") {
      // Reuse an existing open lane nearest to parentLane (same side of trunk when off-trunk).
      const reusable = candidates.filter(offset => {
        const state = laneStates.get(offset);
        if (!state || state.branches.length === 0) return false;
        if (graph.branchStyle === "tree" && parentLane !== 0 && Math.sign(offset) !== Math.sign(parentLane)) {
          return false;
        }
        return state.branches.every(existing => spansCompatible(existing, span));
      });
      if (reusable.length > 0) {
        reusable.sort((a, b) => Math.abs(a - parentLane) - Math.abs(b - parentLane));
        chosenOffset = reusable[0];
      } else {
        chosenOffset = candidates.find(offset => !laneStates.has(offset) || laneStates.get(offset)!.branches.length === 0);
        if (graph.branchStyle === "tree" && parentLane === 0 && chosenOffset !== undefined) {
          trunkSideFlip = chosenOffset > 0 ? -1 : 1;
        }
      }
    } else {
      chosenOffset = candidates.find(offset => !laneStates.has(offset) || laneStates.get(offset)!.branches.length === 0);
      if (graph.branchStyle === "tree" && parentLane === 0 && chosenOffset !== undefined) {
        trunkSideFlip = chosenOffset > 0 ? -1 : 1;
      }
    }

    if (chosenOffset === undefined) {
      throw new Error(`Unable to assign a lane for branch "${span.branch.id}".`);
    }
    attachBranch(ensureLane(chosenOffset), span);
  }

  return { laneByBranch, inlineApplied };
}

function computeBranchSpans(graph: SolvedGraph): BranchSpan[] {
  const groupsByBranch = new Map<string, GroupDraft[]>(graph.branches.map(branch => [branch.id, []]));
  for (const group of graph.groups) {
    groupsByBranch.get(group.branchId)!.push(group);
  }

  return graph.branches.map(branch => {
    const groups = groupsByBranch.get(branch.id)!;
    const nodeCols = new Set(groups.map(group => group.column));
    const nodeMinCol = Math.min(...nodeCols);
    const nodeMaxCol = Math.max(...nodeCols);
    let spanMinCol = nodeMinCol;
    let spanMaxCol = nodeMaxCol;

    for (const group of groups) {
      for (const node of group.nodes) {
        const record = graph.nodeById.get(node.id)!;
        for (const parentId of record.parents) {
          const parentGroup = graph.groupByNodeId.get(parentId)!;
          if (parentGroup.branchId !== branch.id) {
            spanMinCol = Math.min(spanMinCol, parentGroup.column);
          }
        }
        for (const childId of record.children) {
          const childGroup = graph.groupByNodeId.get(childId)!;
          if (childGroup.branchId !== branch.id) {
            spanMaxCol = Math.max(spanMaxCol, childGroup.column);
          }
        }
      }
    }

    return { branch, groups, nodeCols, nodeMinCol, nodeMaxCol, spanMinCol, spanMaxCol };
  });
}

function findAnchorParentBranch(
  span: BranchSpan,
  graph: SolvedGraph,
  laneByBranch: ReadonlyMap<string, number>,
): string | null {
  const orderedGroups = span.groups.slice().sort((a, b) => a.column - b.column || a.firstNodeIndex - b.firstNodeIndex);
  for (const group of orderedGroups) {
    for (const node of group.nodes) {
      const record = graph.nodeById.get(node.id)!;
      for (const parentId of record.parents) {
        const parentGroup = graph.groupByNodeId.get(parentId)!;
        if (parentGroup.branchId !== span.branch.id && laneByBranch.has(parentGroup.branchId)) {
          return parentGroup.branchId;
        }
      }
    }
  }
  return null;
}

function canPlaceInline(
  targetLane: LaneState,
  candidate: BranchSpan,
  parentBranchId: string | null,
  graph: SolvedGraph,
): boolean {
  // 1. No existing group on targetLane may occupy any of the candidate's columns.
  for (const col of candidate.nodeCols) {
    if (targetLane.occupiedCols.has(col)) return false;
  }

  // 2. Any unrelated branch already sharing targetLane must have a compatible non-overlapping span.
  for (const existing of targetLane.branches) {
    if (existing.branch.id === parentBranchId) continue;
    if (targetLane.offset === 0 && existing.branch.orderIdx === 0) continue;
    if (!spansCompatible(existing, candidate)) return false;
  }

  // 3. No direct edge between groups on targetLane may jump strictly over a candidate column.
  const laneGroupIds = new Set(targetLane.groups.map(group => group.id));
  for (const group of targetLane.groups) {
    for (const node of group.nodes) {
      const record = graph.nodeById.get(node.id)!;
      for (const childId of record.children) {
        const childGroup = graph.groupByNodeId.get(childId)!;
        if (childGroup.id === group.id || !laneGroupIds.has(childGroup.id)) continue;
        for (const col of candidate.nodeCols) {
          if (group.column < col && col < childGroup.column) return false;
        }
      }
    }
  }

  // 4. No direct edge within candidate may jump strictly over an occupied column on targetLane.
  const candidateGroupIds = new Set(candidate.groups.map(group => group.id));
  for (const group of candidate.groups) {
    for (const node of group.nodes) {
      const record = graph.nodeById.get(node.id)!;
      for (const childId of record.children) {
        const childGroup = graph.groupByNodeId.get(childId)!;
        if (childGroup.id === group.id || !candidateGroupIds.has(childGroup.id)) continue;
        for (const col of targetLane.occupiedCols) {
          if (group.column < col && col < childGroup.column) return false;
        }
      }
    }
  }

  return true;
}

function spansCompatible(a: BranchSpan, b: BranchSpan): boolean {
  return (
    (a.spanMaxCol <= b.spanMinCol && a.nodeMaxCol < b.nodeMinCol)
    || (b.spanMaxCol <= a.spanMinCol && b.nodeMaxCol < a.nodeMinCol)
  );
}

function buildCandidateOffsets(
  branchStyle: "tree" | "git",
  parentLane: number,
  trunkSideFlip: number,
  maxDistance: number,
): number[] {
  const offsets: number[] = [];
  const push = (value: number) => {
    if (value !== 0 && !offsets.includes(value)) offsets.push(value);
  };

  if (branchStyle === "git") {
    if (parentLane <= 0) {
      for (let dist = 1; dist <= maxDistance; dist++) push(dist);
    } else {
      for (let dist = 1; dist <= maxDistance; dist++) {
        push(parentLane + dist);
        if (parentLane - dist >= 1) push(parentLane - dist);
      }
    }
    return offsets;
  }

  if (parentLane === 0) {
    for (let dist = 1; dist <= maxDistance; dist++) {
      push(trunkSideFlip * dist);
      push(-trunkSideFlip * dist);
    }
    return offsets;
  }

  const dir = parentLane > 0 ? 1 : -1;
  for (let dist = 1; dist <= maxDistance; dist++) {
    push(parentLane + dir * dist);
    const inward = parentLane - dir * dist;
    if (Math.sign(inward) === dir) push(inward);
  }
  for (let dist = 1; dist <= maxDistance; dist++) {
    push(-dir * dist);
  }
  return offsets;
}

function measureGroups(
  graph: SolvedGraph,
  laneByBranch: ReadonlyMap<string, number>,
  inlineApplied: ReadonlySet<string>,
  measure: MeasureGroup,
): TimelineGroup[] {
  const resolvedBranchById = new Map<string, TimelineBranch>();
  for (const branch of graph.branches) {
    resolvedBranchById.set(branch.id, {
      id: branch.id,
      ...(branch.label !== undefined ? { label: branch.label } : {}),
      ...(branch.color !== undefined ? { color: branch.color } : {}),
      style: branch.style,
      ...(branch.inline ? { inline: inlineApplied.has(branch.id) } : {}),
    });
  }

  return graph.groups.map(draft => {
    const lane = laneByBranch.get(draft.branchId)!;
    const branch = resolvedBranchById.get(draft.branchId)!;
    const placement = choosePlacement(draft, lane, graph, laneByBranch);
    const rawSize = measure(draft.nodes, branch, placement);
    const size = validateFootprint(rawSize, draft.nodes[0].id);
    return {
      nodes: draft.nodes,
      branch,
      placement,
      at: [0, 0],
      lane,
      column: draft.column,
      size,
    };
  });
}

function choosePlacement(
  draft: GroupDraft,
  lane: number,
  graph: SolvedGraph,
  laneByBranch: ReadonlyMap<string, number>,
): TimelineGroup["placement"] {
  if (draft.style === "list" || draft.style === "ladder") return "right";
  const explicit = draft.nodes[0].labelPlacement;
  if (explicit) return explicit;

  const record = graph.nodeById.get(draft.nodes[0].id)!;
  let abovePenalty = lane > 0 ? 1.2 : 0;
  let belowPenalty = lane < 0 ? 1.2 : 0;

  if (graph.branchStyle === "git" && lane === 0) {
    belowPenalty += 1.2;
  }

  const applyNeighbor = (neighbor: NodeRecord) => {
    const otherLane = laneByBranch.get(neighbor.branchId)!;
    if (otherLane < lane) abovePenalty += 3;
    else if (otherLane > lane) belowPenalty += 3;
  };
  for (const parentId of record.parents) applyNeighbor(graph.nodeById.get(parentId)!);
  for (const childId of record.children) applyNeighbor(graph.nodeById.get(childId)!);

  return belowPenalty < abovePenalty ? "below" : "above";
}

function validateFootprint(footprint: Footprint, nodeId: string): Footprint {
  if (!footprint || typeof footprint !== "object") {
    throw new Error(`Measure callback returned an invalid footprint for "${nodeId}".`);
  }
  const { left, right, above, below } = footprint;
  for (const [edge, value] of Object.entries({ left, right, above, below })) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      throw new Error(`Measure callback returned invalid footprint.${edge} (${String(value)}) for "${nodeId}".`);
    }
  }
  return { left, right, above, below };
}

function placeGroups(
  graph: SolvedGraph,
  groups: TimelineGroup[],
): { slices: TimeSlice[]; width: number; height: number } {
  const colLeft = new Array<number>(graph.columnCount).fill(0);
  const colRight = new Array<number>(graph.columnCount).fill(0);
  for (const group of groups) {
    colLeft[group.column] = Math.max(colLeft[group.column], group.size.left);
    colRight[group.column] = Math.max(colRight[group.column], group.size.right);
  }

  const colX = new Array<number>(graph.columnCount).fill(0);
  const slices: TimeSlice[] = [];
  let width: number;

  if (graph.axisMode === "slice") {
    let xCursor = 0;
    for (const meta of graph.slices) {
      if (meta.gapDays !== undefined && meta.gapDays > 0) {
        xCursor += SLICE_GAP_WIDTH;
      }
      const sliceX = xCursor;
      let innerX = sliceX + SLICE_PAD_X;
      for (let offset = 0; offset < meta.colCount; offset++) {
        const col = meta.startCol + offset;
        if (offset > 0) innerX += COLUMN_GAP;
        colX[col] = innerX + colLeft[col];
        innerX = colX[col] + colRight[col];
      }
      const contentWidth = innerX + SLICE_PAD_X - sliceX;
      const minWidth = estimateSliceMinWidth(meta);
      const sliceWidth = Math.max(contentWidth, minWidth);
      if (sliceWidth > contentWidth) {
        const shift = (sliceWidth - contentWidth) / 2;
        for (let offset = 0; offset < meta.colCount; offset++) {
          colX[meta.startCol + offset] += shift;
        }
      }
      slices.push({
        label: meta.label,
        x: sliceX,
        width: sliceWidth,
        ...(meta.gapDays !== undefined ? { gapDays: meta.gapDays } : {}),
      });
      xCursor = sliceX + sliceWidth;
    }
    width = xCursor;
  } else {
    let xCursor = OUTER_PAD_X;
    for (let col = 0; col < graph.columnCount; col++) {
      if (col > 0) xCursor += COLUMN_GAP;
      colX[col] = xCursor + colLeft[col];
      xCursor = colX[col] + colRight[col];
    }
    width = xCursor + OUTER_PAD_X;
  }

  const laneOffsets = [...new Set(groups.map(group => group.lane))].sort((a, b) => a - b);
  const laneAbove = new Map<number, number>(laneOffsets.map(offset => [offset, 0]));
  const laneBelow = new Map<number, number>(laneOffsets.map(offset => [offset, 0]));
  for (const group of groups) {
    laneAbove.set(group.lane, Math.max(laneAbove.get(group.lane)!, group.size.above));
    laneBelow.set(group.lane, Math.max(laneBelow.get(group.lane)!, group.size.below));
  }

  const laneY = new Map<number, number>();
  let yCursor = (graph.axisMode === "slice" ? SLICE_HEADER_HEIGHT : 0) + TOP_PAD;
  for (let i = 0; i < laneOffsets.length; i++) {
    const offset = laneOffsets[i];
    if (i > 0) yCursor += LANE_GAP;
    const centerY = yCursor + laneAbove.get(offset)!;
    laneY.set(offset, centerY);
    yCursor = centerY + laneBelow.get(offset)!;
  }
  const height = yCursor + BOTTOM_PAD;

  for (const group of groups) {
    group.at = [colX[group.column], laneY.get(group.lane)!];
  }

  return { slices, width, height };
}

function estimateSliceMinWidth(meta: SliceMeta): number {
  return Math.max(MIN_SLICE_WIDTH, Math.ceil(meta.label.length * 7.5) + 24);
}
