import { handwrittenTextWidth } from './handwrittenMetrics.js';
import type { DrawNode } from '../../scene/types.js';
import type { NativePresentation } from '../nativePresentation.js';
import type { CardLayout, CardTextError } from './geometry.js';
import type { TASK_CARD } from './templates/task-card.js';
import { nativeTextWidth, wrapNativeText } from './text.js';
import { presentationLabels } from './labels.js';

/** Full task titles, descriptions and outcomes remain independent protected text tiers. */
export function taskCardLayout(node: DrawNode, resolved: NativePresentation, width: number,
  template: typeof TASK_CARD & {handwritten?: boolean}): CardLayout {
  const card = template.card, padding = card.padding, usable = width - padding * 2;
  const tiers: CardLayout['tiers'] = [];
  const tier = (role: string, originalText: string, fontSize: number, inset: number, available: number, y: number, textAlign: 'left' | 'right' = 'left') => {
    const text = wrapNativeText(originalText, available, fontSize, template.handwritten ? handwrittenTextWidth : nativeTextWidth);
    const part = { role, originalText, text, fontSize, inset, y, width: available,
      height: text.split('\n').length * fontSize * 1.25, textAlign, gap: 0, fontFamily: 2,
      color: ['name', 'outcome'].includes(role) ? resolved.palette.text : resolved.palette.secondary };
    tiers.push(part);
    return part;
  };
  const tag = node.technical?.tag, technology = node.technical?.technology;
  const headerWidth = tag && technology ? (usable - 16) / 2 : usable;
  const header = [];
  if (tag) header.push(tier('tag', tag, card.tagSize, padding, headerWidth, padding));
  if (technology) header.push(tier('technology', technology, card.technologySize,
    width - padding - headerWidth, headerWidth, padding, 'right'));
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
