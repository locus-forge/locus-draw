import type { DrawEdge } from '../scene/types.js';
import type { NativeEdgeStyle } from './nativePresentation.js';

/** Application-subset copy and shared native relation style; no semantic admission policy. */
export const archimateTypeLabel = (type: string) => ({ 'application-process': 'Application Process', 'application-component': 'Application Component', 'data-object': 'Data Object', flow: 'Flow', access: 'Access', association: 'Directed Association' } as Record<string, string | undefined>)[type];

/** Visual endpoints retain Locus data-flow direction; owner is metamodel source. */
export function archimateRelationStyle(edge: Pick<DrawEdge, 'notation'>): NativeEdgeStyle {
  return { strokeColor: '#52647A', strokeWidth: 1.75, strokeStyle: edge.notation!.type === 'flow' ? 'dashed' : edge.notation!.type === 'access' ? 'dotted' : 'solid', startArrowhead: null, endArrowhead: edge.notation!.type === 'flow' ? 'triangle' : 'arrow' };
}
export function archimateRelationMeaning(edge: Pick<DrawEdge, 'notation' | 'from' | 'to'>, name = (id: string) => id) {
  if (edge.notation?.type === 'flow') return 'Flow transfers information or value; it does not assert execution order.';
  if (edge.notation?.type === 'association') return 'Directed Association links the source component to the target. The reviewed action label supplies call meaning; Association alone does not assert a call or execution order.';
  if (edge.notation?.type !== 'access') return '';
  const owner = edge.notation.owner, object = edge.from === owner ? edge.to : edge.from;
  return `${name(owner!)} ${edge.notation.mode === 'read' ? 'reads' : 'writes'} ${name(object)}. Metamodel source: ${name(owner!)}; target: ${name(object)}. From/To retain data-flow direction.`;
}
