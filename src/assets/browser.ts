import { loaders } from './generated/loaders.js';
import { iconIds } from '../source/iconIds.js';
import { iconFileId } from './iconFile.js';

export { iconIds };
export { isIconId } from '../source/nodeAppearance.js';
export { iconFileId, catalogIdForFile, catalogIconForFile } from './iconFile.js';

/** Only exact canonical IDs resolve. The returned text is the packaged UTF-8 SVG. */
export async function loadIconSvg(id: string): Promise<string> {
  const load = loaders.get(id);
  if (!load) throw new RangeError('Unknown bundled icon: ' + id);
  return (await load()).default;
}

/** Materialize a v1 reference from trusted artwork for the editor or an image export. */
export async function loadIconFile(iconId: string, ink?: string) {
  const id = iconFileId(iconId, ink);
  const source = await loadIconSvg(iconId);
  const svg = ink && iconId.startsWith('arch_')
    ? source.replace('stroke="currentColor"', 'stroke="' + ink.toLowerCase() + '"') : source;
  const binary = Array.from(new TextEncoder().encode(svg), byte => String.fromCharCode(byte)).join('');
  return { id, mimeType: 'image/svg+xml' as const, created: 1,
    dataURL: 'data:image/svg+xml;base64,' + btoa(binary) };
}
