import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { iconIds, isIconId, loadIconSvg } from '../../src/assets/browser.js';

it('loads only canonical IDs and preserves the two packaged SVG collections', async () => {
  const ids: string[] = [];
  for (const pack of ['core', 'trading']) {
    const root = new URL('../../assets/' + pack + '/', import.meta.url);
    const manifest = JSON.parse(await readFile(new URL('manifest.json', root), 'utf8'));
    expect(manifest.assets).toHaveLength(64);
    for (const { id, filename } of manifest.assets) {
      ids.push(id);
      expect(isIconId(id)).toBe(true);
      expect(await loadIconSvg(id)).toBe(await readFile(new URL('svg/' + filename, root), 'utf8'));
    }
  }
  expect(iconIds).toEqual(ids);
  expect(new Set(ids).size).toBe(128);
  for (const invalid of ['__proto__', '../artwork', 'robot_agent', '<svg/>', 'https://example.com/icon.svg']) {
    expect(isIconId(invalid)).toBe(false);
    await expect(loadIconSvg(invalid)).rejects.toThrow(RangeError);
  }
});
