import type { DrawingModel } from '../scene/types.js';
import type { SourceDiagnostic } from '../source/types.js';
import { effectiveRelationShape } from '../source/relationShapes.js';
import { diagramRouting, relationPresentation } from './profiles.js';

type DrawDiagnostic = SourceDiagnostic & { nodeId?: string; edgeId?: string };

export class DrawSceneError extends Error {
  declare diagnostics: DrawDiagnostic[];
  constructor(message: string, diagnostics: DrawDiagnostic[]) { super(message); this.name = 'DrawSceneError'; this.diagnostics = diagnostics; }
}
export class LayoutEngineError extends DrawSceneError {
  declare code: string;
  constructor(code: string, message: string) { super(message, [{code, path: '/layout', message}]); this.name = 'LayoutEngineError'; this.code = code; }
}

/** Keep repairs in message: CLI and document consumers retain code/path/message only. */
const switchAllToOrthogonal = '.puml: skinparam linetype ortho, replacing any other linetype, LM_LineShape and LM_Shape; .map.json: layout "routing":"orthogonal", removing relation shape overrides.';
// Quoted: a Rel ID such as sender-receiver is not a bare PlantUML argument.
const switchOneToOrthogonal = (edgeId: string) => `.puml: add LM_Shape(${JSON.stringify(edgeId)}, orthogonal), or put it in place of that relation's existing LM_Shape; .map.json: merge {"id":${JSON.stringify(edgeId)},"shape":"orthogonal"} into the existing relation object with that id, keeping its from and to`;

export function relationRouteRepair(edgeId: string) {
  return `Relation ${JSON.stringify(edgeId)} has no clear route. If its cards overlap, or it is already orthogonal, move the cards or declare clear waypoints; shape changes will not help. `
    + `Otherwise switch all relations to orthogonal: ${switchAllToOrthogonal} `
    + `For one relation: ${switchOneToOrthogonal(edgeId)}. In a sparse layout a larger gap may be enough.`;
}

/** Readability is scene-wide: changing just the named edge may expose another defect. */
export function curveReadabilityRepair() {
  return `Use orthogonal routing for the whole diagram: ${switchAllToOrthogonal} `
    + 'To keep curves, revise the named waypoints, port placement or card spacing. Changing one relation or wrapping labels alone may leave another unreadable curve.';
}

/** A blocked label needs room: the same waypoints or a route shape alone can keep it blocked, or move the conflict to another label. */
export function curveLabelSlotRepair(manual: boolean) {
  return manual
    ? 'Shorten that label, or remove its waypoints so the route search can make room (.puml: delete its LM_Route; .map.json: delete its "route"). Orthogonal routing may also help, but it keeps the waypoints and can leave the label blocked (LABEL_NO_SLOT).'
    : 'Shorten that label or move the cards further apart. Orthogonal routing may also help, but it can leave a label without a slot (LABEL_NO_SLOT).';
}

export function relationSearchBudgetRepair(
  model: Pick<DrawingModel, 'edges' | 'layout'>, visibleLabels: readonly {id: string}[], edgeId?: string,
) {
  const context = edgeId === undefined ? '' : `This budget is shared across the diagram. The reported relation is ${JSON.stringify(edgeId)}. `;
  const budgetAdvice = (visibleLabels.length ? 'Try shortening long labels. ' : '')
    + 'Give heavily shared routes separate corridors. If the diagram still reaches the budget, split it into smaller views.';
  const routing = diagramRouting(model);
  const isCurved = (id: string) => effectiveRelationShape(relationPresentation(model, id), routing) === 'curved';
  if (!model.edges.some(edge => isCurved(edge.id))) return context + budgetAdvice;

  const diagramAdvice = `If curved routes are optional, try orthogonal routing across the diagram. ${switchAllToOrthogonal} `;
  const advice = context + diagramAdvice;
  if (edgeId === undefined || !model.edges.some(edge => edge.id === edgeId && isCurved(edge.id))) {
    return advice + budgetAdvice;
  }
  const relationAdvice = `To keep the other curves, try changing this relation. ${switchOneToOrthogonal(edgeId)}. `;
  const lineBreak = visibleLabels.some(edge => edge.id === edgeId) ? 'You can also break its label with \\n in the label text. ' : '';
  return advice + relationAdvice + lineBreak + budgetAdvice;
}
