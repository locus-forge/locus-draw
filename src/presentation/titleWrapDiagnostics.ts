import type { Box } from '../graph-layout/types.js';
import type { DrawingModel } from '../scene/types.js';
import type { SourceDiagnostic } from '../source/types.js';
import { isEditorialTitleFirstTemplate, isTitleFirstTemplate, type CardTemplate } from './cards/template.js';
import { requiredTaskCardWidth } from './cards/taskLayout.js';
import { requiredTitleCardWidth } from './cards/titleFirstWidth.js';
import type { GridLayout } from './gridLayout.js';
import { resolveNativePresentation } from './nativePresentation.js';
import { nodeTextTiers } from './presentation.js';
import {
  DEFAULT_FIT_TITLE_MAX_WIDTH, DEFAULT_HEXAGON_FIT_TITLE_MAX_WIDTH, EDITORIAL_V5_PROFILE,
  FIT_TITLE_WIDTH_STEPS, NODE_WIDTH_MAX, TASK_CARD_PROFILE,
} from './profiles.js';

const suggestedWidths = [...FIT_TITLE_WIDTH_STEPS, NODE_WIDTH_MAX];

export function titleWrapDiagnostics(model: DrawingModel, template: CardTemplate, boxes: ReadonlyMap<string, Box>,
  grid?: GridLayout): SourceDiagnostic[] {
  const policy = template.cardWidthPolicy;
  const taskFitTitle = template.id === TASK_CARD_PROFILE && policy?.mode === 'fit-title';
  if (!taskFitTitle && (!isTitleFirstTemplate(template) || (template.id !== EDITORIAL_V5_PROFILE && policy?.mode !== 'fit-title'))) return [];

  const affected: { nodeId: string; detail: string }[] = [];
  const columnTargets = new Map<number, { currentWidth: number; targetWidth: number }>();
  let unwrappedCount = 0;
  for (const node of model.nodes) {
    const requestedWidth = model.layout?.family === 'sequence' ? boxes.get(node.id)?.width : undefined;
    const { width: currentWidth, tiers } = nodeTextTiers(node, {}, requestedWidth, { template });
    const actualLines = tiers.find(tier => tier.role === 'name')!.text.split('\n').length;
    const authoredLines = node.label.replace(/\r\n?/gu, '\n').split('\n').length;
    if (actualLines <= authoredLines) {
      unwrappedCount++;
      continue;
    }

    const resolved = resolveNativePresentation(node, { template });
    const requiredWidth = template.id === TASK_CARD_PROFILE
      ? requiredTaskCardWidth(node, template)
      : requiredTitleCardWidth(node, resolved, template);
    const hasOverride = Object.hasOwn(template.nodeWidths ?? {}, node.id);
    const tierWidths = template.id === TASK_CARD_PROFILE ? [] : [template.card.wideWidth];
    if (isEditorialTitleFirstTemplate(template)) tierWidths.push(template.extraWide.width);
    const widerTierFits = tierWidths.some(width => width > currentWidth && width >= requiredWidth);
    if (actualLines < 3 && (hasOverride || (policy?.mode !== 'fit-title' && !widerTierFits))) continue;

    const column = grid ? model.layout.grid?.cells[node.id]?.[1] : undefined;
    const suggestedWidth = suggestedWidths.find(width => width >= requiredWidth);
    const hexagonCap = policy?.mode === 'fit-title' ? policy.hexagonMaxWidth ?? DEFAULT_HEXAGON_FIT_TITLE_MAX_WIDTH : undefined;
    const hitHexagonCap = resolved.body === 'hexagon' && policy?.mode === 'fit-title' && !hasOverride
      && requestedWidth === undefined && currentWidth === hexagonCap
      && hexagonCap <= (policy.maxWidth ?? DEFAULT_FIT_TITLE_MAX_WIDTH) && requiredWidth > hexagonCap;
    const detail = `${node.id} needs ${requiredWidth} units, uses ${currentWidth}, and spans ${actualLines} lines`
      + ` (hexagon cap ${hitHexagonCap ? 'reached' : 'inactive'}${column === undefined ? '' : `, grid column ${column}`}).`
      + (suggestedWidth === undefined ? ' Shorten this title.' : ` Suggested width ${suggestedWidth}.`);
    affected.push({ nodeId: node.id, detail });
    const track = column === undefined ? undefined : grid?.columns[column];
    if (track && suggestedWidth !== undefined && suggestedWidth > track.width) {
      const previousTarget = columnTargets.get(track.index)?.targetWidth ?? track.width;
      columnTargets.set(track.index, { currentWidth: track.width, targetWidth: Math.max(previousTarget, suggestedWidth) });
    }
  }
  if (!affected.length) return [];

  const columns = [...columnTargets].sort(([a], [b]) => a - b);
  const gridWidthDelta = columns.reduce((sum, [, column]) => sum + (column.targetWidth - column.currentWidth), 0);
  const groupSummary = columns.map(([index, { targetWidth }]) => `column ${index} to ${targetWidth}`).join(', ');
  const gridSummary = grid ? ` +${gridWidthDelta} units total grid width${groupSummary ? ` (${groupSummary})` : ''}.` : '';
  return [{
    code: 'CARD_TITLE_WRAP', severity: 'warning', path: '/layout/presentation',
    ids: affected.map(item => item.nodeId),
    message: `${unwrappedCount} of ${model.nodes.length} card titles fit without wrapping. `
      + affected.map(item => item.detail).join(' ') + gridSummary
      + ' Increase fit-title maxWidth or hexagonMaxWidth, set nodeWidths, choose a wider card size, or shorten titles requiring more than 640 units.',
  }];
}
