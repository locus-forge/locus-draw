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
const switchAllToRounded = '.puml: LM_LineShape(rounded), replacing any other linetype, LM_LineShape and LM_Shape; .map.json: layout "routing":"rounded", removing relation shape overrides.';
// Quoted: a Rel ID such as sender-receiver is not a bare PlantUML argument.
const switchOneToRounded = (edgeId: string) => `.puml: add LM_Shape(${JSON.stringify(edgeId)}, rounded), or put it in place of that relation's existing LM_Shape; .map.json: merge {"id":${JSON.stringify(edgeId)},"shape":"rounded"} into the existing relation object with that id, keeping its from and to`;

export function relationRouteRepair(edgeId: string) {
  return `Relation ${JSON.stringify(edgeId)} has no clear route. If its cards overlap, or it is already rounded or orthogonal, move the cards or declare clear waypoints; shape changes will not help. `
    + `Otherwise switch all relations to soft rounded bends: ${switchAllToRounded} `
    + `For one relation: ${switchOneToRounded(edgeId)}. (Use orthogonal only when sharp 90° corners are explicitly requested.) In a sparse layout a larger gap may be enough.`;
}

/** Readability is scene-wide: changing just the named edge may expose another defect. */
export function curveReadabilityRepair() {
  return `Use soft rounded routing for the whole diagram: ${switchAllToRounded} `
    + 'To keep curves, revise the named waypoints, port placement or card spacing. Changing one relation or wrapping labels alone may leave another unreadable curve. (Use orthogonal only when sharp 90° corners are explicitly requested.)';
}

/** A blocked label needs room: the same waypoints or a route shape alone can keep it blocked, or move the conflict to another label. */
export function curveLabelSlotRepair(manual: boolean) {
  return manual
    ? 'Shorten that label, or remove its waypoints so the route search can make room (.puml: delete its LM_Route; .map.json: delete its "route"). Rounded routing may also help, but it keeps the waypoints and can leave the label blocked (LABEL_NO_SLOT).'
    : 'Shorten that label or move the cards further apart. Rounded routing may also help, but it can leave a label without a slot (LABEL_NO_SLOT).';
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

  const diagramAdvice = `If curved routes are optional, try soft rounded routing across the diagram. ${switchAllToRounded} `;
  const advice = context + diagramAdvice;
  if (edgeId === undefined || !model.edges.some(edge => edge.id === edgeId && isCurved(edge.id))) {
    return advice + budgetAdvice;
  }
  const relationAdvice = `To keep the other curves, try changing this relation. ${switchOneToRounded(edgeId)}. `;
  const lineBreak = visibleLabels.some(edge => edge.id === edgeId) ? 'You can also break its label with \\n in the label text. ' : '';
  return advice + relationAdvice + lineBreak + budgetAdvice;
}
