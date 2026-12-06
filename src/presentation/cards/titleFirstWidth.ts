import type { DrawNode } from '../../scene/types.js';
import {
  DEFAULT_FIT_TITLE_MAX_WIDTH, DEFAULT_HEXAGON_FIT_TITLE_MAX_WIDTH, EDITORIAL_V5_PROFILE,
  FIT_TITLE_WIDTH_STEPS, NODE_WIDTH_MIN,
} from '../profiles.js';
import type { NativePresentation } from '../nativePresentation.js';
import { handwrittenTextWidth } from './handwrittenMetrics.js';
import { isEditorialTitleFirstTemplate, type TitleFirstTemplate } from './template.js';
import { nativeTextWidth, nativeTypographyTextWidth } from './text.js';

export const titleFirstMeasure = (template: TitleFirstTemplate) => template.handwritten ? handwrittenTextWidth
  : template.id === EDITORIAL_V5_PROFILE
    ? template.savedLegacyBullets
      ? (text: string, size: number) => nativeTextWidth(text, size, { typography: true, legacyBullets: true })
      : nativeTypographyTextWidth
    : nativeTextWidth;

export const titleFirstIconSpace = (resolved: NativePresentation, { card }: TitleFirstTemplate) =>
  resolved.glyph || resolved.iconId ? card.glyphSize + card.glyphGap : 0;

/** Width of a cut corner on both the card face and its content box. */
export const cornerCut = (width: number) => Math.min(24, width * 0.12);

export function requiredTitleCardWidth(node: DrawNode, resolved: NativePresentation, template: TitleFirstTemplate) {
  const { card } = template, measure = titleFirstMeasure(template);
  const widestLine = Math.max(...node.label.replace(/\r\n?/gu, '\n').split('\n').map(line => measure(line, card.nameSize)));
  // Every admitted width already reaches the maximum cut.
  const cut = cornerCut(NODE_WIDTH_MIN);
  const shapeOverhead = resolved.body === 'hexagon' ? 2 * cut : resolved.body === 'document' ? cut : 0;
  return Math.ceil(widestLine + 2 * card.padding + titleFirstIconSpace(resolved, template) + shapeOverhead);
}

export function resolveTitleFirstWidth(node: DrawNode, resolved: NativePresentation, requestedWidth: number | undefined,
  template: TitleFirstTemplate) {
  if (requestedWidth !== undefined) return requestedWidth;
  if (template.nodeWidths && Object.hasOwn(template.nodeWidths, node.id)) return template.nodeWidths[node.id];

  const policy = template.cardWidthPolicy;
  if (policy?.mode === 'fit-title') {
    const maxWidth = policy.maxWidth ?? DEFAULT_FIT_TITLE_MAX_WIDTH;
    const cap = resolved.body === 'hexagon'
      ? Math.min(maxWidth, policy.hexagonMaxWidth ?? DEFAULT_HEXAGON_FIT_TITLE_MAX_WIDTH) : maxWidth;
    const required = requiredTitleCardWidth(node, resolved, template);
    return FIT_TITLE_WIDTH_STEPS.find(step => step <= cap && step >= required) ?? cap;
  }

  const size = template.nodeSizes?.[node.id];
  if (isEditorialTitleFirstTemplate(template) && size === 'extra-wide') return template.extraWide.width;
  return size === 'wide' ? template.card.wideWidth : template.card.width;
}
