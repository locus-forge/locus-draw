import { describe, expect, it } from 'vitest';
import { fitCard, fit_card, fitText, isMonospaceFamily, monospaceTextWidth } from '../../src/card/fit.js';
import { fitText as legacyEntry } from '../../src/authoring/text.js';
import { measureText } from '../../src/graph-layout/text.js';
import { cascadiaTextWidth } from '../../src/presentation/cards/text.js';

describe('shared browser card calculation', () => {
  it('keeps old entry points, defaults and approximate card geometry', () => {
    expect(fit_card).toBe(fitCard);
    expect(legacyEntry).toBe(fitText);
    const card = fitCard({ id: 'old', title: 'Title', rows: [{ text: 'Body' }] });
    expect(card.width).toBe(120);
    expect(card.title?.fitted.size).toBe(17);
    expect(card.title?.fitted.lineHeight).toBe(1.22);
    expect(card.height).toBeCloseTo(76.6);
    expect(card.rows[0].y).toBeCloseTo(44.74);
    expect(fitText('one two three', { width: 60, size: 10, maxLines: 1, overflow: 'ellipsis' }).text).toBe('one two…');
  });
  it('uses native metrics with exact source and growing height, without reducing fonts', () => {
    const title = 'ПреобразовательСверхДлинногоИдентификатора';
    const card = fitCard({ id: 'native', title, width: 160, padding: 20, titleSize: 24, titleMinSize: 24,
      titleMaxLines: Infinity, rows: [{ id: 'responsibility', text: 'Сохраняет каждый пункт и номер попытки', size: 20, minSize: 20 }],
      metrics: 'helvetica', lineHeight: 1.25, strict: true });
    expect(card.title?.source.text).toBe(title);
    expect(card.title?.fitted.text.replaceAll('\n', '')).toBe(title);
    expect(card.title?.fitted.lines.every(line => measureText(line, 24) <= 120)).toBe(true);
    expect(card.rows[0].source.id).toBe('responsibility');
    expect(card.rows[0].y).toBeGreaterThan(card.title!.y + card.title!.fitted.height);
    expect(card.height).toBeGreaterThan(200);
    expect(card.overflowed).toBe(false);
  });
  it('reports impossible widths and obeys explicit line height', () => {
    expect(() => fitCard({ id: 'bad', title: 'Ш', width: 2, metrics: 'helvetica', strict: true })).toThrow(/strict/);
    expect(() => fitCard({ id: 'bad', width: 0 })).toThrow(/positive/);
    expect(fitText('А\nБ', { width: 100, size: 20, lineHeight: 1.25, metrics: 'helvetica' }).height).toBe(50);
  });

  it('measures and wraps per-row monospace (family: 3) accurately without clipping narrow glyphs', () => {
    expect(isMonospaceFamily(3)).toBe(true);
    expect(isMonospaceFamily(8)).toBe(true);
    expect(isMonospaceFamily(2)).toBe(false);
    expect(isMonospaceFamily(5)).toBe(false);
    expect(monospaceTextWidth('', 13)).toBe(0);
    expect(monospaceTextWidth('е\u0308', 15)).toBeCloseTo(cascadiaTextWidth('е\u0308', 15) * 1.04 + 2, 8);

    // Narrow glyphs like i, l, 1, /, . take full fixed cells in monospace (much wider than Helvetica).
    const narrowSample = 'il1./:il1./:il1./:il1./:';
    const helveticaFit = fitText(narrowSample, { width: 120, size: 13, metrics: 'helvetica' });
    const monoFit = fitText(narrowSample, { width: 120, size: 13, metrics: 'helvetica', family: 3 });
    expect(helveticaFit.lines).toHaveLength(1);
    expect(monoFit.lines.length).toBeGreaterThan(1);
    expect(monoFit.lines.every((line) => monospaceTextWidth(line, 13) <= 120)).toBe(true);
    expect(monoFit.lines.every((line) => cascadiaTextWidth(line, 13) <= 120)).toBe(true);

    // Code paths break cleanly at delimiters and preserve indentation/internal spaces when fitting.
    const pathFit = fitText('src/authoring/templates/semantic.ts', { width: 140, size: 13, family: 3 });
    expect(pathFit.lines[0]).toMatch(/\/$/);
    expect(pathFit.lines.every((line) => monospaceTextWidth(line, 13) <= 140)).toBe(true);
    const indentedWrap = fitText('  src/authoring/templates/semantic.ts', { width: 140, size: 13, family: 3 });
    expect(indentedWrap.lines[0].startsWith('  src/')).toBe(true);
    expect(indentedWrap.lines.every((line) => monospaceTextWidth(line, 13) <= 140)).toBe(true);
    const alignedFit = fitText('  p50   12ms', { width: 160, size: 13, family: 3 });
    expect(alignedFit.text).toBe('  p50   12ms');

    // Ellipsis truncation respects monospace widths.
    const truncated = fitText('p99=12.4ms err=0.02% n=1200', {
      width: 110, size: 13, maxLines: 1, overflow: 'ellipsis', family: 3,
    });
    expect(truncated.overflowed).toBe(true);
    expect(truncated.text.endsWith('…')).toBe(true);
    expect(monospaceTextWidth(truncated.text, 13)).toBeLessThanOrEqual(110);

    // Auto-sized fitCard expands width to fit a monospace row instead of using Helvetica width.
    const autoCard = fitCard({
      id: 'mono-auto',
      title: 'Metric',
      metrics: 'helvetica',
      rows: [
        { text: 'Prose summary', size: 13 },
        { text: narrowSample, size: 13, family: 3 },
      ],
    });
    const monoWidthNeeded = monospaceTextWidth(narrowSample, 13);
    expect(autoCard.innerWidth).toBeGreaterThanOrEqual(monoWidthNeeded);
    expect(autoCard.rows[1].fitted.lines).toHaveLength(1);
    expect(autoCard.overflowed).toBe(false);
  });

  it('supports iconLayout: "left-column" without icon/title/row/badge collisions and honors minHeight', () => {
    const overlaps = (
      a: { x: number; y: number; width: number; height: number },
      b: { x: number; y: number; width: number; height: number },
    ) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

    // 1. Default "header" layout keeps rows starting at padding (full innerWidth).
    const headerCard = fitCard({
      id: 'hdr',
      title: 'Header Card',
      iconId: 'api_connector',
      iconSize: 36,
      width: 260,
      rows: [{ text: '- Full width row' }],
    });
    expect(headerCard.icon).toEqual({ x: 16, y: 16, size: 36 });
    expect(headerCard.title?.x).toBe(16 + 36 + 12);
    expect(headerCard.rows[0].x).toBe(16);
    expect(headerCard.rows[0].availableWidth).toBe(260 - 32);

    // 2. Left-column with empty rows + minHeight: icon and title vertically centered, strictly disjoint.
    const emptyRows = fitCard({
      id: 'empty-rows',
      title: 'CPT',
      iconId: 'model_refresh',
      iconSize: 44,
      iconLayout: 'left-column',
      width: 240,
      minHeight: 96,
      rows: [],
    });
    expect(emptyRows.height).toBe(96);
    expect(emptyRows.icon).toEqual({ x: 16, y: (96 - 44) / 2, size: 44 });
    expect(emptyRows.title).not.toBeNull();
    expect(emptyRows.title!.x).toBe(16 + 44 + 12);
    expect(emptyRows.title!.y).toBeCloseTo((96 - emptyRows.title!.fitted.height) / 2, 5);
    expect(overlaps(
      { x: emptyRows.icon!.x, y: emptyRows.icon!.y, width: emptyRows.icon!.size, height: emptyRows.icon!.size },
      { x: emptyRows.title!.x, y: emptyRows.title!.y, width: emptyRows.title!.availableWidth, height: emptyRows.title!.fitted.height },
    )).toBe(false);

    // 3. Left-column with wrapped 2-line title, multi-line rows, and badge: height grows past minHeight with zero overlaps.
    const dense = fitCard({
      id: 'dense-left',
      title: 'Distributed Payment Reconciliation Coordinator',
      iconId: 'compliance_scale',
      iconSize: 44,
      iconLayout: 'left-column',
      width: 260,
      minHeight: 100,
      badge: 'Node.js / Worker',
      rows: [
        { text: '- Replays failed webhook batches with idempotent ledger checks' },
        { text: '- Emits structured reconciliation audit events' },
      ],
    });
    expect(dense.title!.fitted.lines.length).toBeGreaterThanOrEqual(2);
    expect(dense.height).toBeGreaterThan(100);
    expect(dense.icon!.x).toBe(16);
    expect(dense.icon!.y).toBeCloseTo((dense.height - 44) / 2, 5);
    const iconBox = { x: dense.icon!.x, y: dense.icon!.y, width: dense.icon!.size, height: dense.icon!.size };
    const rightBoxes = [
      { x: dense.title!.x, y: dense.title!.y, width: dense.title!.availableWidth, height: dense.title!.fitted.height },
      ...dense.rows.map((r) => ({ x: r.x, y: r.y, width: r.availableWidth, height: r.fitted.height })),
      ...(dense.badge ? [{ x: dense.badge.x, y: dense.badge.y, width: dense.badge.width, height: dense.badge.height }] : []),
    ];
    for (const box of rightBoxes) {
      expect(box.x).toBe(16 + 44 + 12);
      expect(box.x + box.width).toBeLessThanOrEqual(dense.width - 16 + 0.5);
      expect(box.y).toBeGreaterThanOrEqual(16 - 0.5);
      expect(box.y + box.height).toBeLessThanOrEqual(dense.height - 16 + 0.5);
      expect(overlaps(iconBox, box)).toBe(false);
    }
    for (let i = 1; i < rightBoxes.length; i += 1) {
      expect(rightBoxes[i].y).toBeGreaterThanOrEqual(rightBoxes[i - 1].y + rightBoxes[i - 1].height - 0.5);
    }

    // 4. Auto-sized left-column accounts for icon column width on rows too.
    const rowSample = '- Single-line bullet for auto width';
    const autoHeader = fitCard({
      id: 'auto-header',
      title: 'Hi',
      iconId: 'api_connector',
      iconSize: 44,
      rows: [{ text: rowSample }],
    });
    const autoLeft = fitCard({
      id: 'auto-left',
      title: 'Hi',
      iconId: 'api_connector',
      iconSize: 44,
      iconLayout: 'left-column',
      rows: [{ text: rowSample }],
    });
    expect(autoLeft.width).toBeGreaterThanOrEqual(autoHeader.width + 44 + 12 - 1);
    expect(autoLeft.rows[0].fitted.lines).toHaveLength(1);
    expect(autoLeft.rows[0].x).toBe(16 + 44 + 12);
    expect(autoLeft.overflowed).toBe(false);

    // 5. Left-column without title (rows + badge only) and icon-only card.
    const noTitle = fitCard({
      id: 'no-title',
      iconId: 'api_connector',
      iconSize: 40,
      iconLayout: 'left-column',
      minHeight: 110,
      rows: [{ text: 'Body row only' }],
      badge: 'v2',
    });
    expect(noTitle.title).toBeNull();
    expect(noTitle.rows[0].x).toBe(16 + 40 + 12);
    expect(noTitle.badge!.x).toBe(16 + 40 + 12);
    expect(noTitle.height).toBe(110);
    expect(noTitle.icon).toEqual({ x: 16, y: (110 - 40) / 2, size: 40 });

    const iconOnly = fitCard({
      id: 'icon-only',
      iconId: 'api_connector',
      iconSize: 48,
      iconLayout: 'left-column',
      minWidth: 64,
    });
    expect(iconOnly.width).toBe(16 * 2 + 48);
    expect(iconOnly.height).toBe(16 * 2 + 48);
    expect(iconOnly.icon).toEqual({ x: 16, y: 16, size: 48 });

    // 6. Icon taller than text stack with no minHeight vertically centers title relative to icon.
    const tallIcon = fitCard({
      id: 'tall-icon',
      title: 'Hi',
      iconId: 'api_connector',
      iconSize: 64,
      iconLayout: 'left-column',
      width: 220,
    });
    expect(tallIcon.height).toBe(16 * 2 + 64);
    expect(tallIcon.icon).toEqual({ x: 16, y: 16, size: 64 });
    expect(tallIcon.title!.y).toBeCloseTo((tallIcon.height - tallIcon.title!.fitted.height) / 2, 5);

    // 7. Non-positive and non-finite minHeight never shrink content or produce NaN/Infinity, and keep height >= 1.
    for (const badMin of [0, -20, Number.NaN, Number.POSITIVE_INFINITY]) {
      const card = fitCard({ id: 'min-guard', padding: 0, minHeight: badMin });
      expect(Number.isFinite(card.height)).toBe(true);
      expect(card.height).toBeGreaterThanOrEqual(1);
    }

    // 8. Header layout with minHeight stays top-aligned at padding (not vertically centered).
    const headerMin = fitCard({
      id: 'hdr-min',
      title: 'Top',
      iconId: 'api_connector',
      iconSize: 36,
      width: 240,
      minHeight: 140,
    });
    expect(headerMin.height).toBe(140);
    expect(headerMin.icon).toEqual({ x: 16, y: 16, size: 36 });
    expect(headerMin.title!.y).toBe(16);

    // 9. strict + maxHeight and oversized icon detection in left-column mode.
    expect(() => fitCard({
      id: 'too-tall',
      title: 'Tall',
      iconId: 'api_connector',
      iconSize: 40,
      iconLayout: 'left-column',
      width: 240,
      minHeight: 150,
      maxHeight: 100,
      strict: true,
    })).toThrow(/strict/);
    expect(() => fitCard({
      id: 'huge-icon',
      iconId: 'api_connector',
      iconSize: 120,
      iconLayout: 'left-column',
      width: 100,
      strict: true,
    })).toThrow(/strict/);
  });

  it('keeps leading "• " attached to the first word across all fitText metrics without clipping', () => {
    const input = '• parse_markdown_blocks_pipeline';
    for (const [metrics, family] of [
      ['approximate', undefined],
      ['helvetica', undefined],
      ['handwritten', undefined],
      ['monospace', 3],
    ] as const) {
      const fitted = fitText(input, { width: 130, size: 14, minSize: 14, metrics, family });
      expect(fitted.lines.length).toBeGreaterThan(1);
      expect(fitted.lines[0]).not.toBe('•');
      expect(fitted.lines[0].startsWith('• parse')).toBe(true);
      expect(fitted.width).toBeLessThanOrEqual(130);
    }

    // Delimiter splitting keeps combining marks attached to their base delimiter grapheme.
    const combining = '• a-\u0301b';
    for (const [metrics, family, width] of [
      ['approximate', undefined, 35],
      ['helvetica', undefined, 37],
      ['monospace', 3, 37],
    ] as const) {
      const fitted = fitText(combining, { width, size: 14, minSize: 14, metrics, family });
      expect(fitted.lines.some((line) => line.startsWith('\u0301'))).toBe(false);
    }

    // Approximate wrapping checks the actual first grapheme width before attaching "• ",
    // and hardBreak never splits combining marks or UTF-16 surrogate pairs.
    const narrowGrapheme = fitText('• e\u0301cho', { width: 27, size: 14, minSize: 14, metrics: 'approximate' });
    expect(narrowGrapheme.width).toBeLessThanOrEqual(27);
    expect(narrowGrapheme.lines.some((line) => line.startsWith('\u0301'))).toBe(false);

    const narrowCombining = fitText('• e\u0301-\u0301b', { width: 27, size: 14, minSize: 14, metrics: 'approximate' });
    expect(narrowCombining.width).toBeLessThanOrEqual(27);
    expect(narrowCombining.lines.some((line) => line.startsWith('\u0301'))).toBe(false);

    const narrowEmoji = fitText('• e\u0301😀bc', { width: 27, size: 14, minSize: 14, metrics: 'approximate' });
    expect(narrowEmoji.width).toBeLessThanOrEqual(27);
    expect(narrowEmoji.lines.every((line) => !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(line))).toBe(true);

    // Intact multi-code-unit graphemes shrink toward minSize to fit width and report overflow when still wider.
    const shrunkSkinTone = fitText('• 👍🏽', { width: 27, size: 14, minSize: 10, metrics: 'approximate' });
    expect(shrunkSkinTone.lines).toEqual(['•', '👍🏽']);
    expect(shrunkSkinTone.size).toBe(10);
    expect(shrunkSkinTone.width).toBeLessThanOrEqual(27);
    expect(shrunkSkinTone.overflowed).toBe(false);

    const overflowedSkinTone = fitText('• 👍🏽', { width: 20, size: 14, minSize: 10, metrics: 'approximate' });
    expect(overflowedSkinTone.size).toBe(10);
    expect(overflowedSkinTone.overflowed).toBe(true);
    expect(overflowedSkinTone.warnings.length).toBeGreaterThan(0);

    const ellipsizedSkinTone = fitText('• 👍🏽', { width: 20, size: 14, minSize: 10, maxLines: 2, overflow: 'ellipsis', metrics: 'approximate' });
    expect(ellipsizedSkinTone.overflowed).toBe(true);
    expect(ellipsizedSkinTone.lines).toEqual(['•', '…']);
    expect(ellipsizedSkinTone.width).toBeLessThanOrEqual(20);

    const ellipsizedMultiLine = fitText('• 👍🏽\na\nb', { width: 20, size: 14, minSize: 10, maxLines: 3, overflow: 'ellipsis', metrics: 'approximate' });
    expect(ellipsizedMultiLine.overflowed).toBe(true);
    expect(ellipsizedMultiLine.lines).toEqual(['•', '…', 'a…']);
    expect(ellipsizedMultiLine.width).toBeLessThanOrEqual(20);

    const narrowerThanEllipsis = fitText('• 👍🏽', { width: 5, size: 14, minSize: 10, maxLines: 2, overflow: 'ellipsis', metrics: 'approximate' });
    expect(narrowerThanEllipsis.overflowed).toBe(true);
    expect(narrowerThanEllipsis.width).toBeLessThanOrEqual(5);

    for (const metrics of ['helvetica', 'handwritten'] as const) {
      const tinyCleared = fitText('• 👍🏽\na\nb', { width: 1, size: 14, minSize: 10, maxLines: 3, overflow: 'ellipsis', metrics });
      expect(tinyCleared.overflowed).toBe(true);
      expect(tinyCleared.lines).toEqual(['', '', '']);
      expect(tinyCleared.width).toBe(0);
    }
  });

  it('never strands a leading dash bullet alone on line 1 when the first token exceeds width', () => {
    for (const metrics of ['approximate', 'handwritten', 'helvetica', 'monospace'] as const) {
      const fitted = fitText('- /mnt/session/uploads/corpus/very_long_file.md', {
        width: 180,
        size: 13,
        minSize: 13,
        metrics,
      });
      expect(fitted.lines.length).toBeGreaterThan(1);
      expect(fitted.lines[0]).not.toBe('-');
      expect(fitted.lines[0].startsWith('- /')).toBe(true);
      expect(fitted.width).toBeLessThanOrEqual(180);
      expect(fitted.overflowed).toBe(false);
    }
  });

  it('keeps bracketed [tag] phrases intact as single words when wrapping across all metrics', () => {
    for (const metrics of ['approximate', 'handwritten', 'helvetica', 'monospace'] as const) {
      const fitted = fitText('7: Cross-read wiki and raw batches [9 resolved / 1 unres / 303 open]', {
        width: 280,
        size: 12,
        minSize: 12,
        metrics,
        balanceLines: true,
      });
      expect(fitted.lines.some((line) => line.includes('[9 resolved / 1 unres / 303 open]'))).toBe(true);
      expect(fitted.lines.length).toBeLessThanOrEqual(2);
    }

    const shortWithTag = fitText('3: step.parallel(25): extract facts [withRetry x1]', {
      width: 210,
      size: 12,
      minSize: 12,
      metrics: 'helvetica',
    });
    expect(shortWithTag.lines.length).toBe(2);
    expect(shortWithTag.lines[1]).toContain('[withRetry x1]');

    const narrowFallback = fitText('Read [9 resolved / 1 unres / 303 open]', {
      width: 110,
      size: 12,
      minSize: 12,
      metrics: 'helvetica',
    });
    expect(narrowFallback.lines[0]).toBe('Read');
    expect(narrowFallback.lines.slice(1).join(' ')).toBe('[9 resolved / 1 unres / 303 open]');
    expect(narrowFallback.width).toBeLessThanOrEqual(110);

    const unclosed = fitText('Draft [unclosed bracket label here', {
      width: 120,
      size: 12,
      minSize: 12,
      metrics: 'helvetica',
    });
    expect(unclosed.lines.length).toBeGreaterThan(1);
    expect(unclosed.width).toBeLessThanOrEqual(120);
  });
});
