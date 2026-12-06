import { iconFileId } from '../assets/iconFile.js';
import { editorialToneFor, isEditorialTitleFirstProfile } from '../source/profiles.js';
import type { Box } from '../graph-layout/types.js';
import type { DrawingModel, DrawNode, DrawEdge, DrawArrowhead, DrawStrokeStyle, DrawGuideRole, DrawGuideRelation } from '../scene/types.js';
import type { CardOptions } from './cards/template.js';
import type { CardCopy } from './cards/geometry.js';

type NativeLegendRole = Omit<DrawGuideRole, 'label' | 'glyph'> & {
  label: NativePresentation['typeLabel'];
  glyph: NativePresentation['glyph'];
};
type PaletteKey = keyof typeof import('./cards/templates/c4-2b.js').NATIVE_PALETTE;
const diagramTypePalettes: Record<string, PaletteKey | undefined> = { Person: 'system', 'Software System': 'system', Container: 'container', Component: 'component' };
const c4TypePalettes: Record<string, PaletteKey | undefined> = { ...diagramTypePalettes, 'Data Store': 'store', Artifact: 'store' };

import { archimateTypeLabel, archimateRelationStyle } from './archimatePresentation.js';
import { ARCHIMATE_PROFILE } from '../presentation/profiles.js';
import { STRUCTURE_PROFILE, SCENARIO_PROFILE } from '../presentation/profiles.js';
import { activeNodeAppearance, cardTemplate, currentCardTemplate, isDiagramCardTemplate, isEditorialTitleFirstTemplate, isRoleCardTemplate, modelCardTemplate } from './cards/template.js';
import { E2 } from './cards/templates/e2.js';
import { cardLayout, cardBodyParts, cardFramePaint, roleHeaderBox } from './cards/geometry.js';
import { nativeTextWidth } from './cards/text.js';
import { glyphParts } from './cards/glyphs.js';
import { diagramLanguage, presentationLabels } from './cards/labels.js';
export const NATIVE_CARD = currentCardTemplate().card;
export const NATIVE_PALETTE = currentCardTemplate().palette;
export { glyphParts, iconRole } from './cards/glyphs.js';
export { nativeTextWidth, wrapNativeText, matchesNativeText } from './cards/text.js';
export const PERSON_CARD = NATIVE_CARD;
import { isDecisionNode } from '../presentation/profiles.js';
import {
  C4_REFERENCE_PROFILE,
  EDITORIAL_PROFILE,
  diagramEdgeStyle,
  isRoleCardProfile, isTitleFirstProfile,
  isEditorialPresentationProfile,
  isDiagramPresentationProfile,
  relationPresentation,
} from '../presentation/profiles.js';

export const NATIVE_SCENE_PRESENTATION = currentCardTemplate().id;
export const EDGE_FONT_SIZE = 19;

type Palette = { stroke: string; fill: string; ink: string; panel: string; text: string; secondary: string; badge?: string };
export type NativePresentation = {
  shape: 'rectangle' | 'diamond';
  glyph: string | null;
  palette: Palette;
  typeLabel: string | null | undefined;
  iconId?: string;
  badge?: string;
  strokeStyle?: DrawStrokeStyle;
  strokeWidth?: number;
  body?: DrawGuideRole['body'];
  roundness?: { type: 1 | 2 | 3; value?: number } | null;
};
export type NativeEdgeStyle = {
  strokeColor: string;
  strokeWidth: number;
  strokeStyle?: DrawStrokeStyle;
  startArrowhead: DrawArrowhead | null;
  endArrowhead: DrawArrowhead | null;
};
const presentation = (shape: NativePresentation['shape'], glyph: NativePresentation['glyph'], palette: Palette, typeLabel: string | null): NativePresentation => Object.freeze({ shape, glyph, palette, typeLabel });
const NATIVE_PRESENTATION = new Map([
  ['Person', presentation('rectangle', 'person', E2.palette.system, 'Person')],
  ['Software System', presentation('rectangle', 'software-system', E2.palette.system, 'Software System')],
  ['Container', presentation('rectangle', 'container', E2.palette.container, 'Container')],
  ['Component', presentation('rectangle', 'component', E2.palette.component, 'Component')],
  ['Data Store', presentation('rectangle', 'data-store', E2.palette.store, 'Data Store')],
  ['Artifact', presentation('rectangle', 'artifact', E2.palette.store, 'Artifact')],
  ['external:Person', presentation('rectangle', 'person', E2.palette.external, 'Person')],
  ['external:Software System', presentation('rectangle', 'software-system', E2.palette.external, 'Software System')],
  ['decision', presentation('diamond', null, E2.palette.decision, null)],
  ['invalid', presentation('rectangle', null, E2.palette.decision, null)],
]);

/** One admitted C4 type resolves every visible card attribute. The contract
 * module remains the owner of which kind/type/external combinations are valid. */
function savedRole(node: DrawNode): NativePresentation {
  if (isDecisionNode(node)) return NATIVE_PRESENTATION.get('decision')!;
  const type = node?.technical?.type;
  const admitted = NATIVE_PRESENTATION.get(node?.technical?.external === true ? `external:${type}` : type!);
  if (!admitted || node.invalidRole === true) return Object.freeze({ ...NATIVE_PRESENTATION.get('invalid')!, typeLabel: type });
  return admitted;
}
export function resolveNativePresentation(node: DrawNode, options?: CardOptions): NativePresentation {
  const template = cardTemplate(options);
  const base = resolveRole(node, template, options);
  const catalog = template.nodeAppearance;
  if (!catalog || !Object.hasOwn(catalog, node.id)) return base;
  const { shape, iconId, badge } = catalog[node.id];
  const strokeStyle = base.strokeStyle ?? (node.status === 'unknown' ? 'dotted' : node.status === 'proposed' ? 'dashed' : 'solid');
  return { ...base, strokeStyle, ...(isDiagramCardTemplate(template) && {strokeWidth:template.card.strokeWidth}), ...(shape && {body: shape === 'card' ? 'rectangle' : shape}),
    ...(iconId && {iconId}), ...(badge && {badge}) };
}

function resolveRole(node: DrawNode, template: ReturnType<typeof modelCardTemplate>, options?: CardOptions): NativePresentation {
  if (template.id === ARCHIMATE_PROFILE) return { shape: 'rectangle', glyph: node.notation!.type, palette: node.notation!.type === 'data-object' ? template.palette.data : template.palette.application, typeLabel: archimateTypeLabel(node.notation!.type), roundness: node.notation!.type === 'application-process' ? { type: 3, value: 12 } : null };
  if (template.id === SCENARIO_PROFILE) {
    const names: Record<string, string | undefined> = (options?.guideLanguage ?? node.technical?.language) === 'ru'
      ? { action: 'Действие', artifact: 'Данные / артефакт', store: 'Хранилище', service: 'Сервис', decision: 'Решение', outcome: 'Исход' }
      : { action: 'Action', artifact: 'Data / artifact', store: 'Store', service: 'Service', decision: 'Decision', outcome: 'Outcome' };
    const key = ['artifact', 'store'].includes(node.kind) ? 'store' : node.kind === 'service' ? 'container' : 'component';
    const palette = { ...template.palette[key] };
    if (node.kind === 'decision') Object.assign(palette, { fill: '#FFF8E6', stroke: '#BE861F', panel: '#FFF8E6' });
    if (node.kind === 'outcome') Object.assign(palette, { fill: '#FFF1EF', stroke: '#C77368', panel: '#FFF1EF' });
    return { shape: 'rectangle', glyph: null, body: 'rectangle', typeLabel: names[node.kind], palette };
  }
  if (template.id === 'task-card-v1') {
    const tone = editorialToneFor(template.nodeTones, node.id);
    return { shape: 'rectangle', glyph: null, body: 'rectangle',
      typeLabel: node.technical?.language === 'ru' ? 'Задача' : 'Task',
      palette: tone ? template.palette[tone] : template.palette.component };
  }
  const original = savedRole(node);
  const labels = presentationLabels(options?.guideLanguage ?? node.technical?.language);
  const saved = { ...original, typeLabel: (labels.types as Record<string, string | undefined>)[original.typeLabel!] ?? original.typeLabel };
  if (isRoleCardTemplate(template)) {
    const type = node.technical?.type, external = node.technical?.external === true;
    const decision = isDecisionNode(node);
    const role = decision ? 'decision' : type === 'Person' ? 'person' : type === 'Data Store' ? 'store'
      : type === 'Artifact' ? 'artifact' : external ? 'external' : 'component';
    const tone = editorialToneFor(template.nodeTones, node.id);
    const titleFirst = isTitleFirstProfile(template.id);
    const ordinary = isEditorialTitleFirstProfile(template.id) && !external && !decision && (type ?? 'Component') === 'Component';
    const key = external ? 'external' : titleFirst && type === 'Container' ? 'container'
      : titleFirst && type === 'Software System' ? 'system' : role;
    const palette = (template.id === 'editorial-v3' || isEditorialTitleFirstTemplate(template))
      ? template.palette[tone ?? (template.accentId === node.id ? 'accent' : key)] : template.palette[key];
    const typeLabel = decision ? labels.types.Decision : (labels.types as Record<string, string>)[type ?? 'Component'] ?? type;
    return { shape: 'rectangle', body: role === 'store' ? 'cylinder' : decision ? 'hexagon' : (template.id === 'c4-modern-v1' || template.id === 'c4-modern-v2' || template.id === 'editorial-v4') && role === 'artifact' ? 'document' : 'rectangle',
      glyph: ordinary ? null : role === 'external' ? 'software-system' : decision ? 'decision' : template.id === 'c4-modern-v1' && role === 'component' ? 'component' : NATIVE_PRESENTATION.get(type ?? 'Component')?.glyph ?? 'component',
      typeLabel: ordinary ? null : external ? [labels.external, typeLabel].join(' · ') : typeLabel, palette,
      strokeWidth: template.card.strokeWidth,
      strokeStyle: node.status === 'unknown' ? 'dotted' : external || node.status === 'proposed' ? 'dashed' : 'solid' };
  }
  if (isDiagramCardTemplate(template)) {
    const store = ['Data Store', 'Artifact'].includes(node.technical?.type!);
    const key = store ? 'store' : isEditorialPresentationProfile(template.id) && template.accentId === node.id ? 'accent'
      : node.technical?.external ? 'external'
        : (diagramTypePalettes[node.technical?.type!] ?? 'component');
    const tone = editorialToneFor(template.nodeTones, node.id);
    const palette = template.id === 'editorial-v2' && tone ? template.palette[tone]
      : (template.palette as typeof template.palette & { accent: Palette })[key];
    return { ...saved, shape: 'rectangle', glyph: node.technical?.type === 'Person' ? 'person' : null,
      body: template.id === C4_REFERENCE_PROFILE && store ? 'cylinder' : 'rectangle', palette };
  }
  if (template.id !== 'c4-2b' && template.id !== STRUCTURE_PROFILE) return saved;
  const key = node.technical?.external ? 'external' : isDecisionNode(node) ? 'decision'
    : (c4TypePalettes[node.technical?.type!] ?? 'decision');
  if (template.id === STRUCTURE_PROFILE) return { ...saved, shape: 'rectangle', glyph: null, body: 'rectangle', palette: template.palette[key] };
  return { ...saved, typeLabel: isDecisionNode(node) ? labels.types.Decision : saved.typeLabel, shape: 'rectangle', glyph: isDecisionNode(node) ? 'decision' : saved.glyph,
    body: isDecisionNode(node) ? 'hexagon' : node.technical?.type === 'Data Store' ? 'cylinder' : 'rectangle', palette: template.palette[key] };
}
export const nativePerson = (node: DrawNode) => resolveNativePresentation(node).glyph === 'person';
export const nativePalette = (node: DrawNode) => resolveNativePresentation(node).palette;
export const nativeShape = (node: DrawNode, options?: CardOptions) => resolveNativePresentation(node, options).shape;
export const nativeTypeLabel = (node: DrawNode, options?: CardOptions) => resolveNativePresentation(node, options).typeLabel;


export const personTextInset = NATIVE_CARD.padding;
export const personPickerLabel = (node: DrawNode) => nativePerson(node)
  ? [node.label, nativeTypeLabel(node), node.technical.responsibility].filter(Boolean).join('. ') : node.label;
export const nodeGlyph = (node: DrawNode, options?: CardOptions) => resolveNativePresentation(node, options).glyph;


export function nativeCardLayout(node: DrawNode, copy: CardCopy = {}, width?: number, options?: CardOptions) {
  const template = cardTemplate(options), resolved = resolveNativePresentation(node, { template });
  return cardLayout(node, resolved, copy, width, template);
}
export function nativeCardGlyphs(node: DrawNode, box: Box, container = false, options?: CardOptions) {
  const template = cardTemplate(options), resolved = resolveNativePresentation(node, { template });
  const { glyph, palette } = resolved;
  if (template.id === STRUCTURE_PROFILE || template.id === SCENARIO_PROFILE) return [];
  const titleFirst = isTitleFirstProfile(template.id);
  const referencePerson = template.id === C4_REFERENCE_PROFILE && glyph === 'person';
  const header = titleFirst ? cardLayout(node, resolved, {}, box.width, template).glyphBox
    : isDiagramCardTemplate(template) ? roleHeaderBox(template, resolved, box.width) : undefined;
  if (!header && isDiagramPresentationProfile(template.id) && glyph !== 'person') return [];
  const card = glyph === 'person' ? template.person : template.card;
  const current = template.id === 'c4-2b';
  const top = header ? header.y : current ? card.padding + (node.technical?.type === 'Data Store' ? 16 : 0)
    : template.id === undefined && glyph === 'person' && !container ? (box.height - card.glyphSize) / 2 : card.padding;
  const left = header ? header.x : current || referencePerson ? (box.width - card.glyphSize) / 2 : card.padding;
  const badge = titleFirst ? [] : header ? [{ role: 'icon-badge', type: template.id === 'c4-modern-v1' && glyph === 'person' ? 'ellipse' : 'rectangle', x: box.x + left, y: box.y + top,
    width: header.width, height: header.height, backgroundColor: palette.panel, strokeColor: 'transparent',
    roundness: template.id === 'c4-modern-v1' && glyph === 'person' ? null : { type: 3, value: 5 }, strokeWidth: 0 }] : current ? [{ role: 'icon-badge', type: glyph === 'person' ? 'ellipse' : 'rectangle', x: box.x + (box.width-template.card.badgeSize)/2,
    y: box.y + top, width: template.card.badgeSize, height: template.card.badgeSize, strokeColor: 'transparent',
    backgroundColor: palette.badge, strokeWidth: 0, roundness: glyph === 'person' ? null : { type: 3, value: 8 } }] : [];
  if (resolved.iconId && header) {
    const offset = (header.width - card.glyphSize) / 2;
    return [...badge, { role: 'icon-image', type: 'image', x: box.x + header.x + offset, y: box.y + header.y + offset,
      width: card.glyphSize, height: card.glyphSize, fileId: iconFileId(resolved.iconId, palette.ink),
      status: 'saved', scale: [1, 1], crop: null, roundness: null, strokeWidth: 0 }];
  }
  if (header && !glyph) return [];
  return [...badge, ...glyphParts(glyph, card.glyphSize, { legacy: template.id === undefined, template }).map(({ x, y, points, paint, ...part }) => {
    const [dx, dy] = points?.[0] ?? [0, 0];
    return { ...part, x: box.x + left + (header ? (header.width - card.glyphSize) / 2 : 0) + x + dx,
      y: box.y + top + (header ? (header.height-card.glyphSize)/2 : current ? (template.card.badgeSize-card.glyphSize)/2 : 0) + y + dy,
      ...(points ? { points: points.map(([px, py]) => [px-dx, py-dy]) } : {}),
      strokeColor: palette.ink,
      backgroundColor: paint === 'ink' ? palette.ink : paint === 'panel' ? palette.panel : 'transparent',
      strokeWidth: titleFirst ? 1.8 : referencePerson ? template.person.strokeWidth : 2.5, roundness: null, startArrowhead: null, endArrowhead: null };
  })];
}
export function nativeCardDecorations(node: DrawNode, box: Box, options?: CardOptions) {
  const template = cardTemplate(options);
  if (template.nodeAppearance && Object.hasOwn(template.nodeAppearance, node.id) && template.nodeAppearance[node.id].badge) {
    const badge = nativeCardLayout(node, {}, box.width, {template}).badgeBox!;
    const { palette } = resolveNativePresentation(node,{template});
    return [{ role:'badge-shape', type:'rectangle', ...badge, x:box.x+badge.x, y:box.y+badge.y,
      backgroundColor:palette.panel, strokeColor:palette.ink, fillStyle:'solid', strokeWidth:1,
      strokeStyle:'solid' as const, roughness:0, opacity:100, roundness:{type:3,value:4} }];
  }
  if (template.id === 'task-card-v1') {
    const anatomy = nativeCardLayout(node, {}, box.width, { template });
    const outcome = anatomy.tiers.find(tier => tier.role === 'outcome');
    const { palette } = resolveNativePresentation(node, { template });
    return outcome ? [{ role: 'outcome-rule', type: 'rectangle', x: box.x + anatomy.padding, y: box.y + outcome.y! - 10,
      width: box.width - anatomy.padding * 2, height: 1, strokeColor: 'transparent', backgroundColor: palette.stroke,
      strokeWidth: 0, strokeStyle: 'solid' as const, fillStyle: 'solid', roughness: 0, opacity: 100, roundness: null }] : [];
  }
  if (template.id !== EDITORIAL_PROFILE || !node.technical?.tag) return [];
  const anatomy = nativeCardLayout(node, {}, box.width, { template });
  const tag = anatomy.tiers.find(tier => tier.role === 'tag');
  if (!tag) return [];
  const width = Math.min(tag.width, nativeTextWidth(tag.originalText!, tag.fontSize) + 12);
  return [{ role: 'tag-shape', type: 'rectangle', x: box.x + tag.inset, y: box.y + tag.y! - 2,
    width, height: tag.height + 4, strokeColor: '#A9AAAE', backgroundColor: 'transparent',
    strokeWidth: 1, strokeStyle: 'solid' as const, roughness: 0, opacity: 100, roundness: { type: 3, value: 3 } }];
}
export function nativeCardBody(node: DrawNode, box: Box, options?: CardOptions) {
  const template = cardTemplate(options), resolved = resolveNativePresentation(node, { template });
  const parts = cardBodyParts(resolved.body, box, resolved.palette, (template.card as { capHeight?: number }).capHeight ?? (template.id === 'editorial-v2' ? 24 : undefined));
  if (template.id === 'editorial-v2' || template.id === C4_REFERENCE_PROFILE) return parts.map(part => ({ ...part, strokeWidth: template.card.strokeWidth }));
  if (!isRoleCardTemplate(template)) return parts;
  return parts.map(part => ({ ...part, strokeStyle: resolved.strokeStyle, strokeWidth: template.card.strokeWidth,
    backgroundColor: part.role === 'card-cap' ? resolved.palette.panel : part.backgroundColor }));
}
export function nativeNodeStyle(node: DrawNode, options?: CardOptions) {
  const template = cardTemplate(options), { palette, shape, body, roundness, strokeStyle } = resolveNativePresentation(node, { template });
  if (template.id === ARCHIMATE_PROFILE) return { strokeColor: palette.stroke, backgroundColor: palette.fill, strokeStyle: 'solid' as const, roundness };
  return { ...cardFramePaint(body, palette), ...(strokeStyle ? { strokeStyle } : {}),
    ...(isDiagramCardTemplate(template) ? { strokeWidth: template.card.strokeWidth } : {}),
    ...(shape === 'rectangle' ? { roundness: { type: 3, value: (template.id === 'c4-modern-v1' || template.id === 'c4-modern-v2') && node.technical.type === 'Person' ? template.person.radius : nativePerson(node) && template.id === 'c4-2b' ? template.card.personRadius : (template.card as { radius?: number }).radius ?? 12 } } : {}) };
}
export function nativeEdgeStyle(edge: DrawEdge, model?: Pick<DrawingModel, 'presentationProfile' | 'layout'>): NativeEdgeStyle {
  if (model?.presentationProfile === ARCHIMATE_PROFILE) return archimateRelationStyle(edge);
  if (isDiagramPresentationProfile(model?.presentationProfile)) {
    return diagramEdgeStyle(model!, edge.id);
  }
  return { strokeColor: edge.kind === 'data' ? '#2563eb' : '#64748b', strokeWidth: 1.75,
    startArrowhead: null, endArrowhead: edge.kind === 'data' ? 'triangle' : 'arrow' };
}

export function roleLegendLabel(node: DrawNode, template: ReturnType<typeof modelCardTemplate>,
  resolved: NativePresentation, language = node.technical?.language) {
  const labels = presentationLabels(language);
  const emphasis = editorialToneFor(template.nodeTones, node.id) ?? (template.accentId === node.id ? 'accent' : undefined);
  const role = resolved.typeLabel ?? (isEditorialTitleFirstProfile(template.id) ? (language === 'ru' ? 'Действие' : 'Action') : undefined);
  return [role, emphasis && labels.emphasis[emphasis],
    node.status !== 'current' && labels.statuses[node.status]].filter(Boolean).join(' · ');
}

/** Model-backed, present-only key with explicit authored types. No label or
 * layout guesses. */
export function nativeLegend(model: Pick<DrawingModel, 'nodes' | 'edges' | 'presentationProfile'> & Partial<Pick<DrawingModel, 'layout'>>, options?: CardOptions) {
  const extended = isRoleCardProfile(model.presentationProfile) || !!activeNodeAppearance(model.layout?.presentation?.nodeAppearance);
  if (extended && !options?.template) {
    options = { ...options, template: modelCardTemplate({ ...model, layout: model.layout ?? { family: 'semantic' } }) };
  }
  const roles = new Map<string, NativeLegendRole>();
  for (const node of model.nodes) {
    const resolved = resolveNativePresentation(node, options);
    const { shape, glyph, body, typeLabel, palette: { fill, stroke, ink, panel } } = resolved;
    const labels = presentationLabels(options?.guideLanguage ?? node.technical?.language, model.presentationProfile);
    const roleLabel = model.presentationProfile !== ARCHIMATE_PROFILE && isDecisionNode(node) ? labels.types.Decision : typeLabel;
    const label = extended
      ? roleLegendLabel(node, cardTemplate(options), resolved, options?.guideLanguage) : roleLabel;
    const saved = savedRole(node);
    const id = extended ? JSON.stringify([label, glyph, body, fill, stroke, resolved.strokeStyle, resolved.iconId])
      : model.presentationProfile === ARCHIMATE_PROFILE ? node.notation!.type : JSON.stringify([node.technical.external === true, saved.shape, saved.glyph, label]);
    roles.set(id, { id, label, shape, glyph: resolved.iconId ? null : glyph, body, fill, stroke, ink, panel,
      ...(resolved.iconId && {iconId:resolved.iconId}),
      ...(resolved.strokeStyle ? { strokeStyle: resolved.strokeStyle, strokeWidth: resolved.strokeWidth } : {}), ...(model.presentationProfile === ARCHIMATE_PROFILE ? { roundness: resolved.roundness } : {}) });
  }
  if (model.presentationProfile === ARCHIMATE_PROFILE) {
    const relations = [...new Map(model.edges.map((edge): [string, DrawGuideRelation] => {
      const style = archimateRelationStyle(edge), id = edge.notation!.type === 'access' ? `access-${edge.notation!.mode}` : edge.notation!.type;
      return [id, { id, label: edge.notation!.type === 'flow' ? 'Flow (not execution order)' : edge.notation!.type === 'association' ? 'Directed Association (reviewed action)' : edge.notation!.mode === 'read' ? 'Access read: data → consumer' : 'Access write: active → data', stroke: style.strokeColor, arrowhead: style.endArrowhead, startArrowhead: style.startArrowhead, strokeStyle: style.strokeStyle }];
    })).values()];
    return { roles: [...roles.values()], relations };
  }
  const relations: DrawGuideRelation[] = [];
  const labels = presentationLabels(options?.guideLanguage ?? diagramLanguage(model), model.presentationProfile);
  if (isRoleCardProfile(model.presentationProfile)) {
    const seen = new Set<string>();
    const context = { presentationProfile: model.presentationProfile, layout: model.layout ?? { family: 'semantic' as const } };
    for (const edge of model.edges) {
      const choice = relationPresentation(context, edge.id), id = choice.line + '-' + choice.colour;
      if (seen.has(id)) continue;
      seen.add(id);
      const style = nativeEdgeStyle(edge, context);
      relations.push({ id, label: [choice.line, choice.colour].join(' '), stroke: style.strokeColor,
        strokeStyle: style.strokeStyle, strokeWidth: style.strokeWidth, arrowhead: style.endArrowhead });
    }
  } else {
    if (model.edges.some(edge => edge.kind !== 'data')) relations.push({ id: 'flow', label: labels.flow, stroke: '#64748b', arrowhead: 'arrow' });
    if (model.edges.some(edge => edge.kind === 'data')) relations.push({ id: 'data', label: labels.data, stroke: '#2563eb', arrowhead: 'triangle' });
  }
  return { roles: [...roles.values()].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0).map((role, index) => ({ ...role, id: `role-${index}` })), relations };
}
