import { hasHandwrittenText, cardHatchStyles } from "../scene/handwritten.js";
import { createWorkBudget, LayoutResourceError, DRAW_RESOURCE_LIMITS as LIMITS, resourceLimit, inspectSnapshotResources, reserveCompositionWork } from '../limits.js';
import { drawingModel } from "../scene/input.js";
import { hydrateSnapshot, splitElements } from "../scene/snapshot.js";
import { inspectCatalog, validLabelAnchor, type GeometryReporter } from "./catalog.js";
import {
  inspectAreaScene,
  inspectProtectedGroupGeometry,
} from "../presentation/areas.js";
import {
  inspectPageScene,
  inspectProtectedPageGroup,
  inspectProtectedPagePart,
  inspectEditorialHatchPair,
  legendMeasuredDimensions,
  matchesLegendSilhouette,
  matchesRelationSample,
  pageNoteElementId,
  pageRoleElementId,
  pageSceneParts,
  protectedSceneParts,
  protectedGroupGeometryCatalog,
  retainedAutoPageNoteOffsets,
  reconcileAutoPageNotes,
} from "../presentation/page.js";
import {
  admitDiagramRepairGeometry,
  restoreDiagramBoundEndpoints,
  retainDiagramRouteProvenance,
  reconcileDiagramEndpoints,
  reconcileDiagramBindings,
  reconcileDiagramLabels,
  reanchorDiagramLabels,
  anchoredLabelBox,
  matchesRelationLabelMetrics,
  relationLabelMetrics,
  inspectDeclaredEndpointCorridors,
} from "../presentation/relationLabels.js";
import { wrapText as graphWrapText } from "../graph-layout/text.js";
import { GRID_NOTE_PADDING } from "../presentation/gridLayout.js";
import { modelCardTemplate } from "../presentation/cards/template.js";
import { wrapPresentationText } from "../presentation/cards/text.js";
import { nodeTextTiers } from "../presentation/presentation.js";
import { effectiveRelationShape } from '../source/relationShapes.js';
import { relationPresentation, diagramRouting } from '../presentation/profiles.js';
import { ARCHIMATE_PROFILE, EDITORIAL_V2_PROFILE, isDiagramPresentationProfile, routePaint } from "../presentation/profiles.js";
import { semanticElementId } from "../presentation/identity.js";
import { DrawSceneError } from "../presentation/errors.js";
import {
  elementBounds,
  pointOnBoxBoundary,
  pointsNear, portPointForBox, measureRoute, matchesRouteShape, paintedRouteTouchesBox, terminalHead, headTouchesBox, strokeRadius,
  type MeasuredRoute, type RouteBox,
} from "../presentation/routeGeometry.js";
import type { Box, FitPolicy } from "../graph-layout/types.js";
import type { SourceDiagnostic } from "../source/types.js";
import type {
  DrawSceneInput, GeometryPatch, PresentationGeometry, PresentationInspection,
  PresentationReconciliation, PresentationSnapshot, RelativeBox, SceneElement, SceneElementView,
} from "../scene/types.js";
export * from "../presentation/routeGeometry.js";
export {
  anchoredLabelBox,
  distanceBoxToPolyline,
} from "../presentation/relationLabels.js";
export { describeParts } from "./catalog.js";

const reportTo = (diagnostics: SourceDiagnostic[]): GeometryReporter => (code, element, message) => {
  if (diagnostics.length >= LIMITS.diagnostics) resourceLimit('/inspection/diagnostics', 'Inspection diagnostic budget exhausted.');
  diagnostics.push({
    code,
    path: element?.id
      ? `$.elements[${JSON.stringify(element.id)}]`
      : "$.elements",
    message,
  });
};
type InspectionOptions = {
  baseline?: PresentationSnapshot;
  persistedGroups?: Readonly<Record<string, RelativeBox>>;
  savedNarrowEditorial?: boolean;
  savedFlatLegendSamples?: boolean;
  savedFlatPersonLegend?: boolean;
  savedLegacyBullets?: boolean;
};

function elementsByIdMap(elements: readonly (SceneElement | null | undefined)[]) {
  const byId = new Map<string, SceneElement>();
  for (const element of elements) {
    if (element && typeof element.id === 'string') byId.set(element.id, element);
  }
  return byId;
}

function isSavedLegacyBulletSnapshot(
  model: ReturnType<typeof drawingModel>,
  candidate: PresentationSnapshot | undefined,
): boolean {
  if (!candidate || !Array.isArray(candidate.elements) || !Array.isArray(candidate.geometry?.parts)) return false;
  const byId = elementsByIdMap(candidate.elements);
  const mappedIds = new Set(
    candidate.geometry.parts
      .filter((part): part is NonNullable<typeof part> => Boolean(part && typeof part.elementId === 'string'))
      .map(part => part.elementId),
  );
  const mapped = candidate.elements.filter((element): element is SceneElement => Boolean(element && typeof element.id === 'string' && mappedIds.has(element.id)));
  const handwritten = hasHandwrittenText(mapped);
  const currentModel = { ...model, handwritten, savedLegacyBullets: false };
  const legacyModel = { ...model, handwritten, savedLegacyBullets: true };
  const currentTemplate = modelCardTemplate(currentModel);
  const legacyTemplate = modelCardTemplate(legacyModel);
  const appearances = model.layout.presentation?.nodeAppearance;
  let matchedLegacyGeometry = false;
  let matchedCurrentGeometry = false;

  for (const node of model.nodes) {
    const badge = appearances && Object.hasOwn(appearances, node.id) ? appearances[node.id]?.badge : undefined;
    const texts = [node.label, node.technical?.responsibility, node.technical?.technology, node.technical?.tag, node.technical?.outcome, badge];
    if (!texts.some(value => typeof value === 'string' && value.includes('•'))) continue;
    const frame = byId.get(semanticElementId('node', node.id, 'shape'));
    const width = model.layout.family === 'sequence' && frame && !frame.isDeleted && typeof frame.width === 'number'
      ? frame.width : undefined;
    let legacyLayout;
    try {
      legacyLayout = nodeTextTiers(node, {}, width, { template: legacyTemplate });
    } catch {
      continue;
    }
    let currentLayout;
    try {
      currentLayout = nodeTextTiers(node, {}, width, { template: currentTemplate });
    } catch {
      currentLayout = undefined;
    }
    if (frame && !frame.isDeleted && typeof frame.width === 'number' && typeof frame.height === 'number') {
      const widthChanged = !currentLayout || Math.abs(legacyLayout.width - currentLayout.width) > 0.25;
      const heightChanged = !currentLayout || Math.abs(legacyLayout.height - currentLayout.height) > 0.25;
      if (widthChanged || heightChanged) {
        if (Math.abs(frame.width - legacyLayout.width) <= 0.5 && Math.abs(frame.height - legacyLayout.height) <= 0.5) {
          matchedLegacyGeometry = true;
        } else if (currentLayout && Math.abs(frame.width - currentLayout.width) <= 0.5 && Math.abs(frame.height - currentLayout.height) <= 0.5) {
          matchedCurrentGeometry = true;
        }
      }
    }
    const badgeShape = byId.get(semanticElementId('node', node.id, 'badge-shape'));
    if (legacyLayout.badgeBox && badgeShape && !badgeShape.isDeleted
      && typeof badgeShape.width === 'number' && typeof badgeShape.height === 'number') {
      const currentBadge = currentLayout?.badgeBox;
      const badgeChanged = !currentBadge
        || Math.abs(legacyLayout.badgeBox.width - currentBadge.width) > 0.25
        || Math.abs(legacyLayout.badgeBox.height - currentBadge.height) > 0.25;
      if (badgeChanged) {
        if (Math.abs(badgeShape.width - legacyLayout.badgeBox.width) <= 0.5
          && Math.abs(badgeShape.height - legacyLayout.badgeBox.height) <= 0.5) {
          matchedLegacyGeometry = true;
        } else if (currentBadge
          && Math.abs(badgeShape.width - currentBadge.width) <= 0.5
          && Math.abs(badgeShape.height - currentBadge.height) <= 0.5) {
          matchedCurrentGeometry = true;
        }
      }
    }
  }

  if (isDiagramPresentationProfile(model.presentationProfile)) {
    for (const edge of model.edges) {
      const label = byId.get(semanticElementId('edge', edge.id, 'label'));
      if (!label || label.isDeleted || typeof label.text !== 'string' || !label.text.includes('•')) continue;
      const canonical = relationLabelMetrics(currentModel, edge)?.text;
      if (!canonical) continue;
      const matchesCopy = label.text === canonical
        || (!canonical.includes('\n') && label.text.split('\n').length <= 3 && label.text.replaceAll('\n', ' ') === canonical);
      if (!matchesCopy) continue;
      const currentMetrics = relationLabelMetrics(currentModel, edge, undefined, label.text);
      const legacyMetrics = relationLabelMetrics(legacyModel, edge, undefined, label.text);
      if (currentMetrics && legacyMetrics && typeof label.width === 'number'
        && Math.abs(legacyMetrics.width - currentMetrics.width) > 0.25) {
        if (Math.abs(label.width - legacyMetrics.width) <= 0.5) matchedLegacyGeometry = true;
        else if (Math.abs(label.width - currentMetrics.width) <= 0.5) matchedCurrentGeometry = true;
      }
    }
  }

  const legendAnatomyTextIds = new Set<string>();
  const currentLegend = legendMeasuredDimensions(currentModel);
  const legacyLegend = legendMeasuredDimensions(legacyModel);
  if (currentLegend && legacyLegend) {
    if (Math.abs(legacyLegend.width - currentLegend.width) > 0.25) {
      const titleEl = byId.get(legacyLegend.titleId);
      if (titleEl && !titleEl.isDeleted && typeof titleEl.width === 'number') {
        if (Math.abs(titleEl.width - legacyLegend.width) <= 0.5) matchedLegacyGeometry = true;
        else if (Math.abs(titleEl.width - currentLegend.width) <= 0.5) matchedCurrentGeometry = true;
      }
    }
    if (legacyLegend.anatomyFrameId && legacyLegend.anatomyFrameWidth !== undefined && legacyLegend.anatomyFrameHeight !== undefined
      && currentLegend.anatomyFrameWidth !== undefined && currentLegend.anatomyFrameHeight !== undefined
      && (Math.abs(legacyLegend.anatomyFrameWidth - currentLegend.anatomyFrameWidth) > 0.25
        || Math.abs(legacyLegend.anatomyFrameHeight - currentLegend.anatomyFrameHeight) > 0.25)) {
      const anatomyFrame = byId.get(legacyLegend.anatomyFrameId);
      if (anatomyFrame && !anatomyFrame.isDeleted && typeof anatomyFrame.width === 'number' && typeof anatomyFrame.height === 'number') {
        if (Math.abs(anatomyFrame.width - legacyLegend.anatomyFrameWidth) <= 0.5
          && Math.abs(anatomyFrame.height - legacyLegend.anatomyFrameHeight) <= 0.5) {
          matchedLegacyGeometry = true;
        } else if (Math.abs(anatomyFrame.width - currentLegend.anatomyFrameWidth) <= 0.5
          && Math.abs(anatomyFrame.height - currentLegend.anatomyFrameHeight) <= 0.5) {
          matchedCurrentGeometry = true;
        }
      }
    }
    const anatomyTexts: { id: string; legacyText: string; legacyHeight: number; currentHeight: number }[] = [];
    if (legacyLegend.anatomyHeadingId && legacyLegend.anatomyHeadingText !== undefined
      && legacyLegend.anatomyHeadingHeight !== undefined && currentLegend.anatomyHeadingHeight !== undefined) {
      anatomyTexts.push({
        id: legacyLegend.anatomyHeadingId,
        legacyText: legacyLegend.anatomyHeadingText,
        legacyHeight: legacyLegend.anatomyHeadingHeight,
        currentHeight: currentLegend.anatomyHeadingHeight,
      });
    }
    if (legacyLegend.anatomyNoteId && legacyLegend.anatomyNoteText !== undefined
      && legacyLegend.anatomyNoteHeight !== undefined && currentLegend.anatomyNoteHeight !== undefined) {
      anatomyTexts.push({
        id: legacyLegend.anatomyNoteId,
        legacyText: legacyLegend.anatomyNoteText,
        legacyHeight: legacyLegend.anatomyNoteHeight,
        currentHeight: currentLegend.anatomyNoteHeight,
      });
    }
    legacyLegend.anatomySlots.forEach((legacySlot, index) => {
      const currentSlot = currentLegend.anatomySlots[index];
      if (currentSlot) {
        anatomyTexts.push({
          id: legacySlot.id,
          legacyText: legacySlot.text,
          legacyHeight: legacySlot.height,
          currentHeight: currentSlot.height,
        });
      }
    });
    legacyLegend.rows.forEach((legacyRow, index) => {
      const currentRow = currentLegend.rows[index];
      if (currentRow && currentRow.id === legacyRow.id) {
        anatomyTexts.push({
          id: legacyRow.id,
          legacyText: legacyRow.text,
          legacyHeight: legacyRow.height,
          currentHeight: currentRow.height,
        });
      }
    });
    for (const item of anatomyTexts) {
      legendAnatomyTextIds.add(item.id);
      if (Math.abs(item.legacyHeight - item.currentHeight) <= 0.25) continue;
      const el = byId.get(item.id);
      if (!el || el.isDeleted || typeof el.height !== 'number') continue;
      if (el.text === item.legacyText && Math.abs(el.height - item.legacyHeight) <= 0.5) {
        matchedLegacyGeometry = true;
      } else if (Math.abs(el.height - item.currentHeight) <= 0.5) {
        matchedCurrentGeometry = true;
      }
    }
  }

  const gridCellNoteIds = new Set(
    (model.page?.notes ?? [])
      .filter(note => Array.isArray(note.cell))
      .map(note => pageNoteElementId(model, note.id)),
  );
  for (const element of mapped) {
    if (element.isDeleted || element.type !== 'text' || element.id.startsWith('lm:node:')
      || legendAnatomyTextIds.has(element.id)
      || typeof element.originalText !== 'string' || !element.originalText.includes('•')
      || typeof element.text !== 'string' || typeof element.width !== 'number'
      || typeof element.height !== 'number' || typeof element.fontSize !== 'number') continue;
    const isGridCellNote = gridCellNoteIds.has(element.id);
    const wrapWidth = isGridCellNote ? Math.max(1, element.width - GRID_NOTE_PADDING * 2) : element.width;
    const currentWrapped = isGridCellNote && !handwritten
      ? graphWrapText(element.originalText, wrapWidth, element.fontSize)
      : wrapPresentationText(currentModel, element.originalText, wrapWidth, element.fontSize);
    const legacyWrapped = isGridCellNote && !handwritten
      ? graphWrapText(element.originalText, wrapWidth, element.fontSize, undefined, { legacyBullets: true })
      : wrapPresentationText(legacyModel, element.originalText, wrapWidth, element.fontSize);
    const currentHeight = currentWrapped.split('\n').length * element.fontSize * 1.25;
    const legacyHeight = legacyWrapped.split('\n').length * element.fontSize * 1.25;
    if (Math.abs(legacyHeight - currentHeight) > 0.25) {
      if (element.text === legacyWrapped && Math.abs(element.height - legacyHeight) <= 0.5) {
        matchedLegacyGeometry = true;
      } else if (Math.abs(element.height - currentHeight) <= 0.5) {
        matchedCurrentGeometry = true;
      }
    }
  }

  return matchedLegacyGeometry && !matchedCurrentGeometry;
}

function isSavedFlatPersonLegendSnapshot(model: ReturnType<typeof drawingModel>, candidate: PresentationSnapshot | undefined) {
  if (!candidate || !Array.isArray(candidate.elements) || !Array.isArray(candidate.geometry?.parts)) return false;
  if (model.presentationProfile !== 'c4-reference-v1' || !model.page?.legend) return false;
  const expected = pageSceneParts(model);
  const personRoles = new Set(['legend-sample-head', 'legend-sample-torso']);
  const personSampleIds = new Set(
    [...expected]
      .filter(([, part]) => personRoles.has(part.role))
      .map(([id]) => id.replace(/:sample-(?:head|torso)$/u, ':sample')),
  );
  if (!personSampleIds.size) return false;
  if (candidate.geometry.parts.some(part => personRoles.has(part?.role))) return false;
  if (candidate.elements.some(element => element && !element.isDeleted
    && (personRoles.has(element.part?.role ?? '')
      || (typeof element.id === 'string' && (element.id.endsWith(':sample-head') || element.id.endsWith(':sample-torso')))))) return false;
  const byId = elementsByIdMap(candidate.elements);
  return [...personSampleIds].every(id => {
    const element = byId.get(id);
    return element && !element.isDeleted && element.type === 'rectangle';
  });
}

function isSavedFlatLegendSnapshot(model: ReturnType<typeof drawingModel>, candidate: PresentationSnapshot | undefined) {
  if (!candidate || !Array.isArray(candidate.elements) || !Array.isArray(candidate.geometry?.parts)) return false;
  if (!model.page?.legend || typeof model.page.legend !== 'object' || model.page.legend.cardAnatomy !== undefined) return false;
  const expected = pageSceneParts(model);
  const expectedLineSamples = new Set(
    [...expected].filter(([, part]) => part.role === 'legend-sample' && part.sampleNodeId && part.type === 'line').map(([id]) => id),
  );
  const silhouetteDetailRoles = new Set(['legend-sample-cap', 'legend-sample-fold', 'legend-sample-head', 'legend-sample-torso']);
  const hasSilhouetteSample = expectedLineSamples.size > 0
    || [...expected.values()].some(part => silhouetteDetailRoles.has(part.role));
  if (!hasSilhouetteSample) return false;
  if (candidate.geometry.parts.some(part => silhouetteDetailRoles.has(part?.role))) return false;
  const byId = elementsByIdMap(candidate.elements);
  if (candidate.elements.some(element => element && !element.isDeleted
    && (silhouetteDetailRoles.has(element.part?.role ?? '')
      || (typeof element.id === 'string' && (
        element.id.endsWith(':sample-cap') || element.id.endsWith(':sample-fold')
        || element.id.endsWith(':sample-head') || element.id.endsWith(':sample-torso')
        || (element.type === 'line' && expectedLineSamples.has(element.id))
      ))))) return false;
  const flatExpected = pageSceneParts({ ...model, savedFlatLegendSamples: true });
  const flatNodeSamples = [...flatExpected].filter(([, part]) => part.role === 'legend-sample' && part.sampleNodeId);
  if (!flatNodeSamples.length) return false;
  return flatNodeSamples.every(([id]) => {
    const element = byId.get(id);
    return element && !element.isDeleted && element.type === 'rectangle';
  });
}

export function inspectPresentation(
  input: DrawSceneInput, current: PresentationSnapshot, options: InspectionOptions = {},
): PresentationInspection {
  const currentGeometry = inspectPresentationVariant(input, current, options);
  if (currentGeometry.valid || currentGeometry.limited) return currentGeometry;
  const reference = options.baseline ?? current;
  let inspectedModel: ReturnType<typeof drawingModel> | null = null;
  try {
    const budget = createWorkBudget('inspection');
    inspectSnapshotResources(current, budget, '/current');
    if (options.baseline) inspectSnapshotResources(options.baseline, budget, '/baseline');
    inspectedModel = drawingModel(input, { budget });
  } catch {
    inspectedModel = null;
  }
  const flat = options.savedFlatLegendSamples === undefined && inspectedModel !== null
    && isSavedFlatLegendSnapshot(inspectedModel, reference);
  const flatPerson = !flat && options.savedFlatPersonLegend === undefined && inspectedModel !== null
    && isSavedFlatPersonLegendSnapshot(inspectedModel, reference);
  const legacyBullets = options.savedLegacyBullets === undefined && inspectedModel !== null
    && isSavedLegacyBulletSnapshot(inspectedModel, reference);
  const compatOptions: InspectionOptions = {
    ...options,
    ...(flat ? { savedFlatLegendSamples: true } : {}),
    ...(flatPerson ? { savedFlatPersonLegend: true } : {}),
    ...(legacyBullets ? { savedLegacyBullets: true } : {}),
  };
  let fallbackResult = currentGeometry;
  if (flat || flatPerson || legacyBullets) {
    fallbackResult = inspectPresentationVariant(input, current, compatOptions);
    if (fallbackResult.valid || fallbackResult.limited) return fallbackResult;
  }
  if ((input.template ?? input.profile) !== EDITORIAL_V2_PROFILE || options.savedNarrowEditorial !== undefined
    || !fallbackResult.diagnostics.some(item => /^(PAGE_PART_POSITION_CHANGED|AREA_(MEMBER_OUTSIDE|NOTE_BOUNDARY|ROUTE_OUTSIDE))$/.test(item.code))) {
    return fallbackResult;
  }
  // Require one complete protected geometry, including areas and notes.
  try {
    const narrowLegacyBullets = !legacyBullets && options.savedLegacyBullets === undefined && inspectedModel !== null
      && isSavedLegacyBulletSnapshot({ ...inspectedModel, savedNarrowEditorial: true }, reference);
    const narrow = inspectPresentationVariant(input, current, {
      ...compatOptions,
      savedNarrowEditorial: true,
      ...(narrowLegacyBullets ? { savedLegacyBullets: true } : {}),
    });
    if (narrow.valid) return narrow;
    return fallbackResult;
  } catch (error) {
    if (!(error instanceof Error) || !('code' in error) || error.code !== 'CARD_TEXT_OVERFLOW') throw error;
    return fallbackResult;
  }
}

function inspectPresentationVariant(
  input: DrawSceneInput, current: PresentationSnapshot,
  { baseline, persistedGroups, savedNarrowEditorial, savedFlatLegendSamples, savedFlatPersonLegend, savedLegacyBullets }: InspectionOptions,
): PresentationInspection {
  const budget = createWorkBudget('inspection');
  try {
  inspectSnapshotResources(current, budget, '/current');
  if (baseline) inspectSnapshotResources(baseline, budget, '/baseline');
  const model: ReturnType<typeof drawingModel> = {
    ...drawingModel(input, {budget}),
    persistedGroups: baseline ? undefined : persistedGroups,
    savedNarrowEditorial,
    savedFlatLegendSamples,
    savedFlatPersonLegend,
    savedLegacyBullets,
  };
  const diagnostics: SourceDiagnostic[] = [];
  const report = reportTo(diagnostics);
  budget.charge('comparisons', (model.nodes.length + model.edges.length + (model.layout.areas?.length ?? 0) + (model.page?.notes?.length ?? 0))
    * ((Array.isArray(current?.elements) ? current.elements.length : 0) + (Array.isArray(baseline?.elements) ? baseline.elements.length : 0)), '/inspection');
  // Canonical automatic area/page inspection recomputes composition per area,
  // page note and translated note group. Reserve those existing repeated passes.
  const areaCount = model.layout.areas?.length ?? 0, noteCount = model.page?.notes?.length ?? 0;
  if (areaCount || model.page) reserveCompositionWork(model, budget, '/inspection/composition',
    model.layout.mode === 'auto' ? areaCount + noteCount + Math.min(areaCount + 1, noteCount) + 2 : 2);
  inspectCatalog(model, current, report);
  if (
    !Array.isArray(current?.elements) ||
    current.elements.some(
      (element) =>
        !element ||
        typeof element.id !== "string" ||
        (element.groupIds != null && !Array.isArray(element.groupIds)),
    ) ||
    !Array.isArray(current?.geometry?.parts) ||
    current.geometry.parts.some(
      (part) => !part || typeof part.elementId !== "string",
    ) ||
    !current.geometry.labelAnchors ||
    !current.geometry.groupGeometry
  )
    return { valid: false, diagnostics, counts: { parts: 0 } };
  const elements = hydrateSnapshot(current),
    previous = baseline ? hydrateSnapshot(baseline) : undefined;
  model.handwritten = hasHandwrittenText(elements.filter(element => element.part));
  model.cardHatches = cardHatchStyles(model.template !== ARCHIMATE_PROFILE && previous ? previous : elements,
    element => element.part, model.template);
  const measuredRoutes = new Map<string, MeasuredRoute>();
  let unsupportedShape = false;
  if (isDiagramPresentationProfile(model.presentationProfile)) for (const edge of model.edges) {
    const arrow = elements.find(element => element.id === semanticElementId('edge', edge.id, 'arrow'));
    if (!arrow || arrow.isDeleted) continue;
    const shape = effectiveRelationShape(relationPresentation(model, edge.id), diagramRouting(model));
    if (!matchesRouteShape(arrow, shape)) { unsupportedShape = true; report('UNSUPPORTED_ROUTE_STYLE', arrow, 'The native route must retain its declared shape.'); }
    else {
      const paint = routePaint(model, edge.id);
      if (paint && (arrow.strokeColor !== paint.strokeColor || arrow.strokeWidth !== paint.strokeWidth
        || arrow.opacity !== 100 || arrow.roughness !== 0 || arrow.strokeStyle !== paint.strokeStyle || arrow.endArrowhead !== paint.endArrowhead || arrow.startArrowhead != null))
        report('EDGE_STYLE_CHANGED', arrow, 'The relation must retain its authored stroke and arrowhead.');
      const measured = measureRoute(arrow, {budget,path:'/inspection/routes',paint});
      if (paint && !terminalHead(measured).length)
        report('DEGENERATE_ARROWHEAD', arrow, 'The final route segment must leave room for a visible arrowhead.');
      measuredRoutes.set(edge.id, measured);
    }
  }
  if (unsupportedShape) return {valid:false, diagnostics, counts:{parts:current.geometry.parts.length}};
  inspectAreaScene(model, elements, report);
  inspectPageScene(model, elements, report, { baselineElements: previous, budget });
  inspectProtectedGroupGeometry(
    model,
    protectedSceneParts(model),
    elements,
    report,
    { ignorePersistedGeometry: Boolean(baseline) },
  );
  if (previous) for (const diagnostic of inspectDeclaredEndpointCorridors(model, previous, elements, budget)) {
    if (diagnostics.length >= LIMITS.diagnostics) resourceLimit('/inspection/diagnostics', 'Inspection diagnostic budget exhausted.');
    diagnostics.push(diagnostic);
  }
  const byId = new Map(elements.map((element) => [element.id, element]));
  const previousById = previous
    ? new Map(previous.map((element) => [element.id, element]))
    : null;
  if (isDiagramPresentationProfile(model.presentationProfile))
    for (const edge of model.edges) {
      const arrow = byId.get(semanticElementId("edge", edge.id, "arrow"));
      const label = byId.get(semanticElementId("edge", edge.id, "label")),
        mask = byId.get(semanticElementId("edge", edge.id, "label-mask"));
      if (
        !arrow ||
        arrow.isDeleted ||
        !Array.isArray(arrow.points) ||
        arrow.points.length < 2 ||
        arrow.points.some(
          (point) =>
            !Array.isArray(point) ||
            point.length !== 2 ||
            !point.every(Number.isFinite),
        )
      )
        continue;
      const route = measuredRoutes.get(edge.id);
      const source = byId.get(semanticElementId('node', edge.from, 'shape'));
      const target = byId.get(semanticElementId('node', edge.to, 'shape'));
      if (route?.paint) {
        if ((arrow.startBinding?.elementId ?? arrow.start?.id) !== source?.id
          || (arrow.endBinding?.elementId ?? arrow.end?.id) !== target?.id)
          report('EDGE_BINDING_CHANGED', arrow, 'The relation must stay bound to its declared source and target.');
        for (const node of model.nodes) {
          budget.charge('comparisons', 1, '/inspection/routes');
          const frame = byId.get(semanticElementId('node', node.id, 'shape'));
          if (!frame || frame.isDeleted) continue;
          const endpoint = node.id === edge.from || node.id === edge.to;
          if (paintedRouteTouchesBox(route, frame as Box, endpoint))
            report('EDGE_CARD_CLEARANCE', arrow, 'The painted relation must clear card ' + JSON.stringify(node.id) + '.');
          if (label && !label.isDeleted && mask && !mask.isDeleted
            && mask.x < frame.x + frame.width! && frame.x < mask.x + mask.width!
            && mask.y < frame.y + frame.height! && frame.y < mask.y + mask.height!)
            report('EDGE_LABEL_CARD_COLLISION', label, 'The label mask must clear card ' + JSON.stringify(node.id) + '.');
        }
      }
      if (route && source && target) {
        const ports = relationPresentation(model, edge.id).ports;
        const sourceBounds = elementBounds(source as Box), targetBounds = elementBounds(target as Box);
        if (!pointOnBoxBoundary(route.start, sourceBounds) || !pointOnBoxBoundary(route.end, targetBounds))
          report('EDGE_DIRECTION_CHANGED', arrow, 'The painted ends must remain on the canonical source and target boundaries.');
        if (ports?.from && !pointsNear(route.start, portPointForBox(sourceBounds, ports.from))) report('PORT_CONFLICT', arrow, 'The painted start differs from the declared source port.');
        if (ports?.to && !pointsNear(route.end, portPointForBox(targetBounds, ports.to))) report('PORT_CONFLICT', arrow, 'The painted end differs from the declared target port.');
        if (route.intersectsBox(source as Box) || route.intersectsBox(target as Box)) report('ENDPOINT_CARD_CROSSING', arrow, 'A relation may touch endpoint cards only at its boundary ports.');
        for (const tier of elements) {
          budget.charge('comparisons', 1, '/inspection/routes');
          if (!tier.isDeleted && tier.type === 'text' && tier.part?.kind === 'node' && [edge.from, edge.to].includes(tier.part.subjectId)
            && route.intersectsBox(tier as Box)) report('ENDPOINT_TEXT_CROSSING', arrow, 'The painted path crosses protected endpoint text.');
        }
      }
      if (
        route && edge.displayText &&
        label &&
        mask &&
        validLabelAnchor(arrow.labelAnchor)
      ) {
        if (!matchesRelationLabelMetrics(model, edge, label,
          previousById ? { baselineLabel: previousById.get(label.id), budget } : {budget})) {
          report(
            "EDGE_LABEL_GEOMETRY_CHANGED",
            label,
            "The relation label must retain canonical rendered-font metrics; the legacy Helvetica width remains accepted for saved scenes.",
          );
        }
        const ownDistance = route.distanceToBox(label as Box) - strokeRadius(route);
        if (route.paint && (route.touchesBox(label as Box, 4 + strokeRadius(route)) || headTouchesBox(route, elementBounds(label as Box), 4)))
          report('EDGE_LABEL_ROUTE_COLLISION', label, 'A relation label and its mask must clear the painted route and arrowhead.');
        let foreignDistance = Infinity;
        for (const [id, foreign] of measuredRoutes) {
          budget.charge('comparisons', 1, '/inspection/labels');
          if (id !== edge.id) {
            foreignDistance = Math.min(foreignDistance, foreign.distanceToBox(label as Box) - strokeRadius(foreign));
            if (foreign.paint && headTouchesBox(foreign, elementBounds(label as Box), 4))
              report('EDGE_LABEL_HEAD_COLLISION', label, 'A relation label must clear neighboring arrowheads.');
          }
        }
        if (ownDistance > Math.max(24, 2 * label.fontSize!) || foreignDistance <= ownDistance + 4)
          report('EDGE_LABEL_ASSOCIATION_CHANGED', label, 'The label must remain associated with its measured path.');
        const expected = anchoredLabelBox(
          arrow,
          label.width!,
          label.height!,
          arrow.labelAnchor,
          {budget, path: "/inspection/labels", route},
        );
        if (
          Math.abs(expected.x - label.x) > 1 ||
          Math.abs(expected.y - label.y) > 1
        )
          report(
            "EDGE_LABEL_ANCHOR_CHANGED",
            label,
            "The relation label must remain at its persisted anchor on the saved arrow geometry.",
          );
        if (
          Math.abs(mask.x - expected.x + 4) > 1 ||
          Math.abs(mask.y - expected.y + 4) > 1 ||
          Math.abs(mask.width! - expected.width - 8) > 1 ||
          Math.abs(mask.height! - expected.height - 8) > 1
        )
          report(
            "EDGE_LABEL_MASK_CHANGED",
            mask,
            "The relation label mask must remain anchored with its label.",
          );
      }
    }
  const counts = {
    parts: current.geometry.parts.length,
    labels: Object.keys(current.geometry.labelAnchors).length,
    groups: Object.keys(current.geometry.groupGeometry).length,
  };
  if (diagnostics.some(d => d.severity !== 'warning')) return { valid: false, diagnostics, counts };
  const groups = protectedGroupGeometryCatalog(model, elements);
  return {
    valid: true,
    diagnostics,
    counts,
    verifiedGeometry: structuredClone(current.geometry),
    saveGeometry: {
      ...(groups ? { protectedGroups: groups } : {}),
      noteGroupOffsets: Object.fromEntries(
        retainedAutoPageNoteOffsets(model, elements, previous),
      ),
    },
  };
  } catch (error) {
    if (!(error instanceof LayoutResourceError)) throw error;
    return {valid: false, complete: false, limited: true, diagnostics: error.diagnostics, counts: {parts: 0}};
  }
}
const patchFields = [
  "x",
  "y",
  "width",
  "height",
  "points",
  "startBinding",
  "endBinding",
  "boundElements",
] as const satisfies readonly (keyof GeometryPatch["changes"])[];
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
function reconciliation(current: PresentationSnapshot, elements: readonly SceneElementView[]): PresentationReconciliation {
  const byId = new Map(current.elements.map((element) => [element.id, element]));
  const { geometry: splitGeometry } = splitElements(elements);
  const geometry: PresentationGeometry = { ...splitGeometry, parts: current.geometry.parts };
  const patches: GeometryPatch[] = [];
  for (const element of elements) {
    // Each repair operation preserves the incoming element identities.
    const before = byId.get(element.id)!;
    const changes: GeometryPatch["changes"] = {};
    for (const key of patchFields)
      if (!same(before[key], element[key])) Object.assign(changes, { [key]: element[key] });
    if (Object.keys(changes).length)
      patches.push({ elementId: element.id, changes });
  }
  const changed = patches.length > 0 || !same(geometry, current.geometry);
  return {
    status: changed ? "repaired" : "unchanged",
    patches,
    geometry: changed ? geometry : current.geometry,
    diagnostics: [],
  };
}
/** Transient viewer evidence is reset on scene installation. */
interface ReconcileOptions {
  restoreBoundEndpoints?: boolean;
  routeHistory?: Map<string, string>;
  gestureActive?: boolean;
}
export function reconcilePresentation(
  input: DrawSceneInput,
  previous: PresentationSnapshot,
  current: PresentationSnapshot,
  options: ReconcileOptions = {},
): PresentationReconciliation {
  const budget = createWorkBudget('inspection');
  let retainedAutoRoutes: PresentationGeometry["autoRoutes"];
  try {
  inspectSnapshotResources(previous, budget, '/previous'); inspectSnapshotResources(current, budget, '/current');
  const baseModel = drawingModel(input, {budget});
  const flatLegend = isSavedFlatLegendSnapshot(baseModel, previous);
  const flatPerson = !flatLegend && isSavedFlatPersonLegendSnapshot(baseModel, previous);
  const legacyBullets = isSavedLegacyBulletSnapshot(baseModel, previous);
  const model = {
    ...baseModel,
    ...(flatLegend ? { savedFlatLegendSamples: true } : {}),
    ...(flatPerson ? { savedFlatPersonLegend: true } : {}),
    ...(legacyBullets ? { savedLegacyBullets: true } : {}),
  };
  const diagnostics: SourceDiagnostic[] = [];
  const report = reportTo(diagnostics);
  inspectCatalog(model, current, report);
  inspectCatalog(model, previous, report);
  if (diagnostics.length) return {status: 'refused', patches: [], geometry: current.geometry, diagnostics};
  budget.charge('comparisons', (model.nodes.length + model.edges.length + (model.page?.notes?.length ?? 0))
    * (previous.elements.length + current.elements.length), '/inspection/repair');
  // Undo can restore an attached arrow's older route and label placement.
  // Catalog validation above still owns their shape and allowed element IDs.
  const arrowIds = new Set(previous.geometry.parts.filter(part => part.kind === 'edge' && part.role === 'arrow').map(part => part.elementId));
  const identityGeometry = ({autoRoutes, labelAnchors, ...geometry}: PresentationGeometry) => ({
    ...geometry,
    autoRoutes: Object.fromEntries(Object.entries(autoRoutes ?? {}).filter(([id]) => !arrowIds.has(id))),
    labelAnchors: Object.fromEntries(Object.entries(labelAnchors).filter(([id]) => !arrowIds.has(id))),
  });
  if (!same(identityGeometry(previous.geometry), identityGeometry(current.geometry)))
    report(
      "PRESENTATION_METADATA_CHANGED",
      null,
      "A geometry gesture cannot replace its saved metadata.",
    );
  if (diagnostics.length)
    return {
      status: "refused",
      patches: [],
      geometry: current.geometry,
      diagnostics,
    };
  const before = hydrateSnapshot(previous);
  model.handwritten = hasHandwrittenText(before.filter(element => element.part));
  if (model.template !== ARCHIMATE_PROFILE) model.cardHatches = cardHatchStyles(before, element => element.part, model.template);
  const previousById = new Map(
    previous.elements.map((element) => [element.id, element]),
  );
  const currentById = new Map(
    current.elements.map((element) => [element.id, element]),
  );
  const titleId = pageRoleElementId(model, 'title');
  const prevTitle = previousById.get(titleId), curTitle = currentById.get(titleId);
  const pageParts = pageSceneParts(model);
  inspectProtectedPageGroup(model, current.elements, pageParts, report);
  for (const [id, part] of protectedSceneParts(model)) {
    budget.charge('comparisons', 1, '/inspection/repair/page');
    const curEl = currentById.get(id), prevEl = previousById.get(id);
    if (curEl && !curEl.isDeleted && pageParts.has(id)) {
      inspectProtectedPagePart(part, curEl, report);
    }
    const hatched = inspectEditorialHatchPair(model, part, curEl, currentById, report);
    if (part.sample && !hatched && part.sample.fillStyle === 'hachure' && curEl?.fillStyle !== 'hachure') {
      report('LEGEND_SAMPLE_CHANGED', curEl, 'The sample must retain the diagonal card fill.');
    }
    if (part.sample?.type === 'arrow' && !matchesRelationSample(curEl, part.sample))
      report('LEGEND_SAMPLE_CHANGED', curEl, 'A repair cannot change the canonical relation sample.');
    if ((part.sample?.type === 'line' || part.sample?.type === 'ellipse') && !matchesLegendSilhouette(curEl, part.sample))
      report('LEGEND_SAMPLE_CHANGED', curEl, 'A repair cannot change the canonical legend silhouette.');
    if (part.sample?.type === 'rectangle' && !hatched) {
      if (!curEl || curEl.isDeleted
        || (['strokeColor', 'backgroundColor', 'strokeStyle', 'strokeWidth', 'opacity', 'startArrowhead', 'endArrowhead'] as const)
          .some(key => (curEl[key] ?? null) !== (part.sample![key] ?? null))) {
        report('LEGEND_SAMPLE_CHANGED', curEl, 'A repair cannot change the canonical legend sample.');
      }
    }
    if (part.mapped && part.role.startsWith('legend-')
      && prevEl && curEl && !prevEl.isDeleted && !curEl.isDeleted
      && prevTitle && curTitle && !prevTitle.isDeleted && !curTitle.isDeleted
      && (Math.abs((curEl.x - curTitle.x) - (prevEl.x - prevTitle.x)) > 0.25
        || Math.abs((curEl.y - curTitle.y) - (prevEl.y - prevTitle.y)) > 0.25
        || Math.abs(curEl.width! - prevEl.width!) > 0.25
        || Math.abs(curEl.height! - prevEl.height!) > 0.25)) {
      report('PAGE_PART_POSITION_CHANGED', curEl, 'Legend parts must move only with their complete page group.');
    }
  }
  for (const part of current.geometry.parts)
    if (["node", "edge"].includes(part.kind)) {
      const before = previousById.get(part.elementId)!,
        after = currentById.get(part.elementId)!;
      if (!same(before.groupIds ?? [], after.groupIds ?? []))
        report(
          part.kind === "node" ? "NODE_GROUP_CHANGED" : "EDGE_GROUP_CHANGED",
          after,
          "A geometry repair cannot change presentation group membership.",
        );
    }
  if (diagnostics.length)
    return {
      status: "refused",
      patches: [],
      geometry: current.geometry,
      diagnostics,
    };
  if (isDiagramPresentationProfile(model.presentationProfile)) {
    for (const edge of model.edges) if (edge.displayText) {
      const labelId = semanticElementId("edge", edge.id, "label");
      const label = currentById.get(labelId);
      if (label && !matchesRelationLabelMetrics(model, edge, label, { baselineLabel: previousById.get(labelId), budget })) {
        report(
          "EDGE_LABEL_GEOMETRY_CHANGED",
          label,
          "A live geometry repair must preserve the admitted relation-label metric width.",
        );
      }
    }
  }
  if (diagnostics.length)
    return {
      status: "refused",
      patches: [],
      geometry: current.geometry,
      diagnostics,
    };

  const rawIncoming = hydrateSnapshot(current),
    incoming = options.restoreBoundEndpoints
      ? restoreDiagramBoundEndpoints(model, before, rawIncoming, budget) : rawIncoming;
  if (!admitDiagramRepairGeometry(model, before, incoming, budget))
    report(
      "EDGE_DIRECTION_CHANGED",
      null,
      "Reversed endpoint association cannot be repaired.",
    );
  if (diagnostics.length)
    return {
      status: "refused",
      patches: [],
      geometry: current.geometry,
      diagnostics,
    };
  const retained: SceneElementView[] = retainDiagramRouteProvenance(model, before, incoming, budget);
  retainedAutoRoutes = Object.fromEntries(retained.filter((element, index) => element !== incoming[index] && !same(element.autoRoute, incoming[index].autoRoute))
    .map(element => [element.id, element.autoRoute!]));
  const endpoints = reconcileDiagramEndpoints(model, before, retained, budget, diagnostics, false, options.routeHistory, options.gestureActive);
  const bindings = reconcileDiagramBindings(model, before, endpoints, budget);
  const labels = reconcileDiagramLabels(before, bindings, budget, model);
  const notes = reconcileAutoPageNotes(model, before, labels);
  return {...reconciliation(current, notes), diagnostics};
  } catch (error) {
    if (error instanceof DrawSceneError && error.diagnostics?.length
      && error.diagnostics.every(diagnostic => diagnostic.code === 'DECLARED_ROUTE_OBSTRUCTED')) {
      return {status: 'refused', patches: [], geometry: current.geometry,
        ...(Object.keys(retainedAutoRoutes ?? {}).length ? {retainedAutoRoutes} : {}), diagnostics: error.diagnostics};
    }
    if (!(error instanceof LayoutResourceError)) throw error;
    return {status: 'refused', patches: [], geometry: current?.geometry, complete: false, limited: true, diagnostics: error.diagnostics};
  }
}
/** Label-only compatibility for existing native segment consumers; no document metadata or updater. */
export function reconcileLabelGeometry(
  previous: PresentationSnapshot | null | undefined,
  current: PresentationSnapshot,
): PresentationReconciliation {
  const budget = createWorkBudget('inspection');
  try {
  if (previous) inspectSnapshotResources(previous, budget, '/previous');
  inspectSnapshotResources(current, budget, '/current');
  budget.charge('comparisons', current.elements.length * current.elements.length, '/inspection/labels');
  return reconciliation(
    current,
    previous
      ? reconcileDiagramLabels(
          hydrateSnapshot(previous),
          hydrateSnapshot(current),
          budget,
        )
      : reanchorDiagramLabels(hydrateSnapshot(current), budget),
  );
  } catch (error) {
    if (error instanceof DrawSceneError && error.diagnostics.every(d => d.code === 'DECLARED_ROUTE_OBSTRUCTED'))
      return {status: 'refused', patches: [], geometry: current.geometry, diagnostics: error.diagnostics};
    if (!(error instanceof LayoutResourceError)) throw error;
    return {status: 'refused', patches: [], geometry: current?.geometry, complete: false, limited: true, diagnostics: error.diagnostics};
  }
}
export * as pageGeometry from "../presentation/page.js";
export * as areaGeometry from "../presentation/areas.js";
export {
  diagramRoute,
  relationLabelGeometry,
  selectRelationPair,
  edgeGroupId,
} from "../presentation/relationLabels.js";
/** Route direction and declared-shape check before a document owner permits repair. */
export function inspectRepairDirection(
  input: DrawSceneInput,
  previous: PresentationSnapshot,
  current: PresentationSnapshot,
  options: Pick<ReconcileOptions, "restoreBoundEndpoints"> = {},
): boolean {
  const budget = createWorkBudget('inspection');
  try {
    inspectSnapshotResources(previous, budget, '/previous'); inspectSnapshotResources(current, budget, '/current');
    const model = drawingModel(input, {budget});
    if (options.restoreBoundEndpoints) {
      const diagnostics: SourceDiagnostic[] = [], report = reportTo(diagnostics);
      inspectCatalog(model, previous, report); inspectCatalog(model, current, report);
      if (diagnostics.length) return false;
    }
    const before = hydrateSnapshot(previous), incoming = hydrateSnapshot(current);
    model.handwritten = hasHandwrittenText(before.filter(element => element.part));
    return admitDiagramRepairGeometry(model, before, options.restoreBoundEndpoints
      ? restoreDiagramBoundEndpoints(model, before, incoming, budget) : incoming, budget);
  } catch (error) {
    // A failed preflight must not stop the caller forwarding the incoming scene
    // to its diagnostic/Save gate. It makes no positive direction claim.
    if (error instanceof LayoutResourceError) return false;
    throw error;
  }
}

import { inspectC4Layout } from "../presentation/layoutMetrics.js";
export function inspectC4Geometry(input: DrawSceneInput, snapshot: PresentationSnapshot, options: {
  fitPolicy: Omit<FitPolicy, "maxSideDrop"> & { maxSideDrop?: number };
  labelBoxes?: ReadonlyMap<string, RouteBox> | null;
}) {
  const budget = createWorkBudget('inspection');
  try {
    // C4's owner retains the specific unsupported-node/edge diagnosis for
    // nonfinite world arithmetic; collection traversal is bounded first.
    inspectSnapshotResources(snapshot, budget, '/scene', {checkGeometry: false});
    return inspectC4Layout(input, hydrateSnapshot(snapshot), {...options, budget});
  } catch (error) {
    if (!(error instanceof LayoutResourceError)) throw error;
    return {complete: false, limited: true, metrics: {}, diagnostics: error.diagnostics, unsupported: ['resource-budget']};
  }
}

import { inspectLayout } from "../presentation/layoutDiagnostics.js";
export {
  boundTextBox,
  firstPointY,
  containsBox,
  supportedArrow,
  absolutePoints,
} from "../presentation/layoutDiagnostics.js";
export {
  sameGlyphPart,
  sameCardGlyphPart,
  sameKeyLabelAnchor,
} from "../presentation/glyphGeometry.js";
export function inspectSceneLayout(snapshot: PresentationSnapshot, options?: {
  ancestorPairs?: ReadonlySet<string>;
  edgeEndpoints?: ReadonlyMap<string, readonly string[]>;
}) {
  const budget = createWorkBudget('inspection');
  try {
    inspectSnapshotResources(snapshot, budget);
    return inspectLayout(hydrateSnapshot(snapshot), {...options, operationBudget: budget});
  } catch (error) {
    if (!(error instanceof LayoutResourceError)) throw error;
    return {complete: false, limited: true, counts: {}, readerCounts: {}, diagnostics: error.diagnostics, unsupported: ['resource-budget'], omittedDiagnostics: 0};
  }
}
