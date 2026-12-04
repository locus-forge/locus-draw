import { loaders } from './generated/loaders.js';

/** Stable v1 identities. Listing or validating an ID loads no SVG bytes. */
export const iconIds: readonly string[] = Object.freeze([...loaders.keys()]);
export const isIconId = (id: string): boolean => loaders.has(id);

/** Only exact canonical IDs resolve. The returned text is the packaged UTF-8 SVG. */
export async function loadIconSvg(id: string): Promise<string> {
  const load = loaders.get(id);
  if (!load) throw new RangeError('Unknown bundled icon: ' + id);
  return (await load()).default;
}
