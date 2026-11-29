import type { DrawEdge } from '../scene/types.js';
export const resolveEdgeDisplay = (_input: unknown, edge: Pick<DrawEdge, 'displayText'>) => edge.displayText;
export const resolveEdgeAuthoredText = (_input: unknown, edge: Pick<DrawEdge, 'authoredText'>) => edge.authoredText;
