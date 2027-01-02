import type { BranchStyleKind, GroupDraft, NodeRecord, NormalizedBranch } from "./plan-types.js";
import type { TimelineNode } from "./types.js";

/** Compact bitset transitive closure over nodes indexed by their declaration index. */
class Reachability {
  private readonly words: number;
  private readonly bits: Uint32Array;

  constructor(nodes: readonly NodeRecord[], topoOrder: readonly NodeRecord[]) {
    const count = nodes.length;
    this.words = Math.max(1, Math.ceil(count / 32));
    this.bits = new Uint32Array(count * this.words);
    const byId = new Map(nodes.map(record => [record.node.id, record]));
    for (let i = topoOrder.length - 1; i >= 0; i--) {
      const rec = topoOrder[i];
      const base = rec.index * this.words;
      for (const childId of rec.children) {
        const child = byId.get(childId)!;
        this.bits[base + (child.index >>> 5)] |= 1 << (child.index & 31);
        const childBase = child.index * this.words;
        for (let w = 0; w < this.words; w++) {
          this.bits[base + w] |= this.bits[childBase + w];
        }
      }
    }
  }

  reaches(fromIndex: number, toIndex: number): boolean {
    const word = this.bits[fromIndex * this.words + (toIndex >>> 5)];
    return (word & (1 << (toIndex & 31))) !== 0;
  }
}

export function buildAcyclicGroups(
  axisMode: "slice" | "none",
  nodes: readonly NodeRecord[],
  nodeById: ReadonlyMap<string, NodeRecord>,
  branchById: ReadonlyMap<string, NormalizedBranch>,
  topoOrder: readonly NodeRecord[],
): GroupDraft[] {
  const reachability = new Reachability(nodes, topoOrder);
  const depthByNodeId = new Map<string, number>();
  for (const record of topoOrder) {
    let depth = 0;
    for (const parentId of record.parents) {
      depth = Math.max(depth, depthByNodeId.get(parentId)! + 1);
    }
    depthByNodeId.set(record.node.id, depth);
  }

  let nextGroupId = 0;
  const groups: GroupDraft[] = [];
  const makeGroup = (branchId: string, style: BranchStyleKind, sliceIndex: number, records: NodeRecord[]) =>
    createGroup(nextGroupId++, { branchId, style, sliceIndex }, records.map(record => record.node), nodeById);

  // Bucket stacked branch nodes by (branchId, sliceIndex). Chain nodes stay singletons.
  const buckets = new Map<string, { branch: NormalizedBranch; sliceIndex: number; records: NodeRecord[] }>();
  for (const record of topoOrder) {
    const branch = branchById.get(record.branchId)!;
    if (branch.style === "chain") {
      groups.push(makeGroup(branch.id, "chain", record.sliceIndex, [record]));
      continue;
    }
    const key = `${branch.id}\0${record.sliceIndex}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { branch, sliceIndex: record.sliceIndex, records: [] };
      buckets.set(key, bucket);
    }
    bucket.records.push(record);
  }

  for (const { branch, sliceIndex, records } of buckets.values()) {
    if (branch.style === "list") {
      const batches = buildListGroups(axisMode, records, depthByNodeId, reachability);
      for (const batch of batches) {
        groups.push(makeGroup(branch.id, "list", sliceIndex, batch));
      }
    } else {
      const chains = buildLadderGroups(records, nodeById, reachability);
      for (const chain of chains) {
        groups.push(makeGroup(branch.id, "ladder", sliceIndex, chain));
      }
    }
  }

  // Break any cross-branch group cycle (e.g., list A -> list B and list B -> list A) without dropping edges.
  return resolveGroupCycles(groups, nodeById, reachability, () => nextGroupId++);
}

function buildListGroups(
  axisMode: "slice" | "none",
  records: readonly NodeRecord[],
  depthByNodeId: ReadonlyMap<string, number>,
  reachability: Reachability,
): NodeRecord[][] {
  const byLayer = new Map<number, NodeRecord[]>();
  if (axisMode === "none") {
    for (const record of records) {
      const depth = depthByNodeId.get(record.node.id)!;
      const layer = byLayer.get(depth) ?? [];
      layer.push(record);
      byLayer.set(depth, layer);
    }
  } else {
    // Longest-path antichain layering on the induced reachability partial order.
    const layerByIndex = new Map<number, number>();
    for (const record of records) {
      let layer = 0;
      for (const other of records) {
        if (other.index !== record.index && reachability.reaches(other.index, record.index)) {
          layer = Math.max(layer, (layerByIndex.get(other.index) ?? 0) + 1);
        }
      }
      layerByIndex.set(record.index, layer);
      const list = byLayer.get(layer) ?? [];
      list.push(record);
      byLayer.set(layer, list);
    }
  }

  return [...byLayer.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, batch]) =>
      batch.slice().sort(
        (a, b) =>
          (a.node.order ?? Number.POSITIVE_INFINITY) - (b.node.order ?? Number.POSITIVE_INFINITY)
          || a.index - b.index,
      ),
    );
}

/**
 * Partition ladder nodes into maximal convex induced directed paths so forkList elbows
 * match the true dependency graph 1-to-1 with zero dropped or invented edges.
 */
function buildLadderGroups(
  records: readonly NodeRecord[],
  nodeById: ReadonlyMap<string, NodeRecord>,
  reachability: Reachability,
): NodeRecord[][] {
  const assigned = new Set<string>();
  const recordSet = new Set(records.map(record => record.node.id));
  const chains: NodeRecord[][] = [];

  for (const start of records) {
    if (assigned.has(start.node.id)) continue;
    const chain: NodeRecord[] = [start];
    const chainIds = new Set<string>([start.node.id]);
    assigned.add(start.node.id);

    while (true) {
      const tail = chain[chain.length - 1];
      const candidates = tail.children
        .filter(childId => recordSet.has(childId) && !assigned.has(childId))
        .map(childId => nodeById.get(childId)!)
        .filter(candidate => canExtendLadder(chain, chainIds, candidate, nodeById, reachability));

      if (candidates.length === 0) break;
      candidates.sort((a, b) => {
        const aLocalParents = a.parents.filter(parentId => recordSet.has(parentId)).length;
        const bLocalParents = b.parents.filter(parentId => recordSet.has(parentId)).length;
        if (aLocalParents !== bLocalParents) return aLocalParents - bLocalParents;
        const ordDiff = (a.node.order ?? Number.POSITIVE_INFINITY) - (b.node.order ?? Number.POSITIVE_INFINITY);
        return ordDiff !== 0 ? ordDiff : a.index - b.index;
      });

      const next = candidates[0];
      chain.push(next);
      chainIds.add(next.node.id);
      assigned.add(next.node.id);
    }

    chains.push(chain);
  }

  return chains;
}

function canExtendLadder(
  chain: readonly NodeRecord[],
  chainIds: ReadonlySet<string>,
  candidate: NodeRecord,
  nodeById: ReadonlyMap<string, NodeRecord>,
  reachability: Reachability,
): boolean {
  const tailId = chain[chain.length - 1].node.id;
  // Reject skip edges from any earlier member of the ladder directly into candidate.
  for (const parentId of candidate.parents) {
    if (chainIds.has(parentId) && parentId !== tailId) return false;
  }
  // Reject external detours (member -> external ->* candidate) that would induce a group cycle.
  for (const member of chain) {
    for (const childId of member.children) {
      if (chainIds.has(childId) || childId === candidate.node.id) continue;
      const external = nodeById.get(childId)!;
      if (reachability.reaches(external.index, candidate.index)) return false;
    }
  }
  return true;
}

function resolveGroupCycles(
  initialGroups: GroupDraft[],
  nodeById: ReadonlyMap<string, NodeRecord>,
  reachability: Reachability,
  allocId: () => number,
): GroupDraft[] {
  const groups = initialGroups.slice();
  const maxSplits = nodeById.size + 1;

  for (let attempt = 0; attempt < maxSplits; attempt++) {
    const groupByNodeId = new Map<string, GroupDraft>();
    for (const group of groups) {
      for (const node of group.nodes) groupByNodeId.set(node.id, group);
    }

    const cycleGroupIds = findCycleParticipants(groups, nodeById, groupByNodeId);
    if (cycleGroupIds.size === 0) return groups;

    // Pick a deterministic multi-node group on a cycle that has distinct cycle-entry and cycle-exit
    // nodes where the entry does not reach the exit in the node DAG (guaranteed to exist).
    const candidates = groups
      .filter(group => cycleGroupIds.has(group.id) && group.nodes.length > 1)
      .sort((a, b) => {
        const styleRank = (style: BranchStyleKind) => (style === "list" ? 0 : 1);
        return styleRank(a.style) - styleRank(b.style) || a.firstNodeIndex - b.firstNodeIndex;
      });

    let splitDone = false;
    for (const group of candidates) {
      const cycleInNodes = new Set<string>();
      const cycleOutNodes = new Set<string>();
      for (const node of group.nodes) {
        const record = nodeById.get(node.id)!;
        for (const parentId of record.parents) {
          const parentGroup = groupByNodeId.get(parentId)!;
          if (parentGroup.id !== group.id && cycleGroupIds.has(parentGroup.id)) {
            cycleInNodes.add(node.id);
          }
        }
        for (const childId of record.children) {
          const childGroup = groupByNodeId.get(childId)!;
          if (childGroup.id !== group.id && cycleGroupIds.has(childGroup.id)) {
            cycleOutNodes.add(node.id);
          }
        }
      }

      let cutPair: { inNode: NodeRecord; outNode: NodeRecord } | null = null;
      for (const outId of cycleOutNodes) {
        const outRec = nodeById.get(outId)!;
        for (const inId of cycleInNodes) {
          if (inId === outId) continue;
          const inRec = nodeById.get(inId)!;
          if (!reachability.reaches(inRec.index, outRec.index)) {
            cutPair = { inNode: inRec, outNode: outRec };
            break;
          }
        }
        if (cutPair) break;
      }
      if (!cutPair) continue;

      let leftNodes: TimelineNode[];
      let rightNodes: TimelineNode[];
      if (group.style === "ladder") {
        const outPos = group.nodes.findIndex(node => node.id === cutPair!.outNode.node.id);
        leftNodes = group.nodes.slice(0, outPos + 1);
        rightNodes = group.nodes.slice(outPos + 1);
      } else {
        const withoutCycleIn = group.nodes.filter(node => !cycleInNodes.has(node.id));
        const withCycleIn = group.nodes.filter(node => cycleInNodes.has(node.id));
        if (withoutCycleIn.length > 0 && withCycleIn.length > 0) {
          leftNodes = withoutCycleIn;
          rightNodes = withCycleIn;
        } else {
          leftNodes = group.nodes.filter(node => node.id !== cutPair!.inNode.node.id);
          rightNodes = [cutPair.inNode.node];
        }
      }

      const idx = groups.indexOf(group);
      groups.splice(
        idx,
        1,
        createGroup(allocId(), group, leftNodes, nodeById),
        createGroup(allocId(), group, rightNodes, nodeById),
      );
      splitDone = true;
      break;
    }

    if (!splitDone) {
      throw new Error("Impossible branch grouping: cyclic group dependencies could not be resolved.");
    }
  }

  throw new Error("Impossible branch grouping: exceeded cycle-breaking split limit.");
}

function createGroup(
  id: number,
  template: Pick<GroupDraft, "branchId" | "style" | "sliceIndex">,
  nodes: TimelineNode[],
  nodeById: ReadonlyMap<string, NodeRecord>,
): GroupDraft {
  const nodeIndices = nodes.map(node => nodeById.get(node.id)!.index);
  const definedOrders = nodes
    .map(node => node.order)
    .filter((value): value is number => value !== undefined);
  return {
    id,
    branchId: template.branchId,
    style: template.style,
    sliceIndex: template.sliceIndex,
    nodes,
    firstNodeIndex: Math.min(...nodeIndices),
    effectiveOrder: definedOrders.length > 0 ? Math.min(...definedOrders) : null,
    column: 0,
  };
}

function findCycleParticipants(
  groups: readonly GroupDraft[],
  nodeById: ReadonlyMap<string, NodeRecord>,
  groupByNodeId: ReadonlyMap<string, GroupDraft>,
): Set<number> {
  const outEdges = new Map<number, Set<number>>(groups.map(group => [group.id, new Set()]));
  const inDegree = new Map<number, number>(groups.map(group => [group.id, 0]));
  for (const group of groups) {
    for (const node of group.nodes) {
      const record = nodeById.get(node.id)!;
      for (const childId of record.children) {
        const target = groupByNodeId.get(childId)!;
        if (target.id === group.id) continue;
        if (!outEdges.get(group.id)!.has(target.id)) {
          outEdges.get(group.id)!.add(target.id);
          inDegree.set(target.id, inDegree.get(target.id)! + 1);
        }
      }
    }
  }

  const queue: number[] = [];
  for (const [id, deg] of inDegree) {
    if (deg === 0) queue.push(id);
  }
  const remaining = new Set<number>(groups.map(group => group.id));
  while (queue.length > 0) {
    const id = queue.shift()!;
    remaining.delete(id);
    for (const next of outEdges.get(id)!) {
      const deg = inDegree.get(next)! - 1;
      inDegree.set(next, deg);
      if (deg === 0) queue.push(next);
    }
  }
  if (remaining.size === 0) return remaining;

  // Trim sinks that only depend on a cycle so only nodes on or between cycles remain.
  const outDegree = new Map<number, number>();
  const revEdges = new Map<number, Set<number>>();
  for (const id of remaining) {
    revEdges.set(id, new Set());
    outDegree.set(id, 0);
  }
  for (const id of remaining) {
    for (const next of outEdges.get(id)!) {
      if (!remaining.has(next)) continue;
      outDegree.set(id, outDegree.get(id)! + 1);
      revEdges.get(next)!.add(id);
    }
  }
  const sinkQueue = [...remaining].filter(id => outDegree.get(id) === 0);
  while (sinkQueue.length > 0) {
    const id = sinkQueue.shift()!;
    remaining.delete(id);
    for (const prev of revEdges.get(id)!) {
      const deg = outDegree.get(prev)! - 1;
      outDegree.set(prev, deg);
      if (deg === 0) sinkQueue.push(prev);
    }
  }
  return remaining;
}
