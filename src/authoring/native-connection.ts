import type { NativeFixedPointBinding } from "./bindings.js";
import { Bounds, type PlacedBlock, type PointTuple, type ElementLike } from "./bounds.js";
import type { Scene } from "./scene.js";

// Only axis-aligned targets supported by both the writer and the export adapter.
const STRICT_WRITER_BINDING_TARGET_TYPES = new Set(["rectangle", "ellipse", "diamond", "image"]);
const BINDING_TARGET_BOUNDS_EPSILON = 1e-6;
const FIXED_POINT_MIDPOINT_EPSILON = 0.0001;

interface BindingTargetUpdate {
  target: ElementLike;
  boundElements: unknown[];
}

interface BindingPlan {
  startBinding: NativeFixedPointBinding;
  endBinding: NativeFixedPointBinding;
  targetUpdates: BindingTargetUpdate[];
}

export function prepareBindingPlan(
  scene: Scene,
  source: PlacedBlock,
  target: PlacedBlock,
  points: PointTuple[],
): BindingPlan {
  const startTarget = resolveBindingTarget(scene, source, "source");
  const endTarget = resolveBindingTarget(scene, target, "target");
  const startBinding = fixedPointBinding(startTarget.target, points[0], "source");
  const endBinding = fixedPointBinding(endTarget.target, points[points.length - 1], "target");
  const targetUpdates = startTarget.target === endTarget.target
    ? [startTarget]
    : [startTarget, endTarget];
  return { startBinding, endBinding, targetUpdates };
}

function resolveBindingTarget(
  scene: Scene,
  block: PlacedBlock,
  endpoint: "source" | "target",
): BindingTargetUpdate {
  const target = block.bindingTarget;
  if (!target) {
    throw new Error(`Cannot emit native bindings: ${endpoint} block has no binding target.`);
  }
  if (!block.elements.includes(target)) {
    throw new Error(`Cannot emit native bindings: ${endpoint} binding target does not belong to its block.`);
  }
  if (!scene.elements.includes(target)) {
    throw new Error(`Cannot emit native bindings: ${endpoint} binding target does not belong to the current scene.`);
  }

  const id = target.id;
  if (typeof id !== "string" || id.length === 0) {
    throw new Error(`Cannot emit native bindings: ${endpoint} binding target requires a non-empty id.`);
  }
  const matchingIds = scene.elements.filter((element) => element.id === id);
  if (matchingIds.length !== 1) {
    throw new Error(`Cannot emit native bindings: ${endpoint} binding target id '${id}' is not unique in the current scene.`);
  }
  if (target.isDeleted !== false) {
    throw new Error(`Cannot emit native bindings: ${endpoint} binding target must be active.`);
  }
  if (typeof target.type !== "string" || !STRICT_WRITER_BINDING_TARGET_TYPES.has(target.type)) {
    throw new Error(`Cannot emit native bindings: ${endpoint} binding target type '${String(target.type)}' is unsupported.`);
  }

  const x = finiteNumber(target.x);
  const y = finiteNumber(target.y);
  const width = finiteNumber(target.width);
  const height = finiteNumber(target.height);
  const angle = finiteNumber(target.angle);
  if (x === undefined || y === undefined || width === undefined || height === undefined) {
    throw new Error(`Cannot emit native bindings: ${endpoint} binding target geometry must be finite.`);
  }
  if (width <= 0 || height <= 0) {
    throw new Error(`Cannot emit native bindings: ${endpoint} binding target dimensions must be positive.`);
  }
  if (angle === undefined || angle !== 0) {
    throw new Error(`Cannot emit native bindings: ${endpoint} binding target must have zero rotation.`);
  }
  if (!boundsMatch(block.bounds, new Bounds(x, y, width, height))) {
    throw new Error(`Cannot emit native bindings: ${endpoint} binding target bounds must match its block within 1e-6.`);
  }

  const existing = target.boundElements;
  if (existing !== null && existing !== undefined && !Array.isArray(existing)) {
    throw new Error(`Cannot emit native bindings: ${endpoint} binding target boundElements must be an array or null.`);
  }
  const descriptor = Object.getOwnPropertyDescriptor(target, "boundElements");
  if (
    (descriptor && (!("value" in descriptor) || descriptor.writable !== true))
    || (!descriptor && !Object.isExtensible(target))
  ) {
    throw new Error(`Cannot emit native bindings: ${endpoint} binding target boundElements must be writable.`);
  }
  return {
    target,
    boundElements: existing === null || existing === undefined ? [] : [...existing],
  };
}

function fixedPointBinding(
  target: ElementLike,
  endpoint: PointTuple,
  endpointName: "source" | "target",
): NativeFixedPointBinding {
  const x = target.x as number;
  const y = target.y as number;
  const width = target.width as number;
  const height = target.height as number;
  // Subtracting a fractional origin can round an exact far edge past 1.
  const raw: PointTuple = [
    endpoint[0] === x + width ? 1 : (endpoint[0] - x) / width,
    endpoint[1] === y + height ? 1 : (endpoint[1] - y) / height,
  ];
  if (
    !endpoint.every(Number.isFinite)
    || !raw.every(Number.isFinite)
    || raw.some((ratio) => ratio < 0 || ratio > 1)
  ) {
    throw new Error(`Cannot emit native bindings: ${endpointName} route endpoint is outside its binding target.`);
  }
  return {
    elementId: target.id as string,
    fixedPoint: raw.map(normalizeFixedPointRatio) as PointTuple,
    mode: "inside",
  };
}

function normalizeFixedPointRatio(ratio: number): number {
  return Math.abs(ratio - 0.5) < FIXED_POINT_MIDPOINT_EPSILON ? 0.5001 : ratio;
}

export function commitBindingPlan(arrow: ElementLike, plan: BindingPlan): void {
  arrow.startBinding = plan.startBinding;
  arrow.endBinding = plan.endBinding;
  for (const update of plan.targetUpdates) {
    const alreadyBound = update.boundElements.some((entry) =>
      isArrowReciprocal(entry, arrow.id));
    update.target.boundElements = alreadyBound
      ? update.boundElements
      : [...update.boundElements, { id: arrow.id, type: "arrow" }];
  }
}

function isArrowReciprocal(value: unknown, arrowId: unknown): boolean {
  return (
    typeof value === "object"
    && value !== null
    && (value as Record<string, unknown>).id === arrowId
    && (value as Record<string, unknown>).type === "arrow"
  );
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function boundsMatch(left: Bounds, right: Bounds): boolean {
  return (
    [left.x, left.y, left.width, left.height].every(Number.isFinite)
    && Math.abs(left.x - right.x) <= BINDING_TARGET_BOUNDS_EPSILON
    && Math.abs(left.y - right.y) <= BINDING_TARGET_BOUNDS_EPSILON
    && Math.abs(left.width - right.width) <= BINDING_TARGET_BOUNDS_EPSILON
    && Math.abs(left.height - right.height) <= BINDING_TARGET_BOUNDS_EPSILON
  );
}
