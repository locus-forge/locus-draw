import type {
  PresentationGeometry,
  PresentationSnapshot,
  SceneElement,
  SceneElementView,
  ScenePart,
} from "./types.js";

type ProtectedPart = { role: string; groupId: string; mapped?: boolean };
type AttachedLabel = NonNullable<SceneElementView["label"]>;

/** Internal computational views are never persisted or passed to Excalidraw. */
export function hydrateSnapshot(snapshot: PresentationSnapshot): SceneElementView[] {
  const parts = new Map(
    snapshot.geometry.parts.map((part) => [part.elementId, part]),
  );
  const autoRoutes = snapshot.geometry.autoRoutes;
  return snapshot.elements.map(({ customData, ...element }) => ({
    ...element,
    ...(parts.has(element.id) ? { part: parts.get(element.id) } : {}),
    ...(autoRoutes && Object.hasOwn(autoRoutes, element.id)
      ? { autoRoute: autoRoutes[element.id] } : {}),
    ...(Object.hasOwn(snapshot.geometry.labelAnchors, element.id)
      ? { labelAnchor: snapshot.geometry.labelAnchors[element.id] }
      : {}),
    ...(Object.hasOwn(snapshot.geometry.groupGeometry, element.id)
      ? { groupGeometry: snapshot.geometry.groupGeometry[element.id] }
      : {}),
  }));
}
export function splitElements(
  elements: readonly SceneElementView[],
  protectedParts: ReadonlyMap<string, ProtectedPart> = new Map(),
): { elements: SceneElement[]; geometry: PresentationGeometry & { parts: ScenePart[] } } {
  const parts: ScenePart[] = [];
  const labelAnchors: Record<string, NonNullable<SceneElementView["labelAnchor"]>> = {};
  const autoRoutes: Record<string, NonNullable<SceneElementView["autoRoute"]>> = {};
  const groupGeometry: Record<string, NonNullable<SceneElementView["groupGeometry"]>> = {};
  const anchors = new Map<string, string>();
  for (const [id, part] of protectedParts)
    if (part.mapped && ["area-shape", "title"].includes(part.role))
      anchors.set(part.groupId, id);
  function strip(element: SceneElementView): SceneElement;
  function strip(element: AttachedLabel): AttachedLabel;
  function strip({
    part,
    labelAnchor,
    autoRoute,
    groupGeometry: box,
    label,
    ...element
  }: AttachedLabel): AttachedLabel {
    if (part) {
      const protectedPart = protectedParts.get(element.id);
      const protectedAnchorId = protectedPart ? anchors.get(protectedPart.groupId) : undefined;
      parts.push({
        elementId: element.id,
        ...part,
        ...(element.groupIds?.length ? { groupId: element.groupIds[0] } : {}),
        ...(protectedAnchorId === undefined ? {} : { protectedAnchorId }),
      });
    }
    if (autoRoute !== undefined) autoRoutes[element.id] = autoRoute;
    if (labelAnchor) labelAnchors[element.id] = labelAnchor;
    if (box) groupGeometry[element.id] = box;
    return { ...element, ...(label ? { label: strip(label) } : {}) };
  }
  return {
    elements: elements.map(element => strip(element)),
    geometry: { parts, labelAnchors, groupGeometry, ...(Object.keys(autoRoutes).length ? {autoRoutes} : {}) },
  };
}
