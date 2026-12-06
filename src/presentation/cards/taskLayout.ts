import { handwrittenTextWidth } from './handwrittenMetrics.js';
import type { CardWidthPolicy, NodeSize } from '../../source/types.js';
import type { DrawNode } from '../../scene/types.js';
import type { NativePresentation } from '../nativePresentation.js';
import { DEFAULT_FIT_TITLE_MAX_WIDTH, FIT_TITLE_WIDTH_STEPS } from '../profiles.js';
import type { CardLayout, CardTextError } from './geometry.js';
import type { TASK_CARD } from './templates/task-card.js';
import { nativeTextWidth, wrapNativeText } from './text.js';
import { presentationLabels } from './labels.js';

type TaskTemplate = typeof TASK_CARD & {
  handwritten?: boolean;
  savedLegacyBullets?: boolean;
  nodeSizes?: Record<string, NodeSize>;
  nodeWidths?: Record<string, number>;
  cardWidthPolicy?: CardWidthPolicy;
};

export function requiredTaskCardWidth(node: DrawNode, template: TaskTemplate) {
  const { card } = template;
  const measure = template.handwritten ? handwrittenTextWidth : nativeTextWidth;
  const widestLine = Math.max(...node.label.replace(/\r\n?/gu, '\n').split('\n').map(line => measure(line, card.nameSize)));
  return Math.ceil(widestLine + 2 * card.padding);
}

export function resolveTaskCardWidth(node: DrawNode, requestedWidth: number | undefined, template: TaskTemplate) {
  if (requestedWidth !== undefined) return requestedWidth;
  if (template.nodeWidths && Object.hasOwn(template.nodeWidths, node.id)) return template.nodeWidths[node.id];

  const policy = template.cardWidthPolicy;
  if (policy?.mode === 'fit-title') {
    const cap = policy.maxWidth ?? DEFAULT_FIT_TITLE_MAX_WIDTH;
    const required = requiredTaskCardWidth(node, template);
    return FIT_TITLE_WIDTH_STEPS.find(step => step <= cap && step >= required) ?? cap;
  }

  const size = template.nodeSizes?.[node.id];
  if (size === 'compact') return template.card.compactWidth;
  return size === 'wide' ? template.card.wideWidth : template.card.width;
}

/** Full task titles, descriptions and outcomes remain independent protected text tiers. */
export function taskCardLayout(node: DrawNode, resolved: NativePresentation, requestedWidth: number | undefined,
  template: TaskTemplate): CardLayout {
  const width = resolveTaskCardWidth(node, requestedWidth, template);
  const card = template.card, padding = card.padding, usable = width - padding * 2;
  const measure = template.handwritten ? handwrittenTextWidth : nativeTextWidth;
  const tiers: CardLayout['tiers'] = [];
  const wrapOptions = template.savedLegacyBullets ? { legacyBullets: true } : undefined;
  const tier = (role: string, originalText: string, fontSize: number, inset: number, available: number, y: number, textAlign: 'left' | 'right' = 'left') => {
    const text = wrapNativeText(originalText, available, fontSize, measure, wrapOptions);
    const part = { role, originalText, text, fontSize, inset, y, width: available,
      height: text.split('\n').length * fontSize * 1.25, textAlign, gap: 0, fontFamily: 2,
      color: ['name', 'outcome'].includes(role) ? resolved.palette.text : resolved.palette.secondary };
    tiers.push(part);
    return part;
  };
  const tag = node.technical?.tag, technology = node.technical?.technology;
  let tagWidth = usable, techWidth = usable;
  if (tag && technology) {
    const half = (usable - 16) / 2;
    if (width < card.width) {
      const measuredTag = Math.ceil(measure(tag, card.tagSize));
      const measuredTech = Math.ceil(measure(technology, card.technologySize));
      if (measuredTag + 16 + measuredTech <= usable) {
        tagWidth = measuredTag;
        techWidth = usable - measuredTag - 16;
      } else {
        tagWidth = half;
        techWidth = half;
      }
    } else {
      tagWidth = half;
      techWidth = half;
    }
  }
  const header = [];
  if (tag) header.push(tier('tag', tag, card.tagSize, padding, tagWidth, padding));
  if (technology) header.push(tier('technology', technology, card.technologySize,
    width - padding - techWidth, techWidth, padding, 'right'));
  let y = padding + (header.length ? Math.max(...header.map(part => part.height)) + 8 : 0);
  y += tier('name', node.label, card.nameSize, padding, usable, y).height;
  if (node.technical?.responsibility) {
    y += 10;
    y += tier('responsibility', node.technical.responsibility, card.responsibilitySize, padding, usable, y).height;
  }
  if (node.technical?.outcome) {
    y += 20;
    const label = node.technical.language === 'ru' ? 'На выходе' : 'Outcome';
    y += tier('outcome', `${label}: ${node.technical.outcome}`, card.responsibilitySize, padding, usable, y).height;
  }
  if (node.status !== 'current') {
    y += 8;
    y += tier('claim', presentationLabels(node.technical?.language).statuses[node.status], card.tagSize, padding, usable, y).height;
  }
  const height = Math.max(card.minHeight, y + padding);
  if (height > card.maxHeight) {
    const error: CardTextError = new Error(`Card ${node.id} exceeds the ${card.maxHeight}-unit profile height budget.`);
    error.code = 'CARD_TEXT_OVERFLOW';
    error.diagnostics = [{ code: error.code, path: `/nodes/${node.id}`, message: error.message }];
    throw error;
  }
  return { width, height, tiers, padding, contentHeight: height - padding * 2,
    textAlign: 'left', glyph: null, glyphSize: 0 };
}
