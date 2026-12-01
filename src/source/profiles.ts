import type { NodeSize } from './types.js';

export const C4_REFERENCE_PROFILE = 'c4-reference-v1';
export const EDITORIAL_PROFILE = 'editorial-v1';
export const EDITORIAL_V2_PROFILE = 'editorial-v2';
export const TASK_CARD_PROFILE = 'task-card-v1';
export const EDITORIAL_TONES = Object.freeze(['negative', 'caution', 'positive'] as const);
export type EditorialTone = typeof EDITORIAL_TONES[number];
export function editorialToneFor(tones: Readonly<Record<string, EditorialTone>> | undefined, id: string) {
  return tones && Object.hasOwn(tones, id) ? tones[id] : undefined;
}
const standardSizes = Object.freeze(['normal', 'wide'] as const);
const editorialSizes = Object.freeze([...standardSizes, 'extra-wide'] as const);
export const cardSizesForProfile = (profile: unknown): readonly NodeSize[] =>
  profile === EDITORIAL_V2_PROFILE ? editorialSizes : standardSizes;

export const isEditorialPresentationProfile = (value: unknown): boolean =>
  value === EDITORIAL_PROFILE || value === EDITORIAL_V2_PROFILE;
