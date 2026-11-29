import type {
  DrawSceneBuild,
  PresentationReconciliation,
  PresentationSnapshot,
} from "../../src/scene/types.js";

export function snapshot(build: DrawSceneBuild): PresentationSnapshot {
  return {
    geometry: structuredClone(build.geometry),
    elements: build.elements.map((element) => {
      const { start, end, ...rest } = element as any;
      return {
        angle: 0,
        isDeleted: false,
        groupIds: [],
        boundElements: [],
        ...rest,
        ...(start
          ? {
              startBinding: { elementId: start.id, focus: 0, gap: 0 },
              endBinding: { elementId: end.id, focus: 0, gap: 0 },
            }
          : {}),
      };
    }),
  };
}

export function apply(
  current: PresentationSnapshot,
  result: PresentationReconciliation,
): PresentationSnapshot {
  const patches = new Map(
    result.patches.map((patch) => [patch.elementId, patch.changes]),
  );
  return {
    elements: current.elements.map((element) => ({
      ...element,
      ...patches.get(element.id),
    })),
    geometry: result.retainedAutoRoutes ? {...result.geometry, autoRoutes:{...result.geometry.autoRoutes, ...result.retainedAutoRoutes}} : result.geometry,
  };
}

export function moveNode(
  current: PresentationSnapshot,
  nodeId: string,
  dx: number,
  dy: number,
) {
  const ids = new Set(
    current.geometry.parts
      .filter((part) => part.kind === "node" && part.subjectId === nodeId)
      .map((part) => part.elementId),
  );
  for (const element of current.elements)
    if (ids.has(element.id)) {
      element.x += dx;
      element.y += dy;
    }
}

export const worldPoints = (element: any): [number, number][] =>
  element.points.map(([x, y]: [number, number]) => [element.x + x, element.y + y]);
