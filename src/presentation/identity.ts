import type { DrawEdge, DrawLayoutInput } from '../scene/types.js';

/** Stable IDs identify a model object and visual role, never a display label. */
export function semanticElementId(kind: string, id: string, role = kind === 'node' ? 'shape' : 'arrow') {
  return `lm:${kind}:${encodeURIComponent(id)}:${role}`;
}

export function stableSeed(id: string) {
  let value = 2166136261;
  for (const character of id) value = Math.imul(value ^ character.codePointAt(0)!, 16777619);
  return (value >>> 0) & 0x7fffffff;
}

export function edgeLabel(edge: Pick<DrawEdge, 'condition' | 'order' | 'label' | 'notation' | 'status'>, family: DrawLayoutInput['family']) {
  const guard = edge.condition ? ` [${edge.condition}]` : '';
  return `${family === 'sequence' ? `${edge.order}. ` : ''}${edge.label}${guard}${edge.notation && edge.status !== 'current' ? ` [status: ${edge.status}]` : ''}`;
}

export function compareIds(a: { id: string }, b: { id: string }) {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
