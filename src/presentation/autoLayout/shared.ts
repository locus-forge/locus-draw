import type { Alignment } from '../layoutHints.js';
import type { Box, EdgeRoute, GraphLayoutRequest, LabelTypography, Position, Size } from '../../graph-layout/types.js';
import type { LayoutRuntime } from '../../graph-layout/runtime-types.js';
import type { WorkBudget } from '../../limits.js';
import type { DrawingModel, DrawEdge } from '../../scene/types.js';
import {effectiveRelationShape} from '../../source/relationShapes.js';
import {diagramRouting,relationPresentation} from '../profiles.js';
import { createWorkBudget, requireWorkBudget } from '../../limits.js';
import { BUILD_FIT } from '../profiles.js';
import { SCENARIO_PROFILE } from '../../presentation/profiles.js';
import { AutoLayoutError } from '../../graph-layout/index.js';
import { layoutGraphWithBudget } from '../../graph-layout/pipeline.js';
import { compileLayoutHints } from '../layoutHints.js';
import { resolveEdgeDisplay } from '../edgeText.js';
import { EDGE_FONT_SIZE } from '../nativePresentation.js';
import { C4_REFERENCE_PROFILE, isDiagramPresentationProfile } from '../../presentation/profiles.js';

import { relationLabelTypography, relationLabelMetrics, relationRouteLabelMetrics, wrapRelationLabel } from '../relationLabels.js';
import { estimateEdgeLabel } from '../../graph-layout/labels.js';
import { wrapText, measureText } from '../../graph-layout/text.js';
import { measureAreaHeader } from '../areas.js';
import { wrapPresentationText } from '../cards/text.js';

const AREA_TYPOGRAPHY = Object.freeze({ fontSize: 24, lineHeight: 1.25 });
export const EDGE_LABEL_TYPOGRAPHY = Object.freeze({ fontSize: EDGE_FONT_SIZE, lineHeight: 1.25, paddingX: 12, paddingY: 6 });
const edgeTypography = (model: DrawingModel) => ({ ...EDGE_LABEL_TYPOGRAPHY,
  fontSize: isDiagramPresentationProfile(model.presentationProfile) ? relationLabelTypography(model).fontSize : EDGE_FONT_SIZE });

/** Consecutive main-path cards share one line; their labels take the narrowest
 * whole-word corridor of at most three lines, as grid neighbours do. */
function mainPathNeighbours(model: DrawingModel) {
  const path = model.layout?.hints?.find((hint): hint is { mainPath: string[] } & typeof hint => Array.isArray((hint as { mainPath?: unknown })?.mainPath))?.mainPath ?? [];
  return new Set(path.slice(1).flatMap((id, index) => [`${path[index]}\u0000${id}`, `${id}\u0000${path[index]}`]));
}

function initialLabelSize(model: DrawingModel, edge: DrawEdge, budget: WorkBudget, neighbours: ReadonlySet<string> = new Set()): Size {
  const metrics = relationLabelMetrics(model, edge, budget);
  if (!metrics || metrics.text.includes('\n')) return metrics ?? {width:0, height:0};
  if (neighbours.has(`${edge.from}\u0000${edge.to}`)) {
    let low = 0, high = metrics.width;
    for (let attempt = 0; attempt < 12 && high - low > 0.25; attempt++) {
      const middle = (low + high) / 2;
      if (wrapRelationLabel(metrics, middle, budget)) high = middle; else low = middle;
    }
    const narrow = high < metrics.width ? wrapRelationLabel(metrics, high, budget) : null;
    if (narrow) return {...metrics, width:relationLabelMetrics(model, edge, budget, narrow)!.width};
  }
  // Try the existing 240-unit compact corridor, including its placement margins.
  // Vertical text keeps its original height until the route is known.
  const wrapped = wrapRelationLabel(metrics, 240 - 32, budget);
  return wrapped ? {...metrics, width:relationLabelMetrics(model, edge, budget, wrapped)!.width} : metrics;
}

const screenGapX = (model: DrawingModel) => model.presentationProfile === C4_REFERENCE_PROFILE ? 72 : 48;

/** Reading-axis extent of a declared main path: its cards and compact label corridors. */
export function mainPathExtent(model: DrawingModel, sizes: ReadonlyMap<string, Size>, budget: WorkBudget) {
  const path = model.layout?.hints?.find((hint): hint is { mainPath: string[] } & typeof hint => Array.isArray((hint as { mainPath?: unknown })?.mainPath))?.mainPath;
  if (!path) return undefined;
  const neighbours = mainPathNeighbours(model), corridors = new Map<string, number>();
  for (const edge of model.edges) if (neighbours.has(`${edge.from}\u0000${edge.to}`)) {
    const width = initialLabelSize(model, edge, budget, neighbours).width + 32;
    for (const key of [`${edge.from}\u0000${edge.to}`, `${edge.to}\u0000${edge.from}`]) corridors.set(key, Math.max(corridors.get(key) ?? 0, width));
  }
  return path.reduce((sum, id, index) => sum + sizes.get(id)!.width
    + (index ? Math.max(32, screenGapX(model), corridors.get(`${path[index - 1]}\u0000${id}`) ?? 0) : 0), 0);
}

export function nativeRouteLabelSize(route: EdgeRoute, typography: LabelTypography, budget: WorkBudget) {
  const path = `/layout/labels/${route.edge.id.replace(/~/g, '~0').replace(/\//g, '~1')}`;
  const text = route.edge.label;
  budget.text(text, path); budget.charge('comparisons', text.length, path);
  const xs = route.points.map(point => point[0]);
  // Excalidraw 0.18.1 bound-arrow capacity uses the full span and an 11-em minimum.
  const capacity = Math.max(0.7 * (Math.max(...xs) - Math.min(...xs)), 11 * typography.fontSize);
  const wrapped = wrapText(text, capacity, typography.fontSize);
  const size = estimateEdgeLabel(wrapped, typography);
  const originalWidth = Math.max(...text.split('\n').map(line => measureText(line, typography.fontSize)));
  return {...size, width:Math.max(size.width, Math.ceil(Math.min(capacity, originalWidth)) + typography.paddingX)};
}

export function defaultInitiators(model: Pick<DrawingModel, 'nodes' | 'edges'>) {
  const incoming = new Map(model.nodes.map(node => [node.id, 0]));
  for (const edge of model.edges) if (edge.from !== edge.to) incoming.set(edge.to, incoming.get(edge.to)! + 1);
  return model.nodes.filter(node => node.technical?.type === 'Person'
    || (node.technical?.type === 'Software System' && node.technical?.external === true && incoming.get(node.id) === 0))
    .map(node => node.id);
}

/** The profile owns all algorithmic layout parameters, including Fit. */
export function toLayoutRequest(model: DrawingModel, sizes: ReadonlyMap<string, Size>, _internalBudget?: WorkBudget): GraphLayoutRequest {
  const budget = _internalBudget === undefined
    ? createWorkBudget() : requireWorkBudget(_internalBudget);
  const constraints = compileLayoutHints(model, budget);
  if (!constraints.valid) throw new AutoLayoutError('Automatic placement received conflicting layout hints.', constraints.diagnostics);
  const screen = isDiagramPresentationProfile(model.presentationProfile) && !['grid','explicit'].includes(model.layout?.mode!);
  const neighbours = screen ? mainPathNeighbours(model) : new Set<string>();
  const semantic = (model.layout?.family || 'semantic') === 'semantic';
  const routes = {...model.layout?.routes};
  for (const edge of model.edges) if (effectiveRelationShape(relationPresentation(model, edge.id), diagramRouting(model)) === 'straight') {
    const ports = relationPresentation(model, edge.id).ports;
    // Placement needs only a direct seed; the finalizer owns exact boundary points and port fractions.
    routes[edge.id] = {sourceSide:ports?.from?.side ?? 'right',targetSide:ports?.to?.side ?? 'left'};
  }
  return {
    nodes: model.nodes.map(node => ({ id: node.id, ...sizes.get(node.id)!, ...(screen ? {placementInsets:{left:0,right:0,top:0,bottom:(model.page?.notes??[]).filter(note=>note.below===node.id).reduce((height,note)=>Math.max(height,12+wrapPresentationText(model, note.text,sizes.get(node.id)!.width,14).split('\n').length*17.5),0)}} : {}), shape: !isDiagramPresentationProfile(model.presentationProfile) && model.presentationProfile !== SCENARIO_PROFILE && node.kind === 'decision' ? 'diamond' : 'rectangle' })),
    edges: model.edges.map(edge => ({ id: edge.id, from: edge.from, to: edge.to, label: resolveEdgeDisplay(model, edge), ...(screen ? {labelSize:initialLabelSize(model,edge,budget,neighbours)} : {}) })),
    direction: model.layout?.direction || 'TB',
    constraints: constraints.forms,
    defaultTopIds: defaultInitiators(model),
    ...(screen && constraints.mainPath ? { mainPath: [...constraints.mainPath] } : {}),
    positions: model.layout?.positions,
    routes: Object.keys(routes).length ? routes : undefined,
    areas: (model.layout?.areas || []).map(area => ({ id: area.id, nodeIds: [...area.nodeIds],
      ...(area.parentId === undefined ? {} : { parentId: area.parentId }), title: area.title, ...(screen?{frame:{minWidth:208,left:24,right:24,bottom:24}}:{}), typography: { ...AREA_TYPOGRAPHY } })),
    // Both diagram profiles use the existing 64-unit column clearance;
    // measured labels, area headers and below-notes add their own reserves.
    profile: { ...(screen ? {placement:'screen',gapX:screenGapX(model),gapY:64} : {}), baseNodeGap: semantic ? null : 96, wideLabelCorridors: semantic, alignAdjacentRows: semantic,
      preferContentLabels: semantic, routeNudge: semantic ? 64 : 140 },
    labelTypography: edgeTypography(model),
    fit: BUILD_FIT,
    hasIgnoredNodeHints: Object.keys(model.layout?.nodeHints || {}).length > 0,
  };
}

function enforceDiagramLR(model: DrawingModel, sizes: ReadonlyMap<string, Size>, positions: Record<string, Position>, alignments: readonly Alignment[]) {
  const parent = new Map(model.nodes.map(node => [node.id, node.id]));
  const find = (id: string): string => {
    let root = id;
    while (parent.get(root) !== root) root = parent.get(root)!;
    while (parent.get(id) !== id) { const next = parent.get(id)!; parent.set(id, root); id = next; }
    return root;
  };
  const union = (left: string, right: string) => {
    const a = find(left), b = find(right);
    if (a !== b) parent.set(b, a);
  };
  for (const alignment of alignments.filter(item => item.axis === 'column')) for (const id of alignment.ids.slice(1)) union(alignment.ids[0], id);
  const components = new Map<string, string[]>();
  for (const node of model.nodes) {
    const root = find(node.id);
    if (!components.has(root)) components.set(root, []);
    components.get(root)!.push(node.id);
  }
  const adjacency = new Map([...components.keys()].map(id => [id, new Set<string>()])), indegree = new Map([...components.keys()].map(id => [id, 0]));
  for (const edge of model.edges) {
    const from = find(edge.from), to = find(edge.to);
    if (from === to || adjacency.get(from)!.has(to)) continue;
    adjacency.get(from)!.add(to); indegree.set(to, indegree.get(to)! + 1);
  }
  const involved = new Set([...adjacency].flatMap(([from, targets]) => targets.size ? [from, ...targets] : []));
  const ready = [...involved].filter(id => indegree.get(id) === 0), rank = new Map(ready.map(id => [id, 0])), processed = [];
  for (let cursor = 0; cursor < ready.length; cursor += 1) {
    const current = ready[cursor]; processed.push(current);
    for (const next of adjacency.get(current)!) {
      rank.set(next, Math.max(rank.get(next) ?? 0, (rank.get(current) ?? 0) + 1));
      indegree.set(next, indegree.get(next)! - 1);
      if (indegree.get(next) === 0) ready.push(next);
    }
  }
  const byRank = new Map<number, string[]>();
  for (const component of processed) {
    const value = rank.get(component) ?? 0;
    if (!byRank.has(value)) byRank.set(value, []);
    byRank.get(value)!.push(component);
  }
  let start = Math.min(...processed.flatMap(component => components.get(component)!.map(id => positions[id].x)));
  for (const value of [...byRank.keys()].sort((a, b) => a - b)) {
    const members = byRank.get(value)!, spans = members.map(component => {
      const ids = components.get(component)!, left = Math.min(...ids.map(id => positions[id].x));
      const right = Math.max(...ids.map(id => positions[id].x + sizes.get(id)!.width));
      return { component, left, width: right - left };
    });
    for (const { component, left } of spans) for (const id of components.get(component)!) positions[id].x += start - left;
    start += Math.max(...spans.map(item => item.width)) + 150;
  }
}

function applyHardAlignments(model: DrawingModel, sizes: ReadonlyMap<string, Size>, positions: Record<string, Position>, alignments: readonly Alignment[]) {
  const groupsFor = (axis: Alignment['axis']) => {
    const parent = new Map(model.nodes.map(node => [node.id, node.id]));
    const find = (id: string): string => {
      if (parent.get(id) !== id) parent.set(id, find(parent.get(id)!));
      return parent.get(id)!;
    };
    const union = (left: string, right: string) => { const a = find(left), b = find(right); if (a !== b) parent.set(b, a); };
    for (const alignment of alignments.filter(item => item.axis === axis)) for (const id of alignment.ids.slice(1)) union(alignment.ids[0], id);
    const members = new Map<string, string[]>();
    for (const node of model.nodes) {
      const root = find(node.id);
      if (!members.has(root)) members.set(root, []);
      members.get(root)!.push(node.id);
    }
    return { find, members };
  };
  const rows = groupsFor('row'), columns = groupsFor('column');
  const x = new Map([...columns.members].map(([root, ids]) => [root,
    ids.reduce((sum, id) => sum + positions[id].x + sizes.get(id)!.width / 2, 0) / ids.length]));
  const y = new Map([...rows.members].map(([root, ids]) => [root,
    ids.reduce((sum, id) => sum + positions[id].y + sizes.get(id)!.height / 2, 0) / ids.length]));
  const relax = (values: Map<string, number>, groups: ReturnType<typeof groupsFor>, axis: 'x' | 'y', gap: number) => {
    const extent = new Map([...groups.members].map(([root, ids]) => [root,
      Math.max(...ids.map(id => axis === 'x' ? sizes.get(id)!.width : sizes.get(id)!.height))]));
    const edges = [];
    for (const alignment of alignments.filter(item => item.axis === (axis === 'x' ? 'row' : 'column'))) {
      for (let index = 1; index < alignment.ids.length; index += 1) {
        const from = groups.find(alignment.ids[index - 1]), to = groups.find(alignment.ids[index]);
        if (from !== to) edges.push([from, to]);
      }
    }
    for (let pass = 0; pass < groups.members.size; pass += 1) for (const [from, to] of edges) {
      const minimum = values.get(from)! + extent.get(from)! / 2 + gap + extent.get(to)! / 2;
      if (values.get(to)! < minimum) values.set(to, minimum);
    }
  };
  relax(x, columns, 'x', 48);
  relax(y, rows, 'y', 64);
  for (const node of model.nodes) {
    positions[node.id].x = x.get(columns.find(node.id))! - sizes.get(node.id)!.width / 2;
    positions[node.id].y = y.get(rows.find(node.id))! - sizes.get(node.id)!.height / 2;
  }
}

function hardAlignmentDiagnostics(boxes: ReadonlyMap<string, Box>, alignments: readonly Alignment[]) {
  const diagnostics = [];
  for (const alignment of alignments) for (let index = 1; index < alignment.ids.length; index += 1) {
    const left = boxes.get(alignment.ids[index - 1])!, right = boxes.get(alignment.ids[index])!;
    const aligned = alignment.axis === 'row'
      ? Math.abs(left.y + left.height / 2 - right.y - right.height / 2) <= 2
      : Math.abs(left.x + left.width / 2 - right.x - right.width / 2) <= 2;
    const ordered = alignment.axis === 'row' ? left.x + left.width <= right.x + 2 : left.y + left.height <= right.y + 2;
    if (!aligned || !ordered) diagnostics.push({
      code: 'HARD_ALIGNMENT_UNMET', path: `/layout/hints/${alignment.index}`,
      message: `Final placement does not satisfy the declared hard ${alignment.axis} alignment and screen order.`,
    });
  }
  return diagnostics;
}

/** One geometry calculation; prepared records retain their caller-supplied identities. */
export function autoLayout(model: DrawingModel, sizes: ReadonlyMap<string, Size>, runtime?: LayoutRuntime, _internalBudget?: WorkBudget) {
  const budget = _internalBudget === undefined
    ? createWorkBudget() : requireWorkBudget(_internalBudget);
  const request = toLayoutRequest(model, sizes, budget);
  const edges = new Map(model.edges.map(edge => [edge.id, edge]));
  const measureRouteLabel = (route: EdgeRoute, sharedBudget: WorkBudget) => {
    if (!isDiagramPresentationProfile(model.presentationProfile)) return nativeRouteLabelSize(route, request.labelTypography, sharedBudget);
    const metrics = relationRouteLabelMetrics(model, edges.get(route.edge.id)!, route.points, sharedBudget);
    if (!metrics) return {width:0, height:0};
    if (request.profile.placement === 'screen') return metrics;
    // Retain the legacy slot margins, measured on the fitted copy rather than its source line.
    const reserved = estimateEdgeLabel(metrics.text, request.labelTypography);
    return {width:Math.max(metrics.width, reserved.width), height:Math.max(metrics.height, reserved.height)};
  };
  let geometry;
  try {
    geometry = layoutGraphWithBudget(request, { runtime, budget, measureRouteLabel, measureAreaHeader:(id,width,sharedBudget)=>measureAreaHeader(model,id,width,sharedBudget) });
    const alignments = compileLayoutHints(model, budget).alignments ?? [];
    const hardAlignment = alignments.some(item => item.axis === 'column')
      || isDiagramPresentationProfile(model.presentationProfile) && model.layout?.direction === 'LR' && alignments.length > 0;
    if (request.profile.placement !== 'screen' && hardAlignment && !model.layout?.positions) {
      const positions = Object.fromEntries([...geometry.boxes].map(([id, box]) => [id, { x: box.x, y: box.y }]));
      applyHardAlignments(model, sizes, positions, alignments);
      if (isDiagramPresentationProfile(model.presentationProfile) && model.layout?.direction === 'LR') {
        enforceDiagramLR(model, sizes, positions, alignments);
        applyHardAlignments(model, sizes, positions, alignments);
      }
      geometry = layoutGraphWithBudget({ ...request, positions }, { runtime, budget, measureRouteLabel });
    }
    const violations = hardAlignmentDiagnostics(geometry.boxes, alignments);
    if (isDiagramPresentationProfile(model.presentationProfile) && violations.length) {
      throw new AutoLayoutError('Automatic placement could not satisfy hard alignment hints.', violations);
    }
  } catch (error) {
    throw error;
  }
  const originalEdges = new Map(model.edges.map(edge => [edge.id, edge]));
  const { areas, ...layout } = geometry;
  const diagnostics = layout.diagnostics.filter(diagnostic => !isDiagramPresentationProfile(model.presentationProfile) || diagnostic.code !== 'LABEL_NO_SLOT');
  return {
    ...layout,
    ...(request.profile.placement === 'screen' && !model.layout?.positions ? {areas} : {}),
    orderedEdges: layout.orderedEdges.map(edge => originalEdges.get(edge.id)!),
    edgeRoutes: new Map([...layout.edgeRoutes].map(([id, route]) => [id, { ...route, edge: originalEdges.get(id)! }])),
    constraints: { ...layout.constraints, diagnostics: layout.constraints.diagnostics,
      defaultInitiators: new Set(request.defaultTopIds) },
    diagnostics,
  };
}
