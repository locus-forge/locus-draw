import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { iconIds, isIconId, loadIconSvg } from '../../src/assets/browser.js';

it('loads only canonical IDs and preserves all four packaged SVG collections', async () => {
  const ids: string[] = [];
  for (const pack of ['core', 'trading', 'general', 'tech']) {
    const root = new URL('../../assets/' + pack + '/', import.meta.url);
    const manifest = JSON.parse(await readFile(new URL('manifest.json', root), 'utf8'));
    expect(manifest.assets).toHaveLength(pack === 'core' ? 76 : 64);
    for (const { id, filename } of manifest.assets) {
      ids.push(id);
      expect(isIconId(id)).toBe(true);
      expect(await loadIconSvg(id)).toBe(await readFile(new URL('svg/' + filename, root), 'utf8'));
    }
  }
  expect(iconIds).toEqual(ids);
  expect(new Set(ids).size).toBe(268);
  for (const invalid of ['__proto__', '../artwork', 'robot_agent', '<svg/>', 'https://example.com/icon.svg']) {
    expect(isIconId(invalid)).toBe(false);
    await expect(loadIconSvg(invalid)).rejects.toThrow(RangeError);
  }
});

it('materializes distinct palette variants for any currentColor icon and exports each variant', async () => {
  const { catalogIconForFile, catalogIdForFile, loadIconFile } = await import('../../src/assets/browser.js');
  const { svgExportFiles } = await import('../../src/scene/svgFiles.js');
  const id = 'arch_git_repository_03-08';
  const variants = await Promise.all(['#1A594E', '#793F30'].map(ink => loadIconFile(id, ink)));
  const files = Object.fromEntries(variants.map(file => [file.id, file]));
  const exported = svgExportFiles(files as Parameters<typeof svgExportFiles>[0])!;
  expect(new Set(variants.map(file => file.id)).size).toBe(2);
  for (const file of variants) {
    const ref = catalogIconForFile(file.id)!;
    expect(ref.id).toBe(id);
    expect(Buffer.from(file.dataURL.split(',')[1], 'base64').toString()).toContain('stroke="' + ref.ink + '"');
    expect(exported[file.id].id).toMatch(/^draw-catalog-\d+$/);
    expect(exported[file.id].dataURL).toBe(file.dataURL);
  }
  // Monochrome fill="currentColor" icons in general and tech also support ink tinting.
  for (const monoId of ['target-bullseye', 'cpu-chip', 'api-plug']) {
    const tinted = await loadIconFile(monoId, '#1D4ED8');
    expect(catalogIconForFile(tinted.id)).toEqual({ id: monoId, ink: '#1d4ed8' });
    const decoded = Buffer.from(tinted.dataURL.split(',')[1], 'base64').toString();
    expect(decoded).toContain('fill="#1d4ed8"');
    expect(decoded).not.toContain('currentColor');
  }
  const original = iconIds[0];
  expect(await loadIconFile(original, '#793F30')).toEqual(await loadIconFile(original));
  await expect(loadIconFile(id, 'url(other)')).rejects.toThrow(RangeError);
  await expect(loadIconFile('cpu-chip', 'url(other)')).rejects.toThrow(RangeError);
  for (const ref of [variants[0].id + ':fff', 'draw-icon:v1:' + original + ':abcdef', 'draw-icon:v1:' + id + ':abcdefg']) {
    expect(catalogIdForFile(ref)).toBeUndefined();
  }
});

it('ships twelve readable outline drawings on a common 24-unit grid', async () => {
  const additions = iconIds.filter(id => id.startsWith('arch_'));
  expect(additions).toHaveLength(12);
  for (const id of additions) {
    const svg = await loadIconSvg(id);
    expect(svg).toContain('width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"');
    expect(svg).toContain('stroke-linecap="round" stroke-linejoin="round"');
    const primitives = svg.match(/<(?:path|rect|circle|ellipse|line|polyline|polygon)\b/g) ?? [];
    expect(primitives.length).toBeGreaterThan(0);
    expect(primitives.length).toBeLessThanOrEqual(5);
  }
});
