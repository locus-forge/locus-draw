import type { Box } from '../../graph-layout/types.js';
import type { DrawNode } from '../../scene/types.js';
import type { NativePresentation } from '../nativePresentation.js';
import type { CardLayout } from './geometry.js';
import type { RoleCardTemplate } from './template.js';
import { handwrittenTextWidth } from './handwrittenMetrics.js';
import { presentationLabels } from './labels.js';
import { nativeTextWidth, wrapNativeText } from './text.js';

type TitleFirstTemplate = Extract<RoleCardTemplate, { id: 'c4-modern-v2' | 'editorial-v4' }>;

export function titleFirstLayout(node: DrawNode, resolved: NativePresentation, requestedWidth: number | undefined,
  template: TitleFirstTemplate): CardLayout {
  const { card } = template;
  const size = template.nodeSizes?.[node.id];
  const extra = template.id === 'editorial-v4' && size === 'extra-wide' ? template.extraWide : undefined;
  const width = requestedWidth ?? extra?.width ?? (size === 'wide' ? card.wideWidth : card.width);
  const centered = resolved.body === 'hexagon' || resolved.body === 'cylinder';
  const cut = Math.min(24, width * .12);
  const inset = card.padding + (resolved.body === 'hexagon' ? cut : 0);
  const available = width - 2 * inset;
  const headRoom = available - (resolved.body === 'document' ? cut : 0);
  const measure = template.handwritten ? handwrittenTextWidth : nativeTextWidth;
  const iconSpace = resolved.glyph || resolved.iconId ? card.glyphSize + card.glyphGap : 0;
  const titleWidth = Math.max(...node.label.split('\n').map(line => measure(line, card.nameSize)));
  const badgeWidth = resolved.badge ? Math.ceil(measure(resolved.badge, card.tagSize)) + 16 : 0;
  const badgeHeight = card.tagSize * 1.25 + 8;
  const inlineBadge = !!badgeWidth && !centered && iconSpace + titleWidth + 8 + badgeWidth <= headRoom;
  const limit = extra?.maxHeight ?? card.maxHeight;
  function overflow(field: string, message: string): never {
    throw Object.assign(new Error(message), { code: 'CARD_TEXT_OVERFLOW',
      diagnostics: [{ code: 'CARD_TEXT_OVERFLOW', path: '/nodes/' + node.id + field, message }] });
  }
  if (badgeWidth > available) overflow('/badge', 'Badge exceeds available card width.');
  const titleRoom = headRoom - iconSpace - (inlineBadge ? badgeWidth + 8 : 0);
  const titleText = wrapNativeText(node.label, titleRoom, card.nameSize, measure);
  const titleLines = titleText.split('\n');
  const textWidth = centered ? Math.min(titleRoom, Math.max(...titleLines.map(line => measure(line, card.nameSize)))) : titleRoom;
  const left = inset + (centered ? (headRoom - iconSpace - textWidth) / 2 : 0);
  const top = card.padding + (resolved.body === 'cylinder' ? card.capHeight : 0);
  const titleHeight = titleLines.length * card.nameSize * 1.25;
  const glyphBox = iconSpace ? { x: left, y: top + (card.nameSize * 1.25 - card.glyphSize) / 2,
    width: card.glyphSize, height: card.glyphSize } : undefined;
  const textAlign = centered ? 'center' : 'left';
  const tiers: CardLayout['tiers'] = [{ role: 'name', originalText: node.label, text: titleText,
    inset: left + iconSpace, y: top, width: textWidth, height: titleHeight, gap: 0, textAlign,
    fontSize: card.nameSize, color: resolved.palette.text }];
  let y = top + titleHeight;
  let badgeBox: Box | undefined;
  if (resolved.badge) {
    badgeBox = { x: inlineBadge ? inset + headRoom - badgeWidth : centered ? (width - badgeWidth) / 2 : inset,
      y: inlineBadge ? top + (titleHeight - badgeHeight) / 2 : y + 6, width: badgeWidth, height: badgeHeight };
    tiers.push({ role: 'badge', originalText: resolved.badge, text: resolved.badge, fontSize: card.tagSize,
      inset: badgeBox.x + 6, y: badgeBox.y + 4, width: badgeWidth - 12, height: badgeHeight - 8,
      gap: 0, textAlign: 'center', color: resolved.palette.ink });
    y = Math.max(y, badgeBox.y + badgeHeight);
  }

  function row(role: string, value: string | undefined, fontSize: number, color: string, display = value) {
    if (!value || !display) return;
    const text = wrapNativeText(display, available, fontSize, measure);
    const height = text.split('\n').length * fontSize * 1.25;
    y += 6;
    tiers.push({ role, originalText: value, text, inset, y, width: available, height, gap: 6, textAlign, fontSize, color });
    y += height;
  }
  const technology = node.technical?.technology;
  if (resolved.typeLabel) {
    const metadata = [resolved.typeLabel, technology].filter(Boolean).join(': ');
    row('type', metadata, card.typeSize, resolved.palette.ink, '[' + metadata + ']');
  } else row('technology', technology, card.typeSize, resolved.palette.ink);
  row('tag', node.technical?.tag, card.tagSize, resolved.palette.secondary);
  row('responsibility', node.technical?.responsibility, card.responsibilitySize, resolved.palette.text);
  if (node.status !== 'current') row('claim', presentationLabels(node.technical?.language).statuses[node.status],
    card.tagSize, resolved.palette.secondary);
  const height = Math.max(card.minHeight, y + card.padding);
  if (height > limit) overflow('', 'Card ' + node.id + ' exceeds the ' + limit + '-unit profile height budget.');
  return { width, height, tiers, glyphBox, badgeBox, textAlign, contentHeight: height - 2 * card.padding,
    padding: card.padding, glyph: resolved.glyph, glyphSize: card.glyphSize };
}
