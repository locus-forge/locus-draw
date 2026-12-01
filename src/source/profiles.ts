import type { NodeSize } from './types.js';

export const C4_REFERENCE_PROFILE = 'c4-reference-v1';
export const EDITORIAL_PROFILE = 'editorial-v1';
export const EDITORIAL_V2_PROFILE = 'editorial-v2';
export const TASK_CARD_PROFILE = 'task-card-v1';
const standardSizes = Object.freeze(['normal', 'wide'] as const);
const editorialSizes = Object.freeze([...standardSizes, 'extra-wide'] as const);
export const cardSizesForProfile = (profile: unknown): readonly NodeSize[] =>
  profile === EDITORIAL_V2_PROFILE ? editorialSizes : standardSizes;

export const isEditorialPresentationProfile = (value: unknown): boolean =>
  value === EDITORIAL_PROFILE || value === EDITORIAL_V2_PROFILE;
