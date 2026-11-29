import type { SourceDiagnostic } from '../source/types.js';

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

/** The budget is shared, so the named relation is where it ran out, not always the cause. */
export function relationSearchBudgetRepair(edgeId: string) {
  return `The search ran out at relation ${JSON.stringify(edgeId)}, which may not be the cause. If the relations are curved, switch all of them to orthogonal: ${switchAllToOrthogonal} `
    + `To keep curves, these may be enough but often are not: ${switchOneToOrthogonal(edgeId)}; or break its label with \\n in the label text. A larger gap can increase the search.`;
}
