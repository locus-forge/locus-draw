// Generate literal dynamic imports so browser bundlers can keep each drawing in its own chunk.
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';

const assets = new URL('../assets/', import.meta.url);
const output = new URL('../src/assets/generated/', import.meta.url);
await mkdir(output, { recursive: true });
const loaders = [];
const seen = new Set();
for (const pack of ['core', 'trading', 'general', 'tech']) {
  const manifest = JSON.parse(await readFile(new URL(pack + '/manifest.json', assets), 'utf8'));
  if (pack === 'core' || pack === 'trading') {
    const baseline = JSON.parse(await readFile(new URL(
      '../catalog-review/assets/v1/baseline/' + pack + '-manifest-v1.json', import.meta.url), 'utf8'));
    const legacy = new Map(baseline.map(item => [item.id, item.filename]));
    for (const { id, filename } of manifest.assets) {
      if (legacy.get(id) === filename) legacy.delete(id);
      else if (pack !== 'core' || !/^arch_[a-z0-9_]+_[0-9]+-[0-9]+$/.test(id) || filename !== id + '.svg') throw new Error('Unexpected bundled icon: ' + id);
    }
    if (legacy.size) throw new Error('Missing legacy icon: ' + [...legacy.keys()][0]);
  } else {
    if (manifest.assets.length !== 64) {
      throw new Error(`Expected 64 bundled icons in ${pack}, found ${manifest.assets.length}`);
    }
    for (const { id, filename } of manifest.assets) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || filename !== id + '.svg') {
        throw new Error(`Unexpected bundled icon in ${pack}: ${id}`);
      }
    }
  }
  for (const { id, filename } of manifest.assets) {
    if (seen.has(id)) throw new Error('Duplicate canonical icon ID: ' + id);
    seen.add(id);
    const name = 'icon-' + loaders.length;
    const svg = await readFile(new URL(pack + '/svg/' + filename, assets), 'utf8');
    await writeFile(new URL(name + '.ts', output), 'const svg: string = ' + JSON.stringify(svg) + ';\nexport default svg;\n');
    loaders.push('  [' + JSON.stringify(id) + ', () => import("./' + name + '.js")],');
  }
}
await writeFile(new URL('loaders.ts', output), [
  'export const loaders = new Map<string, () => Promise<{ default: string }>>([',
  ...loaders, ']);', '',
].join('\n'));
for (const existing of await readdir(output)) {
  const match = /^icon-(\d+)\.ts$/.exec(existing);
  if (match && Number(match[1]) >= loaders.length) {
    await rm(new URL(existing, output), { force: true });
  }
}
