// Generate literal dynamic imports so browser bundlers can keep each drawing in its own chunk.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const assets = new URL('../assets/', import.meta.url);
const output = new URL('../src/assets/generated/', import.meta.url);
await mkdir(output, { recursive: true });
const loaders = [];
const seen = new Set();
for (const pack of ['core', 'trading']) {
  const manifest = JSON.parse(await readFile(new URL(pack + '/manifest.json', assets), 'utf8'));
  if (manifest.assets.length !== 64) throw new Error('Expected 64 icons in ' + pack);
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
