import { isModernProfile } from './profiles.js';
import { isRoleCardProfile } from './profiles.js';
import { editorialToneFor } from '../source/profiles.js';
import { SAVED_NARROW_EDITORIAL_CARD } from './cards/templates/editorial-v2.js';
import { handwrittenElement, matchesPresentationFont } from "../scene/handwritten.js";
import type { Box } from '../graph-layout/types.js';
import type { WorkBudget } from '../limits.js';
import type { DrawingModel, RelativeBox, SceneElementView } from '../scene/types.js';
import type { SourceDiagnostic, SourceLegend, SourceLegendItem } from '../source/types.js';
import type { ResolvedLayout } from './layout.js';
import type { GridLayout } from './gridLayout.js';
import type { ElementReporter, LegendSample, ProtectedPart, SizedElement } from './types.js';

type ModelId = Pick<DrawingModel, 'id'>;
type PageLayout = Pick<ResolvedLayout, 'boxes' | 'areas' | 'grid' | 'edgeRoutes'>;
type PageNote = NonNullable<DrawingModel['page']>['notes'][number];
type LegendRow = Omit<SourceLegendItem, 'id'>;
type ResolvedLegend = {
  mode: 'auto' | 'declared';
  title: string;
  position: 'bottom' | 'bottom-right';
  items: SourceLegendItem[];
  cardAnatomy?: SourceLegend['cardAnatomy'];
};
type LegendSamplePart = {
  partName: 'sample' | 'sample-cap' | 'sample-fold' | 'sample-head' | 'sample-torso';
  role: 'legend-sample' | 'legend-sample-cap' | 'legend-sample-fold' | 'legend-sample-head' | 'legend-sample-torso';
  offsetX: number;
  offsetY: number;
  spec: LegendSample;
};
type LegendSampleGroup = {
  swatchHeight: number;
  primary: LegendSamplePart;
  details: LegendSamplePart[];
};
type PageLayer = { areaElements: SizedElement[]; pageElements: SizedElement[] };
type PageBounds = { minX: number; minY: number; maxX: number; maxY: number };
type PageText = { id: string; subjectId: string; role: string; source: string; x: number; y: number; width: number;
  fontSize: number; groupId: string; align?: string; color?: string; fontFamily?: number; visible?: string };
type PageDiagnostic = SourceDiagnostic & { ids?: string[] };
type ElementIndex = ReadonlyMap<string, SceneElementView>;
type ElementList = readonly SceneElementView[];
type GroupOffset = Pick<RelativeBox, 'dx' | 'dy'>;
type AutoPageState = NonNullable<ReturnType<typeof autoPageNormalization>>;

import { effectiveRelationShape } from '../source/relationShapes.js';
import { presentationStyle } from './presentation.js';
import { diagramRouting } from './profiles.js';
import { createWorkBudget, requireWorkBudget, LayoutResourceError, DRAW_RESOURCE_LIMITS, resourceLimit } from '../limits.js';
const update = <T extends SceneElementView>(element: T, changes: Partial<SceneElementView>): T => ({...element,...changes});
import { stableSeed, semanticElementId } from './identity.js';
import { handwrittenTextWidth } from './cards/handwrittenMetrics.js';
import { wrapPresentationText, matchesNativeText, nativeTextWidth, renderedTextWidth, wrapNativeText } from './cards/text.js';
import { diagramLanguage, presentationLabels } from './cards/labels.js';
import { modelCardTemplate } from './cards/template.js';
import { nativeEdgeStyle, nativeNodeStyle, resolveNativePresentation, roleLegendLabel } from './nativePresentation.js';
import { relationPresentation, C4_REFERENCE_PROFILE, EDITORIAL_V2_PROFILE, EDITORIAL_V5_PROFILE, isDiagramPresentationProfile } from '../presentation/profiles.js';
import { areaElementId, areaGroupId, areaSceneParts, areaStyle, canonicalAutoAreaGeometries, createAreaSkeleton } from './areas.js';
import { nodeSize } from './layout.js';
import { resolveGridLayout } from './gridLayout.js';
import { RouteGeometryError, measureRoute, segmentEntersBox } from './routeGeometry.js';
import { paintedTextObstacle } from './layoutDiagnostics.js';
import { compileLayoutHints } from './layoutHints.js';
import { mainPathExtent } from './autoLayout/shared.js';

export const pageGroupId = (model: ModelId) => `lm:page:${encodeURIComponent(model.id)}:group`;
export const pageRoleElementId = (model: ModelId, role: string) => `lm:page:${encodeURIComponent(model.id)}:role:${encodeURIComponent(role)}`;
export const pageNoteElementId = (model: ModelId, id: string) => `lm:page:${encodeURIComponent(model.id)}:note:${encodeURIComponent(id)}`;
export const pageLegendElementId = (model: ModelId, id: string, part: string) => `lm:page:${encodeURIComponent(model.id)}:legend:${encodeURIComponent(id)}:${encodeURIComponent(part)}`;

const pageMapping = (_input: ModelId, subjectId: string, role: string) => ({kind:'page' as const,subjectId,role});
const textHeight = (text: string, fontSize: number) => text.split('\n').length * fontSize * 1.25;
const box = (element: SceneElementView): Box => ({ x: element.x, y: element.y, width: element.width!, height: element.height! });
const titleFontSize = (model: DrawingModel) => model.presentationProfile === C4_REFERENCE_PROFILE ? 31 : 40;
const pageHeaderSpecs = (model: DrawingModel) => [
  ...(model.page!.eyebrow ? [{ role: 'eyebrow', source: model.page!.eyebrow, size: 12, gap: 8, color: '#5A6580' }] : []),
  { role: 'title', source: model.page!.title, size: titleFontSize(model), gap: model.page!.question ? 8 : 0, color: isModernProfile(model.presentationProfile) ? '#172C32' : '#2D3142' },
  ...(model.page!.question ? [{ role: 'question', source: model.page!.question, size: 18, gap: 0, color: '#4F5D75' }] : []),
];
const canonicalAutoPageWidth = (model: DrawingModel, budget: WorkBudget) => {
  const template = modelCardTemplate(model), sizes = new Map(model.nodes.map(node => [node.id,
    nodeSize(node, model.layout?.family ?? 'semantic', false, template)]));
  const compiled = compileLayoutHints(model, budget), alignments = compiled.alignments ?? [];
  // A declared main path bounds the reading axis: off-path cards stay between its ends.
  if (model.layout?.direction === 'LR' && compiled.mainPath)
    return Math.max(640, mainPathExtent(model, sizes, budget)!, ...[...canonicalAutoAreaGeometries(model).values()].map(area => area.width));
  if (model.layout?.direction !== 'LR') {
    const rows = alignments.filter(item => item.axis === 'row').map(item => item.ids.reduce((sum, id) => sum + sizes.get(id)!.width, 0)
      + Math.max(0, item.ids.length - 1) * 128);
    return Math.max(640, ...rows, ...[...canonicalAutoAreaGeometries(model).values()].map(area => area.width));
  }
  const parent = new Map(model.nodes.map(node => [node.id, node.id]));
  const find = (id: string): string => {
    if (parent.get(id) !== id) parent.set(id, find(parent.get(id)!));
    return parent.get(id)!;
  };
  const union = (left: string, right: string) => { const a = find(left), b = find(right); if (a !== b) parent.set(b, a); };
  for (const item of alignments.filter(item => item.axis === 'column')) for (const id of item.ids.slice(1)) union(item.ids[0], id);
  const groups = new Map<string, string[]>();
  for (const node of model.nodes) {
    const root = find(node.id);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root)!.push(node.id);
  }
  const extent = new Map([...groups].map(([root, ids]) => [root, Math.max(...ids.map(id => sizes.get(id)!.width))]));
  const adjacency = new Map([...groups.keys()].map(id => [id, new Set<string>()])), indegree = new Map([...groups.keys()].map(id => [id, 0]));
  for (const edge of model.edges) {
    const from = find(edge.from), to = find(edge.to);
    if (from === to || adjacency.get(from)!.has(to)) continue;
    adjacency.get(from)!.add(to); indegree.set(to, indegree.get(to)! + 1);
  }
  const ready = [...groups.keys()].filter(id => indegree.get(id) === 0), processed = new Set();
  for (let cursor = 0; cursor < ready.length; cursor += 1) {
    const current = ready[cursor]; processed.add(current);
    for (const next of adjacency.get(current)!) {
      indegree.set(next, indegree.get(next)! - 1);
      if (indegree.get(next) === 0) ready.push(next);
    }
  }
  const constraints: [string, string, number][] = [];
  for (const [from, targets] of adjacency) if (processed.has(from)) for (const to of targets) {
    if (processed.has(to)) constraints.push([from, to, 150]);
  }
  for (const item of alignments.filter(item => item.axis === 'row')) for (let index = 1; index < item.ids.length; index += 1) {
    const from = find(item.ids[index - 1]), to = find(item.ids[index]);
    if (from !== to) constraints.push([from, to, 48]);
  }
  const centers = new Map([...groups.keys()].map(id => [id, 0]));
  for (let pass = 0; pass < groups.size; pass += 1) for (const [from, to, gap] of constraints) {
    centers.set(to, Math.max(centers.get(to)!, centers.get(from)! + extent.get(from)! / 2 + gap + extent.get(to)! / 2));
  }
  return Math.max(640, Math.max(...[...groups.keys()].map(id => centers.get(id)! + extent.get(id)! / 2))
    - Math.min(...[...groups.keys()].map(id => centers.get(id)! - extent.get(id)! / 2)));
};

function textElement(model: DrawingModel, { id, subjectId, role, source, x, y, width, fontSize, groupId, align = 'left', color = '#2D3142', fontFamily = 2, visible }: PageText): SizedElement {
  const text = visible ?? wrapPresentationText(model, source, width, fontSize);
  return {
    id, seed: stableSeed(id), part: pageMapping(model, subjectId, role), groupIds: [groupId], type: 'text',
    x, y, width, height: textHeight(text, fontSize), text, originalText: source,
    fontSize, fontFamily, lineHeight: 1.25, textAlign: align, verticalAlign: 'top',
    strokeColor: color, backgroundColor: 'transparent', fillStyle: 'solid',
    strokeWidth: 1, strokeStyle: 'solid', roughness: 0, opacity: 100,
  };
}

function graphBounds(layout: PageLayout): PageBounds {
  const boxes = [...layout.boxes.values()];
  return {
    minX: Math.min(...boxes.map(value => value.x)), minY: Math.min(...boxes.map(value => value.y)),
    maxX: Math.max(...boxes.map(value => value.x + value.width)), maxY: Math.max(...boxes.map(value => value.y + value.height)),
  };
}

const legendPath = '/page/legend/items';
function sampleOwnerIndex(model: DrawingModel, budget?: WorkBudget) {
  budget?.list(model.nodes.length, '/nodes');
  budget?.list(model.edges.length, '/edges');
  budget?.list(model.layout?.areas?.length ?? 0, '/layout/areas');
  const entries = model.nodes.length + model.edges.length + (model.layout?.areas?.length ?? 0);
  budget?.charge('comparisons', entries, legendPath);
  budget?.charge('values', entries * 2, legendPath);
  return {
    node: new Map(model.nodes.map(owner => [owner.id, owner])),
    relation: new Map(model.edges.map(owner => [owner.id, owner])),
    area: new Map((model.layout?.areas ?? []).map(owner => [owner.id, owner])),
  };
}

// Compare the canonical sample that is painted, never its semantic role or placement.
function partTreatment(sample: LegendSample) {
  const color = (value: string | undefined) => {
    const normalized = (value ?? 'transparent').toLowerCase();
    return /^#[0-9a-f]{3}$/.test(normalized)
      ? '#' + [...normalized.slice(1)].map(digit => digit + digit).join('') : normalized;
  };
  const stroke = color(sample.strokeColor), fill = color(sample.backgroundColor);
  const stroked = stroke !== 'transparent' && sample.strokeWidth > 0, filled = fill !== 'transparent';
  if (sample.opacity === 0 || !stroked && !filled) return 'invisible';
  const linear = sample.type === 'arrow' || sample.type === 'line';
  // Excalidraw 0.18.1 caps a rectangle's radius at a quarter of its shorter side.
  const radius = sample.type === 'rectangle' && sample.roundness
    ? Math.min(Math.min(sample.width!, sample.height!) * 0.25,
      sample.roundness.type === 3 ? sample.roundness.value ?? 32 : Infinity) : 0;
  return JSON.stringify([
    sample.type, sample.width!, sample.height!, linear ? sample.points : null,
    linear ? Boolean(sample.roundness && sample.points!.length > 2) : radius,
    stroked ? [stroke, sample.strokeWidth, sample.strokeStyle ?? 'solid'] : null,
    filled ? [fill, sample.fillStyle ?? 'solid'] : null,
    sample.roughness ?? 0, sample.opacity ?? 100,
    linear && stroked ? [sample.startArrowhead ?? null, sample.endArrowhead ?? null] : null,
  ]);
}

function sampleTreatment(model: DrawingModel, item: LegendRow, owners: ReturnType<typeof sampleOwnerIndex>) {
  const { primary, details } = sampleParts(model, item, owners, false);
  if (!details.length) return partTreatment(primary.spec);
  return JSON.stringify([
    partTreatment(primary.spec),
    ...details.map(detail => [detail.partName, detail.offsetX, detail.offsetY, partTreatment(detail.spec)]),
  ]);
}

const sampleOwner = (item: LegendRow) => Object.entries(item.sample).map(([kind, id]) => `${kind}:${id}`).join(', ');

function usedLegendItems(model: DrawingModel): LegendRow[] {
  const template = modelCardTemplate(model);
  return [
    ...model.nodes.map(node => ({
      label: isRoleCardProfile(template.id) ? roleLegendLabel(node, template, resolveNativePresentation(node, { template }))
        : [node.technical?.external === true ? 'External' : '',
        editorialToneFor(model.layout?.presentation?.nodeTones, node.id) ?? (model.layout?.presentation?.accent === node.id ? 'accent' : ''),
        node.technical?.type ?? node.kind, node.status === 'current' ? '' : node.status].filter(Boolean).join(' '),
      sample: { node: node.id },
    })),
    ...model.edges.map(edge => {
      const choice = relationPresentation(model, edge.id), shape = effectiveRelationShape(choice, diagramRouting(model));
      return { label: `${choice.line} ${choice.colour}${['straight', 'curved'].includes(shape) ? ' ' + shape : ''} relation`,
        sample: { relation: edge.id } };
    }),
    ...(model.layout?.areas ?? []).map(area => ({ label: `${area.style} boundary`, sample: { area: area.id } })),
  ];
}

export function resolvedLegend(model: DrawingModel) {
  return resolveLegend(model);
}

/** Keep authored titles intact and explain only the status cues that occur on this page. */
function claimLines(model: DrawingModel): string[] {
  if (!isRoleCardProfile(model.presentationProfile)) return [];
  const { claims } = presentationLabels(diagramLanguage(model), model.presentationProfile);
  return [
    model.nodes.some(node => node.technical.external && node.status === 'current') && claims.current,
    model.nodes.some(node => node.status === 'proposed') && claims.proposed,
    model.nodes.some(node => node.status === 'unknown') && claims.unknown,
  ].filter((line): line is string => Boolean(line));
}

function legendFont(model: DrawingModel) {
  return model.presentationProfile === C4_REFERENCE_PROFILE || isRoleCardProfile(model.presentationProfile) ? 2 : 3;
}

function legendTextMeasure(model: DrawingModel) {
  const fontFamily = model.handwritten ? 5 : legendFont(model);
  const typography = model.presentationProfile === EDITORIAL_V5_PROFILE;
  const legacyBullets = Boolean(model.savedLegacyBullets);
  return (text: string, size: number) => renderedTextWidth(text, size, fontFamily, { typography, legacyBullets });
}

function legendHeading(model: DrawingModel, title: string) {
  return [title, ...claimLines(model)].join('\n');
}

function resolveLegend(model: DrawingModel, owners?: ReturnType<typeof sampleOwnerIndex>): ResolvedLegend | null {
  const legend = model.page?.legend;
  if (legend === false || legend === undefined) return null;
  const title = legend.title ?? (isRoleCardProfile(model.presentationProfile) && diagramLanguage(model) === 'ru' ? 'Обозначения' : 'Legend');
  if (legend.mode === 'declared') return { ...legend, title, position: legend.position ?? 'bottom', items: legend.items ?? [] };
  owners ??= sampleOwnerIndex(model);
  const items: SourceLegendItem[] = [], treatments = new Set<string>();
  for (const item of usedLegendItems(model)) {
    const key = sampleTreatment(model, item, owners);
    if (treatments.has(key)) continue;
    treatments.add(key);
    items.push({ id: `${Object.keys(item.sample)[0]}-${items.length + 1}`, ...item });
  }
  return {
    mode: 'auto',
    title,
    position: legend.position ?? 'bottom',
    items,
    ...(legend.cardAnatomy !== undefined ? { cardAnatomy: legend.cardAnatomy } : {}),
  };
}

// Count collision groups before materializing diagnostics; preserve first-row order.
function groupLegendItems(items: SourceLegendItem[], keys: string[], extraDiagnostics: number, budget: WorkBudget) {
  budget.charge('comparisons', items.length, legendPath);
  budget.charge('values', items.length * 2, legendPath);
  const groups = new Map<string, Map<string, SourceLegendItem>>();
  let collisions = 0;
  for (let index = 0; index < items.length; index += 1) {
    const key = keys[index], item = items[index];
    if (!groups.has(key)) groups.set(key, new Map());
    const group = groups.get(key)!;
    if (group.size === 1 && !group.has(item.id)) collisions += 1;
    group.set(item.id, item);
  }
  if (collisions + extraDiagnostics > DRAW_RESOURCE_LIMITS.diagnostics)
    resourceLimit(legendPath, 'Legend diagnostics exceeded the operation budget.');
  budget.charge('comparisons', groups.size, legendPath);
  budget.charge('values', groups.size, legendPath);
  return [...groups.values()].filter(group => group.size > 1);
}

/** Direct calls own a fresh budget; the second argument is internal forwarding only. */
export function legendStyleDiagnostics(model: DrawingModel, _internalOptions?: { budget?: WorkBudget }): PageDiagnostic[] {
  const internal = _internalOptions ?? {};
  const budget = internal.budget === undefined ? createWorkBudget() : requireWorkBudget(internal.budget);
  const legend = model.page?.legend;
  if (!legend || legend.mode !== 'declared') return [];
  const items = legend.items ?? [];
  budget.list(items.length, legendPath);
  const owners = sampleOwnerIndex(model, budget);
  const usedCount = model.nodes.length + model.edges.length + (model.layout?.areas?.length ?? 0);
  budget.charge('comparisons', items.length + usedCount, legendPath);
  budget.charge('values', items.length + usedCount, legendPath);
  const treatments = items.map(item => sampleTreatment(model, item, owners));
  const covered = new Set(treatments), missing = new Map<string, string>();
  for (const item of usedLegendItems(model)) {
    const key = sampleTreatment(model, item, owners);
    if (!covered.has(key) && !missing.has(key)) missing.set(key, sampleOwner(item));
  }
  const groups = groupLegendItems(items, treatments, missing.size ? 1 : 0, budget);
  const diagnostics: PageDiagnostic[] = [];
  for (const group of groups) {
    const rows = [...group.values()];
    const description = rows.map(item => `${JSON.stringify(item.id)} (${JSON.stringify(item.label)}, ${sampleOwner(item)})`).join(', ');
    diagnostics.push({ code: 'LEGEND_SAMPLE_COLLISION', severity: 'error', path: legendPath,
      ids: rows.map(item => item.id),
      message: `Declared legend items ${description} have identical visual samples. Merge them into one shared legend item or explicitly change the owner's visual styling in the source.` });
  }
  if (missing.size) diagnostics.push({ code: 'LEGEND_STYLE_MISSING', severity: 'warning', path: legendPath,
    ids: [...missing.values()], message: `Declared legend omits ${missing.size} used visual treatment${missing.size === 1 ? '' : 's'}.` });
  return diagnostics;
}

const ANATOMY_FRAME_STYLE = {
  strokeColor: '#8B97A8',
  backgroundColor: '#FFFFFF',
  fillStyle: 'solid',
  strokeWidth: 1.2,
  strokeStyle: 'solid' as const,
  roughness: 0,
  opacity: 100,
  roundness: { type: 3 as const, value: 6 },
};

function resolveCardAnatomy(model: DrawingModel, legend: ResolvedLegend) {
  if (!legend.cardAnatomy) return null;
  const ru = diagramLanguage(model) === 'ru';
  const profile = model.presentationProfile;
  const custom = typeof legend.cardAnatomy === 'object' ? legend.cardAnatomy : undefined;
  const defaultTitle = ru ? 'Структура карточки' : 'Card anatomy';
  const defaultSlots = profile === C4_REFERENCE_PROFILE
    ? (ru ? ['«роль»', 'Название', '[Технология]', 'Ответственность / суть'] : ['«role»', 'Title', '[Technology]', 'Essence / responsibility'])
    : profile === 'c4-modern-v1' || profile === 'c4-modern-v2'
      ? (ru ? ['Название', '[Роль: Технология]', 'Ответственность / суть'] : ['Title', '[Role: Technology]', 'Essence / responsibility'])
      : profile === 'task-card-v1'
        ? (ru ? ['ID · Статус', 'Название задачи', 'Суть · На выходе'] : ['ID · Status', 'Task title', 'Essence · Outcome'])
        : (ru ? ['Название', '[Роль / Технология]', 'Суть / ответственность'] : ['Title', '[Role / Tech]', 'Essence / responsibility']);
  const titleSlotIndex = custom?.slots ? 0 : profile === C4_REFERENCE_PROFILE || profile === 'task-card-v1' ? 1 : 0;
  const hasExternal = isRoleCardProfile(profile) && model.nodes.some(node => node.technical?.external === true);
  const hasProposed = model.nodes.some(node => node.status === 'proposed');
  const hasUnknown = model.nodes.some(node => node.status === 'unknown');
  const defaultNote = ru
    ? (hasExternal && hasProposed
      ? 'Штриховая рамка — внешний участник или предложение (proposed)'
      : hasExternal
        ? 'Штриховая рамка — внешний участник'
        : hasUnknown && hasProposed
          ? 'Штриховая рамка — предложение (proposed) · пунктир — неизвестно'
          : hasUnknown
            ? 'Пунктирная рамка — статус неизвестен (unknown)'
            : 'Штриховая рамка — статус proposed (предложение)')
    : (hasExternal && hasProposed
      ? 'Dashed border = external role or proposed claim'
      : hasExternal
        ? 'Dashed border = external role'
        : hasUnknown && hasProposed
          ? 'Dashed border = proposed · dotted = unknown'
          : hasUnknown
            ? 'Dotted border = unknown claim'
            : 'Dashed border = proposed status');
  return {
    title: custom?.title ?? defaultTitle,
    slots: custom?.slots ?? defaultSlots,
    titleSlotIndex,
    note: custom?.note ?? defaultNote,
  };
}

function sampleParts(model: DrawingModel, item: LegendRow, owners: ReturnType<typeof sampleOwnerIndex>, styled = true): LegendSampleGroup {
  if (item.sample.node) {
    const node = owners.node.get(item.sample.node)!;
    const template = modelCardTemplate(model), resolved = resolveNativePresentation(node, { template });
    const style = nativeNodeStyle(node, { template });
    const basePaint = {
      ...presentationStyle(node.status),
      strokeWidth: model.presentationProfile === C4_REFERENCE_PROFILE ? 1.4 : 1.2,
      roughness: 0,
      opacity: 100,
      ...style,
      ...(style.strokeColor === 'transparent' && style.backgroundColor === 'transparent'
        ? { strokeColor: resolved.palette.stroke, backgroundColor: resolved.palette.fill } : {}),
    };
    const hatch = model.cardHatches?.get(node.id) ?? model.hatchedNodes?.has(node.id);
    const applyHatch = (spec: LegendSample): LegendSample =>
      styled && model.presentationProfile !== 'archimate-application-v1' && hatch
        ? handwrittenElement(spec, hatch) : spec;
    const w = 34, h = 22;
    if (model.savedFlatLegendSamples) {
      return {
        swatchHeight: h,
        primary: {
          partName: 'sample', role: 'legend-sample', offsetX: 0, offsetY: 0,
          spec: applyHatch({ type: 'rectangle', width: w, height: h, ...basePaint }),
        },
        details: [],
      };
    }
    if (resolved.body === 'hexagon') {
      const cut = 6;
      return {
        swatchHeight: h,
        primary: {
          partName: 'sample', role: 'legend-sample', offsetX: cut, offsetY: 0,
          spec: applyHatch({
            ...basePaint, type: 'line', width: w, height: h,
            points: [[0, 0], [w - 2 * cut, 0], [w - cut, h / 2], [w - 2 * cut, h], [0, h], [-cut, h / 2], [0, 0]],
            roundness: null, startArrowhead: null, endArrowhead: null,
          }),
        },
        details: [],
      };
    }
    if (resolved.body === 'cylinder') {
      const cap = 6, r = cap / 2;
      const arc = Array.from({ length: 17 }, (_, i) => {
        const a = Math.PI - i * Math.PI / 16;
        return [w / 2 + w / 2 * Math.cos(a), h - r + r * Math.sin(a)];
      });
      return {
        swatchHeight: h,
        primary: {
          partName: 'sample', role: 'legend-sample', offsetX: 0, offsetY: r,
          spec: applyHatch({
            ...basePaint, type: 'line', width: w, height: h - r,
            points: [[0, 0], ...arc.map(([px, py]) => [px, py - r]), [w, 0], [0, 0]],
            roundness: null, startArrowhead: null, endArrowhead: null,
          }),
        },
        details: [{
          partName: 'sample-cap', role: 'legend-sample-cap', offsetX: 0, offsetY: 0,
          spec: applyHatch({
            ...basePaint, type: 'ellipse', width: w, height: cap, roundness: null,
            ...(isRoleCardProfile(template.id) ? { backgroundColor: resolved.palette.panel } : {}),
          }),
        }],
      };
    }
    if (resolved.body === 'document') {
      const fold = 8, inset = 5;
      return {
        swatchHeight: h,
        primary: {
          partName: 'sample', role: 'legend-sample', offsetX: 0, offsetY: 0,
          spec: applyHatch({
            ...basePaint, type: 'line', width: w, height: h,
            points: [[0, 0], [w - fold, 0], [w, fold], [w, h], [0, h], [0, 0]],
            roundness: null, startArrowhead: null, endArrowhead: null,
          }),
        },
        details: [{
          partName: 'sample-fold', role: 'legend-sample-fold', offsetX: w - fold, offsetY: 3,
          spec: {
            ...basePaint, type: 'line', width: inset, height: inset,
            points: [[0, 0], [0, inset], [inset, inset]],
            backgroundColor: 'transparent', fillStyle: 'solid', roughness: 0,
            roundness: null, startArrowhead: null, endArrowhead: null,
          },
        }],
      };
    }
    if (model.presentationProfile === C4_REFERENCE_PROFILE && resolved.glyph === 'person' && !model.savedFlatPersonLegend) {
      const inkPaint = {
        strokeColor: resolved.palette.ink,
        backgroundColor: resolved.palette.ink,
        fillStyle: 'solid',
        strokeWidth: 1,
        strokeStyle: 'solid' as const,
        roughness: 0,
        opacity: 100,
        roundness: null,
        startArrowhead: null,
        endArrowhead: null,
      };
      return {
        swatchHeight: h,
        primary: {
          partName: 'sample', role: 'legend-sample', offsetX: 0, offsetY: 0,
          spec: applyHatch({ type: 'rectangle', width: w, height: h, ...basePaint }),
        },
        details: [
          {
            partName: 'sample-head', role: 'legend-sample-head', offsetX: 14, offsetY: 3,
            spec: { type: 'ellipse', width: 6, height: 6, ...inkPaint },
          },
          {
            partName: 'sample-torso', role: 'legend-sample-torso', offsetX: 17, offsetY: 11,
            spec: {
              type: 'line', width: 14, height: 8,
              points: [[0, 0], [3, 0.5], [5.5, 2], [7, 5], [7, 8], [-7, 8], [-7, 5], [-5.5, 2], [-3, 0.5], [0, 0]],
              ...inkPaint,
            },
          },
        ],
      };
    }
    return {
      swatchHeight: h,
      primary: {
        partName: 'sample', role: 'legend-sample', offsetX: 0, offsetY: 0,
        spec: applyHatch({ type: 'rectangle', width: w, height: h, ...basePaint }),
      },
      details: [],
    };
  }
  if (item.sample.relation) {
    const edge = owners.relation.get(item.sample.relation)!;
    const curved = effectiveRelationShape(relationPresentation(model, edge.id), diagramRouting(model)) === 'curved';
    const spec: LegendSample = {
      type: 'arrow', width: 42, height: curved ? 10 : 0,
      points: curved ? [[0, 0], [21, 10], [42, 0]] : [[0, 0], [42, 0]],
      roundness: curved ? { type: 2 } : null,
      backgroundColor: 'transparent', fillStyle: 'solid', roughness: 0, opacity: 100,
      ...nativeEdgeStyle(edge, model),
    };
    return { swatchHeight: spec.height || 2, primary: { partName: 'sample', role: 'legend-sample', offsetX: 0, offsetY: 0, spec }, details: [] };
  }
  const area = owners.area.get(item.sample.area!)!;
  const spec: LegendSample = { type: 'rectangle', width: 34, height: 22, ...areaStyle(model, area) };
  return { swatchHeight: 22, primary: { partName: 'sample', role: 'legend-sample', offsetX: 0, offsetY: 0, spec }, details: [] };
}

/** Canonical relation samples are signatures, not editable main routes. */
export function matchesRelationSample(element: SceneElementView | undefined | null, sample: LegendSample) {
  return element?.type === 'arrow' && element.angle === 0 && !element.elbowed
    && (['width', 'height'] as const).every(key => Number.isFinite(element[key]) && Math.abs(element[key]! - sample[key]) <= 0.01)
    && (['strokeColor', 'backgroundColor', 'strokeStyle', 'strokeWidth', 'opacity', 'startArrowhead', 'endArrowhead', 'roughness'] as const).every(key => (element[key] ?? null) === (sample[key] ?? null))
    && (element.roundness?.type ?? null) === (sample.roundness?.type ?? null)
    && Array.isArray(element.points) && element.points.length === sample.points!.length
    && sample.points!.every((expected, index) => {
      const point = element.points![index];
      return Object.hasOwn(element.points!, index) && Array.isArray(point) && point.length === 2
        && [0,1].every(axis => Number.isFinite(point[axis]) && Math.abs(point[axis] - expected[axis]) <= 0.01);
    });
}

export function matchesLegendSilhouette(element: SceneElementView | undefined | null, sample: LegendSample) {
  if (!element || element.type !== sample.type || element.angle !== 0 || element.elbowed) return false;
  if (!(['width', 'height'] as const).every(key => Number.isFinite(element[key]) && Math.abs(element[key]! - sample[key]) <= 0.01)) return false;
  if (!(['strokeColor', 'backgroundColor', 'strokeStyle', 'strokeWidth', 'opacity', 'startArrowhead', 'endArrowhead', 'roughness'] as const)
    .every(key => (element[key] ?? null) === (sample[key] ?? null))) return false;
  if (sample.type === 'ellipse') return true;
  return (element.roundness?.type ?? null) === (sample.roundness?.type ?? null)
    && Array.isArray(element.points) && Array.isArray(sample.points) && element.points.length === sample.points.length
    && sample.points.every((expected, index) => {
      const point = element.points![index];
      return Object.hasOwn(element.points!, index) && Array.isArray(point) && point.length === 2
        && [0, 1].every(axis => Number.isFinite(point[axis]) && Math.abs(point[axis] - expected[axis]) <= 0.01);
    });
}

function legendLayout(model: DrawingModel) {
  const owners = sampleOwnerIndex(model), legend = resolveLegend(model, owners);
  if (!legend) return null;
  const rows = legend.items.map(item => {
    const label = wrapPresentationText(model, item.label, 280, 13), parts = sampleParts(model, item, owners);
    return { item, label, parts, height: Math.max(parts.swatchHeight || 2, textHeight(label, 13)) };
  });
  const measure = model.handwritten ? handwrittenTextWidth : nativeTextWidth;
  const anatomyMeasure = legendTextMeasure(model);
  const claimWidths = claimLines(model).map(line => measure(line, 14) + 16);
  const anatomySpec = resolveCardAnatomy(model, legend);
  const anatomyMinWidth = anatomySpec ? Math.min(360, Math.max(240,
    Math.ceil(anatomyMeasure(anatomySpec.title, 13)) + 24,
    ...anatomySpec.slots.map((slot, index) => Math.ceil(anatomyMeasure(slot, index === anatomySpec.titleSlotIndex ? 14 : 12)) + 48),
    ...(anatomySpec.note ? [Math.ceil(anatomyMeasure(anatomySpec.note, 12)) + 24] : []),
  )) : 0;
  const width = Math.max(220, anatomyMinWidth, ...claimWidths, ...rows.map(row => 58 + Math.min(280,
    Math.max(...row.label.split('\n').map(line => model.handwritten ? handwrittenTextWidth(line, 13) : line.length * 8)))));
  const anatomy = anatomySpec ? (() => {
    const frameWidth = Math.min(width, 320), slotWidth = frameWidth - 24;
    const wrapOptions = model.savedLegacyBullets ? { legacyBullets: true } : undefined;
    const heading = wrapNativeText(anatomySpec.title, Math.max(120, width - 20), 13, anatomyMeasure, wrapOptions);
    const slots = anatomySpec.slots.map((slot, index) => {
      const fontSize = index === anatomySpec.titleSlotIndex ? 14 : 12;
      const text = wrapNativeText(slot, Math.max(120, slotWidth - 16), fontSize, anatomyMeasure, wrapOptions);
      return { source: slot, text, fontSize, height: textHeight(text, fontSize) };
    });
    const frameHeight = 20 + slots.reduce((sum, slot, index) => sum + slot.height + (index ? 4 : 0), 0);
    const note = anatomySpec.note ? wrapNativeText(anatomySpec.note, Math.max(120, width - 20), 12, anatomyMeasure, wrapOptions) : undefined;
    return {
      headingSource: anatomySpec.title, heading, headingHeight: textHeight(heading, 13),
      frameWidth, frameHeight, slotWidth, slots, titleSlotIndex: anatomySpec.titleSlotIndex,
      noteSource: anatomySpec.note, note, noteHeight: note ? textHeight(note, 12) : 0,
    };
  })() : null;
  return { legend, rows, width, anatomy };
}

/** Expose legend and card-anatomy frame dimensions for saved-scene compatibility checks. */
export function legendMeasuredDimensions(model: DrawingModel) {
  const measured = legendLayout(model);
  if (!measured) return null;
  return {
    titleId: pageLegendElementId(model, 'title', 'title'),
    width: measured.width,
    anatomyFrameId: measured.anatomy ? pageLegendElementId(model, 'anatomy', 'frame') : undefined,
    anatomyFrameWidth: measured.anatomy?.frameWidth,
    anatomyFrameHeight: measured.anatomy?.frameHeight,
    anatomyHeadingId: measured.anatomy ? pageLegendElementId(model, 'anatomy', 'heading') : undefined,
    anatomyHeadingText: measured.anatomy?.heading,
    anatomyHeadingHeight: measured.anatomy?.headingHeight,
    anatomyNoteId: measured.anatomy?.note ? pageLegendElementId(model, 'anatomy', 'note') : undefined,
    anatomyNoteText: measured.anatomy?.note,
    anatomyNoteHeight: measured.anatomy?.noteHeight,
    anatomySlots: measured.anatomy?.slots.map((slot, index) => ({
      id: pageLegendElementId(model, 'anatomy', `slot-${index}`),
      text: slot.text,
      height: slot.height,
    })) ?? [],
    rows: measured.rows.map(row => ({
      id: pageLegendElementId(model, row.item.id, 'label'),
      text: row.label,
      height: textHeight(row.label, 13),
    })),
  };
}

export function legendElementIds(model: DrawingModel) {
  const owners = sampleOwnerIndex(model), legend = resolveLegend(model, owners);
  if (!legend) return [];
  const ids = [pageLegendElementId(model, 'title', 'title')];
  for (const item of legend.items) {
    const parts = sampleParts(model, item, owners, false);
    ids.push(pageLegendElementId(model, item.id, parts.primary.partName));
    for (const detail of parts.details) ids.push(pageLegendElementId(model, item.id, detail.partName));
    ids.push(pageLegendElementId(model, item.id, 'label'));
  }
  const anatomy = resolveCardAnatomy(model, legend);
  if (anatomy) {
    ids.push(pageLegendElementId(model, 'anatomy', 'heading'), pageLegendElementId(model, 'anatomy', 'frame'));
    for (let index = 0; index < anatomy.slots.length; index += 1) {
      ids.push(pageLegendElementId(model, 'anatomy', `slot-${index}`));
    }
    if (anatomy.note) ids.push(pageLegendElementId(model, 'anatomy', 'note'));
  }
  return ids;
}

function placePageNotes(model: DrawingModel, layout: PageLayout, bounds: PageBounds) {
  const elements = [], boxes = new Map<string, Box>(), pageGroup = pageGroupId(model);
  let bottom = bounds.maxY + 24;
  for (const note of model.page?.notes ?? []) {
    const cell = layout.grid?.noteCells.get(note.id), owner = note.area ? areaGroupId(model, note.area) : pageGroup;
    let x, y, width, visible;
    if (cell) ({ x, y, width, text: visible } = cell);
    else if (note.below) {
      const target = layout.boxes.get(note.below)!; x = target.x; y = target.y + target.height! + 12; width = target.width!;
    } else { x = bounds.minX; y = bottom; width = Math.max(640, bounds.maxX - bounds.minX); }
    const element = textElement(model, { id: pageNoteElementId(model, note.id), subjectId: `note:${note.id}`, role: 'note',
      source: note.text, x, y, width, fontSize: 14, groupId: owner, visible,
      color: note.tone === 'aside' ? '#5A6580' : '#4F5D75' });
    elements.push(element); boxes.set(note.id, box(element));
    if (!cell && !note.below) bottom = element.y + element.height! + 12;
  }
  return { elements, boxes, bottom };
}

function headerElements(model: DrawingModel, bounds: PageBounds, budget: WorkBudget) {
  const c4 = model.presentationProfile === C4_REFERENCE_PROFILE;
  const width = Math.max(640, bounds.maxX - bounds.minX, model.layout?.mode === 'auto' ? canonicalAutoPageWidth(model, budget) : 0);
  const x = model.layout?.mode === 'auto' ? (bounds.minX + bounds.maxX - width) / 2 : bounds.minX;
  const align = c4 ? 'center' : 'left', groupId = pageGroupId(model), specs = pageHeaderSpecs(model);
  const measured = specs.map(spec => ({ ...spec, visible: wrapPresentationText(model, spec.source, width, spec.size) }));
  const height = measured.reduce((sum, spec) => sum + textHeight(spec.visible, spec.size) + spec.gap, 0);
  let y = bounds.minY - height - 32;
  return measured.map(spec => {
    const element = textElement(model, { id: pageRoleElementId(model, spec.role), subjectId: `role:${spec.role}`, role: spec.role,
      source: spec.source, x, y, width, fontSize: spec.size, groupId, align, color: spec.color, visible: spec.visible });
    y += element.height! + spec.gap;
    return element;
  });
}

function legendElements(model: DrawingModel, bounds: Pick<PageBounds, 'minX' | 'maxX'>, startY: number) {
  const layout = legendLayout(model);
  if (!layout) return { elements: [] as SizedElement[], bottom: startY };
  const { legend, rows, width, anatomy } = layout;
  const groupId = pageGroupId(model), fontFamily = legendFont(model);
  const x = legend.position === 'bottom-right' ? bounds.maxX - width : bounds.minX;
  const title = textElement(model, { id: pageLegendElementId(model, 'title', 'title'), subjectId: 'legend:title', role: 'legend-title',
    source: legendHeading(model, legend.title), x, y: startY, width, fontSize: 14, groupId, fontFamily, color: '#2D3142' });
  const elements: SizedElement[] = [title];
  let y = title.y + title.height! + 8;
  for (const row of rows) {
    const sampleY = y + (row.height - (row.parts.swatchHeight || 2)) / 2;
    for (const part of [row.parts.primary, ...row.parts.details]) {
      const partId = pageLegendElementId(model, row.item.id, part.partName);
      elements.push({ id: partId, seed: stableSeed(partId), part: pageMapping(model, `legend:${row.item.id}`, part.role),
        groupIds: [groupId], x: x + part.offsetX, y: sampleY + part.offsetY, ...part.spec });
    }
    elements.push(textElement(model, { id: pageLegendElementId(model, row.item.id, 'label'), subjectId: `legend:${row.item.id}`, role: 'legend-label',
      source: row.item.label, x: x + 54, y, width: width - 54, fontSize: 13, groupId, fontFamily, color: '#4F5D75', visible: row.label }));
    y += row.height + 8;
  }
  if (anatomy) {
    if (rows.length) y += 4;
    const heading = textElement(model, { id: pageLegendElementId(model, 'anatomy', 'heading'), subjectId: 'legend:anatomy:heading',
      role: 'legend-anatomy-title', source: anatomy.headingSource, x, y, width, fontSize: 13, groupId, fontFamily,
      color: '#2D3142', visible: anatomy.heading });
    elements.push(heading);
    y = heading.y + heading.height! + 6;
    const frameId = pageLegendElementId(model, 'anatomy', 'frame');
    elements.push({
      id: frameId, seed: stableSeed(frameId), part: pageMapping(model, 'legend:anatomy', 'legend-anatomy-frame'),
      groupIds: [groupId], type: 'rectangle', x, y, width: anatomy.frameWidth, height: anatomy.frameHeight, ...ANATOMY_FRAME_STYLE,
    });
    let slotY = y + 10;
    anatomy.slots.forEach((slot, index) => {
      const color = index === anatomy.titleSlotIndex
        ? '#222B38'
        : index === anatomy.slots.length - 1
          ? '#4F5D75'
          : '#385573';
      elements.push(textElement(model, {
        id: pageLegendElementId(model, 'anatomy', `slot-${index}`), subjectId: `legend:anatomy:slot-${index}`,
        role: 'legend-anatomy-slot', source: slot.source, x: x + 12, y: slotY, width: anatomy.slotWidth,
        fontSize: slot.fontSize, groupId, fontFamily, color, visible: slot.text,
      }));
      slotY += slot.height + 4;
    });
    y += anatomy.frameHeight;
    if (anatomy.note) {
      y += 6;
      const note = textElement(model, {
        id: pageLegendElementId(model, 'anatomy', 'note'), subjectId: 'legend:anatomy:note',
        role: 'legend-anatomy-note', source: anatomy.noteSource!, x, y, width, fontSize: 12, groupId, fontFamily,
        color: '#5A6580', visible: anatomy.note,
      });
      elements.push(note);
      y += note.height!;
    }
  }
  return { elements, bottom: y };
}

const lowerPath = '/page/lower-block';
function freeAutoPageNotes(model: DrawingModel, budget: WorkBudget) {
  const notes = model.page?.notes ?? [];
  budget.list(notes.length, lowerPath);
  budget.charge('comparisons', notes.length, lowerPath);
  return notes.filter(note => !note.area && !note.below);
}
function autoLowerBlockElements(model: DrawingModel, title: SceneElementView | undefined, startY: number, budget: WorkBudget) {
  if (!title || !Number.isFinite(startY)) return { elements: [], bottom: startY };
  const notes = freeAutoPageNotes(model, budget), legendIds = legendElementIds(model);
  const count = notes.length + legendIds.length + (model.page!.footer ? 1 : 0);
  budget.list(count, lowerPath);
  budget.charge('values', count, lowerPath);
  const elements = [], groupId = pageGroupId(model);
  let cursor = startY;
  for (const note of notes) {
    const element = textElement(model, { id: pageNoteElementId(model, note.id), subjectId: `note:${note.id}`, role: 'note',
      source: note.text, x: title.x, y: cursor, width: title.width!, fontSize: 14, groupId,
      color: note.tone === 'aside' ? '#5A6580' : '#4F5D75' });
    elements.push(element); cursor += element.height! + 12;
  }
  cursor += 24;
  const legend = legendElements(model, { minX: title.x, maxX: title.x + title.width! }, cursor);
  elements.push(...legend.elements); cursor = legend.bottom;
  if (model.page!.footer) {
    const footer = textElement(model, { id: pageRoleElementId(model, 'footer'), subjectId: 'role:footer', role: 'footer',
      source: model.page!.footer, x: title.x, y: cursor + 24, width: title.width!,
      fontSize: model.presentationProfile === C4_REFERENCE_PROFILE ? 14 : 12, groupId, color: '#5A6580' });
    elements.push(footer); cursor = footer.y + footer.height!;
  }
  return { elements, bottom: cursor };
}

function autoLowerFirstOffset(model: DrawingModel, budget: WorkBudget) {
  if (freeAutoPageNotes(model, budget).length) return 0;
  if (resolvedLegend(model)) return 24;
  if (model.page?.footer) return 48;
  return null;
}

function autoLowerElementIds(model: DrawingModel, budget: WorkBudget) {
  const notes = freeAutoPageNotes(model, budget), legendIds = legendElementIds(model);
  const count = notes.length + legendIds.length + (model.page?.footer ? 1 : 0);
  budget.list(count, lowerPath);
  budget.charge('values', count, lowerPath);
  return new Set([
    ...notes.map(note => pageNoteElementId(model, note.id)),
    ...legendIds,
    ...(model.page?.footer ? [pageRoleElementId(model, 'footer')] : []),
  ]);
}

function stampProtectedGroupGeometry(elements: readonly SizedElement[]) {
  const groups = new Map<string, SizedElement[]>();
  for (const element of elements) for (const groupId of element.groupIds ?? []) {
    if (!groups.has(groupId)) groups.set(groupId, []);
    groups.get(groupId)!.push(element);
  }
  for (const members of groups.values()) {
    const anchor = members.find(element => element.part?.role === 'area-shape')
      ?? members.find(element => element.part?.role === 'title');
    if (!anchor) continue;
    for (const element of members) element.groupGeometry = { dx: element.x - anchor.x, dy: element.y - anchor.y, width: element.width!, height: element.height!,
    };
  }
}

function autoPageBandHeight(model: DrawingModel) {
  const template = modelCardTemplate(model);
  return model.nodes.reduce((sum, node) => sum + nodeSize(node, model.layout?.family ?? 'semantic', false, template).height, 0)
    + Math.max(0, model.nodes.length - 1) * 64 + (model.layout?.areas?.length ?? 0) * 160;
}

function autoPageNormalization(model: DrawingModel, pageElements: readonly SizedElement[], areaElements: readonly SizedElement[], budget: WorkBudget) {
  if (model.layout?.mode !== 'auto') return null;
  budget.list(pageElements.length, lowerPath); budget.list(areaElements.length, lowerPath);
  budget.charge('values', pageElements.length + areaElements.length, lowerPath);
  const areas = model.layout?.areas ?? [], notes = model.page?.notes ?? [];
  const byId = new Map(pageElements.map(element => [element.id, element]));
  const title = byId.get(pageRoleElementId(model, 'title')), question = byId.get(pageRoleElementId(model, 'question'));
  return {areas, notes, byId, title, question};
}

function normalizeAutoAreaNotes(model: DrawingModel, areaElements: readonly SizedElement[], state: AutoPageState, budget: WorkBudget) {
  budget.charge('comparisons', state.areas.length * (areaElements.length + state.notes.length), lowerPath);
  for (const area of state.areas) {
    const shape = areaElements.find(element => element.id === areaElementId(model, area.id, 'shape'));
    if (!shape) continue;
    const ownParts = areaElements.filter(element => element.groupIds?.includes(areaGroupId(model, area.id)) && element.type === 'text');
    let y = Math.max(shape.y + 14, ...ownParts.map(element => element.y + element.height!));
    for (const note of state.notes.filter(candidate => candidate.area === area.id && !candidate.below)) {
      const element = state.byId.get(pageNoteElementId(model, note.id));
      if (!element) continue;
      y += 6; element.x = shape.x + 24; element.y = y; element.width! = shape.width - 48;
      element.text = wrapPresentationText(model, note.text, element.width!, element.fontSize!);
      element.height! = textHeight(element.text, element.fontSize!); y += element.height!;
    }
  }
}

function normalizeAutoLowerBlock(model: DrawingModel, lowerStart: number | undefined, state: AutoPageState, budget: WorkBudget) {
  if (!state.title) return;
  const headerEnd = state.question ?? state.title;
  const start = lowerStart ?? headerEnd.y + headerEnd.height! + 32 + autoPageBandHeight(model);
  for (const reference of autoLowerBlockElements(model, state.title, start, budget).elements) {
    const element = state.byId.get(reference.id);
    if (!element) continue;
    for (const key of ['x', 'y', 'width', 'height'] as const) element[key] = reference[key];
    if (reference.type === 'text') element.text = reference.text;
  }
}

function normalizeAutoPageGroup(model: DrawingModel, pageElements: readonly SizedElement[], areaElements: readonly SizedElement[], lowerStart: number | undefined, budget: WorkBudget) {
  const state = autoPageNormalization(model, pageElements, areaElements, budget);
  if (!state) return;
  normalizeAutoAreaNotes(model, areaElements, state, budget);
  normalizeAutoLowerBlock(model, lowerStart, state, budget);
}

function paintedBottom(element: SceneElementView | undefined, budget: WorkBudget) {
  if (!element || element.isDeleted) return -Infinity;
  if (element.type === 'arrow' && element.roundness?.type === 2) return measureRoute({...element,angle:element.angle ?? 0}, {budget,path:lowerPath}).bounds.bottom;
  if (Array.isArray(element.points) && Number.isFinite(element.y)) {
    budget.list(element.points.length, lowerPath);
    budget.charge('values', element.points.length, lowerPath);
    let bottom = -Infinity;
    for (const point of element.points) if (Array.isArray(point) && Number.isFinite(point[1])) bottom = Math.max(bottom, element.y + point[1]);
    if (Number.isFinite(bottom)) return bottom;
  }
  return Number.isFinite(element.y) && Number.isFinite(element.height!) ? element.y + element.height! : -Infinity;
}

/** Place the automatic lower page block once, after final routes and labels. */
function finalizeAutoPageLayer(model: DrawingModel, pageLayer: PageLayer, graphElements: ElementList, budget: WorkBudget) {
  const state = autoPageNormalization(model, pageLayer.pageElements, pageLayer.areaElements, budget);
  if (!state) return pageLayer;
  normalizeAutoAreaNotes(model, pageLayer.areaElements, state, budget);
  const offset = autoLowerFirstOffset(model, budget);
  if (offset === null) return pageLayer;
  budget.list(graphElements.length, lowerPath);
  const lowerIds = autoLowerElementIds(model, budget);
  budget.charge('comparisons', pageLayer.pageElements.length, lowerPath);
  const fixedPage = pageLayer.pageElements.filter(element => !lowerIds.has(element.id));
  const count = pageLayer.areaElements.length + fixedPage.length + graphElements.length;
  budget.list(count, lowerPath); budget.charge('values', count, lowerPath);
  const structural = [...pageLayer.areaElements, ...fixedPage, ...graphElements];
  let bottom = -Infinity;
  for (const element of structural) {
    budget.charge('comparisons', 1, lowerPath);
    bottom = Math.max(bottom, paintedBottom(element, budget));
  }
  if (!Number.isFinite(bottom)) return pageLayer;
  normalizeAutoLowerBlock(model, bottom + 24 - offset, state, budget);
  return pageLayer;
}

/** Compose areas and the protected native page around already measured graph geometry. */
/** Public calls own a fresh budget; the third argument is internal forwarding only. */
export function createPageLayer(model: DrawingModel, layout: PageLayout, _internalOptions?: { budget?: WorkBudget; graphElements?: ElementList }): PageLayer {
  const internal = _internalOptions ?? {};
  const budget = internal.budget === undefined
    ? createWorkBudget() : requireWorkBudget(internal.budget);
  const graph = graphBounds(layout);
  if (!model.page) {
    const areaElements = createAreaSkeleton(model, layout.boxes, new Map(), layout.areas).elements;
    if (isDiagramPresentationProfile(model.presentationProfile)) stampProtectedGroupGeometry(areaElements);
    return { areaElements, pageElements: [] };
  }
  const notes = placePageNotes(model, layout, graph);
  const areas = createAreaSkeleton(model, layout.boxes, notes.boxes, layout.areas);
  const structural = [...layout.boxes.values(), ...areas.boxes.values(), ...notes.boxes.values()];
  const bounds = {
    minX: Math.min(graph.minX, ...structural.map(value => value.x)), minY: Math.min(graph.minY, ...structural.map(value => value.y)),
    maxX: Math.max(graph.maxX, ...structural.map(value => value.x + value.width)), maxY: Math.max(graph.maxY, ...structural.map(value => value.y + value.height)),
  };
  if (model.layout?.mode === 'auto' && Array.isArray(internal.graphElements)) {
    for (const element of internal.graphElements) {
      budget.charge('comparisons', 1, '/page/header');
      if (element.isDeleted) continue;
      if (element.type === 'arrow') {
        const route = measureRoute({...element,angle:element.angle ?? 0}, {budget,path:'/page/header'});
        bounds.minX = Math.min(bounds.minX, route.bounds.left);
        bounds.maxX = Math.max(bounds.maxX, route.bounds.right);
      } else {
        bounds.minX = Math.min(bounds.minX, element.x);
        bounds.maxX = Math.max(bounds.maxX, element.x + element.width!);
      }
    }
  }
  const header = headerElements(model, bounds, budget);
  const legend = legendElements(model, bounds, Math.max(bounds.maxY, notes.bottom) + 24);
  const pageElements = [...header, ...notes.elements, ...legend.elements];
  if (model.page!.footer) pageElements.push(textElement(model, { id: pageRoleElementId(model, 'footer'), subjectId: 'role:footer', role: 'footer',
    source: model.page!.footer, x: bounds.minX, y: legend.bottom + 24, width: Math.max(640, bounds.maxX - bounds.minX),
    fontSize: model.presentationProfile === C4_REFERENCE_PROFILE ? 14 : 12, groupId: pageGroupId(model), color: '#5A6580' }));
  const pageLayer = { areaElements: areas.elements, pageElements };
  if (Array.isArray(internal.graphElements)) finalizeAutoPageLayer(model, pageLayer, internal.graphElements, budget);
  else normalizeAutoPageGroup(model, pageElements, areas.elements, undefined, budget);
  stampProtectedGroupGeometry([...areas.elements, ...pageElements]);
  return pageLayer;
}

export function pageSceneParts(model: DrawingModel) {
  const result = new Map<string, ProtectedPart>();
  if (!isDiagramPresentationProfile(model.presentationProfile) || !model.page) return result;
  const c4 = model.presentationProfile === C4_REFERENCE_PROFILE;
  const addText = (id: string, subjectId: string, role: string, text: string, fontSize: number, fontFamily = 2, groupId = pageGroupId(model)) => result.set(id, {
    subjectId, role, type: 'text', text, fontSize, fontFamily, lineHeight: 1.25, groupId, mapped: true,
  });
  addText(pageRoleElementId(model, 'title'), 'role:title', 'title', model.page!.title, titleFontSize(model));
  if (model.page!.question) addText(pageRoleElementId(model, 'question'), 'role:question', 'question', model.page!.question, 18);
  if (model.page!.eyebrow) addText(pageRoleElementId(model, 'eyebrow'), 'role:eyebrow', 'eyebrow', model.page!.eyebrow, 12);
  if (model.page!.footer) addText(pageRoleElementId(model, 'footer'), 'role:footer', 'footer', model.page!.footer, c4 ? 14 : 12);
  for (const note of model.page.notes ?? []) {
    const id = pageNoteElementId(model, note.id);
    addText(id, `note:${note.id}`, 'note', note.text, 14, 2, note.area ? areaGroupId(model, note.area) : pageGroupId(model));
    result.get(id)!.area = note.area ? model.layout?.areas?.find(area => area.id === note.area) : undefined;
  }
  const owners = sampleOwnerIndex(model), legend = resolveLegend(model, owners);
  if (legend) {
    addText(pageLegendElementId(model, 'title', 'title'), 'legend:title', 'legend-title', legendHeading(model, legend.title), 14, legendFont(model));
    for (const item of legend.items) {
      const parts = sampleParts(model, item, owners);
      for (const part of [parts.primary, ...parts.details]) {
        result.set(pageLegendElementId(model, item.id, part.partName), { subjectId: `legend:${item.id}`, role: part.role,
          type: part.spec.type, sample: part.spec, ...(item.sample.node ? { sampleNodeId: item.sample.node } : {}), groupId: pageGroupId(model), mapped: true });
      }
      addText(pageLegendElementId(model, item.id, 'label'), `legend:${item.id}`, 'legend-label', item.label, 13, legendFont(model));
    }
    const anatomy = legendLayout(model)?.anatomy;
    if (anatomy) {
      addText(pageLegendElementId(model, 'anatomy', 'heading'), 'legend:anatomy:heading', 'legend-anatomy-title', anatomy.headingSource, 13, legendFont(model));
      result.set(pageLegendElementId(model, 'anatomy', 'frame'), {
        subjectId: 'legend:anatomy', role: 'legend-anatomy-frame',
        type: 'rectangle', sample: { type: 'rectangle', width: anatomy.frameWidth, height: anatomy.frameHeight, ...ANATOMY_FRAME_STYLE },
        groupId: pageGroupId(model), mapped: true,
      });
      anatomy.slots.forEach((slot, index) => {
        addText(pageLegendElementId(model, 'anatomy', `slot-${index}`), `legend:anatomy:slot-${index}`, 'legend-anatomy-slot', slot.source, slot.fontSize, legendFont(model));
      });
      if (anatomy.noteSource) {
        addText(pageLegendElementId(model, 'anatomy', 'note'), 'legend:anatomy:note', 'legend-anatomy-note', anatomy.noteSource, 12, legendFont(model));
      }
    }
  }
  return result;
}

export function protectedSceneParts(model: DrawingModel) {
  return new Map([...areaSceneParts(model), ...pageSceneParts(model)]);
}

/** Persist only protected group-relative geometry; automatic node positions
 * remain transient and are not reconstructed during cold admission. */
export function protectedGroupGeometryCatalog(model: DrawingModel, elements: SceneElementView[] | { elements: ElementList } | undefined) {
  if (!isDiagramPresentationProfile(model.presentationProfile) || !model.page) return null;
  const sceneElements: ElementList = Array.isArray(elements) ? elements : elements?.elements ?? [];
  const parts = protectedSceneParts(model), byId = new Map(sceneElements.map(element => [element.id, element]));
  const anchors = new Map<string, string>();
  for (const [id, part] of parts) if (part.mapped && !anchors.has(part.groupId)) {
    const entries = [...parts].filter(([, candidate]) => candidate.mapped && candidate.groupId === part.groupId);
    const anchor = entries.find(([, candidate]) => candidate.role === 'area-shape') ?? entries.find(([, candidate]) => candidate.role === 'title');
    if (anchor) anchors.set(part.groupId, anchor[0]);
  }
  const catalog: Record<string, RelativeBox> = {};
  for (const [id, part] of parts) if (part.mapped) {
    const element = byId.get(id), anchor = byId.get(anchors.get(part.groupId)!);
    if (!element || element.isDeleted || !anchor || anchor.isDeleted) continue;
    catalog[id] = { dx: element.x - anchor.x, dy: element.y - anchor.y, width: element.width!, height: element.height! };
  }
  return catalog;
}

export function legendReferencedRelationIds(model: DrawingModel) {
  return new Set((resolvedLegend(model)?.items ?? []).flatMap(item => item.sample.relation ? [item.sample.relation] : []));
}

export function legendReferencedNodeIds(model: DrawingModel) {
  return new Set((resolvedLegend(model)?.items ?? []).flatMap(item => item.sample.node ? [item.sample.node] : []));
}

/** A native card gesture moves every mapped primitive by one translation. */
export function verifiedNodeGroupTranslation(previousElements: ElementList, elements: ElementList, nodeId: string) {
  const previous = new Map(previousElements.map(element => [element.id, element]));
  const current = new Map(elements.map(element => [element.id, element]));
  const shapeId = semanticElementId('node', nodeId, 'shape'), beforeShape = previous.get(shapeId), shape = current.get(shapeId);
  if (!beforeShape || beforeShape.isDeleted || !shape || shape.isDeleted) return null;
  const dx = shape.x - beforeShape.x, dy = shape.y - beforeShape.y;
  if (Math.abs(dx) <= 0.01 && Math.abs(dy) <= 0.01) return null;
  const parts = previousElements.filter(element => !element.isDeleted && element.part?.kind === 'node'
    && element.part.subjectId === nodeId);
  if (!parts.length || parts.some(before => {
    const actual = current.get(before.id);
    return !actual || actual.isDeleted || Math.abs(actual.x - before.x - dx) > 0.01 || Math.abs(actual.y - before.y - dy) > 0.01;
  })) return null;
  return { dx, dy };
}

function autoBelowNoteDimensionsAtWidth(model: DrawingModel, note: PageNote, width: number) {
  return { width, height: textHeight(wrapPresentationText(model, note.text, width, 14), 14) };
}

function canonicalAutoBelowNoteDimensions(model: DrawingModel, note: PageNote) {
  const node = model.nodes.find(candidate => candidate.id === note.below);
  if (!node) return null;
  const width = nodeSize(node, model.layout?.family ?? 'semantic', false, modelCardTemplate(model)).width;
  return autoBelowNoteDimensionsAtWidth(model, note, width);
}

/** Repair a graph-anchored note only after its complete owner card moved.
 * Protected copy is never normalized by this presentation repair. */
export function reconcileAutoPageNotes<T extends SceneElementView>(model: DrawingModel, previousElements: readonly T[], elements: readonly T[]): readonly T[] {
  if (!Array.isArray(previousElements) || !Array.isArray(elements)) return Array.isArray(elements) ? elements : previousElements;
  if (model.layout?.mode !== 'auto') return elements;
  const previousById = new Map(previousElements.map(element => [element.id, element]));
  const byId = new Map(elements.map(element => [element.id, element])), replacements = new Map<string, T>();
  for (const note of (model.page?.notes ?? []).filter(candidate => candidate.below)) {
    if (!verifiedNodeGroupTranslation(previousElements, elements, note.below!)) continue;
    const target = byId.get(semanticElementId('node', note.below!, 'shape'));
    const element = byId.get(pageNoteElementId(model, note.id));
    if (!target || target.isDeleted || !element || element.isDeleted) continue;
    if (element.originalText !== note.text || !matchesNativeText(element.text, note.text)) continue;
    const previous = previousById.get(element.id);
    const narrow = (model.template ?? model.presentationProfile) === EDITORIAL_V2_PROFILE && previous
      && Math.abs(previous.width! - SAVED_NARROW_EDITORIAL_CARD.width) <= 0.25
      ? autoBelowNoteDimensionsAtWidth(model, note, SAVED_NARROW_EDITORIAL_CARD.width) : null;
    const dimensions = narrow && Math.abs(previous!.height! - narrow.height) <= 0.25
      ? narrow : canonicalAutoBelowNoteDimensions(model, note);
    if (!dimensions) continue;
    const { width, height } = dimensions;
    const x = target.x, y = target.y + target.height! + 12;
    if (Math.abs(element.x - x) <= 0.01 && Math.abs(element.y - y) <= 0.01
      && Math.abs(element.width! - width) <= 0.01 && Math.abs(element.height! - height) <= 0.01) continue;
    const anchorId = note.area ? areaElementId(model, note.area, 'shape') : pageRoleElementId(model, 'title');
    const anchor = byId.get(anchorId);
    if (!anchor || anchor.isDeleted) continue;
    replacements.set(element.id, update(element, { x, y, width, height, groupGeometry: { dx: x - anchor.x, dy: y - anchor.y, width, height } }));
  }
  return replacements.size ? elements.map(element => replacements.get(element.id) ?? element) : elements;
}

function translatedAutoProtectedGroup(model: DrawingModel, elements: ElementList, groupId: string, budget: WorkBudget) {
  const actualById = new Map(elements.map(element => [element.id, element]));
  const boxes = new Map(model.nodes.map((node): [string, Box | null] => {
    const shape = actualById.get(semanticElementId('node', node.id, 'shape'));
    return [node.id, shape && !shape.isDeleted ? box(shape) : null];
  }).filter((entry): entry is [string, Box] => Boolean(entry[1])));
  if (boxes.size !== model.nodes.length) return false;
  const expectedLayer = createPageLayer(model, { boxes, edgeRoutes: new Map() }, {budget});
  const expected = [...expectedLayer.areaElements, ...expectedLayer.pageElements]
    .filter(element => element.groupIds?.includes(groupId));
  const anchor = expected.find(element => element.part?.role === 'area-shape')
    ?? expected.find(element => element.part?.role === 'title');
  const actualAnchor = anchor && actualById.get(anchor.id);
  if (!anchor || !actualAnchor || actualAnchor.isDeleted) return false;
  const dx = actualAnchor.x - anchor.x, dy = actualAnchor.y - anchor.y;
  return expected.length > 0 && expected.every(reference => {
    const actual = actualById.get(reference.id);
    return actual && !actual.isDeleted && Math.abs(actual.x - reference.x - dx) <= 0.25
      && Math.abs(actual.y - reference.y - dy) <= 0.25 && Math.abs(actual.width! - reference.width) <= 0.25
      && Math.abs(actual.height! - reference.height) <= 0.25;
  });
}

function baselineTranslatedProtectedGroup(model: DrawingModel, elements: ElementList, baselineElements: ElementList | undefined, groupId: string) {
  if (!Array.isArray(baselineElements)) return false;
  const parts = protectedSceneParts(model), ids = [...parts].filter(([, part]) => part.mapped && part.groupId === groupId).map(([id]) => id);
  const actual = new Map(elements.map(element => [element.id, element]));
  const baseline = new Map(baselineElements.map(element => [element.id, element]));
  const currentAnchor = actual.get(ids[0]), priorAnchor = baseline.get(ids[0]);
  if (!currentAnchor || currentAnchor.isDeleted || !priorAnchor || priorAnchor.isDeleted) return false;
  const dx = currentAnchor.x - priorAnchor.x, dy = currentAnchor.y - priorAnchor.y;
  return (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) && ids.every(id => {
    const current = actual.get(id), prior = baseline.get(id);
    return current && !current.isDeleted && prior && !prior.isDeleted
      && Math.abs(current.x - prior.x - dx) <= 0.25 && Math.abs(current.y - prior.y - dy) <= 0.25;
  });
}

function matchesGroupOffset(element: SceneElementView, anchor: SceneElementView | undefined, offset: GroupOffset | undefined) {
  return offset && anchor && !anchor.isDeleted && Math.abs(element.x - anchor.x - offset.dx) <= 0.25
    && Math.abs(element.y - anchor.y - offset.dy) <= 0.25;
}

/** Persist presentation intent only after a verified whole-group translation.
 * This becomes model-owned note placement; the geometry catalog remains inert. */
export function retainedAutoPageNoteOffsets(model: DrawingModel, elements: ElementList, baselineElements?: ElementList) {
  const result = new Map<string, GroupOffset | null>();
  if (model.layout?.mode !== 'auto') return result;
  const byId = new Map(elements.map(element => [element.id, element]));
  for (const note of (model.page?.notes ?? []).filter(candidate => candidate.below)) {
    const element = byId.get(pageNoteElementId(model, note.id)), target = byId.get(semanticElementId('node', note.below!, 'shape'));
    if (!element || element.isDeleted || !target || target.isDeleted) continue;
    const dimensions = canonicalAutoBelowNoteDimensions(model, note);
    if (!dimensions) continue;
    const { width, height } = dimensions;
    const atTarget = Math.abs(element.x - target.x) <= 0.25 && Math.abs(element.y - target.y - target.height! - 12) <= 0.25
      && Math.abs(element.width! - width) <= 0.25 && Math.abs(element.height! - height) <= 0.25;
    if (atTarget) { result.set(note.id, null); continue; }
    const groupId = note.area ? areaGroupId(model, note.area) : pageGroupId(model);
    const anchorId = note.area ? areaElementId(model, note.area, 'shape') : pageRoleElementId(model, 'title');
    const anchor = byId.get(anchorId);
    if (matchesGroupOffset(element, anchor, note.groupOffset)
      || baselineTranslatedProtectedGroup(model, elements, baselineElements, groupId)) {
      result.set(note.id, { dx: element.x - anchor!.x, dy: element.y - anchor!.y });
    }
  }
  return result;
}

function inspectCanonicalPageCopy(model: DrawingModel, byId: ElementIndex, report: ElementReporter, budget: WorkBudget) {
  const header = pageHeaderSpecs(model).map(spec => ({ ...spec, text: spec.source }));
  const first = byId.get(pageRoleElementId(model, header[0].role));
  if (first && !first.isDeleted) {
    const minimum = model.layout?.mode === 'auto' ? canonicalAutoPageWidth(model, budget) : first.width!;
    const width = Math.max(minimum, first.width!);
    let y = first.y;
    for (const spec of header) {
      const element = byId.get(pageRoleElementId(model, spec.role));
      const height = textHeight(wrapPresentationText(model, spec.text, width, spec.size), spec.size);
      if (element && !element.isDeleted && (Math.abs(element.x - first.x) > 0.25 || Math.abs(element.y - y) > 0.25
        || Math.abs(element.width! - width) > 0.25 || Math.abs(element.height! - height) > 0.25)) {
        report('PAGE_PART_POSITION_CHANGED', element, 'Protected page headings must retain their canonical relative geometry.');
      }
      y += height + spec.gap;
    }
    const footer = byId.get(pageRoleElementId(model, 'footer'));
    const footerSize = model.presentationProfile === C4_REFERENCE_PROFILE ? 14 : 12;
    const footerHeight = footer ? textHeight(wrapPresentationText(model, model.page!.footer!, width, footerSize), footerSize) : 0;
    if (footer && !footer.isDeleted && (Math.abs(footer.x - first.x) > 0.25 || Math.abs(footer.width! - width) > 0.25
      || Math.abs(footer.height! - footerHeight) > 0.25)) {
      report('PAGE_PART_POSITION_CHANGED', footer, 'The protected footer must retain the page heading width and horizontal origin.');
    }
  }
  if (model.layout?.mode === 'auto') {
    const title = byId.get(pageRoleElementId(model, 'title')), question = byId.get(pageRoleElementId(model, 'question'));
    const offset = autoLowerFirstOffset(model, budget);
    const headerEnd = question ?? title;
    if (title && !title.isDeleted && headerEnd && !headerEnd.isDeleted && offset !== null) {
      const ordered = autoLowerBlockElements(model, title, 0, budget).elements;
      const actualFirst = ordered.map(element => byId.get(element.id)).find(element => element && !element.isDeleted);
      if (actualFirst) {
        const start = actualFirst.y - offset;
        if (!Number.isFinite(start) || Math.abs(start) > 1_000_000 || actualFirst.y < headerEnd.y + headerEnd.height! + 32) {
          report('PAGE_PART_POSITION_CHANGED', actualFirst, 'The automatic lower page block needs one finite page-relative start below the heading.');
        } else {
          for (const reference of autoLowerBlockElements(model, title, start, budget).elements) {
            const element = byId.get(reference.id);
            if (element && !element.isDeleted && (['x', 'y', 'width', 'height'] as const).some(key => Math.abs(element[key]! - reference[key]) > 0.25)) {
              report('PAGE_PART_POSITION_CHANGED', element, 'The automatic lower page block must retain its canonical internal rows and gaps.');
            }
          }
        }
      }
    }
    return;
  }
  const legendSpec = legendLayout(model), title = byId.get(pageLegendElementId(model, 'title', 'title'));
  if (!legendSpec || !title || title.isDeleted) {
    return;
  }
  const expected = legendElements(model, { minX: title.x, maxX: title.x + legendSpec.width }, title.y);
  for (const reference of expected.elements) {
    const actual = byId.get(reference.id);
    if (!actual || actual.isDeleted) continue;
    if ((['x', 'y', 'width', 'height'] as const).some(key => Math.abs(actual[key]! - reference[key]) > 0.25)) {
      report('PAGE_PART_POSITION_CHANGED', actual, 'Legend parts must retain their canonical row geometry.');
    }
  }
  const footer = byId.get(pageRoleElementId(model, 'footer'));
  if (footer && !footer.isDeleted && Math.abs(footer.y - expected.bottom - 24) > 0.25) report('PAGE_PART_POSITION_CHANGED', footer, 'The protected footer must remain below the complete legend.');
}

function inspectAutoBelowNotes(model: DrawingModel, elements: ElementList, byId: ElementIndex, report: ElementReporter, baselineElements: ElementList | undefined, budget: WorkBudget) {
  if (model.layout?.mode !== 'auto') return;
  const translatedGroups = new Map(), baselineGroups = new Map();
  for (const note of (model.page?.notes ?? []).filter(candidate => candidate.below)) {
    const target = byId.get(semanticElementId('node', note.below!, 'shape'));
    const element = byId.get(pageNoteElementId(model, note.id));
    if (!target || target.isDeleted || !element || element.isDeleted) continue;
    const dimensions = canonicalAutoBelowNoteDimensions(model, note);
    if (!dimensions) continue;
    const { width, height } = dimensions;
    const canonicalDimensions = Math.abs(element.width! - width) <= 0.25 && Math.abs(element.height! - height) <= 0.25;
    const atTarget = Math.abs(element.x - target.x) <= 0.25 && Math.abs(element.y - target.y - target.height! - 12) <= 0.25
      && canonicalDimensions;
    const groupId = note.area ? areaGroupId(model, note.area) : pageGroupId(model);
    const anchorId = note.area ? areaElementId(model, note.area, 'shape') : pageRoleElementId(model, 'title');
    const groupOffset = canonicalDimensions && matchesGroupOffset(element, byId.get(anchorId), note.groupOffset);
    if (!translatedGroups.has(groupId)) translatedGroups.set(groupId, translatedAutoProtectedGroup(model, elements, groupId, budget));
    if (!baselineGroups.has(groupId)) baselineGroups.set(groupId,
      baselineTranslatedProtectedGroup(model, elements, baselineElements, groupId));
    const translatedPlacement = groupOffset || !atTarget && (baselineGroups.get(groupId) || translatedGroups.get(groupId));
    if (!atTarget && !translatedPlacement) {
      report('PAGE_PART_POSITION_CHANGED', element, 'A fresh automatic below-note must start in its declared target-card slot.');
    }
    if (!canonicalDimensions) report('PAGE_PART_POSITION_CHANGED', element, 'A protected below-note must retain its canonical copy-derived dimensions.');
    if (translatedPlacement) {
      const collisions = inspectPageLayout(model, elements).filter(item => item.ids!.includes(element.id));
      const pageIds = new Set(protectedSceneParts(model).keys());
      const textOptions = { typography: model.presentationProfile === EDITORIAL_V5_PROFILE };
      const elementBox = paintedTextObstacle(element, budget, textOptions);
      const overlapsText = Boolean(elementBox && elements.some(other => {
        if (other.id === element.id || other.isDeleted || other.type !== 'text' || !pageIds.has(other.id)) return false;
        const otherBox = paintedTextObstacle(other, budget, textOptions);
        return Boolean(otherBox
          && elementBox.x - 4 < otherBox.x + otherBox.width && otherBox.x - 4 < elementBox.x + elementBox.width
          && elementBox.y - 4 < otherBox.y + otherBox.height && otherBox.y - 4 < elementBox.y + elementBox.height);
      }));
      if (collisions.length || overlapsText) report('PAGE_GRAPH_COLLISION', element,
        'A translated protected note must clear the graph and other protected page text.');
    }
  }
}

function inspectFixedPageGeometry(model: DrawingModel, elements: ElementList, expectedParts: ReadonlyMap<string, ProtectedPart>, report: ElementReporter, budget: WorkBudget) {
  const sizes = new Map(model.nodes.map(node => [node.id, nodeSize(node, model.layout?.family ?? 'semantic', false, modelCardTemplate(model))]));
  const actualById = new Map(elements.map(element => [element.id, element]));
  const mismatches = (widenBoundaries: boolean, widenAreas = widenBoundaries) => {
    let grid: GridLayout | undefined, boxes: Map<string, Box>;
    if (model.layout?.mode === 'grid') {
      grid = resolveGridLayout(model, sizes, {budget, widenBoundaries, widenAreas});
      boxes = new Map(model.nodes.map(node => [node.id, { ...sizes.get(node.id)!, ...grid!.positions[node.id] }]));
    } else if (model.layout?.mode === 'explicit' && model.layout.positions && model.nodes.every(node => Object.hasOwn(model.layout.positions!, node.id))) {
      boxes = new Map(model.nodes.map(node => [node.id, { ...sizes.get(node.id)!, ...model.layout.positions![node.id] }]));
    } else return [];
    const layer = createPageLayer(model, { boxes, edgeRoutes: new Map(), ...(grid ? { grid } : {}) }, {budget});
    const expectedById = new Map([...layer.areaElements, ...layer.pageElements].map(element => [element.id, element]));
    const changed = [];
    for (const [id, part] of expectedParts) if (part.mapped) {
      const expected = expectedById.get(id), actual = actualById.get(id);
      const anchorId = part.groupId === pageGroupId(model) ? pageRoleElementId(model, 'title') : areaElementId(model, part.area!.id, 'shape');
      const expectedAnchor = expectedById.get(anchorId), actualAnchor = actualById.get(anchorId);
      if (!expected || !actual || actual.isDeleted || !expectedAnchor || !actualAnchor || actualAnchor.isDeleted) continue;
      const dx = actualAnchor.x - expectedAnchor.x, dy = actualAnchor.y - expectedAnchor.y;
      if (Math.abs(actual.x - expected.x - dx) > 0.25 || Math.abs(actual.y - expected.y - dy) > 0.25
        || Math.abs(actual.width! - expected.width) > 0.25 || Math.abs(actual.height! - expected.height) > 0.25) changed.push(actual);
    }
    return changed;
  };
  const changed = mismatches(true, true);
  // A saved page must match one complete layout, including spanning notes, never a per-part mixture.
  if (changed.length && model.layout?.mode === 'grid') {
    if (model.layout.areas?.length && model.layout.grid?.gap && !mismatches(true, false).length) return;
    if ((model.layout.grid?.gap || model.layout.areas?.length) && !mismatches(false, false).length) return;
  }
  for (const actual of changed) report('PAGE_PART_POSITION_CHANGED', actual,
    'Protected fixed-layout parts may move only with their complete page or area group.');
}

/** Check the actual owner and swatch against one recipe for reopening and live edits. */
export function inspectEditorialHatchPair(model: DrawingModel, part: ProtectedPart, swatch: SceneElementView | undefined,
  byId: ElementIndex, report: ElementReporter) {
  const profile = model.template ?? model.presentationProfile;
  if ((profile !== EDITORIAL_V2_PROFILE && !isRoleCardProfile(profile)) || !part.sampleNodeId || !part.sample) return;
  if (part.role === 'legend-sample-fold' || part.role === 'legend-sample-head' || part.role === 'legend-sample-torso') return;
  const owner = part.role === 'legend-sample-cap'
    ? byId.get(semanticElementId('node', part.sampleNodeId, 'card-cap'))
    : byId.get(semanticElementId('node', part.sampleNodeId, 'card-outline'))
      ?? byId.get(semanticElementId('node', part.sampleNodeId, 'shape'));
  const sample = part.sample;
  if (![sample.fillStyle, swatch?.fillStyle, owner?.fillStyle].includes('hachure')) return;

  const matches = (element: SceneElementView | undefined) => element && !element.isDeleted
    && (['backgroundColor', 'strokeColor', 'strokeStyle', 'strokeWidth', 'fillStyle', 'roughness', 'opacity'] as const)
      .every(key => element[key] === sample[key]);
  if (!matches(owner)) report('LEGEND_OWNER_STYLE_CHANGED', owner, 'An editorial card must keep the paint represented by its legend sample.');
  if (!matches(swatch) || (swatch?.startArrowhead ?? null) !== (sample.startArrowhead ?? null)
    || (swatch?.endArrowhead ?? null) !== (sample.endArrowhead ?? null)) {
    report('LEGEND_SAMPLE_CHANGED', swatch, 'A hatched editorial sample must keep the paint of its owner.');
  }
  return true;
}

/** Check that no foreign non-deleted element claims the protected page group. */
export function inspectProtectedPageGroup(
  model: DrawingModel,
  elements: ElementList,
  expected: ReadonlyMap<string, ProtectedPart>,
  report: ElementReporter,
) {
  if (!isDiagramPresentationProfile(model.presentationProfile) || !model.page) return;
  const groupId = pageGroupId(model);
  for (const element of elements) {
    if (element.isDeleted || !Array.isArray(element.groupIds)) continue;
    if (element.groupIds.includes(groupId) && expected.get(element.id)?.groupId !== groupId) {
      report('PAGE_GROUP_CHANGED', element, 'Protected page and area groups may contain only their declared parts.');
    }
  }
}

/** Check canonical type, sole group, bindings, and finite unrotated geometry for one page part. */
export function inspectProtectedPagePart(
  part: ProtectedPart,
  element: SceneElementView,
  report: ElementReporter,
) {
  if (element.type !== part.type || !Array.isArray(element.groupIds) || element.groupIds.length !== 1 || element.groupIds[0] !== part.groupId
    || element.containerId || element.startBinding || element.endBinding
    || (element.boundElements != null && (!Array.isArray(element.boundElements) || element.boundElements.length > 0))) {
    report('PAGE_PART_CHANGED', element, 'Page parts must keep their type, sole canonical group, and remain unbound.');
  }
  if (!(['x', 'y', 'width', 'height', 'angle'] as const).every(key => Number.isFinite(element[key])) || element.width! < 0 || element.height! < 0 || element.angle !== 0) {
    report('INVALID_PAGE_GEOMETRY', element, 'Page geometry must remain finite and unrotated.');
  }
}

/** Protected page copy/samples keep canonical identity and grouping while the whole group may move. */
export function inspectPageScene(model: DrawingModel, elements: ElementList, report: ElementReporter,
  options: { baselineElements?: ElementList; budget?: WorkBudget } = {}) {
  const {baselineElements} = options;
  const budget = options.budget === undefined
    ? createWorkBudget('inspection') : requireWorkBudget(options.budget);
  const expected = pageSceneParts(model), byId = new Map(elements.map(element => [element.id, element]));
  if (!isDiagramPresentationProfile(model.presentationProfile) || !model.page) return expected;
  inspectProtectedPageGroup(model, elements, expected, report);
  for (const [id, part] of expected) {
    const element = byId.get(id);
    if (!element || element.isDeleted) { report('MISSING_PAGE_PART', element, `Page needs ${part.role}.`); continue; }
    inspectProtectedPagePart(part, element, report);
    if (part.text !== undefined && (element.originalText !== part.text || !matchesNativeText(element.text, part.text))) report('PAGE_TEXT_CHANGED', element, 'Page text must match the declared source.');
    if (part.type === 'text' && (element.fontSize! !== part.fontSize || !matchesPresentationFont(element.fontFamily, part.fontFamily) || element.lineHeight !== part.lineHeight)) report('PAGE_TEXT_STYLE_CHANGED', element, 'Page text must retain its canonical role size, font, and line height.');
    if (part.type === 'text' && Math.abs(element.height! - textHeight(element.text!, part.fontSize!)) > 0.25) {
      report('PAGE_PART_POSITION_CHANGED', element, 'Protected page text height must follow its canonical visible lines and role metrics.');
    }
    if (part.sample) {
      if (!inspectEditorialHatchPair(model, part, element, byId, report)) {
        if (part.sample.fillStyle === 'hachure' && element.fillStyle !== 'hachure')
          report('LEGEND_SAMPLE_CHANGED', element, 'The sample must retain the diagonal card fill.');
        for (const key of ['strokeColor', 'backgroundColor', 'strokeStyle', 'strokeWidth', 'opacity', 'startArrowhead', 'endArrowhead'] as const) {
          if ((element[key] ?? null) !== (part.sample[key] ?? null)) report('LEGEND_SAMPLE_CHANGED', element, 'Legend samples must retain the referenced owner’s visual treatment.');
        }
        if (part.sample.type === 'arrow' && !matchesRelationSample(element, part.sample)) {
          report('LEGEND_SAMPLE_CHANGED', element, 'Relation legend samples must retain their canonical native shape.');
        }
      }
      if ((part.sample.type === 'line' || part.sample.type === 'ellipse') && !matchesLegendSilhouette(element, part.sample)) {
        report('LEGEND_SAMPLE_CHANGED', element, 'Node legend samples must retain their canonical native silhouette.');
      }
    }
  }
  if (Array.isArray(baselineElements)) {
    const baselineById = new Map(baselineElements.map(element => [element.id, element]));
    for (const [id, part] of expected) if (['title', 'question', 'eyebrow'].includes(part.role)) {
      const before = baselineById.get(id), current = byId.get(id);
      if (before && current && (Math.abs(before.width! - current.width!) > 0.25 || Math.abs(before.height! - current.height!) > 0.25))
        report('PAGE_PART_POSITION_CHANGED', current, 'A live page-heading edit must retain its admitted dimensions.');
    }
  }
  inspectCanonicalPageCopy(model, byId, report, budget);
  inspectAutoBelowNotes(model, elements, byId, report, baselineElements, budget);
  inspectFixedPageGeometry(model, elements, protectedSceneParts(model), report, budget);
  return expected;
}

/** Actual painted page boxes are compared with actual graph geometry. */
export function inspectPageLayout(model: DrawingModel, elements: ElementList): (PageDiagnostic | { code: string; ids: string[] })[] {
  const budget = createWorkBudget('inspection');
  try { return inspectPageLayoutWithinBudget(model, elements, budget); }
  catch(error) { if (!(error instanceof LayoutResourceError) && !(error instanceof RouteGeometryError)) throw error; return error.diagnostics; }
}
function inspectPageLayoutWithinBudget(model: DrawingModel, elements: ElementList, budget: WorkBudget) {
  const pageIds = new Set(protectedSceneParts(model).keys()), nodes = [], protectedText = [], arrows = [], labels = [];
  for (const element of elements) {
    if (element.isDeleted) continue;
    const owner = element.part;
    if (owner?.kind === 'node' && owner.role === 'shape') nodes.push(element);
    if (owner?.kind === 'edge' && owner.role === 'arrow' && Array.isArray(element.points)) arrows.push({id:element.id,route:measureRoute(element,{budget,path:'/inspection/page/routes'})});
    if (owner?.kind === 'edge' && owner.role === 'label') labels.push(element);
    if (pageIds.has(element.id) && element.type === 'text') protectedText.push(element);
  }
  const overlap = (left: Box, right: SceneElementView, gap = 0) => left.x - gap < right.x + right.width! && right.x - gap < left.x + left.width
    && left.y - gap < right.y + right.height! && right.y - gap < left.y + left.height;
  const diagnostics: { code: string; ids: string[] }[] = [];
  const textOptions = { typography: model.presentationProfile === EDITORIAL_V5_PROFILE };
  for (const text of protectedText) {
    if (typeof text.text === 'string') budget.text(text.text, '/inspection/page/text');
    const painted = paintedTextObstacle(text, budget, textOptions);
    if (!painted) continue;
    for (const target of [...nodes, ...labels]) if (overlap(painted, target, 4)) diagnostics.push({ code: 'PAGE_GRAPH_COLLISION', ids: [text.id, target.id] });
    const textBox = { left: painted.x - 4, top: painted.y - 4, right: painted.x + painted.width + 4, bottom: painted.y + painted.height + 4 };
    for (const arrow of arrows) {
      if (arrow.route.intersectsBox(textBox)) {
        diagnostics.push({ code: 'PAGE_GRAPH_COLLISION', ids: [text.id, arrow.id] });
      }
    }
  }
  return diagnostics;
}
