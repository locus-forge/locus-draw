import type { NodeSize } from './types.js';

export const C4_REFERENCE_PROFILE = 'c4-reference-v1';
export const EDITORIAL_PROFILE = 'editorial-v1';
export const EDITORIAL_V2_PROFILE = 'editorial-v2';
export const EDITORIAL_V3_PROFILE = 'editorial-v3';
export const C4_MODERN_PROFILE = 'c4-modern-v1';
export const C4_MODERN_V2_PROFILE = 'c4-modern-v2';
export const EDITORIAL_V4_PROFILE = 'editorial-v4';
export const EDITORIAL_V5_PROFILE = 'editorial-v5';
export const isEditorialTitleFirstProfile = (profile: unknown): profile is typeof EDITORIAL_V4_PROFILE | typeof EDITORIAL_V5_PROFILE =>
  profile === EDITORIAL_V4_PROFILE || profile === EDITORIAL_V5_PROFILE;
export const isTitleFirstProfile = (profile: unknown): profile is typeof C4_MODERN_V2_PROFILE | typeof EDITORIAL_V4_PROFILE | typeof EDITORIAL_V5_PROFILE =>
  profile === C4_MODERN_V2_PROFILE || isEditorialTitleFirstProfile(profile);

export const supportsCardWidthControl = (profile: unknown): boolean =>
  isTitleFirstProfile(profile) || profile === TASK_CARD_PROFILE;
export const NODE_WIDTH_MIN = 240;
export const NODE_WIDTH_MAX = 640;
export const FIT_TITLE_MIN_CAP = 320;
export const FIT_TITLE_MAX_CAP = NODE_WIDTH_MAX;
export const FIT_TITLE_WIDTH_STEPS = Object.freeze([320, 420, 480, 512, 560] as const);
export const DEFAULT_FIT_TITLE_MAX_WIDTH = 560;
export const DEFAULT_HEXAGON_FIT_TITLE_MAX_WIDTH = 512;
export const isModernProfile = (profile: unknown): profile is typeof C4_MODERN_PROFILE | typeof C4_MODERN_V2_PROFILE =>
  profile === C4_MODERN_PROFILE || profile === C4_MODERN_V2_PROFILE;
export const TASK_CARD_PROFILE = 'task-card-v1';
export const EDITORIAL_TONES = Object.freeze(['negative', 'caution', 'positive'] as const);
export type EditorialTone = typeof EDITORIAL_TONES[number];
export function editorialToneFor(tones: Readonly<Record<string, EditorialTone>> | undefined, id: string) {
  return tones && Object.hasOwn(tones, id) ? tones[id] : undefined;
}
export const hasEditorialCardOptions = (profile: unknown): profile is typeof EDITORIAL_V2_PROFILE | typeof EDITORIAL_V3_PROFILE | typeof EDITORIAL_V4_PROFILE | typeof EDITORIAL_V5_PROFILE =>
  profile === EDITORIAL_V2_PROFILE || profile === EDITORIAL_V3_PROFILE || isEditorialTitleFirstProfile(profile);
export const supportsCardTone = (profile: unknown): boolean =>
  hasEditorialCardOptions(profile) || profile === TASK_CARD_PROFILE;
export const isRoleCardProfile = (profile: unknown): profile is typeof EDITORIAL_V3_PROFILE | typeof C4_MODERN_PROFILE | typeof C4_MODERN_V2_PROFILE | typeof EDITORIAL_V4_PROFILE | typeof EDITORIAL_V5_PROFILE =>
  profile === EDITORIAL_V3_PROFILE || profile === C4_MODERN_PROFILE || isTitleFirstProfile(profile);
export const supportsDecision = isRoleCardProfile;
const standardSizes = Object.freeze(['normal', 'wide'] as const);
const editorialSizes = Object.freeze([...standardSizes, 'extra-wide'] as const);
const taskCardSizes = Object.freeze(['compact', 'normal', 'wide'] as const);
export const cardSizesForProfile = (profile: unknown): readonly NodeSize[] =>
  profile === TASK_CARD_PROFILE ? taskCardSizes : hasEditorialCardOptions(profile) ? editorialSizes : standardSizes;

export const isEditorialPresentationProfile = (value: unknown): boolean =>
  value === EDITORIAL_PROFILE || hasEditorialCardOptions(value);
