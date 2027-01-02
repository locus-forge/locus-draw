import { boundsFor, PlacedBlock, REFRESH_BLOCK_BOUNDS, semanticBlocksFor, translate, type ElementLike, type PointTuple } from "../bounds.js";
import { getBlockSemanticMeta } from "../htmlMeta.js";
import { legend } from "../primitives.js";
import type { Scene } from "../scene.js";
import { timeBands } from "./bands.js";
import { branchCurve, refreshCurvePoints } from "./curve.js";
import { forkList, measureForkList } from "./fork.js";
import { dotNode, measureDotNode } from "./nodes.js";
import { planTimeline } from "./plan.js";
import type { TimelineGroup, TimelinePlan } from "./plan-types.js";
import type {
  BranchCurveOptions, BranchCurveResult, DotNodeResult, ForkListItem, ForkListResult, TimeSlice, TimelineBranch,
  TimelineNode, TimelineTreeResult, TimelineTreeSpec,
} from "./types.js";

/** Translate each child exactly once so ports and cached route points follow the scene. */
class TimelineBlock extends PlacedBlock {
  constructor(
    elements: ElementLike[],
    private readonly parts: PlacedBlock[],
    private readonly links: BranchCurveResult[],
    private readonly slices: TimeSlice[],
  ) {
    super(elements, boundsFor(elements));
  }

  override translated(dx: number, dy: number): this {
    for (const part of this.parts) translate(part, dx, dy);
    for (const link of this.links) {
      translate(link.arrow, dx, dy);
      link.points = link.points.map(([x, y]) => [x + dx, y + dy]);
    }
    for (const slice of this.slices) slice.x += dx;
    this.bounds = boundsFor(this.elements);
    return this;
  }

  override [REFRESH_BLOCK_BOUNDS](): void {
    const prevLeft = this.bounds.left;
    this.bounds = boundsFor(this.elements);
    const dx = this.bounds.left - prevLeft;
    for (const part of this.parts) part[REFRESH_BLOCK_BOUNDS]();
    for (const link of this.links) refreshCurvePoints(link);
    if (dx !== 0) {
      for (const slice of this.slices) slice.x += dx;
    }
  }
}

/** Lay out the graph first so every primitive sees its final location and measured text. */
export function timelineTree(scene: Scene, spec: TimelineTreeSpec): TimelineTreeResult {
  const children = new Map<string, string[]>();
  for (const node of spec.nodes) {
    for (const parent of node.parents ?? []) {
      const list = children.get(parent) ?? [];
      list.push(node.id);
      children.set(parent, list);
    }
  }
  function items(
    group: TimelineNode[], branch: TimelineBranch, placement: TimelineGroup["placement"],
  ): ForkListItem[] {
    const members = new Set(group.map(node => node.id));
    return group.map(node => ({
      ...node,
      color: node.color ?? branch.color,
      branch: branch.label ?? node.branch ?? branch.id,
      labelPlacement: placement,
      merge: node.merge ?? (node.parents?.length ?? 0) > 1,
      deadEnd: node.deadEnd ?? (node.status === "killed" && !children.has(node.id)),
      outgoing: children.get(node.id)?.some(id => !members.has(id)) ?? false,
    }));
  }
  const plan = planTimeline(spec, (nodes, branch, placement) => {
    const rows = items(nodes, branch, placement);
    if (branch.style === "list" || branch.style === "ladder") {
      return measureForkList(scene, rows, { ...branch, style: branch.style, connected: true });
    }
    return measureDotNode(scene, rows[0]);
  });
  assertUniqueSceneNodeIds(scene, spec.nodes);
  const first = scene.elements.length;
  const parts: PlacedBlock[] = [];
  if (plan.slices.length) parts.push(timeBands(scene, plan.slices, { height: plan.height }));
  const nodes: Record<string, DotNodeResult> = Object.create(null);
  const groups = new Map<string, TimelineGroup>();
  const forks: ForkListResult[] = [];
  const edges: TimelineTreeResult["edges"] = [];
  const ink = scene.elements.length;
  for (const group of plan.groups) {
    const { branch, placement, at } = group;
    const rows = items(group.nodes, branch, placement);
    for (const row of rows) groups.set(row.id, group);
    if (branch.style === "list" || branch.style === "ladder") {
      const fork = forkList(scene, at, rows, { ...branch, style: branch.style, connected: true });
      forks.push(fork);
      parts.push(fork.block);
      Object.assign(nodes, fork.items);
      edges.push(...fork.edges);
    } else {
      nodes[rows[0].id] = dotNode(scene, at, rows[0]);
      parts.push(nodes[rows[0].id]);
    }
  }

  const internalEdges = edges.length;
  for (const node of spec.nodes) {
    const target = groups.get(node.id)!;
    for (const parent of node.parents ?? []) {
      const source = groups.get(parent)!;
      if (source === target && source.branch.style === "ladder") continue;
      const from = nodes[parent], to = nodes[node.id];
      edges.push(branchCurve(scene, from, to, {
        ...route(plan, source, target, from, to),
        color: node.color ?? ((node.parents?.length ?? 0) > 1 ? source.branch.color : target.branch.color),
        status: node.status,
      }));
    }
  }

  // Paint the paths under the dots, leaving previously authored content untouched.
  const connectors = new Set(edges.map(edge => edge.arrow));
  const elements = scene.elements.splice(ink);
  for (const element of elements) if (connectors.has(element)) scene.elements.push(element);
  for (const element of elements) if (!connectors.has(element)) scene.elements.push(element);
  const key = spec.legend?.length
    ? legend(scene, 12, plan.height + 12, spec.legend, { maxWidth: plan.width, fontSize: 12, family: 2 })
    : undefined;
  if (key) parts.push(key);
  const block = new TimelineBlock(scene.elements.slice(first), parts, edges.slice(internalEdges), plan.slices);
  return { block, nodes, edges, forks, slices: plan.slices, lanes: plan.lanes, legend: key };
}

function assertUniqueSceneNodeIds(scene: Scene, incoming: readonly TimelineNode[]): void {
  const existing = new Set<string>();
  for (const binding of scene.getBindings()) {
    if (binding.target.kind === "node") existing.add(binding.target.id);
  }
  for (const element of scene.elements) {
    for (const block of semanticBlocksFor(element)) {
      const meta = getBlockSemanticMeta(block);
      if (meta?.kind === "node") existing.add(meta.id);
    }
  }
  const collisions = incoming.map(node => node.id).filter(id => existing.has(id));
  if (collisions.length > 0) {
    const list = collisions.map(id => `"${id}"`).join(", ");
    throw new Error(
      `Timeline node id already exists in scene: ${list}. Give each node a unique ID across the scene.`,
    );
  }
}

function route(
  plan: TimelinePlan, source: TimelineGroup, target: TimelineGroup, from: DotNodeResult, to: DotNodeResult,
): BranchCurveOptions {
  const start = from.exit.via?.at(-1) ?? from.exit.point;
  const end = to.entry.via?.at(-1) ?? to.entry.point;
  const between = plan.groups.filter(g => g.column > source.column && g.column < target.column);
  const clear = (y: number) => between.every(g => y < g.at[1] - g.size.above || y > g.at[1] + g.size.below);
  if (start[1] === end[1] && clear(start[1])) return { kind: "straight" };

  // Work in clear vertical strips beside the two columns. All horizontal runs stay
  // on a free lane centerline or in the gap outside the source lane's largest item.
  const right = Math.max(...plan.groups.filter(g => g.column === source.column).map(g => g.at[0] + g.size.right));
  const left = Math.min(...plan.groups.filter(g => g.column === target.column).map(g => g.at[0] - g.size.left));
  const fork = Math.abs(target.lane) > Math.abs(source.lane)
    && !target.nodes.some(node => (node.parents?.length ?? 0) > 1);
  const via: PointTuple[] = [];
  if (clear(end[1]) && (fork || !clear(start[1]))) {
    const x = Math.min(right + 14, (right + left) / 2);
    via.push([x, start[1]], [x, end[1]]);
    return { kind: "fork", via };
  }
  if (clear(start[1])) {
    const x = Math.max(left - 14, (right + left) / 2);
    via.push([x, start[1]], [x, end[1]]);
    return { kind: "merge", via };
  }
  const lane = plan.groups.filter(g => g.lane === source.lane);
  const corridorY = end[1] > start[1]
    ? Math.max(...lane.map(g => g.at[1] + g.size.below)) + 10
    : Math.min(...lane.map(g => g.at[1] - g.size.above)) - 10;
  const outX = right + 12, inX = left - 12;
  return { kind: "corridor", corridorY, via: [[outX, start[1]], [outX, corridorY], [inX, corridorY], [inX, end[1]]] };
}
