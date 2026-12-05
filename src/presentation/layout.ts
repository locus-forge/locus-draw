import type { AreaBox } from '../graph-layout/types.js';
import type { LayoutRuntime } from '../graph-layout/runtime-types.js';
import type { WorkBudget } from '../limits.js';
import type { DrawingModel, DrawLayout, DrawLayoutInput, DrawNode } from '../scene/types.js';
import type { CardOptions, CardTemplate } from './cards/template.js';
import type { GridLayout } from './gridLayout.js';
import {effectiveRelationShape} from '../source/relationShapes.js';
import {relationPresentation,diagramRouting} from './profiles.js';
import { createWorkBudget, requireWorkBudget } from '../limits.js';
import { compareIds } from './identity.js';
import { nodeTextTiers } from './presentation.js';
import { resolveEdgeDisplay, resolveEdgeAuthoredText } from './edgeText.js';
import { autoLayout } from './autoLayout/shared.js';
import { LayoutEngineError } from './errors.js';
import { EDGE_FONT_SIZE } from './nativePresentation.js';
import { cardTemplate, modelCardTemplate } from './cards/template.js';
import { layoutComponent, layoutSequence } from '../graph-layout/index.js';
import { ineffectiveLayoutDiagnostics } from './layoutHints.js';
import { resolveGridLayout } from './gridLayout.js';
import { titleWrapDiagnostics } from './titleWrapDiagnostics.js';
export { EDGE_FONT_SIZE } from './nativePresentation.js';

export type ResolvedLayout = Omit<DrawLayout, 'grid'> & {
  direction: 'LR' | 'TB';
  areas?: Map<string, AreaBox>;
  grid?: GridLayout;
};

export function nodeSize(node: DrawNode, family: DrawLayoutInput['family'], legacy = false, template?: CardTemplate) {
  const sequenceWidth = family === 'sequence' && template?.nodeSizes?.[node.id] !== 'extra-wide'
    ? Math.min(340, Math.max(260, [...node.label].length * 12 + 100))
    : undefined;
  const { width, height } = nodeTextTiers(node, {}, sequenceWidth, { legacy, template });
  return { width, height };
}

function sortedNodes(model: DrawingModel) {
  const hints = model.layout?.nodeHints || {};
  return [...model.nodes].sort((a, b) => (hints[a.id]?.lane ?? 0) - (hints[b.id]?.lane ?? 0) || (hints[a.id]?.order ?? 0) - (hints[b.id]?.order ?? 0) || compareIds(a, b));
}

function component(model: DrawingModel, legacy: boolean, template: CardTemplate) {
  const nodes = sortedNodes(model);
  const children = new Map<string, string[]>(nodes.map(node => [node.id, []]));
  const parent = new Map();
  for (const edge of model.edges.filter(edge => edge.kind === 'contains')) {
    children.get(edge.from)!.push(edge.to);
    parent.set(edge.to, edge.from);
  }
  const order = new Map(nodes.map((node, index) => [node.id, index]));
  for (const ids of children.values()) ids.sort((a, b) => order.get(a)! - order.get(b)!);
  const orderedEdges = [...model.edges].sort(compareIds);
  const geometry = layoutComponent({
    nodes: nodes.map(node => ({ id: node.id, ...nodeSize(node, 'component', legacy, template), children: children.get(node.id)! })),
    roots: nodes.filter(node => !parent.has(node.id)).map(node => node.id),
    relations: orderedEdges.map(edge => ({ id: edge.id, from: edge.from, to: edge.to,
      label: resolveEdgeDisplay(model, edge), headerRail: edge.kind === 'contains' })),
    direction: model.layout?.direction || 'LR',
    labelFontSize: legacy ? 16 : EDGE_FONT_SIZE,
  });
  // Hierarchy and original semantic records remain Map-owned, never reconstructed
  // from enclosure or from a geometry-only edge record.
  return { ...geometry, orderedEdges };
}

function sequence(model: DrawingModel, legacy: boolean, template: CardTemplate) {
  const orderedEdges = [...model.edges].sort((a, b) => a.order! - b.order! || compareIds(a, b));
  const geometry = layoutSequence({
    participants: sortedNodes(model).map(node => ({ id: node.id, ...nodeSize(node, 'sequence', legacy, template) })),
    messages: orderedEdges.map(edge => ({ id: edge.id, from: edge.from, to: edge.to,
      label: resolveEdgeAuthoredText(model, edge) })),
    wrapLabels: ['c4-2b', 'compact-b-structure-v1'].includes(cardTemplate({ legacy, template }).id!),
    labelFontSize: EDGE_FONT_SIZE,
  });
  return { ...geometry, orderedEdges, containers: new Set<string>() };
}

type LayoutSubjects = { nodes: readonly { id: string }[]; edges: readonly { id: string }[] };

/** The engine query also accepts a document's partial visual record before scene admission. */
export function needsLayoutEngines<Model extends LayoutSubjects & { layout?: object }>(model: Model): boolean;
export function needsLayoutEngines(model: LayoutSubjects & { layout?: Partial<DrawLayoutInput> }) {
  const family = model.layout?.family || 'semantic';
  if (!['semantic', 'decision'].includes(family)) return false;
  const positions = model.layout?.positions;
  const routes = model.layout?.routes;
  const completePositions = positions && model.nodes.every(node => Object.hasOwn(positions, node.id));
  const completeRoutes = model.edges.every(edge => effectiveRelationShape(relationPresentation(model, edge.id), diagramRouting(model)) === 'straight' || routes && Object.hasOwn(routes, edge.id));
  return !completePositions || !completeRoutes;
}

export function layoutModel(model: DrawingModel, engines?: LayoutRuntime,
  options: CardOptions & { budget?: WorkBudget } = {}) {
  const {legacy = false} = options;
  let {template} = options;
  const budget = options.budget === undefined
    ? createWorkBudget() : requireWorkBudget(options.budget);
  template ??= legacy ? cardTemplate({ legacy }) : modelCardTemplate(model);
  const family = model.layout?.family || 'semantic';
  let geometry: (ReturnType<typeof component> | ReturnType<typeof sequence> | ReturnType<typeof autoLayout>) & {
    diagnostics?: DrawLayout['diagnostics'];
    grid?: GridLayout;
  };
  if (family === 'component') geometry = component(model, legacy, template);
  else if (family === 'sequence') geometry = sequence(model, legacy, template);
  else {
    const routed = model.edges.some(edge => effectiveRelationShape(relationPresentation(model, edge.id), diagramRouting(model)) !== 'straight' && !model.layout?.routes?.[edge.id]);
    if (needsLayoutEngines(model) && (!engines?.graphviz || routed && !engines?.Avoid)) {
      throw new LayoutEngineError('LAYOUT_ENGINES_REQUIRED', 'Pass initialized layout engines explicitly for fresh semantic or decision geometry.');
    }
    const sizes = new Map(model.nodes.map(node => [node.id, nodeSize(node, family, legacy, template)]));
    const grid = model.layout?.mode === 'grid' ? resolveGridLayout(model, sizes, {budget}) : null;
    const input = grid ? { ...model, layout: { ...model.layout, positions: grid.positions } } : model;
    geometry = autoLayout(input, sizes, engines, budget);
    if (grid) geometry.grid = grid;
  }
  return { ...geometry, diagnostics: [...(geometry.diagnostics ?? []),
    ...titleWrapDiagnostics(model, template, geometry.boxes, geometry.grid),
    ...ineffectiveLayoutDiagnostics(model.layout).map(item => ({ ...item, severity: 'warning' as const }))] };
}
