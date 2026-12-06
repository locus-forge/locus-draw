import { isRoleCardProfile } from './profiles.js';
import type { Box } from '../graph-layout/types.js';
import type { LayoutRuntime } from '../graph-layout/runtime-types.js';
import type { WorkBudget } from '../limits.js';
import type { BuildOptions, DrawingModel, DrawSceneBuild, SceneElementView, ScenePart } from '../scene/types.js';
import type { SourceDiagnostic } from '../source/types.js';
import type { AreaBoundary, DetourContext, RelationLabelGeometry } from './relationLabels.js';
import { effectiveRelationShape } from '../source/relationShapes.js';
import { relationPresentation, diagramRouting } from './profiles.js';
import { createWorkBudget, assertDerivedBox, assertDerivedPoints, assertSceneGeometry } from '../limits.js';
import { cardHatchStyles, handwrittenElement, isCardFace } from '../scene/handwritten.js';
import { ARCHIMATE_PROFILE, EDITORIAL_V2_PROFILE, EDITORIAL_V5_PROFILE } from '../presentation/profiles.js';
import { modelCardTemplate } from './cards/template.js';
import { nativeNodeStyle, nativeEdgeStyle, nativeCardGlyphs, nativeCardBody, nativeCardDecorations } from './nativePresentation.js';
import { compareIds, semanticElementId, stableSeed } from './identity.js';
import { EDGE_FONT_SIZE, layoutModel, type ResolvedLayout } from './layout.js';
import { resolveEdgeDisplay } from './edgeText.js';
import { createGuideSkeleton, nodeGroupId, nodeShape, nodeTextTiers, normalizedText, presentationStyle } from './presentation.js';
import { createPageLayer, legendElementIds, legendStyleDiagnostics, pageLegendElementId, pageNoteElementId, pageRoleElementId, resolvedLegend } from './page.js';
import { isDiagramPresentationProfile, pageBackground } from '../presentation/profiles.js';
import { paintedTextObstacle } from './layoutDiagnostics.js';
import { createDetourContext, diagramRoute, edgeGroupId, relationLabelGeometry, relationLabelText, selectRelationPair, updateDetourContext, assertPlacedCurveLabels, assertReadableCurves } from './relationLabels.js';

import { DrawSceneError as SceneAdapterError } from './errors.js';

const pathPart = (id: string) => String(id).replace(/~/g, '~0').replace(/\//g, '~1');
const lowerPath = '/page/lower-block';

function autoLowerPageElementIds(model: DrawingModel, budget: WorkBudget) {
  if (model.layout?.mode !== 'auto') return new Set();
  const notes = model.page?.notes ?? [];
  budget.list(notes.length, lowerPath); budget.charge('comparisons', notes.length, lowerPath);
  const freeNotes = notes.filter(note => !note.area && !note.below), legendIds = legendElementIds(model);
  const count = freeNotes.length + legendIds.length + (model.page?.footer ? 1 : 0);
  budget.list(count, lowerPath); budget.charge('values', count, lowerPath);
  return new Set([
    ...freeNotes.map(note => pageNoteElementId(model, note.id)),
    ...legendIds,
    ...(model.page?.footer ? [pageRoleElementId(model, 'footer')] : []),
  ]);
}

function identity(input: DrawingModel, kind: ScenePart['kind'], subjectId: string, role: string) {
  const id = semanticElementId(kind, subjectId, role);
  return {id, seed:stableSeed(id), part:{kind, subjectId, role,
    ...(kind === 'node' && role === 'shape' ? {presentation:modelCardTemplate(input).id} : {})}};
}

function label(model: DrawingModel, kind: ScenePart['kind'], id: string, text: string, originalText: string, container = false) {
  // Match the pinned official text normalisation without altering the model.
  const normalized = normalizedText(text);
  return { ...identity(model, kind, id, 'label'), text: normalized, originalText: normalizedText(originalText),
    fontSize: kind === 'edge' ? EDGE_FONT_SIZE : 20, fontFamily: 2,
    textAlign: 'center', verticalAlign: container ? 'top' : 'middle' };
}

function routedGeometry(route: { points: number[][] }) {
  const [x, y] = route.points[0];
  return { x, y, points: route.points.map(([pointX, pointY]) => [pointX - x, pointY - y]), roundness: null };
}

/** Pure official skeleton; not renderer-ready until converted. */
type BuildSkeletonOptions = {
  handwrittenCardFill?: BuildOptions['handwrittenCardFill'];
  onLayoutDiagnostics?: (diagnostics: SourceDiagnostic[]) => void;
  onTextSlots?: (slots: DrawSceneBuild['textSlots']) => void;
  sourceDescription?: string;
  budget?: WorkBudget;
};

export function createSceneSkeleton(input: DrawingModel, engines?: LayoutRuntime,
  options: BuildSkeletonOptions = {}) {
  return buildSceneSkeleton(input, engines, options).elements;
}

/** Elements and diagnostics of one computation for the measurement consumer. */
export function buildSceneSkeleton(input: DrawingModel, engines?: LayoutRuntime,
  { onLayoutDiagnostics, onTextSlots, sourceDescription, handwrittenCardFill, budget = createWorkBudget() }: BuildSkeletonOptions = {}) {
  let model = input;
  budget.list(model.nodes.length, '/nodes'); budget.list(model.edges.length, '/edges');
  const family = model.layout.family;
  const template = modelCardTemplate(model), options = { template, sourceDescription };
  const layout: ResolvedLayout = layoutModel(model, engines, { template, budget });
  for (const [id, box] of layout.boxes) assertDerivedBox(box, `/layout/boxes/${pathPart(id)}`);
  for (const [id, route] of layout.edgeRoutes ?? []) assertDerivedPoints(route.points, `/layout/routes/${pathPart(id)}`, budget);
  for (const geometry of layout.edgeGeometry?.values() ?? []) assertSceneGeometry([geometry], '/layout/routes', budget);
  for (const box of layout.lifelines?.values() ?? []) assertDerivedBox(box, '/layout/lifelines');
  const layoutDiagnostics = [...(layout.diagnostics || [])];
  const nodes = [...model.nodes].sort((a, b) => {
    const left = layout.boxes.get(a.id)!, right = layout.boxes.get(b.id)!;
    // Containers precede their children so Excalidraw paints their boundary behind.
    return (right.width * right.height - left.width * left.height) || compareIds(a, b);
  });
  // Guide placement uses the completed graph geometry, including sequence
  // lifelines and authored routes.
  const pageLayer = createPageLayer(model, layout, {budget});
  assertSceneGeometry(pageLayer.areaElements, '/layout/areas', budget);
  assertSceneGeometry(pageLayer.pageElements, '/page', budget);
  layoutDiagnostics.push(...legendStyleDiagnostics(model, {budget}));
  const elements: SceneElementView[] = [...pageLayer.areaElements], textSlots: DrawSceneBuild['textSlots'] = [];
  for (const node of nodes) {
    const container = layout.containers.has(node.id);
    const groupIds = [nodeGroupId(node)];
    const box = layout.boxes.get(node.id)!;
    elements.push({
      ...identity(model, 'node', node.id, 'shape'),
      type: nodeShape(node, family, options),
      ...box, ...presentationStyle(node.status),
      ...nativeNodeStyle(node, options),
      ...(container ? { backgroundColor: 'transparent' } : {}),
      groupIds,
    });
    for (const { role, ...shape } of nativeCardBody(node, box, options)) elements.push({
      ...identity(model, 'node', node.id, role), ...presentationStyle(node.status), ...shape, groupIds,
    });
    const anatomy = nodeTextTiers(node, {}, family === 'sequence' ? box.width : undefined, options);
    const { tiers, contentHeight, headerInset = 0 } = anatomy;
    const contentBox = container && template.nodeAppearance && Object.hasOwn(template.nodeAppearance, node.id)
      ? {...box, width:anatomy.width} : box;
    for (const { role, ...shape } of nativeCardDecorations(node, contentBox, options)) elements.push({
      ...identity(model, 'node', node.id, role), ...shape, groupIds,
    });
    let y = box.y + (nodeShape(node, family, options) === 'rectangle' ? anatomy.padding + headerInset
      : container ? 18 + headerInset : headerInset + (box.height - headerInset - contentHeight) / 2);
    for (const { role, ...shape } of nativeCardGlyphs(node, container ? { ...box, width: anatomy.width } : box, container, options)) {
      elements.push({ ...identity(model, 'node', node.id, role), ...shape, groupIds,
        fillStyle: 'solid', strokeWidth: 1.5, strokeStyle: 'solid', roughness: 0, opacity: 100,
        ...(shape.strokeWidth ? { strokeWidth: shape.strokeWidth } : {}),
        roundness: shape.roundness ?? null, startArrowhead: null, endArrowhead: null });
    }
    for (const tier of tiers) {
      y += tier.gap;
      textSlots.push({
        id: semanticElementId('node', node.id, tier.role),
        width: tier.width,
        height: tier.height,
        maxLines: tier.text.split('\n').length,
      });
      elements.push({
        ...identity(model, 'node', node.id, tier.role), type: 'text', groupIds,
        x: box.x + tier.inset, y: tier.y === undefined ? y : box.y + tier.y, text: tier.text, fontSize: tier.fontSize,
        originalText: tier.originalText, width: tier.width, height: tier.height,
        fontFamily: tier.fontFamily ?? 2, lineHeight: 1.25, textAlign: tier.textAlign ?? anatomy.textAlign, verticalAlign: 'top',
        strokeColor: tier.color, backgroundColor: 'transparent', fillStyle: 'solid',
        strokeWidth: 1, strokeStyle: 'solid', roughness: 0, opacity: 100,
      });
      y += tier.height;
    }
    if (family === 'sequence') {
      const lifeline = layout.lifelines!.get(node.id);
      if (!lifeline) throw new SceneAdapterError('Missing shared lifeline geometry.', [
        { code: 'LIFELINE_GEOMETRY_MISSING', nodeId: node.id, path: '/nodes', message: 'Every participant requires a library-calculated lifeline.' },
      ]);
      elements.push({
        ...identity(model, 'node', node.id, 'lifeline'), type: 'rectangle',
        ...lifeline,
        ...presentationStyle(node.status), backgroundColor: 'transparent', strokeStyle: 'dashed', groupIds,
      });
    }
  }
  const obstacleElements = [...pageLayer.areaElements, ...pageLayer.pageElements];
  budget.list(obstacleElements.length, '/layout/obstacles');
  budget.charge('values', obstacleElements.length, '/layout/obstacles');
  budget.charge('comparisons', obstacleElements.length, '/layout/obstacles');
  const lowerPageIds = autoLowerPageElementIds(model, budget);
  const textOptions = { typography: model.presentationProfile === EDITORIAL_V5_PROFILE, legacyBullets: Boolean(model.savedLegacyBullets) };
  const routeTextObstacles = obstacleElements
    .filter(element => element.type === 'text' && !lowerPageIds.has(element.id))
    .flatMap(element => {
      const box = paintedTextObstacle(model.handwritten ? { ...element, fontFamily: 5 } : element, budget, textOptions);
      return box ? [box] : [];
    });
  budget.list(routeTextObstacles.length, '/layout/obstacles');
  budget.charge('values', routeTextObstacles.length, '/layout/obstacles');
  budget.list(layout.orderedEdges.length, '/layout/routes');
  budget.charge('values', layout.orderedEdges.length, '/layout/routes');
  const diagramRoutes = new Map<string, number[][]>();
  let detourContext: DetourContext | undefined;
  const ensureDetourContext = () => detourContext ??= createDetourContext(
    model, layout.orderedEdges, layout.edgeRoutes, diagramRoutes, layout.boxes, budget,
  );
  if (isDiagramPresentationProfile(model.presentationProfile)) {
    for (const edge of layout.orderedEdges) {
      const route = layout.edgeRoutes?.get(edge.id);
      if (!route) continue;
      const routed = diagramRoute(model, edge, route, layout.boxes, routeTextObstacles, budget, ensureDetourContext);
      diagramRoutes.set(edge.id, routed);
      if (detourContext) updateDetourContext(detourContext, model, edge, routed, layout.boxes, budget);
    }
  }
  for (const [id, points] of diagramRoutes) assertDerivedPoints(points, `/layout/routes/${pathPart(id)}`, budget);
  budget.list(layout.boxes.size + routeTextObstacles.length, '/layout/label-obstacles');
  budget.charge('values', layout.boxes.size + routeTextObstacles.length, '/layout/label-obstacles');
  const labelObstacles = new Map<string, Box>([
    ...layout.boxes,
    ...routeTextObstacles.map((element, index): [string, Box] => [`page-text-${index}`, element]),
  ]);
  budget.list(pageLayer.areaElements.length, '/layout/area-boundaries');
  budget.charge('comparisons', pageLayer.areaElements.length, '/layout/area-boundaries');
  const areaShapes = pageLayer.areaElements.filter(element => element.part?.role === 'area-shape');
  budget.list(areaShapes.length * 4, '/layout/area-boundaries');
  budget.charge('values', areaShapes.length * 4, '/layout/area-boundaries');
  const areaBoundaries = areaShapes
    .flatMap((element): AreaBoundary[] => {
      const left = element.x, top = element.y, right = element.x + element.width, bottom = element.y + element.height;
      return [[[left, top], [right, top]], [[right, top], [right, bottom]],
        [[right, bottom], [left, bottom]], [[left, bottom], [left, top]]];
    });
  const labelGeometries = new Map<string, RelationLabelGeometry>();
  if (isDiagramPresentationProfile(model.presentationProfile)) {
    budget.list(layout.orderedEdges.length, '/layout/labels');
    budget.charge('values', layout.orderedEdges.length, '/layout/labels');
    const labelOrder = [...layout.orderedEdges].sort((left, right) => {
      budget.charge('comparisons', 1, '/layout/labels');
      return (relationLabelText(model, right)?.length ?? 0)
        - (relationLabelText(model, left)?.length ?? 0) || compareIds(left, right);
    });
    const occupied: Box[] = [];
    const placedLabelEdgeIds = new Set<string>();
    for (const [index, edge] of labelOrder.entries()) {
      const route = layout.edgeRoutes?.get(edge.id), points = diagramRoutes.get(edge.id);
      if (!points || !route) continue;
      const detourState = detourContext?.textDetoured.has(edge.id)
        ? { context: detourContext, placedLabelEdgeIds } : undefined;
      const selected = selectRelationPair(model, edge, route, points, labelObstacles, occupied, diagramRoutes, areaBoundaries, budget, {diagnostics: layoutDiagnostics, remainingRelations: labelOrder.length - index, deferLabel: true}, detourState);
      diagramRoutes.set(edge.id, selected.points);
      if (detourContext) updateDetourContext(detourContext, model, edge, selected.points, layout.boxes, budget);
      if (selected.label) {
        labelGeometries.set(edge.id, selected.label);
        if (!selected.label.noSlot) {
          occupied.push(selected.label.box);
          placedLabelEdgeIds.add(edge.id);
        }
      }
    }
    // Later routes can free (or occupy) an earlier label bay. Recheck the final scene.
    const retried = new Set();
    for (let attempt = 0; attempt <= labelOrder.length; attempt++) {
      const occupied: Box[] = [], labels = new Map<string, RelationLabelGeometry>();
      const retryPlacedIds = new Set<string>();
      let restart = false;
      for (const [index, edge] of labelOrder.entries()) {
        const route = layout.edgeRoutes?.get(edge.id), points = diagramRoutes.get(edge.id);
        if (!route || !points) continue;
        let label = relationLabelGeometry(model, edge, points, labelObstacles, occupied, diagramRoutes, areaBoundaries, budget);
        if (label?.noSlot && !retried.has(edge.id) && !model.layout.routes?.[edge.id]?.waypoints?.length) {
          retried.add(edge.id);
          const detourState = detourContext?.textDetoured.has(edge.id)
            ? { context: detourContext, placedLabelEdgeIds: retryPlacedIds } : undefined;
          const selected = selectRelationPair(model, edge, route, points, labelObstacles, occupied, diagramRoutes, areaBoundaries, budget, {diagnostics: layoutDiagnostics, remainingRelations: labelOrder.length - index}, detourState);
          if (!selected.label?.noSlot) {
            diagramRoutes.set(edge.id, selected.points);
            if (detourContext) updateDetourContext(detourContext, model, edge, selected.points, layout.boxes, budget);
            restart = true; break;
          }
        }
        if (label) labels.set(edge.id, label);
        if (label && !label.noSlot) {
          occupied.push(label.box);
          retryPlacedIds.add(edge.id);
        }
      }
      if (restart) continue;
      labelGeometries.clear();
      for (const [id, label] of labels) labelGeometries.set(id, label);
      break;
    }

  }

  assertPlacedCurveLabels(model, labelGeometries, budget);
  assertReadableCurves(model, diagramRoutes, budget);
  for (const edge of layout.orderedEdges) {
    const route = layout.edgeRoutes?.get(edge.id);
    const routePoints = diagramRoutes.get(edge.id) ?? route?.points;
    const diagramProfile = isDiagramPresentationProfile(model.presentationProfile);
    const labelGeometry = diagramProfile ? labelGeometries.get(edge.id) ?? null : null;
    const geometry = routePoints ? routedGeometry({ points: routePoints }) : layout.edgeGeometry?.get(edge.id);
    if (!geometry) throw new SceneAdapterError('Missing shared relation geometry.', [
      { code: 'EDGE_GEOMETRY_MISSING', edgeId: edge.id, path: '/edges', message: 'Every relation requires library-calculated geometry.' },
    ]);
    if (labelGeometry?.noSlot) layoutDiagnostics.push({ code: 'LABEL_NO_SLOT', severity: 'error', path: `/relations/${edge.id}`, message: 'No collision-free label slot is available.' });
    const arrow: SceneElementView = {
      ...identity(model, 'edge', edge.id, 'arrow'), type: 'arrow', ...geometry,
      ...(diagramProfile && effectiveRelationShape(relationPresentation(model, edge.id), diagramRouting(model)) === 'curved' ? {roundness:{type:2}} : {}),
      ...presentationStyle(edge.status), backgroundColor: 'transparent',
      ...{ startArrowhead: null, endArrowhead: 'arrow' as const },
      ...nativeEdgeStyle(edge, model),
      start: { id: semanticElementId('node', edge.from, family === 'sequence' ? 'lifeline' : 'shape') },
      end: { id: semanticElementId('node', edge.to, family === 'sequence' ? 'lifeline' : 'shape') },
      ...(diagramProfile ? {
        groupIds: [edgeGroupId(edge)],
        ...(!model.layout.routes?.[edge.id]?.waypoints?.length ? {autoRoute: geometry.points.slice(1, -1).map((point): [number, number] => [...point] as [number, number])} : {}),
        ...(labelGeometry ? { labelAnchor: labelGeometry.anchor } : {}),
      } : {
        label: { ...label(model, 'edge', edge.id, layout.messageLabels?.get(edge.id)?.text ?? resolveEdgeDisplay(model, edge), resolveEdgeDisplay(model, edge)),
          ...(model.presentationProfile === ARCHIMATE_PROFILE ? { opacity: 100, strokeColor: nativeEdgeStyle(edge, model).strokeColor } : {}) },
      }),
    };
    elements.push(arrow);
    if (labelGeometry) {
      const groupIds = [edgeGroupId(edge)], mask = labelGeometry.box;
      elements.push({
        ...identity(model, 'edge', edge.id, 'label-mask'), type: 'rectangle', groupIds,
        x: mask.x - 4, y: mask.y - 4, width: mask.width + 8, height: mask.height + 8,
        strokeColor: 'transparent', backgroundColor: pageBackground(model.presentationProfile),
        fillStyle: 'solid', strokeWidth: 0, strokeStyle: 'solid', roughness: 0, opacity: 100, roundness: null,
      });
      elements.push({
        ...identity(model, 'edge', edge.id, 'label'), type: 'text', groupIds,
        ...mask, text: labelGeometry.text, originalText: labelGeometry.text,
        fontSize: labelGeometry.fontSize, fontFamily: labelGeometry.fontFamily, lineHeight: 1.25,
        textAlign: 'center', verticalAlign: 'top', strokeColor: nativeEdgeStyle(edge, model).strokeColor,
        backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: 1, strokeStyle: 'solid', roughness: 0, opacity: 100,
      });
    }
  }
  const graphElements = elements.slice(pageLayer.areaElements.length);
  budget.list(graphElements.length, '/scene');
  const hatchCards = model.handwritten && handwrittenCardFill === 'hachure' && template.id !== ARCHIMATE_PROFILE
    && model.presentationProfile !== ARCHIMATE_PROFILE;
  const recipe = isRoleCardProfile(template.id) ? 'role-light' : template.id === EDITORIAL_V2_PROFILE ? 'editorial-light' : 'legacy';
  if (hatchCards) {
    for (const [index, element] of graphElements.entries()) {
      if (isCardFace(element.part)) graphElements[index] = handwrittenElement(element, recipe);
    }
    model = { ...model, cardHatches: cardHatchStyles(graphElements, element => element.part, template.id) };
  }
  const finalPageLayer = createPageLayer(model, layout, {budget, graphElements});
  assertSceneGeometry(finalPageLayer.areaElements, '/layout/areas', budget);
  assertSceneGeometry(finalPageLayer.pageElements, '/page', budget);
  const completedElements = [...finalPageLayer.areaElements, ...graphElements];
  const result = [...(model.guide ? createGuideSkeleton(model, layout.boxes, completedElements, {
      ...options, cardHatch: hatchCards && (isRoleCardProfile(template.id) || template.nodeAppearance) ? recipe : undefined,
    }) : []),
    ...completedElements, ...finalPageLayer.pageElements];
  assertSceneGeometry(result, '/scene', budget);
  onLayoutDiagnostics?.(structuredClone(layoutDiagnostics));
  onTextSlots?.(structuredClone(textSlots));
  return { layout: {...layout, diagnostics: layoutDiagnostics}, elements: result, diagnostics: layoutDiagnostics, textSlots };
}
