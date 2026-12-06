import { titleFirstLayout } from './titleFirstLayout.js';
import { cornerCut } from './titleFirstWidth.js';
import type { Box } from '../../graph-layout/types.js';
import type { DrawNode } from '../../scene/types.js';
import type { NativePresentation } from '../nativePresentation.js';
import { isDiagramCardTemplate, isRoleCardTemplate, isTitleFirstTemplate, type CardTemplate, type DiagramTemplate, type RoleCardTemplate } from './template.js';
import { ARCHIMATE_PROFILE } from '../profiles.js';
import type { SourceDiagnostic } from '../../source/types.js';
import { taskCardLayout } from './taskLayout.js';
import { fitCard } from '../../card/fit.js';
import { STRUCTURE_PROFILE, SCENARIO_PROFILE } from '../../presentation/profiles.js';
import { isDecisionNode } from '../../presentation/profiles.js';
import { handwrittenTextWidth } from './handwrittenMetrics.js';
import { nativeTextWidth, wrapNativeText } from './text.js';
import { presentationLabels } from './labels.js';
import { C4_REFERENCE_PROFILE, hasEditorialCardOptions, isEditorialPresentationProfile } from '../../presentation/profiles.js';

type CompactTemplate = Extract<CardTemplate, { id: typeof STRUCTURE_PROFILE | typeof SCENARIO_PROFILE }>;
type SavedTemplate = Extract<CardTemplate, { id: 'e2' | undefined | typeof ARCHIMATE_PROFILE }>;
export type CardTextError = Error & { code?: 'CARD_TEXT_OVERFLOW'; diagnostics?: SourceDiagnostic[] };
export type CardCopy = { name?: string; responsibility?: string; type?: string };
type CardTier = {
  role: string;
  originalText?: string;
  text: string;
  fontSize: number;
  inset: number;
  y?: number;
  width: number;
  height: number;
  gap: number;
  color: string;
  maxLines?: number;
  fontFamily?: number;
  textAlign?: 'left' | 'center' | 'right';
};
export interface CardLayout {
  width: number;
  height: number;
  tiers: CardTier[];
  padding: number;
  contentHeight: number;
  textAlign: 'left' | 'center';
  glyph: NativePresentation['glyph'];
  glyphSize: number;
  textInset?: number;
  headerInset?: number;
  badgeBox?: Box;
  glyphBox?: Box;
}

/** Relative badge bounds shared by text measurement and native glyph placement. */
export function roleHeaderBox(template: RoleCardTemplate, resolved: NativePresentation, width: number): Box;
export function roleHeaderBox(template: DiagramTemplate, resolved: NativePresentation, width: number): Box | undefined;
export function roleHeaderBox(template: DiagramTemplate, resolved: NativePresentation, width: number) {
  if (!isRoleCardTemplate(template) && !resolved.iconId && !resolved.badge) return undefined;
  const { padding } = template.card;
  const badgeSize = isRoleCardTemplate(template) ? template.card.badgeSize : resolved.glyph || resolved.iconId ? 32 : 0;
  const capHeight = 'capHeight' in template.card ? template.card.capHeight : 24;
  return { x: padding + (resolved.body === 'hexagon' ? cornerCut(width) : 0),
    y: padding + (resolved.body === 'cylinder' ? capHeight : 0), width: badgeSize, height: badgeSize };
}

function diagramLayout(node: DrawNode, resolved: NativePresentation, requestedWidth: number | undefined, template: DiagramTemplate): CardLayout {
  const card = resolved.glyph === 'person' ? template.person : template.card;
  const centered = template.id === C4_REFERENCE_PROFILE;
  const cleanEditorial = hasEditorialCardOptions(template.id);
  const size = template.nodeSizes?.[node.id];
  const extraWide = 'extraWide' in template && size === 'extra-wide' ? template.extraWide : undefined;
  const width = requestedWidth ?? extraWide?.width ?? (size === 'wide' ? card.wideWidth : card.width);
  const maxHeight = extraWide?.maxHeight ?? card.maxHeight;
  const header = roleHeaderBox(template, resolved, width);
  const roleText = isRoleCardTemplate(template) ? resolved.typeLabel : undefined;
  const growCopy = extraWide !== undefined || template.id === 'c4-modern-v1';
  const sources = [
    ...(header && roleText ? [{ role: 'type', originalText: roleText, displayText: roleText,
      fontSize: card.typeSize, maxLines: 2, fontFamily: template.id === 'c4-modern-v1' ? 3 : 2, color: resolved.palette.ink }] : []),
    ...(node.technical?.tag ? [{ role: 'tag', originalText: node.technical.tag, displayText: node.technical.tag, fontSize: card.tagSize, maxLines: 1, fontFamily: centered || cleanEditorial ? 2 : 3, color: centered ? resolved.palette.text : '#5A6580' }] : []),
    { role: 'name', originalText: node.label, displayText: node.label, fontSize: card.nameSize, maxLines: growCopy ? Infinity : 2, fontFamily: 2, color: resolved.palette.text },
    ...(node.technical?.technology ? [{ role: 'technology', originalText: node.technical.technology,
      displayText: centered ? `[${node.technical.technology}]` : node.technical.technology,
      fontSize: card.technologySize, maxLines: template.id === 'c4-modern-v1' ? Infinity : 2, fontFamily: centered || cleanEditorial ? 2 : 3, color: resolved.palette.secondary }] : []),
    ...(node.technical?.responsibility ? [{ role: 'responsibility', originalText: node.technical.responsibility,
      displayText: node.technical.responsibility, fontSize: card.responsibilitySize, maxLines: growCopy ? Infinity : centered ? 4 : 3,
      fontFamily: 2, color: centered ? resolved.palette.text : resolved.palette.secondary }] : []),
    ...(node.status === 'current' ? [] : [{ role: 'claim', originalText: presentationLabels(node.technical?.language).statuses[node.status],
      displayText: presentationLabels(node.technical?.language).statuses[node.status], fontSize: card.tagSize,
      maxLines: 1, fontFamily: 2, color: resolved.palette.secondary }]),
  ];
  const sideCut = resolved.body === 'hexagon' ? cornerCut(width) : 0;
  const inset = card.padding + sideCut;
  const rightInset = inset + (resolved.body === 'document' ? cornerCut(width) : 0);
  const editorialPerson = !header && isEditorialPresentationProfile(template.id) && resolved.glyph === 'person';
  const referencePerson = centered && !header && resolved.glyph === 'person';
  const hasTag = sources.some(source => source.role === 'tag');
  const measureBadge = template.handwritten ? handwrittenTextWidth : nativeTextWidth;
  let badgeBox: Box | undefined, inlineBadge = false;
  if (resolved.badge && header) {
    const badgeWidth = Math.ceil(measureBadge(resolved.badge, card.tagSize)) + 16;
    if (badgeWidth > width - inset - rightInset) {
      const message = 'Badge on card ' + node.id + ' exceeds the available header width.';
      throw Object.assign(new Error(message), { code:'CARD_TEXT_OVERFLOW',
        diagnostics:[{code:'CARD_TEXT_OVERFLOW', path:'/nodes/' + node.id + '/badge', message}] });
    }
    const roleWidth = roleText ? measureBadge(roleText, card.typeSize) * (template.id === 'c4-modern-v1' && !template.handwritten ? 1.25 : 1) : 0;
    const right = width - rightInset;
    inlineBadge = header.x + header.width + (header.width ? card.glyphGap : 0) + roleWidth + (roleWidth ? 8 : 0) <= right-badgeWidth;
    const height = card.tagSize * 1.25 + 8;
    badgeBox = { x: header.width ? right-badgeWidth : inset, y: header.y + (inlineBadge ? Math.max(0,(header.height-height)/2) : header.height + 6),
      width: badgeWidth, height };
  }
  let y = header?.y ?? (card.padding
    + (resolved.body === 'cylinder' ? (template.id === 'editorial-v2' ? 24 : 20) : 0)
    + (referencePerson ? card.glyphSize + card.glyphGap : 0));
  const tiers = sources.map((source, index): CardTier => {
    let gap = index === 0 ? 0 : 6;
    if (header && source.role !== 'type' && (badgeBox || resolved.iconId)) {
      y = Math.max(y, header.y + header.height, badgeBox ? badgeBox.y + badgeBox.height : 0);
      if (index === 0) gap = 8;
    }
    if (cleanEditorial && index > 0) {
      if (source.role === 'name') gap = 8;
      if (source.role === 'responsibility') gap = 10;
    }
    y += gap;
    if (editorialPerson && source.role === 'name' && hasTag) {
      const clearY = card.padding + card.glyphSize + card.glyphGap;
      if (y < clearY) { gap += clearY - y; y = clearY; }
    }
    const sharesGlyphRow = editorialPerson && (source.role === 'tag' || source.role === 'name' && !hasTag);
    const tierInset = header && source.role === 'type' ? header.x + header.width + card.glyphGap : sharesGlyphRow ? card.padding + card.glyphSize + card.glyphGap : inset;
    const tierWidth = source.role === 'type' && badgeBox && inlineBadge
      ? badgeBox.x - 8 - tierInset : width - tierInset - rightInset;
    const measure = template.handwritten ? handwrittenTextWidth : source.fontFamily === 3 ? (text: string, size: number) => nativeTextWidth(text, size) * 1.25 : nativeTextWidth;
    const text = wrapNativeText(source.displayText, tierWidth, source.fontSize, measure, template.savedLegacyBullets ? { legacyBullets: true } : undefined);
    const lines = text.split('\n').length;
    if (lines > source.maxLines) {
      const error: CardTextError = new Error(`Card ${node.id} ${source.role} exceeds the ${source.maxLines}-line profile budget.`);
      error.code = 'CARD_TEXT_OVERFLOW';
      error.diagnostics = [{ code: error.code, path: `/nodes/${node.id}/${source.role}`, message: error.message }];
      throw error;
    }
    const height = lines * source.fontSize * 1.25;
    const tier: CardTier = { ...source, text, inset: tierInset, y, width: tierWidth, height, gap, textAlign: centered ? 'center' : 'left' };
    if (header && source.role === 'type') {
      tier.y = y + Math.max(0, (header.height - height) / 2);
      y += Math.max(header.height, height);
      if (badgeBox && !inlineBadge) badgeBox.y = y + 6;
    } else y += height;
    return tier;
  });
  if (badgeBox && resolved.badge) tiers.push({role:'badge', originalText:resolved.badge, text:resolved.badge,
    fontSize:card.tagSize, fontFamily:2, inset:badgeBox.x+6, y:badgeBox.y+4,
    width:badgeBox.width-12, height:card.tagSize*1.25, gap:0, color:resolved.palette.ink });
  const height = Math.max(card.minHeight, y + card.padding);
  if (height > maxHeight) {
    const error: CardTextError = new Error(`Card ${node.id} exceeds the ${maxHeight}-unit profile height budget.`);
    error.code = 'CARD_TEXT_OVERFLOW';
    error.diagnostics = [{ code: error.code, path: `/nodes/${node.id}`, message: error.message }];
    throw error;
  }
  return { width, height, tiers, ...(badgeBox && {badgeBox}), padding: card.padding, contentHeight: height - 2 * card.padding,
    textAlign: centered ? 'center' : 'left', glyph: resolved.glyph, glyphSize: card.glyphSize };
}

/** E2 anatomy shared by layout and the official scene. Legacy mode is only a
 * saved-scene reference; canonical text and the semantic model stay unchanged. */
function savedLayout(node: DrawNode, resolved: NativePresentation, copy: CardCopy, width: number, template: SavedTemplate): CardLayout {
  const labels = presentationLabels(node.technical?.language);
  const legacy = template.id === undefined;
  const { shape, glyph, palette } = resolved;
  const person = resolved.glyph === 'person', e2 = !legacy && shape === 'rectangle';
  const card = person ? template.person : template.card;
  const measure = template.handwritten ? handwrittenTextWidth : e2 ? nativeTextWidth : (text: string, size: number) => nativeTextWidth(text, size, true);
  const textInset = glyph ? card.padding + card.glyphSize + card.glyphGap : card.padding;
  const usable = shape === 'rectangle' ? width - textInset - card.padding : width * 0.5 - 2 * card.padding;
  const type = resolved.typeLabel === null ? ''
    : copy.type ?? [resolved.typeLabel, node.technical?.technology].filter(Boolean).join(' · ');
  const sources = [
    ...(!e2 ? [{ role: 'type', originalText: type, text: type.toUpperCase(), fontSize: card.typeSize, gap: 0, color: palette.secondary }] : []),
    { role: 'name', originalText: copy.name ?? node.label, text: copy.name ?? node.label, fontSize: card.nameSize,
      gap: e2 ? 0 : isDecisionNode(node) ? card.typeSize * 1.25 + 8 : 8, color: palette.text },
    { role: 'responsibility', originalText: copy.responsibility ?? node.technical.responsibility, text: copy.responsibility ?? node.technical.responsibility, fontSize: card.responsibilitySize, gap: e2 ? 14 : 10, color: palette.text },
    ...(e2 ? [{ role: 'type', originalText: type, text: type, fontSize: card.typeSize, gap: 18, color: palette.secondary }] : []),
    ...(node.status === 'current' ? [] : [{ role: 'claim', originalText: labels.statuses[node.status],
      text: labels.statuses[node.status], fontSize: card.typeSize, gap: 10, color: palette.secondary }]),
  ].filter((tier): tier is typeof tier & { text: string } => typeof tier.text === 'string' && tier.text.length > 0);
  const tiers = sources.map(tier => {
    const inset = shape !== 'rectangle' ? (width - usable) / 2 : e2 && tier.role !== 'name' ? card.padding : textInset;
    const tierWidth = e2 ? width - inset - card.padding : usable;
    let fontSize = tier.fontSize;
    if (tier.role === 'name' || tier.role === 'responsibility') {
      const words = tier.text.match(/\S+/gu) || [];
      const minimumSize = tier.role === 'name' ? card.minimumNameSize : card.minimumResponsibilitySize;
      // Readable copy shrinks within its accepted tier scale before a word is
      // split. At the minimum size, genuinely over-wide words may still wrap.
      while (fontSize > minimumSize && words.some(word => measure(word, fontSize) > tierWidth)) fontSize--;
    }
    const wrapOptions = template.savedLegacyBullets ? { legacyBullets: true } : undefined;
    if (tier.role === 'name') {
      while (fontSize > card.minimumNameSize && wrapNativeText(tier.text, tierWidth, fontSize, measure, wrapOptions).split('\n').length > 2) fontSize--;
    }
    const text = wrapNativeText(tier.text, tierWidth, fontSize, measure, wrapOptions);
    return { ...tier, text, fontSize, inset, width: tierWidth, height: Math.max(e2 && tier.role === 'name' ? card.glyphSize : 0, text.split('\n').length * fontSize * 1.25) };
  });
  const contentHeight = tiers.reduce((sum, tier) => sum + tier.gap + tier.height, 0);
  const height = Math.max(card.minHeight, contentHeight * (shape === 'diamond' ? 2 : 1) + 2 * card.padding);
  return { width, height, contentHeight, tiers, glyph, glyphSize: card.glyphSize,
    textInset: shape === 'rectangle' ? textInset : (width - usable) / 2,
    padding: card.padding, textAlign: 'left' };
}


/** Map chooses meaning; the library owns all new wrapping and coordinates. */
function compactLayout(node: DrawNode, resolved: NativePresentation, copy: CardCopy, width: number, template: CompactTemplate): CardLayout {
  const labels = presentationLabels(node.technical?.language), card = template.card;
  const type = copy.type ?? [template.hideComponentType ? null : resolved.typeLabel, node.technical?.technology].filter(Boolean).join(' · ');
  const sources = [
    { role: 'name', originalText: copy.name ?? node.label, size: card.nameSize, color: resolved.palette.text },
    { role: 'responsibility', originalText: copy.responsibility ?? node.technical.responsibility, size: card.responsibilitySize, color: resolved.palette.text },
    ...(type ? [{ role: 'type', originalText: type, size: card.typeSize, color: resolved.palette.secondary }] : []),
    ...(node.technical?.external ? [{ role: 'external', originalText: labels.external, size: card.typeSize, color: resolved.palette.secondary }] : []),
    ...(node.status !== 'current' ? [{ role: 'claim', originalText: labels.statuses[node.status], size: card.typeSize, color: resolved.palette.secondary }] : []),
  ];
  const fitted = fitCard({ id: node.id, title: sources[0].originalText,
    rows: sources.slice(1).map(source => ({ id: source.role, text: source.originalText!, size: source.size, minSize: source.size })),
    width, padding: card.padding, minHeight: card.minHeight, metrics: template.handwritten ? 'handwritten' : 'helvetica', lineHeight: 1.25,
    titleSize: card.nameSize, titleMinSize: card.nameSize, titleMaxLines: Infinity,
    titleGap: 8, rowGap: 8, overflow: 'error', strict: true });
  const tiers = [fitted.title!, ...fitted.rows].map((part, index) => ({
    role: sources[index].role, originalText: sources[index].originalText, color: sources[index].color,
    text: part.fitted.text, fontSize: part.fitted.size, inset: part.x, y: part.y,
    width: part.availableWidth, height: part.fitted.height, gap: index ? 8 : 0,
  }));
  return { width: fitted.width, height: fitted.height, tiers, padding: fitted.padding,
    contentHeight: fitted.height - 2 * fitted.padding, headerInset: 0, textAlign: 'left', glyph: null, glyphSize: 0 };
}

export function cardLayout(node: DrawNode, resolved: NativePresentation, copy: CardCopy, requestedWidth: number | undefined, template: CardTemplate): CardLayout {
  if (isDiagramCardTemplate(template)) {
    if (isTitleFirstTemplate(template)) return titleFirstLayout(node, resolved, requestedWidth, template);
    if (template.id === 'task-card-v1') return taskCardLayout(node, resolved, requestedWidth, template);
    return diagramLayout(node, resolved, requestedWidth, template);
  }
  const width = requestedWidth ?? (resolved.shape === 'diamond' ? 600 : template.card.width);
  if (template.id === STRUCTURE_PROFILE || template.id === SCENARIO_PROFILE) return compactLayout(node, resolved, copy, width, template);
  if (template.id !== 'c4-2b') return savedLayout(node, resolved, copy, width, template);
  const labels = presentationLabels(node.technical?.language);
  const card = template.card, inset = card.padding + (resolved.body === 'hexagon' ? 22 : 0);
  const type = resolved.typeLabel === null ? '' : copy.type ?? [resolved.typeLabel, node.technical?.technology].filter(Boolean).join(' · ');
  const sources = [
    { role: 'name', originalText: copy.name ?? node.label, fontSize: card.nameSize, color: resolved.palette.text, gap: 0 },
    ...(type ? [{ role: 'type', originalText: type, displayText: `[${type}]`, fontSize: card.typeSize, color: resolved.palette.secondary, gap: 10 }] : []),
    { role: 'responsibility', originalText: copy.responsibility ?? node.technical.responsibility, fontSize: card.responsibilitySize, color: resolved.palette.text, gap: 14 },
    ...(node.technical?.external ? [{ role: 'external', originalText: labels.external, fontSize: card.typeSize, color: resolved.palette.secondary, gap: 14 }] : []),
    ...(node.status === 'current' ? [] : [{ role: 'claim', originalText: labels.statuses[node.status], fontSize: card.typeSize, color: resolved.palette.secondary, gap: 10 }]),
  ];
  const usable = width - 2 * inset;
  const measure = template.handwritten ? handwrittenTextWidth : nativeTextWidth;
  const tiers = sources.map(tier => {
    let fontSize = tier.fontSize;
    const minimum = tier.role === 'name' ? card.minimumNameSize : tier.role === 'responsibility' ? card.minimumResponsibilitySize : fontSize;
    const value = (tier.displayText ?? tier.originalText)!;
    while (fontSize > minimum && (value.match(/\S+/gu) ?? []).some(word => measure(word, fontSize) > usable)) fontSize--;
    const text = wrapNativeText(value, usable, fontSize, measure, template.savedLegacyBullets ? { legacyBullets: true } : undefined);
    return { ...tier, text, fontSize, inset, width: usable, height: text.split('\n').length * fontSize * 1.25 };
  });
  const headerInset = card.badgeSize + card.glyphGap + (resolved.body === 'cylinder' ? 16 : 0);
  const contentHeight = tiers.reduce((sum, tier) => sum + tier.gap + tier.height, 0);
  return { width, height: Math.max(card.minHeight, 2 * card.padding + headerInset + contentHeight),
    contentHeight, tiers, glyph: resolved.glyph, glyphSize: card.glyphSize,
    headerInset, textInset: inset, padding: card.padding, textAlign: 'center' };
}

/** Composite silhouettes carry their own paint around a transparent bindable frame. */
export function cardFramePaint(body: NativePresentation['body'], palette: { stroke: string; fill: string }) {
  const composite = body !== undefined && body !== 'rectangle';
  return { strokeColor: composite ? 'transparent' : palette.stroke,
    backgroundColor: composite ? 'transparent' : palette.fill };
}

/** Decorative native body parts share the canonical rectangle's group/bounds.
 * The rectangle remains the official bindable endpoint; no second renderer. */
export function cardBodyParts(body: NativePresentation['body'], box: Box, palette: { stroke: string; fill: string }, capHeight = 38) {
  const { x, y, width: w, height: h } = box;
  const base = { x, y, strokeColor: palette.stroke, backgroundColor: palette.fill, strokeWidth: 1.5,
    roundness: null, startArrowhead: null, endArrowhead: null };
  const cut = cornerCut(w);
  if (body === 'document') {
    const fold = Math.min(cut, h / 4);
    return [
      { ...base, role: 'card-outline', type: 'line', width: w, height: h,
        points: [[0, 0], [w-fold, 0], [w, fold], [w, h], [0, h], [0, 0]] },
      { ...base, role: 'card-fold', type: 'line', x: x+w-fold, width: fold, height: fold,
        backgroundColor: 'transparent', points: [[0, 0], [0, fold], [fold, fold]] },
    ];
  }
  if (body === 'hexagon') return [{ ...base, role: 'card-outline', type: 'line', width: w, height: h,
    points: [[0, 0], [w-2*cut, 0], [w-cut, h/2], [w-2*cut, h], [0, h], [-cut, h/2], [0, 0]], x: x+cut }];
  if (body !== 'cylinder') return [];
  const cap = Math.min(capHeight, h / 4), r = cap / 2;
  const arc = Array.from({ length: 17 }, (_, i) => {
    const a = Math.PI - i * Math.PI / 16;
    return [w/2 + w/2 * Math.cos(a), h-r + r * Math.sin(a)];
  });
  return [
    { ...base, role: 'card-outline', type: 'line', y: y+r, width: w, height: h-r,
      points: [[0, 0], ...arc.map(([px, py]) => [px, py-r]), [w, 0], [0, 0]] },
    { ...base, role: 'card-cap', type: 'ellipse', width: w, height: cap },
  ];
}
