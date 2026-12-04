import type { BinaryFiles } from '@excalidraw/excalidraw/types';
import { catalogIdForFile } from '../assets/iconFile.js';

/** Excalidraw 0.18.1 uses file.id as an unescaped CSS selector in SVG exports.
 * Keep reference keys and scene data intact; only SVG symbol names need aliases. */
export function svgExportFiles(files: BinaryFiles | null) {
  if (!files) return files;
  const ids = new Set(Object.values(files).map(file => String(file.id)));
  const prepared = { ...files };
  let serial = 0;
  for (const [key, file] of Object.entries(files)) {
    if (!catalogIdForFile(key)) continue;
    let name: string;
    do { name = 'draw-catalog-' + serial++; } while (ids.has(name));
    ids.add(name);
    prepared[key] = { ...file, id: name as typeof file.id };
  }
  return prepared;
}
