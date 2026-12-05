import { DrawSourceError } from './errors.js';
import type { DiagramSource, SourceDiagnostic } from './types.js';

// Reader checks can reject a successfully built curve. Environment, source, card
// content and admission errors are deliberately absent: routing cannot repair them.
const ROUTE_CHECKS = new Set([
  // Scene extent depends on routes: a curved detour can widen the scene, which
  // lowers the fit scale and the rendered text size.
  'FIT_ZOOM_MIN', 'RENDERED_TEXT_MIN',
  'LABEL_CARD_COLLISION', 'LABEL_LABEL_COLLISION', 'LABEL_EDGE_COLLISION',
  'EDGE_CARD_CROSSING', 'EDGE_TEXT_CROSSING', 'EDGE_CROSSING_LIMIT',
  'LABEL_NO_SLOT', 'PAGE_GRAPH_COLLISION', 'MEASUREMENT_COMPLETE',
]);

function failedDiagnostics(error: unknown): SourceDiagnostic[] {
  const failure = error as { code?: string; message?: string; diagnostics?: SourceDiagnostic[] };
  return Array.isArray(failure?.diagnostics) && failure.diagnostics.length ? failure.diagnostics
    : [{ code: failure?.code ?? 'BUILD_FAILED', path: '/', message: failure?.message ?? String(error) }];
}

/** Warnings can travel next to the errors of a refused build; they never refuse it. */
const refusalReasons = (error: unknown) => failedDiagnostics(error).filter(item => item.severity !== 'warning');
const reasonKeys = (error: unknown) => refusalReasons(error)
  .map(({ code, path, message }) => JSON.stringify([code, path, message])).sort().join('\n');

/** Shared source-build policy; saved-document readers never call it. */
export function canRetryDefaultRouting(source: DiagramSource, error: unknown): boolean {
  if (source?.layout?.routing !== undefined || !Array.isArray(source?.relations)
    || !source.relations.some(relation => relation.shape === undefined)) return false;
  const reasons = refusalReasons(error).filter(item => item.code !== 'DIAGRAM_CHECK_FAILED');
  if (!reasons.length) return false;
  return reasons.every(item => {
    if (ROUTE_CHECKS.has(item.code)) return true;
    if (item.code === 'RASTER_LIMIT' && item.path === '/export/png') return true;
    if (item.code === 'LAYOUT_RESOURCE_LIMIT' && item.path === '/layout/labels') return true;
    const prefix = item.path.startsWith('/layout/labels/') ? '/layout/labels/'
      : item.path.startsWith('/relations/') ? '/relations/' : null;
    if (!prefix) return false;
    const id = item.path.slice(prefix.length).replace(/~1/g, '/').replace(/~0/g, '~');
    const relation = source.relations?.find(relation => relation.id === id);
    // An explicit curve stays eligible: a neighbour that inherits the default can
    // block it, and the same source built when that neighbour was orthogonal.
    if (!relation || (relation.shape ?? 'curved') !== 'curved') return false;
    return ['CURVE_UNREADABLE', 'DECLARED_ROUTE_OBSTRUCTED', 'LAYOUT_RESOURCE_LIMIT'].includes(item.code);
  });
}

/** Each callback invocation must build anew, with its own scene work budget. */
export async function buildWithDefaultRouting<T>(source: DiagramSource, build: (attempt: DiagramSource) => Promise<T> | T): Promise<{ result: T; diagnostics: SourceDiagnostic[] }> {
  try {
    return { result: await build(source), diagnostics: [] };
  } catch (curvedError) {
    if (!canRetryDefaultRouting(source, curvedError)) throw curvedError;
    let result: T;
    try {
      result = await build({ ...source, layout: { ...source.layout, routing: 'rounded' } });
    } catch (roundedError) {
      // The same refusal under both shapes means the default was not the cause.
      if (reasonKeys(roundedError) === reasonKeys(curvedError)) throw curvedError;
      throw new DrawSourceError([
        ...failedDiagnostics(curvedError).map(item => ({ ...item, message: `Default curved attempt: ${item.message}` })),
        ...failedDiagnostics(roundedError).map(item => ({ ...item, message: `Rounded fallback attempt: ${item.message}` })),
      ]);
    }
    return {
      result,
      diagnostics: refusalReasons(curvedError).filter(item => item.code !== 'DIAGRAM_CHECK_FAILED').map(item => ({
        code: 'DEFAULT_ROUTING_FALLBACK', severity: 'warning', path: item.path,
        message: `Default curved routing failed (${item.code}): ${item.message} Built the diagram with rounded default routing for ${source.relations?.filter(relation => relation.shape === undefined).map(relation => JSON.stringify(relation.id)).join(', ')}; explicit relation shapes are unchanged. To keep curves, revise the named route, ports, labels or spacing. To accept soft rounded routing and remove this warning, set LM_LineShape(rounded) in .puml or layout.routing="rounded" in .map.json (use skinparam linetype ortho or layout.routing="orthogonal" only when sharp 90° corners are explicitly requested).`,
      })),
    };
  }
}
