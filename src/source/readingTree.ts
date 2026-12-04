export interface ReadingTree {
  rootId: string;
  edgeIds: string[];
}

export interface TreeEdge { id: string; from: string; to: string }

/** The declaration selects the parent edges in sibling reading order. */
export function readingTreeProblem(value: unknown, nodeIds: readonly string[], edges: readonly TreeEdge[]): string | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 'Expected a tree with rootId and ordered edgeIds.';
  const tree = value as Partial<ReadingTree>;
  if (Object.keys(tree).some(key => key !== 'rootId' && key !== 'edgeIds') ||
      typeof tree.rootId !== 'string' || !nodeIds.includes(tree.rootId) || !Array.isArray(tree.edgeIds))
    return 'Declare one root in this view and its ordered parent edge IDs.';
  if (nodeIds.length > 500 || new Set(nodeIds).size !== nodeIds.length || tree.edgeIds.length !== nodeIds.length - 1 || edges.length !== tree.edgeIds.length)
    return 'A compact tree needs one parent edge per non-root node. Use an ordinary view for cross-links.';
  const children = new Map(nodeIds.map(id => [id, [] as string[]]));
  const byId = new Map(edges.map(e => [e.id, e]));
  const parented = new Set([tree.rootId]);
  for (const id of tree.edgeIds) {
    const e = byId.get(id);
    if (!e || !children.has(e.from) || !children.has(e.to) || parented.has(e.to))
      return 'Each declared edge must connect this view and give one non-root node its only parent.';
    children.get(e.from)!.push(e.to);
    parented.add(e.to);
  }
  const queue = [tree.rootId];
  for (let i = 0; i < queue.length; i++) queue.push(...children.get(queue[i])!);
  return queue.length === nodeIds.length ? null : 'Every node must be reachable from the root without a cycle.';
}
