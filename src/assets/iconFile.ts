import { isIconId } from '../source/nodeAppearance.js';

const prefix = 'draw-icon:v1:';
export const iconFileId = (iconId: string) => prefix + iconId;
export function catalogIdForFile(fileId: unknown) {
  if (typeof fileId !== 'string' || !fileId.startsWith(prefix)) return undefined;
  const id = fileId.slice(prefix.length);
  return isIconId(id) ? id : undefined;
}
