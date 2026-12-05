import { iconIds, tintableIconIds } from './iconIds.js';
import { EDITORIAL_V2_PROFILE, isRoleCardProfile } from './profiles.js';
import { isPlainText } from './safety.js';

const ids = new Set(iconIds);
const tintableIds = new Set(tintableIconIds);
export const isIconId = (id: unknown): id is string => typeof id === 'string' && ids.has(id);
export const isTintableIconId = (id: unknown): id is string => typeof id === 'string' && tintableIds.has(id);
export type NodeShape = 'card' | 'cylinder' | 'hexagon' | 'document';
export type NodeAppearance = { iconId?: string; shape?: NodeShape; badge?: string };
export const appearanceFields = ['iconId', 'shape', 'badge'] as const;
export const supportsNodeAppearance = (profile: unknown) => profile === EDITORIAL_V2_PROFILE || isRoleCardProfile(profile);

export function validNodeShape(shape: unknown, role: unknown) {
  return shape === 'card' || shape === 'cylinder' && role === 'store' || shape === 'document' && role === 'artifact'
    || shape === 'hexagon' && (role === 'decision' || role === 'component');
}
export function validNodeBadge(value: unknown): value is string {
  return isPlainText(value) && value === value.trim() && value.length > 0 && [...value].length <= 24
    && !/[\p{Cc}\p{Zl}\p{Zp}\u200b-\u200f\u202a-\u202e\u2060\u2063\u2066-\u2069\ufeff]/u.test(value);
}
