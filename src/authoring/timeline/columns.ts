import type { GroupDraft, SliceMeta } from "./plan-types.js";

/** An undated DAG has one implicit slice, with only dependencies and lane occupancy constraining columns. */
export function assignColumns(
  axisMode: "slice" | "none",
  slices: SliceMeta[],
  groups: readonly GroupDraft[],
  groupByNodeId: ReadonlyMap<string, GroupDraft>,
): number {
  const columns = new Map<number, GroupDraft[]>();
  for (const group of groups) {
    const list = columns.get(group.sliceIndex) ?? [];
    list.push(group);
    columns.set(group.sliceIndex, list);
  }
  let cursor = 0;
  const count = axisMode === "none" ? 1 : slices.length;
  for (let i = 0; i < count; i++) {
    const batch = columns.get(i) ?? [];
    const parents = new Map<number, GroupDraft[]>();
    for (const group of batch) {
      const predecessors = new Set<GroupDraft>();
      for (const node of group.nodes) {
        for (const id of node.parents ?? []) {
          const parent = groupByNodeId.get(id)!;
          if (parent !== group && parent.sliceIndex === i) predecessors.add(parent);
        }
      }
      parents.set(group.id, [...predecessors]);
    }
    const topo = topoSortGroups(batch, parents);
    if (topo.length !== batch.length) throw new Error("Cyclic timeline groups cannot share a column.");
    if (axisMode === "slice") validateIntraSliceOrders(slices[i].key, topo, parents);
    placeColumns(topo, parents, axisMode === "slice");
    const colCount = compactGroupColumns(topo, cursor);
    if (slices[i]) {
      slices[i].startCol = cursor;
      slices[i].colCount = colCount;
    }
    cursor += colCount;
  }
  return cursor;
}

function topoSortGroups(
  groups: readonly GroupDraft[],
  parents: ReadonlyMap<number, GroupDraft[]>,
): GroupDraft[] {
  const byId = new Map(groups.map(group => [group.id, group]));
  const children = new Map<number, number[]>(groups.map(group => [group.id, []]));
  const inDegree = new Map<number, number>();
  for (const group of groups) {
    const ps = parents.get(group.id)!;
    inDegree.set(group.id, ps.length);
    for (const p of ps) children.get(p.id)!.push(group.id);
  }

  const compare = (a: GroupDraft, b: GroupDraft) =>
    (a.effectiveOrder ?? Number.POSITIVE_INFINITY) - (b.effectiveOrder ?? Number.POSITIVE_INFINITY)
    || a.firstNodeIndex - b.firstNodeIndex;

  const ready = groups.filter(group => inDegree.get(group.id) === 0).sort(compare);
  const ordered: GroupDraft[] = [];
  while (ready.length > 0) {
    const current = ready.shift()!;
    ordered.push(current);
    for (const childId of children.get(current.id)!) {
      const deg = inDegree.get(childId)! - 1;
      inDegree.set(childId, deg);
      if (deg === 0) {
        ready.push(byId.get(childId)!);
        ready.sort(compare);
      }
    }
  }
  return ordered;
}

function validateIntraSliceOrders(
  sliceKey: string,
  topo: readonly GroupDraft[],
  parentGroups: ReadonlyMap<number, GroupDraft[]>,
): void {
  const maxAncestorOrder = new Map<number, { order: number; nodeId: string }>();
  for (const group of topo) {
    let best: { order: number; nodeId: string } | undefined;
    for (const parent of parentGroups.get(group.id)!) {
      const inherited = maxAncestorOrder.get(parent.id);
      if (inherited && (!best || inherited.order > best.order)) {
        best = inherited;
      }
      if (parent.effectiveOrder !== null && (!best || parent.effectiveOrder > best.order)) {
        best = { order: parent.effectiveOrder, nodeId: parent.nodes[0].id };
      }
    }
    if (best && group.effectiveOrder !== null && best.order > group.effectiveOrder) {
      throw new Error(
        `Inconsistent order in slice "${sliceKey}": "${best.nodeId}" (order ${best.order}) precedes "${group.nodes[0].id}" (order ${group.effectiveOrder}).`,
      );
    }
    if (group.effectiveOrder !== null && (!best || group.effectiveOrder > best.order)) {
      best = { order: group.effectiveOrder, nodeId: group.nodes[0].id };
    }
    if (best) maxAncestorOrder.set(group.id, best);
  }
}

function placeColumns(
  topo: readonly GroupDraft[],
  parentGroups: ReadonlyMap<number, GroupDraft[]>,
  dated: boolean,
): void {
  const topoRank = new Map(topo.map((group, idx) => [group.id, idx]));
  const byBranch = new Map<string, GroupDraft[]>();
  const byOrder = new Map<number, GroupDraft[]>();
  for (const group of topo) {
    const branch = byBranch.get(group.branchId) ?? [];
    branch.push(group);
    byBranch.set(group.branchId, branch);
    if (dated && group.effectiveOrder !== null) {
      const peers = byOrder.get(group.effectiveOrder) ?? [];
      peers.push(group);
      byOrder.set(group.effectiveOrder, peers);
    }
  }
  const distinctOrders = [...byOrder.keys()].sort((a, b) => a - b);
  const orderRank = new Map(distinctOrders.map((order, idx) => [order, idx]));

  // Identify groups that have an intra-slice ancestor carrying the exact same order.
  const ancestorsOfOrder = new Map<number, Set<number>>();
  for (const group of topo) {
    const inherited = new Set<number>();
    for (const parent of parentGroups.get(group.id)!) {
      for (const value of ancestorsOfOrder.get(parent.id)!) inherited.add(value);
      if (parent.effectiveOrder !== null) inherited.add(parent.effectiveOrder);
    }
    ancestorsOfOrder.set(group.id, inherited);
  }

  for (const group of topo) {
    let col = dated && group.effectiveOrder !== null ? orderRank.get(group.effectiveOrder)! : 0;
    for (const parent of parentGroups.get(group.id)!) {
      col = Math.max(col, parent.column + 1);
    }
    group.column = col;
  }

  const maxPasses = topo.length * topo.length + 16;
  for (let pass = 0; pass < maxPasses; pass++) {
    let changed = false;

    // 1. Align shared orders across branches and keep distinct orders stepping left-to-right.
    let prevOrderMaxCol = -1;
    for (const order of distinctOrders) {
      const ofOrder = byOrder.get(order)!;
      const seenBranches = new Set<string>();
      const anchors: GroupDraft[] = [];
      for (const group of ofOrder) {
        if (ancestorsOfOrder.get(group.id)!.has(order)) continue;
        if (seenBranches.has(group.branchId)) continue;
        seenBranches.add(group.branchId);
        anchors.push(group);
      }
      const targetCol = Math.max(prevOrderMaxCol + 1, ...anchors.map(group => group.column));
      for (const group of ofOrder) {
        if (group.column < targetCol) {
          group.column = targetCol;
          changed = true;
        }
      }
      if (propagateEdges(topo, parentGroups)) changed = true;
      prevOrderMaxCol = Math.max(targetCol, ...ofOrder.map(group => group.column));
    }

    // 2. Prevent same-branch stacking while respecting topological order and explicit orders.
    for (const list of byBranch.values()) {
      list.sort(
        (a, b) =>
          a.column - b.column
          || (a.effectiveOrder ?? Number.POSITIVE_INFINITY) - (b.effectiveOrder ?? Number.POSITIVE_INFINITY)
          || topoRank.get(a.id)! - topoRank.get(b.id)!
          || a.firstNodeIndex - b.firstNodeIndex,
      );
      for (let i = 1; i < list.length; i++) {
        if (list[i].column <= list[i - 1].column) {
          list[i].column = list[i - 1].column + 1;
          changed = true;
        }
      }
    }

    if (propagateEdges(topo, parentGroups)) changed = true;
    if (!changed) return;
  }
  throw new Error("Inconsistent timeline constraints prevented column placement.");
}

function propagateEdges(
  topo: readonly GroupDraft[],
  parentGroups: ReadonlyMap<number, GroupDraft[]>,
): boolean {
  let changed = false;
  for (const group of topo) {
    for (const parent of parentGroups.get(group.id)!) {
      if (group.column <= parent.column) {
        group.column = parent.column + 1;
        changed = true;
      }
    }
  }
  return changed;
}

function compactGroupColumns(groups: readonly GroupDraft[], offset: number): number {
  const used = [...new Set(groups.map(group => group.column))].sort((a, b) => a - b);
  const compactMap = new Map(used.map((col, idx) => [col, offset + idx]));
  for (const group of groups) {
    group.column = compactMap.get(group.column)!;
  }
  return used.length;
}
