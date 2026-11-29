import type { RelationShape } from './types.js';

/** Shared source and presentation vocabulary; absence preserves inheritance. */
export const RELATION_SHAPES: readonly RelationShape[] = Object.freeze(['orthogonal', 'rounded', 'straight', 'curved']);

export const effectiveRelationShape = (relation: { shape?: RelationShape } | null | undefined, routing?: RelationShape): RelationShape =>
  relation?.shape ?? routing ?? 'orthogonal';
