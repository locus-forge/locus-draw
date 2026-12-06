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
});
