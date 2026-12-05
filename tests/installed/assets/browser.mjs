import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { iconIds, isIconId, loadIconSvg } from '@locus-forge/locus-draw/assets/browser';

const root = import.meta.resolve('@locus-forge/locus-draw/package.json');
const ids = [];
for (const pack of ['core', 'trading', 'general', 'tech']) {
  const dir = new URL('./assets/' + pack + '/', root);
  const manifest = JSON.parse(await readFile(new URL('manifest.json', dir), 'utf8'));
  assert.equal(manifest.assets.length, pack === 'core' ? 76 : 64);
  for (const { id, filename } of manifest.assets) {
    ids.push(id);
    assert.ok(isIconId(id));
    assert.equal(await loadIconSvg(id), await readFile(new URL('svg/' + filename, dir), 'utf8'));
  }
}
assert.deepEqual(iconIds, ids);
assert.equal(new Set(ids).size, 268);
await assert.rejects(loadIconSvg('../core/manifest.json'), RangeError);
console.log('Verified all 268 packaged SVGs through assets/browser.');
