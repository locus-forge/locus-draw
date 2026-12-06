import { isIconId, isTintableIconId } from '../source/nodeAppearance.js';

const prefix = 'draw-icon:v1:';
const tintPattern = /^#[0-9a-f]{6}$/iu;

/** A single scene may use the same monochrome artwork in several palette inks. */
export function iconFileId(iconId: string, ink?: string) {
  if (!isTintableIconId(iconId) || ink === undefined) return prefix + iconId;
  if (typeof ink !== 'string' || !tintPattern.test(ink)) throw new RangeError('Icon ink must be a six-digit hex color.');
  return prefix + iconId + ':' + ink.slice(1).toLowerCase();
}

export function catalogIconForFile(fileId: unknown) {
  if (typeof fileId !== 'string' || !fileId.startsWith(prefix)) return undefined;
  const [id, tint, ...rest] = fileId.slice(prefix.length).split(':');
  if (!isIconId(id) || rest.length) return undefined;
  if (tint === undefined) return { id };
  if (isTintableIconId(id) && /^[0-9a-f]{6}$/u.test(tint)) return { id, ink: '#' + tint };
  return undefined;
}
export const catalogIdForFile = (fileId: unknown) => catalogIconForFile(fileId)?.id;
