import type { TimelineBranch, TimelineTreeSpec } from "./types.js";
import type { GroupDraft, NodeRecord, NormalizedBranch, SolvedGraph } from "./plan-types.js";
import { assignColumns } from "./columns.js";
import { buildAcyclicGroups } from "./groups.js";
import { resolveSlices } from "./slices.js";

const VALID_BRANCH_STYLES = new Set<string>(["chain", "list", "ladder"]);
const VALID_PLACEMENTS = new Set<string>(["above", "below", "right"]);

export function solveTimelineGraph(spec: TimelineTreeSpec): SolvedGraph {
  const { axisMode, laneMode, branchStyle, nodes, nodeById, branches, branchById, topoOrder } =
    validateAndNormalize(spec);
  const slices = resolveSlices(spec, axisMode, nodes, nodeById);
  const groups = buildAcyclicGroups(axisMode, nodes, nodeById, branchById, topoOrder);
  const groupByNodeId = new Map<string, GroupDraft>();
  for (const group of groups) {
    for (const node of group.nodes) groupByNodeId.set(node.id, group);
  }
  const columnCount = assignColumns(axisMode, slices, groups, groupByNodeId);
  return {
    axisMode,
    laneMode,
    branchStyle,
    nodeById,
    branches,
    slices,
    groups,
    groupByNodeId,
    columnCount,
  };
}

function validateAndNormalize(spec: TimelineTreeSpec): {
  axisMode: "slice" | "none";
  laneMode: "compact" | "branch";
  branchStyle: "tree" | "git";
  nodes: NodeRecord[];
  nodeById: Map<string, NodeRecord>;
  branches: NormalizedBranch[];
  branchById: Map<string, NormalizedBranch>;
  topoOrder: NodeRecord[];
} {
  if (!spec || typeof spec !== "object") {
    throw new Error("Timeline spec must be an object.");
  }
  if (!Array.isArray(spec.nodes) || spec.nodes.length === 0) {
    throw new Error("Timeline spec must include a non-empty nodes array.");
  }

  const laneMode = spec.laneMode ?? "compact";
  if (laneMode !== "compact" && laneMode !== "branch") {
    throw new Error(`Unsupported laneMode "${String(laneMode)}".`);
  }
  const branchStyle = spec.branchStyle ?? "tree";
  if (branchStyle !== "tree" && branchStyle !== "git") {
    throw new Error(`Unsupported branchStyle "${String(branchStyle)}".`);
  }
  if (spec.axis !== undefined) {
    if (!spec.axis || typeof spec.axis !== "object") {
      throw new Error("Timeline spec axis must be an object.");
    }
    if (spec.axis.mode !== "slice" && spec.axis.mode !== "none") {
      throw new Error(`Unsupported axis.mode "${String(spec.axis.mode)}".`);
    }
    if (spec.axis.slices !== undefined) {
      if (!Array.isArray(spec.axis.slices)) {
        throw new Error("Timeline axis.slices must be an array of strings.");
      }
      if (spec.axis.mode === "none" && spec.axis.slices.length > 0) {
        throw new Error('Timeline axis.slices cannot be provided when axis.mode is "none".');
      }
    }
  }

  const declaredBranches = new Map<string, TimelineBranch>();
  const declaredOrder: string[] = [];
  if (spec.branches !== undefined) {
    if (!Array.isArray(spec.branches)) {
      throw new Error("Timeline spec branches must be an array.");
    }
    for (const branch of spec.branches) {
      if (!branch || typeof branch !== "object" || typeof branch.id !== "string" || !branch.id.trim()) {
        throw new Error("Each timeline branch must have a non-empty string id.");
      }
      if (declaredBranches.has(branch.id)) {
        throw new Error(`Duplicate branch id "${branch.id}".`);
      }
      if (branch.style !== undefined && !VALID_BRANCH_STYLES.has(branch.style)) {
        throw new Error(`Unsupported branch style "${String(branch.style)}" on branch "${branch.id}".`);
      }
      declaredBranches.set(branch.id, branch);
      declaredOrder.push(branch.id);
    }
  }

  const nodeById = new Map<string, NodeRecord>();
  const nodes: NodeRecord[] = [];
  for (let index = 0; index < spec.nodes.length; index++) {
    const node = spec.nodes[index];
    if (!node || typeof node !== "object") {
      throw new Error(`Timeline node at index ${index} must be an object.`);
    }
    if (typeof node.id !== "string" || !node.id.trim()) {
      throw new Error(`Timeline node at index ${index} must have a non-empty string id.`);
    }
    if (nodeById.has(node.id)) {
      throw new Error(`Duplicate node id "${node.id}".`);
    }
    if (typeof node.title !== "string" || !node.title.trim()) {
      throw new Error(`Timeline node "${node.id}" must have a non-empty string title.`);
    }
    if (node.branch !== undefined && (typeof node.branch !== "string" || !node.branch.trim())) {
      throw new Error(`Timeline node "${node.id}" has an empty branch id.`);
    }
    if (node.order !== undefined && (typeof node.order !== "number" || !Number.isFinite(node.order))) {
      throw new Error(`Timeline node "${node.id}" has an invalid order value.`);
    }
    if (node.time !== undefined && (typeof node.time !== "string" || !node.time.trim())) {
      throw new Error(`Timeline node "${node.id}" has an empty time value.`);
    }
    if (node.labelPlacement !== undefined && !VALID_PLACEMENTS.has(node.labelPlacement)) {
      throw new Error(`Timeline node "${node.id}" has unsupported labelPlacement "${String(node.labelPlacement)}".`);
    }
    if (node.parents !== undefined && !Array.isArray(node.parents)) {
      throw new Error(`Timeline node "${node.id}" parents must be an array.`);
    }
    const parents = node.parents ?? [];
    const seenParents = new Set<string>();
    for (const parentId of parents) {
      if (typeof parentId !== "string" || !parentId.trim()) {
        throw new Error(`Timeline node "${node.id}" references an empty parent id.`);
      }
      if (parentId === node.id) {
        throw new Error(`Timeline node "${node.id}" cannot list itself as a parent.`);
      }
      if (seenParents.has(parentId)) {
        throw new Error(`Timeline node "${node.id}" lists duplicate parent "${parentId}".`);
      }
      seenParents.add(parentId);
    }

    const record: NodeRecord = {
      node,
      index,
      branchId: node.branch ?? "main",
      parents,
      children: [],
      sliceIndex: 0,
    };
    nodeById.set(node.id, record);
    nodes.push(record);
  }

  for (const record of nodes) {
    for (const parentId of record.parents) {
      const parent = nodeById.get(parentId);
      if (!parent) {
        throw new Error(`Timeline node "${record.node.id}" references unknown parent "${parentId}".`);
      }
      parent.children.push(record.node.id);
    }
  }

  // Verify acyclicity with Kahn's algorithm in deterministic declaration order.
  const inDegree = new Map<string, number>(nodes.map(record => [record.node.id, record.parents.length]));
  const ready: NodeRecord[] = nodes.filter(record => record.parents.length === 0);
  const topoOrder: NodeRecord[] = [];
  while (ready.length > 0) {
    const current = ready.shift()!;
    topoOrder.push(current);
    for (const childId of current.children) {
      const next = inDegree.get(childId)! - 1;
      inDegree.set(childId, next);
      if (next === 0) {
        const child = nodeById.get(childId)!;
        let insertAt = ready.length;
        while (insertAt > 0 && ready[insertAt - 1].index > child.index) insertAt--;
        ready.splice(insertAt, 0, child);
      }
    }
  }
  if (topoOrder.length !== nodes.length) {
    const cycleIds = nodes
      .filter(record => (inDegree.get(record.node.id) ?? 0) > 0)
      .map(record => record.node.id);
    throw new Error(`Timeline graph contains a cycle involving: ${cycleIds.join(", ")}.`);
  }

  const usedBranchIds = new Set(nodes.map(record => record.branchId));
  const activeOrder: string[] = [];
  // Keep implicit "main" as trunk when callers only declare side-branch overrides.
  if (usedBranchIds.has("main") && !declaredBranches.has("main")) {
    activeOrder.push("main");
  }
  for (const id of declaredOrder) {
    if (usedBranchIds.has(id)) activeOrder.push(id);
  }
  for (const record of nodes) {
    if (!activeOrder.includes(record.branchId)) {
      activeOrder.push(record.branchId);
    }
  }

  const branches: NormalizedBranch[] = activeOrder.map((id, orderIdx) => {
    const raw = declaredBranches.get(id);
    return {
      id,
      label: raw?.label,
      color: raw?.color,
      style: raw?.style ?? "chain",
      inline: Boolean(raw?.inline),
      orderIdx,
    };
  });
  const branchById = new Map(branches.map(branch => [branch.id, branch]));

  const hasAnyTime = nodes.some(record => record.node.time !== undefined);
  const axisMode: "slice" | "none" = spec.axis?.mode ?? (hasAnyTime ? "slice" : "none");

  return { axisMode, laneMode, branchStyle, nodes, nodeById, branches, branchById, topoOrder };
}
