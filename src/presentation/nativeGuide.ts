import { color } from 'd3-color';
import { iconFileId } from '../assets/iconFile.js';
import { isRoleCardProfile, isTitleFirstProfile } from './profiles.js';
import type { Box } from '../graph-layout/types.js';
import type { DrawingModel, DrawGuideRole, DrawGuideRelation, SceneElementView } from '../scene/types.js';
import type { CardOptions } from './cards/template.js';
import { ARCHIMATE_PROFILE } from '../presentation/profiles.js';
import { cardBodyParts, cardFramePaint } from './cards/geometry.js';
import { glyphParts } from './nativePresentation.js';
import { handwrittenElement, type CardHatch } from '../scene/handwritten.js';
import { cardTemplate } from './cards/template.js';

/** Exported key uses the same native primitives as the diagram, not an overlay. */
export type GuideOptions = CardOptions & { guidePlacement?: 'above' | 'below'; minimumFontSize?: number; cardHatch?: CardHatch };
type GuideModel = Pick<DrawingModel, 'id' | 'presentationProfile'>;
type LegendItem = (DrawGuideRole & { relation: false }) | (DrawGuideRelation & { relation: true });
type GuideItem = { item?: undefined; role: string; text: string; originalText: string; fontSize: number; y: number }
  | { item: LegendItem; label: string; x: number; y: number };

export function createNativeGuide(model: GuideModel, boxes: ReadonlyMap<string, Box>,
  guide: NonNullable<DrawingModel['guide']>, wrapText: (copy: string, limit: number, wholeWords?: boolean) => string,
  guideId: (model: GuideModel, role: string) => string, graphElements: readonly SceneElementView[] = [], {
  legacy = false,
  template,
  guidePlacement,
  minimumFontSize = 0,
  cardHatch,
}: GuideOptions = {}): SceneElementView[] {
  template = cardTemplate({ legacy, template });
  const boxValues = [...boxes.values()];
  const elementBounds = graphElements.filter(element => !element.isDeleted).map(element => {
    if (Array.isArray(element.points) && element.points.length) {
      const xs = element.points.map(point => element.x + point[0]);
      const ys = element.points.map(point => element.y + point[1]);
      return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
    }
    return { left: element.x, top: element.y, right: element.x + element.width!, bottom: element.y + element.height! };
  }).filter(bounds => Object.values(bounds).every(Number.isFinite));
  const above = guidePlacement === 'above';
  const left = above && elementBounds.length ? Math.min(...elementBounds.map(bounds => bounds.left)) : Math.min(...boxValues.map(box => box.x));
  const top = elementBounds.length ? Math.min(...elementBounds.map(bounds => bounds.top)) : Math.min(...boxValues.map(box => box.y));
  const bottom = Math.max(...boxValues.map(box => box.y + box.height), ...graphElements.map(element => {
    const geometryBottom = element.y + (element.points ? Math.max(...element.points.map(point => point[1]))
      : element.type === 'text' ? element.text!.split('\n').length * element.fontSize! * 1.25 : element.height!);
    // Arrow labels are centred on a segment by the official converter. Reserve
    // their full authored multiline height so they also clear the annotation.
    return geometryBottom + (element.label ? element.label.text!.split('\n').length * element.label.fontSize! * 1.25 : 0);
  }));
  const right = above && elementBounds.length ? Math.max(...elementBounds.map(bounds => bounds.right)) : Math.max(...boxValues.map(box => box.x + box.width));
  const compact = model.presentationProfile === ARCHIMATE_PROFILE;
  const width = Math.max(380, above ? right - left : Math.min(compact ? 2200 : 1100, right - left));
  const minimum = Number.isFinite(minimumFontSize) && minimumFontSize > 0 ? minimumFontSize : 0;
  const font = (size: number) => Math.max(size, minimum);
  const base = { strokeColor: '#334155', backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: 1.5, strokeStyle: 'solid' as const, roughness: 0, opacity: 100 };
  const items: GuideItem[] = [], elements: SceneElementView[] = [];
  let height = 0;
  function text(role: string, copy: string, fontSize: number) {
    const value = wrapText(copy, Math.floor(width / (fontSize * 0.65)));
    items.push({ role, text: value, originalText: copy, fontSize, y: height });
    height += value.split('\n').length * fontSize * 1.25 + 10;
  }
  text('title', guide.title, Math.max(24, minimum ? minimum + 4 : 0));
  if (guide.scope) text('scope', guide.scope, font(compact ? 16 : 14));
  if (compact) text('key', guide.claims, font(16));
  const legend = [...guide.roles.map(item => ({ ...item, relation: false as const })), ...guide.relationKeys.map(item => ({ ...item, relation: true as const }))];
  const legendFont = font(13);
  let x = 0, y = height, rowHeight = minimum ? legendFont * 1.25 + 18 : 34;
  for (const item of legend) {
    const characterWidth = minimum ? legendFont * 0.62 : 8;
    const label = wrapText(item.label, Math.max(8, Math.floor((width - 44) / characterWidth)), true);
    const itemWidth = 44 + Math.max(...label.split('\n').map(line => [...line].length)) * characterWidth;
    if (x && x + itemWidth > width) { x = 0; y += rowHeight; rowHeight = minimum ? legendFont * 1.25 + 18 : 34; }
    rowHeight = Math.max(rowHeight, minimum
      ? label.split('\n').length * legendFont * 1.25 + 14
      : label.split('\n').length * 16.25 + 14);
    items.push({ item, label, x, y });
    x += itemWidth + 16;
  }
  height = y + rowHeight + 4;
  if (!compact) text('key', `${guide.appearance} ${guide.claims}\n${guide.orderHint}`, font(12));
  const startY = above || compact ? top - height - 40 : bottom + 40;
  for (const entry of items) {
    if (!entry.item) {
      elements.push({ ...base, id: guideId(model, entry.role), type: 'text', x: left, y: startY + entry.y,
        text: entry.text, originalText: entry.originalText, fontSize: entry.fontSize,
        fontFamily: 2, textAlign: 'left', verticalAlign: 'top' });
      continue;
    }
    const { item } = entry;
    const prefix = guideId(model, `key:${item.relation ? 'relation' : 'role'}:${encodeURIComponent(item.id)}`);
    const origin = { x: left + entry.x, y: startY + entry.y };
    const groupIds = [`${prefix}:group`];
    if (item.relation) {
      elements.push({ ...base, id: `${prefix}:sample`, type: 'arrow', ...origin, y: origin.y + 13,
        points: [[0, 0], [26, 0]], startArrowhead: item.startArrowhead ?? null, endArrowhead: item.arrowhead, strokeColor: item.stroke, strokeStyle: item.strokeStyle ?? 'solid', strokeWidth: item.strokeWidth ?? base.strokeWidth, groupIds });
    } else {
      elements.push(handwrittenElement({ ...base, id: `${prefix}:sample`, type: item.shape, ...origin, strokeStyle: item.strokeStyle ?? base.strokeStyle, strokeWidth: item.strokeWidth ?? base.strokeWidth, width: 28, height: 26,
        ...cardFramePaint(item.body, item), ...(item.shape === 'rectangle' ? { roundness: Object.hasOwn(item, 'roundness') ? item.roundness : { type: 3, value: 4 } } : {}), groupIds }, cardHatch));
      for (const part of cardBodyParts(item.body, { ...origin, width: 28, height: 26 }, item, 6)) {
        const { role, ...shape } = part;
        elements.push(handwrittenElement({ ...base, ...shape,
          ...(isRoleCardProfile(template.id) && role === 'card-cap' ? { backgroundColor: item.panel } : {}),
          strokeStyle: item.strokeStyle ?? base.strokeStyle, strokeWidth: item.strokeWidth ?? shape.strokeWidth, id: `${prefix}:${role}`, groupIds }, cardHatch));
      }
      if (item.iconId) {
        // Prepared guides accept CSS ink. Encode only resolved opaque RGB colors in catalog keys.
        const ink = color(item.ink);
        elements.push({ ...base, x: origin.x + 4, y: origin.y + 3, id: prefix + ':icon-image',
          type: 'image', fileId: iconFileId(item.iconId, ink?.opacity === 1 ? ink.formatHex() : undefined),
          width: 20, height: 20, scale: [1, 1], status: 'saved', groupIds });
      }
      for (const part of glyphParts(item.iconId ? null : item.glyph, 20, { legacy: template ? template.id === undefined : legacy, template })) {
        const { role, x, y, points, paint, ...shape } = part;
        // Official restore translates a line's first point into its origin.
        // Author that encoding now, retaining exactly the same world points,
        // so native save/reopen does not change the strict glyph expectation.
        const [dx, dy] = points?.[0] ?? [0, 0];
        elements.push({ ...base, ...shape, id: `${prefix}:${role}`, x: origin.x + 4 + x + dx, y: origin.y + 3 + y + dy,
          ...(points ? { points: points.map(([px, py]) => [px - dx, py - dy]) } : {}),
          backgroundColor: paint === 'ink' ? item.ink : paint === 'panel' ? item.panel : 'transparent',
          strokeColor: item.ink, strokeWidth: isTitleFirstProfile(template.id) ? 1.8 : 2.5, groupIds, startArrowhead: null, endArrowhead: null });
      }
    }
    elements.push({ ...base, id: `${prefix}:label`, type: 'text', x: origin.x + 36, y: origin.y + 5,
      text: entry.label, originalText: item.label, fontSize: legendFont, fontFamily: 2,
      textAlign: 'left', verticalAlign: 'top', groupIds });
  }
  return elements;
}
