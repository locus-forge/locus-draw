import type { SceneElementView } from '../scene/types.js';

// Viewer-owned, transient memory. Values are serialized copies, never scene metadata.
const MAX_STATES = 32;
const MAX_CHARACTERS = 1024 * 1024;
export type RouteHistory = Map<string, string>;
const activeGestures = new WeakSet<RouteHistory>();
const routeFields = ['x', 'y', 'width', 'height', 'points', 'autoRoute', 'labelAnchor'] as const;
type RememberedRoute = Pick<SceneElementView, typeof routeFields[number]>;
const contextFields = ['id', 'type', 'isDeleted', 'angle', 'roundness', 'roughness',
  'startArrowhead', 'endArrowhead', 'text', 'originalText', 'fontSize', 'fontFamily', 'lineHeight'];

/** Remember the admitted prior frame and recall a whole automatic pair set.
 * Manual routes and all obstacle geometry participate in the exact layout key. */
export function recallRoutes(
  history: RouteHistory | undefined,
  previous: readonly SceneElementView[],
  elements: readonly SceneElementView[],
  automaticIds: ReadonlySet<string>,
  gestureActive = false,
): SceneElementView[] | null {
  if (!history) return null;
  if (!gestureActive) activeGestures.delete(history);
  if (!automaticIds.size) return null;
  const automaticEdges = new Set(previous.filter(e => automaticIds.has(e.id)).map(e => e.part!.subjectId));
  const key = (items: readonly SceneElementView[]) => JSON.stringify(items.map(element => {
    const floating = automaticIds.has(element.id) || element.part?.kind === 'edge'
      && automaticEdges.has(element.part.subjectId) && ['label', 'label-mask'].includes(element.part.role);
    return [...contextFields, ...(floating ? [] : routeFields)].map(field => element[field]);
  }));
  const previousKey = key(previous), currentKey = key(elements);
  const value = JSON.stringify(previous.filter(e => automaticIds.has(e.id))
    .map(e => [e.id, Object.fromEntries(routeFields.map(field => [field, e[field]]))]));
  // Bound both state count and retained text/point storage, including the keys.
  if ((!gestureActive || !activeGestures.has(history)) && previousKey.length + value.length <= MAX_CHARACTERS) {
    history.delete(previousKey);
    history.set(previousKey, value);
    let size = [...history].reduce((sum, [k, v]) => sum + k.length + v.length, 0);
    while (history.size > MAX_STATES || size > MAX_CHARACTERS) {
      const oldest = history.keys().next().value!;
      size -= oldest.length + history.get(oldest)!.length;
      history.delete(oldest);
    }
  }
  if (gestureActive) activeGestures.add(history);
  const remembered = history.get(currentKey);
  if (!remembered) return null;
  // The history stores the route fields from an admitted viewer frame. Recalled
  // geometry still passes the same route and label checks as ordinary repair.
  const entries: unknown = JSON.parse(remembered);
  const routes = new Map(entries as [string, RememberedRoute][]);
  return elements.map(element => routes.has(element.id) ? {...element, ...routes.get(element.id)} : element);
}
