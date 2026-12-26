import { TREE_PORT_OFFSET } from "../geometry/treePort.js";
import type { ResolvedBindings } from "./bindings.js";
import type { NormalizedElement, NormalizedLine } from "./normalize.js";
import type {
  HtmlFoldControlSide,
  HtmlFoldReflowData,
  HtmlFoldReflowMode,
  HtmlHorizontalReflowEdge,
  HtmlHorizontalReflowNode,
} from "./types.js";

export interface PaintedBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Which connectors belong to a parent link, independent of any reflow mode. */
export interface TreeEdgeOwnership {
  /** Semantic edge key -> parent and child. */
  boundEdges: Map<string, { from: string; to: string }>;
  /** Unbound line element ID -> reflow key, parent and child. */
  unboundEdges: Map<string, { key: string; from: string; to: string }>;
  /** Unbound non-parent line element ID -> linked semantic node keys. */
  unboundCrossEdges: Map<string, string[]>;
  /** Unbound stem element ID -> owner node. */
  unboundStems: Map<string, string>;
  /** Edge keys whose path starts (or ends, if drawn child->parent) with the parent's stem to its port. */
  stemEdges: Set<string>;
  /** Edge keys whose authored points run from child to parent. */
  reverseEdges: Set<string>;
  /** Tree nodes touched by an edge that does not follow a parent link. */
  crossLinked: Set<string>;
}

export interface FoldAnalysisResult extends TreeEdgeOwnership {
  reflow?: HtmlFoldReflowData;
  foldControls?: Record<string, [number, number]>;
  foldControlSides?: Record<string, HtmlFoldControlSide>;
}

const r2 = (value: number) => Math.round(value * 100) / 100;
/** Minimum vertical clearance below a parent for a bottom port button (center at +18, r=10 -> +28). */
const BOTTOM_PORT_CLEARANCE = TREE_PORT_OFFSET + 12;
const BAND_OVERLAP_TOL = 4;

function isFiniteBox(box: PaintedBox | undefined): box is PaintedBox {
  return Boolean(
    box
    && Number.isFinite(box.left)
    && Number.isFinite(box.top)
    && Number.isFinite(box.right)
    && Number.isFinite(box.bottom),
  );
}

function isUnrotatedShape(el: NormalizedElement | undefined): boolean {
  return Boolean(
    el
    && (el.type === "rectangle" || el.type === "ellipse" || el.type === "diamond")
    && Math.abs(el.angle) <= 1e-6
    && el.width > 0
    && el.height > 0,
  );
}

function computeCoreBounds(
  elementById: ReadonlyMap<string, NormalizedElement>,
  paintedBounds: ReadonlyMap<string, PaintedBox>,
  semantics: ResolvedBindings,
): Map<string, PaintedBox> {
  const coreBounds = new Map<string, PaintedBox>();
  for (const [key, binding] of semantics.bindings) {
    let pLeft = Infinity, pTop = Infinity, pRight = -Infinity, pBottom = -Infinity;
    let fLeft = Infinity, fTop = Infinity, fRight = -Infinity, fBottom = -Infinity;

    for (const id of binding.elementIds) {
      const box = paintedBounds.get(id);
      if (!isFiniteBox(box)) continue;
      fLeft = Math.min(fLeft, box.left);
      fTop = Math.min(fTop, box.top);
      fRight = Math.max(fRight, box.right);
      fBottom = Math.max(fBottom, box.bottom);
      const el = elementById.get(id);
      if (el && el.type !== "line" && el.type !== "arrow") {
        pLeft = Math.min(pLeft, box.left);
        pTop = Math.min(pTop, box.top);
        pRight = Math.max(pRight, box.right);
        pBottom = Math.max(pBottom, box.bottom);
      }
    }

    if (pTop !== Infinity) {
      coreBounds.set(key, { left: pLeft, top: pTop, right: pRight, bottom: pBottom });
    } else if (fTop !== Infinity) {
      coreBounds.set(key, { left: fLeft, top: fTop, right: fRight, bottom: fBottom });
    }
  }
  return coreBounds;
}

/**
 * Exact scene-unit node boxes for horizontal port calculation: prefers the
 * unrotated anchor shape (or sole shape) so P = (x + width + 18, y + height / 2)
 * matches authoring geometry independent of stroke width, falling back to coreBounds.
 */
function computeNodeBoxes(
  elementById: ReadonlyMap<string, NormalizedElement>,
  coreBounds: ReadonlyMap<string, PaintedBox>,
  semantics: ResolvedBindings,
): Map<string, PaintedBox> {
  const boxes = new Map<string, PaintedBox>();
  for (const [key, binding] of semantics.bindings) {
    if (binding.target.kind === "edge") continue;
    const anchorEl = binding.anchorId ? elementById.get(binding.anchorId) : undefined;
    if (isUnrotatedShape(anchorEl)) {
      const el = anchorEl!;
      boxes.set(key, { left: el.x, top: el.y, right: el.x + el.width, bottom: el.y + el.height });
      continue;
    }
    const shapes = binding.elementIds
      .map((id) => elementById.get(id))
      .filter((el): el is NormalizedElement => isUnrotatedShape(el));
    if (shapes.length === 1) {
      const el = shapes[0];
      boxes.set(key, { left: el.x, top: el.y, right: el.x + el.width, bottom: el.y + el.height });
      continue;
    }
    const fallback = coreBounds.get(key);
    if (fallback) boxes.set(key, fallback);
  }
  return boxes;
}

function ancestorsOf(key: string, parents: ReadonlyMap<string, string>): Set<string> {
  const result = new Set<string>();
  let cur = parents.get(key);
  while (cur && !result.has(cur)) {
    result.add(cur);
    cur = parents.get(cur);
  }
  return result;
}

function buildDirectChildrenMap(
  semantics: ResolvedBindings,
  nodeBoxes: ReadonlyMap<string, PaintedBox>,
): Map<string, string[]> {
  const childrenByParent = new Map<string, string[]>();
  for (const [childKey, parentKey] of semantics.parents) {
    const binding = semantics.bindings.get(childKey);
    if (!binding || binding.target.kind === "edge" || !nodeBoxes.has(childKey)) continue;
    const list = childrenByParent.get(parentKey) ?? [];
    list.push(childKey);
    childrenByParent.set(parentKey, list);
  }
  return childrenByParent;
}

function isRightSideBranch(
  parentBox: PaintedBox,
  childKeys: readonly string[],
  nodeBoxes: ReadonlyMap<string, PaintedBox>,
): boolean {
  if (childKeys.length === 0) return false;
  return childKeys.every((childKey) => {
    const childBox = nodeBoxes.get(childKey);
    return Boolean(childBox && childBox.left >= parentBox.right - 1);
  });
}

function computeHorizontalBands(
  keys: ReadonlySet<string>,
  directChildren: ReadonlyMap<string, string[]>,
  nodeBoxes: ReadonlyMap<string, PaintedBox>,
): Map<string, [number, number]> {
  const bands = new Map<string, [number, number]>();
  const visiting = new Set<string>();
  function measure(key: string): [number, number] {
    const cached = bands.get(key);
    if (cached) return cached;
    const box = nodeBoxes.get(key)!;
    if (visiting.has(key)) return [box.left, box.right];
    visiting.add(key);
    let bandLeft = box.left;
    let bandRight = box.right;
    for (const childKey of directChildren.get(key) ?? []) {
      if (!keys.has(childKey)) continue;
      const childBand = measure(childKey);
      bandLeft = Math.min(bandLeft, childBand[0]);
      bandRight = Math.max(bandRight, childBand[1]);
    }
    visiting.delete(key);
    const band: [number, number] = [bandLeft, bandRight];
    bands.set(key, band);
    return band;
  }
  for (const key of keys) measure(key);
  return bands;
}

function hasDisjointHorizontalBands(
  childKeys: readonly string[],
  xBands: ReadonlyMap<string, [number, number]>,
  nodeBoxes: ReadonlyMap<string, PaintedBox>,
): boolean {
  if (childKeys.length < 2) return true;
  const sorted = [...childKeys].sort((a, b) => {
    const ba = xBands.get(a)!;
    const bb = xBands.get(b)!;
    return ba[0] - bb[0] || nodeBoxes.get(a)!.left - nodeBoxes.get(b)!.left || a.localeCompare(b);
  });
  for (let i = 1; i < sorted.length; i += 1) {
    if (xBands.get(sorted[i])![0] < xBands.get(sorted[i - 1])![1] - BAND_OVERLAP_TOL) {
      return false;
    }
  }
  return true;
}

function isBottomSideColumnBranch(
  parentBox: PaintedBox,
  childKeys: readonly string[],
  nodeBoxes: ReadonlyMap<string, PaintedBox>,
  xBands: ReadonlyMap<string, [number, number]>,
): boolean {
  if (childKeys.length === 0) return false;
  const allBelowWithPortRoom = childKeys.every((childKey) => {
    const childBox = nodeBoxes.get(childKey);
    return Boolean(childBox && childBox.top >= parentBox.bottom + BOTTOM_PORT_CLEARANCE);
  });
  if (!allBelowWithPortRoom) return false;
  return hasDisjointHorizontalBands(childKeys, xBands, nodeBoxes);
}

/**
 * Verify that a parent->child pair is joined by a bottom-port connector
 * (leaving near the parent's bottom-middle or vertical port and arriving near
 * the child's top-middle). This rejects `indentedTree` left-gutter L-trunks and
 * disconnected vertical stacks even when row spacing is tall.
 */
function hasBottomPortConnector(
  parentKey: string,
  childKey: string,
  pBox: PaintedBox,
  cBox: PaintedBox,
  lineElements: readonly NormalizedLine[],
  semantics: ResolvedBindings,
): boolean {
  const pMidX = (pBox.left + pBox.right) / 2;
  const portY = pBox.bottom + TREE_PORT_OFFSET;
  const cMidX = (cBox.left + cBox.right) / 2;
  const nearParent = (pt: readonly [number, number]) =>
    Math.hypot(pt[0] - pMidX, pt[1] - pBox.bottom) <= 10
    || Math.hypot(pt[0] - pMidX, pt[1] - portY) <= 12;
  const nearChild = (pt: readonly [number, number]) =>
    Math.hypot(pt[0] - cMidX, pt[1] - cBox.top) <= 12;

  for (const el of lineElements) {
    if (el.points.length < 2) continue;
    const edgeKey = semantics.byElement.get(el.id);
    if (edgeKey) {
      const ep = semantics.edgeEndpoints[edgeKey];
      if (ep && ep.length === 2 && !(ep.includes(parentKey) && ep.includes(childKey))) {
        continue;
      }
    } else if (el.linkedElements.length === 2) {
      const a = semantics.byElement.get(el.linkedElements[0]);
      const b = semantics.byElement.get(el.linkedElements[1]);
      if (a && b && !((a === parentKey && b === childKey) || (a === childKey && b === parentKey))) {
        continue;
      }
    }
    const start = el.points[0];
    const end = el.points[el.points.length - 1];
    if ((nearParent(start) && nearChild(end)) || (nearParent(end) && nearChild(start))) {
      return true;
    }
  }
  return false;
}

function computeVerticalReflow(
  elementById: ReadonlyMap<string, NormalizedElement>,
  paintedBounds: ReadonlyMap<string, PaintedBox>,
  coreBounds: ReadonlyMap<string, PaintedBox>,
  semantics: ResolvedBindings,
  branchEntries: ReadonlyArray<[string, string[]]>,
  ownership: TreeEdgeOwnership,
  bottomFoldControls: Readonly<Record<string, [number, number]>>,
): HtmlFoldReflowData | undefined {
  const nonEdgeKeys: string[] = [];
  for (const [key, binding] of semantics.bindings) {
    if (binding.target.kind !== "edge" && coreBounds.has(key)) {
      nonEdgeKeys.push(key);
    }
  }
  const unboundItems: Array<{ id: string; el: NormalizedElement | undefined; box: PaintedBox }> = [];
  for (const [id, box] of paintedBounds) {
    if (semantics.byElement.has(id)) continue;
    if (!isFiniteBox(box)) continue;
    unboundItems.push({ id, el: elementById.get(id), box });
  }

  const branchSpans: Record<string, [number, number]> = {};
  const BORDER_TOL = 4;
  const SEP_TOL = 2;

  for (const [parentKey, descendants] of branchEntries) {
    const pCore = coreBounds.get(parentKey);
    if (!pCore) continue;

    const nonEdgeDescendants = descendants.filter((k) => {
      const b = semantics.bindings.get(k);
      return b && b.target.kind !== "edge" && coreBounds.has(k);
    });
    const measuredDescendants = nonEdgeDescendants.length > 0
      ? nonEdgeDescendants
      : descendants.filter((k) => coreBounds.has(k));
    if (measuredDescendants.length === 0) continue;

    let dTop = Infinity;
    let dBottom = -Infinity;
    let dCenterYMin = Infinity;
    let branchLeft = pCore.left;
    let branchRight = pCore.right;
    for (const dKey of measuredDescendants) {
      const dCore = coreBounds.get(dKey)!;
      dTop = Math.min(dTop, dCore.top);
      dBottom = Math.max(dBottom, dCore.bottom);
      dCenterYMin = Math.min(dCenterYMin, (dCore.top + dCore.bottom) / 2);
      branchLeft = Math.min(branchLeft, dCore.left);
      branchRight = Math.max(branchRight, dCore.right);
    }

    const pCenterY = (pCore.top + pCore.bottom) / 2;
    const bottomPort = bottomFoldControls[parentKey];
    const spanStart = bottomPort && dBottom > bottomPort[1] + 11
      ? Math.max(pCore.bottom, bottomPort[1] + 10)
      : pCore.bottom;
    if (!(dBottom > spanStart + 1)) continue;

    // Every descendant must lie strictly below the branch header (rejects
    // horizontal trees, radial graphs, and enclosing container boxes).
    if (dTop < pCore.top - 1 || dTop < pCore.bottom - BORDER_TOL || dCenterYMin <= pCenterY + 1) {
      continue;
    }

    // Check 2D band occupancy in both "auto" and explicit "vertical" modes so a
    // full-width 1D collapse never squashes visible sibling columns or foreign shapes:
    // non-family bound objects or visible unbound elements must sit strictly above or
    // below the collapse band, or be an enclosing frame/vertical guide of the branch.
    const descendantSet = new Set<string>(descendants);
    const family = new Set<string>([parentKey, ...descendants, ...ancestorsOf(parentKey, semantics.parents)]);
    const foldsWithBranch = (elementId: string): boolean => {
      const uEdge = ownership.unboundEdges.get(elementId);
      if (uEdge && descendantSet.has(uEdge.to)) return true;
      const uStem = ownership.unboundStems.get(elementId);
      if (uStem && descendantSet.has(uStem)) return true;
      const uCross = ownership.unboundCrossEdges.get(elementId);
      if (uCross && uCross.some((k) => descendantSet.has(k))) return true;
      return false;
    };
    const fitsBand = (box: PaintedBox, isVerticalGuide: boolean) => {
      if (box.bottom <= spanStart + SEP_TOL || box.top >= dBottom - SEP_TOL) return true;
      const verticallySpans = box.top <= pCore.top + SEP_TOL && box.bottom >= dBottom - SEP_TOL;
      if (!verticallySpans) return false;
      if (isVerticalGuide) {
        return box.left >= branchLeft - 8 && box.right <= branchRight + 8;
      }
      return box.left <= branchLeft + SEP_TOL && box.right >= branchRight - SEP_TOL;
    };

    let separated = true;
    for (const otherKey of nonEdgeKeys) {
      if (family.has(otherKey)) continue;
      const otherBinding = semantics.bindings.get(otherKey);
      if (!otherBinding) continue;
      for (const id of otherBinding.elementIds) {
        const box = paintedBounds.get(id);
        if (!isFiniteBox(box)) continue;
        const el = elementById.get(id);
        const isVerticalGuide = el?.type === "line" && (box.right - box.left) <= Math.max(6, el.strokeWidth + 4);
        if (!fitsBand(box, isVerticalGuide)) {
          separated = false;
          break;
        }
      }
      if (!separated) break;
    }
    if (separated) {
      for (const { id, el, box } of unboundItems) {
        if (foldsWithBranch(id)) continue;
        const isVerticalGuide = el?.type === "line" && (box.right - box.left) <= Math.max(6, el.strokeWidth + 4);
        if (!fitsBand(box, isVerticalGuide)) {
          separated = false;
          break;
        }
      }
    }
    if (!separated) continue;

    branchSpans[parentKey] = [r2(spanStart), r2(dBottom)];
  }

  if (Object.keys(branchSpans).length === 0) return undefined;

  const edgeEndpoints = Object.keys(semantics.edgeEndpoints).length > 0
    ? { ...semantics.edgeEndpoints }
    : undefined;

  return {
    mode: "vertical",
    branchSpans,
    ...(edgeEndpoints ? { edgeEndpoints } : {}),
  };
}

function matchUnboundTreeLine(
  el: NormalizedLine,
  treeNodeSet: ReadonlySet<string>,
  nodeBoxes: ReadonlyMap<string, PaintedBox>,
  foldControls: Readonly<Record<string, [number, number]>>,
  foldControlSides: Readonly<Record<string, HtmlFoldControlSide>>,
  semantics: ResolvedBindings,
): { kind: "stem"; owner: string } | { kind: "edge"; from: string; to: string } | undefined {
  if (el.points.length < 2 || el.meta?.secondaryEdge === true) return undefined;
  const start = el.points[0];
  const end = el.points[el.points.length - 1];

  // Check stem first: short straight line between a parent's outgoing edge midpoint and its fold port P.
  if (el.linkedElements.length < 2) {
    for (const [ownerKey, [px, py]] of Object.entries(foldControls)) {
      if (!treeNodeSet.has(ownerKey)) continue;
      const pBox = nodeBoxes.get(ownerKey);
      if (!pBox) continue;
      const side = foldControlSides[ownerKey] ?? "right";
      if (side === "bottom") {
        const nearX = Math.abs(start[0] - px) <= 6 && Math.abs(end[0] - px) <= 6;
        if (!nearX) continue;
        const forward = Math.abs(start[1] - pBox.bottom) <= 8 && Math.abs(end[1] - py) <= 8;
        const reverse = Math.abs(end[1] - pBox.bottom) <= 8 && Math.abs(start[1] - py) <= 8;
        if (forward || reverse) {
          return { kind: "stem", owner: ownerKey };
        }
      } else {
        const nearY = Math.abs(start[1] - py) <= 6 && Math.abs(end[1] - py) <= 6;
        if (!nearY) continue;
        const forward = Math.abs(start[0] - pBox.right) <= 8 && Math.abs(end[0] - px) <= 8;
        const reverse = Math.abs(end[0] - pBox.right) <= 8 && Math.abs(start[0] - px) <= 8;
        if (forward || reverse) {
          return { kind: "stem", owner: ownerKey };
        }
      }
    }
  }

  // Check native linkedElements for a primary parent <-> child port connector.
  if (el.linkedElements.length === 2) {
    const resolveLinked = (id: string) => semantics.byElement.get(id);
    const a = resolveLinked(el.linkedElements[0]);
    const b = resolveLinked(el.linkedElements[1]);
    if (a && b) {
      if (treeNodeSet.has(a) && treeNodeSet.has(b)) {
        const pair = semantics.parents.get(b) === a
          ? { from: a, to: b }
          : semantics.parents.get(a) === b
            ? { from: b, to: a }
            : undefined;
        if (pair) {
          const port = foldControls[pair.from];
          const side = foldControlSides[pair.from] ?? "right";
          if (!port || connectsParentChildPorts(el.points, nodeBoxes.get(pair.from), nodeBoxes.get(pair.to), port, side)) {
            return { kind: "edge", from: pair.from, to: pair.to };
          }
          return undefined;
        }
      }
      // Native bindings already identify both ends and they are not a primary parent-child port link.
      return undefined;
    }
  }

  // Geometric match: connects parent's fold port P (or outgoing edge midpoint) and child's incoming edge midpoint in either draw direction.
  for (const childKey of treeNodeSet) {
    const parentKey = semantics.parents.get(childKey);
    if (!parentKey || !treeNodeSet.has(parentKey)) continue;
    const pBox = nodeBoxes.get(parentKey);
    const cBox = nodeBoxes.get(childKey);
    if (!pBox || !cBox) continue;
    const port = foldControls[parentKey];
    const side = foldControlSides[parentKey] ?? "right";
    if (connectsParentChildPorts(el.points, pBox, cBox, port, side)) {
      return { kind: "edge", from: parentKey, to: childKey };
    }
  }
  return undefined;
}

function linePoints(
  elementById: ReadonlyMap<string, NormalizedElement>,
  ids: readonly string[],
): NormalizedLine["points"] | undefined {
  for (const id of ids) {
    const el = elementById.get(id);
    if (el && (el.type === "line" || el.type === "arrow")) return el.points;
  }
  return undefined;
}

/** A path that leaves (or arrives at, if drawn child->parent) the parent's outgoing edge midpoint via its port carries the parent's stem. */
function startsWithStem(
  points: NormalizedLine["points"] | undefined,
  parent: PaintedBox | undefined,
  side: HtmlFoldControlSide = "right",
): boolean {
  if (!points || points.length < 3 || !parent) return false;
  const checkPair = (edgePt: readonly [number, number], portPt: readonly [number, number]) => {
    if (side === "bottom") {
      const midX = (parent.left + parent.right) / 2;
      return Math.abs(edgePt[0] - midX) <= 1 && Math.abs(edgePt[1] - parent.bottom) <= 1
        && Math.abs(portPt[0] - midX) <= 1 && Math.abs(portPt[1] - parent.bottom - TREE_PORT_OFFSET) <= 1;
    }
    const midY = (parent.top + parent.bottom) / 2;
    return Math.abs(edgePt[0] - parent.right) <= 1 && Math.abs(edgePt[1] - midY) <= 1
      && Math.abs(portPt[0] - parent.right - TREE_PORT_OFFSET) <= 1 && Math.abs(portPt[1] - midY) <= 1;
  };
  return checkPair(points[0], points[1]) || checkPair(points[points.length - 1], points[points.length - 2]);
}

function parentChildPortTargets(
  parent: PaintedBox,
  child: PaintedBox,
  port: readonly [number, number] | undefined,
  side: HtmlFoldControlSide = "right",
) {
  if (side === "bottom") {
    const pMidX = (parent.left + parent.right) / 2;
    const cMidX = (child.left + child.right) / 2;
    return {
      pEdge: [pMidX, parent.bottom] as const,
      cEdge: [cMidX, child.top] as const,
      port,
    };
  }
  const pMidY = (parent.top + parent.bottom) / 2;
  const cMidY = (child.top + child.bottom) / 2;
  return {
    pEdge: [parent.right, pMidY] as const,
    cEdge: [child.left, cMidY] as const,
    port,
  };
}

function connectsParentChildPorts(
  points: NormalizedLine["points"] | undefined,
  parent: PaintedBox | undefined,
  child: PaintedBox | undefined,
  port: readonly [number, number] | undefined,
  side: HtmlFoldControlSide = "right",
): boolean {
  if (!points || points.length < 2 || !parent || !child) return false;
  const { pEdge, cEdge } = parentChildPortTargets(parent, child, port, side);
  const start = points[0];
  const end = points[points.length - 1];
  const nearParentPt = (pt: readonly [number, number]) =>
    (port ? Math.hypot(pt[0] - port[0], pt[1] - port[1]) <= 12 : false)
    || Math.hypot(pt[0] - pEdge[0], pt[1] - pEdge[1]) <= 10;
  const nearChildPt = (pt: readonly [number, number]) =>
    Math.hypot(pt[0] - cEdge[0], pt[1] - cEdge[1]) <= 12;
  return (nearParentPt(start) && nearChildPt(end)) || (nearParentPt(end) && nearChildPt(start));
}

function isReverseLine(
  points: NormalizedLine["points"] | undefined,
  parent: PaintedBox | undefined,
  child: PaintedBox | undefined,
  port: readonly [number, number] | undefined,
  side: HtmlFoldControlSide = "right",
): boolean {
  if (!points || points.length < 2 || !parent || !child) return false;
  const { pEdge, cEdge } = parentChildPortTargets(parent, child, port, side);
  const distParent = (pt: readonly [number, number]) =>
    Math.min(
      Math.hypot(pt[0] - pEdge[0], pt[1] - pEdge[1]),
      port ? Math.hypot(pt[0] - port[0], pt[1] - port[1]) : Infinity,
    );
  const distChild = (pt: readonly [number, number]) =>
    Math.hypot(pt[0] - cEdge[0], pt[1] - cEdge[1]);
  const s = points[0];
  const e = points[points.length - 1];
  return distChild(s) + distParent(e) + 0.01 < distParent(s) + distChild(e);
}

/**
 * Assign each connector to the parent link it draws, whatever the reflow mode,
 * so folding can hide connectors to hidden nodes. Connectors between nodes
 * without a parent link are reported as cross links.
 */
function classifyTreeEdges(
  elementById: ReadonlyMap<string, NormalizedElement>,
  nodeBoxes: ReadonlyMap<string, PaintedBox>,
  foldControls: Readonly<Record<string, [number, number]>>,
  foldControlSides: Readonly<Record<string, HtmlFoldControlSide>>,
  semantics: ResolvedBindings,
): TreeEdgeOwnership {
  const ownership: TreeEdgeOwnership = {
    boundEdges: new Map(), unboundEdges: new Map(), unboundCrossEdges: new Map(), unboundStems: new Map(), stemEdges: new Set(), reverseEdges: new Set(), crossLinked: new Set(),
  };
  const treeNodes = new Set<string>();
  for (const [child, parent] of semantics.parents) {
    for (const key of [child, parent]) {
      if (semantics.bindings.get(key)?.target.kind !== "edge" && nodeBoxes.has(key)) treeNodes.add(key);
    }
  }
  if (treeNodes.size === 0) return ownership;
  const parentLink = (a: string, b: string) =>
    semantics.parents.get(b) === a ? { from: a, to: b } : semantics.parents.get(a) === b ? { from: b, to: a } : undefined;
  const markCross = (keys: readonly (string | undefined)[]) => {
    for (const key of keys) if (key && treeNodes.has(key)) ownership.crossLinked.add(key);
  };

  const claimedChildren = new Set<string>();
  for (const [edgeKey, endpoints] of Object.entries(semantics.edgeEndpoints)) {
    if (!Array.isArray(endpoints)) continue;
    const ids = semantics.bindings.get(edgeKey)?.elementIds ?? [];
    const isSecondary = ids.some((id) => elementById.get(id)?.meta?.secondaryEdge === true);
    const link = !isSecondary && endpoints.length === 2 ? parentLink(endpoints[0], endpoints[1]) : undefined;
    if (!link) {
      markCross(endpoints);
      continue;
    }
    const pts = linePoints(elementById, ids);
    const port = foldControls[link.from];
    const side = foldControlSides[link.from] ?? "right";
    if (
      claimedChildren.has(link.to)
      || (port && !connectsParentChildPorts(pts, nodeBoxes.get(link.from), nodeBoxes.get(link.to), port, side))
    ) {
      markCross(endpoints);
      continue;
    }
    claimedChildren.add(link.to);
    ownership.boundEdges.set(edgeKey, link);
    if (startsWithStem(pts, nodeBoxes.get(link.from), side)) {
      ownership.stemEdges.add(edgeKey);
    }
    if (isReverseLine(pts, nodeBoxes.get(link.from), nodeBoxes.get(link.to), port, side)) {
      ownership.reverseEdges.add(edgeKey);
    }
  }

  for (const [id, el] of elementById) {
    if (semantics.byElement.has(id)) continue;
    if (el.type !== "line" && el.type !== "arrow") continue;
    const matched = matchUnboundTreeLine(el, treeNodes, nodeBoxes, foldControls, foldControlSides, semantics);
    if (matched?.kind === "stem") {
      ownership.unboundStems.set(id, matched.owner);
    } else if (matched && !claimedChildren.has(matched.to)) {
      claimedChildren.add(matched.to);
      const key = `u:${id}`;
      const port = foldControls[matched.from];
      const side = foldControlSides[matched.from] ?? "right";
      ownership.unboundEdges.set(id, { key, from: matched.from, to: matched.to });
      if (startsWithStem(el.points, nodeBoxes.get(matched.from), side)) {
        ownership.stemEdges.add(key);
      }
      if (isReverseLine(el.points, nodeBoxes.get(matched.from), nodeBoxes.get(matched.to), port, side)) {
        ownership.reverseEdges.add(key);
      }
    } else if (matched) {
      const ends = [matched.from, matched.to];
      markCross(ends);
      ownership.unboundCrossEdges.set(id, ends);
    } else {
      const linkedKeys = el.linkedElements
        .map((linked) => semantics.byElement.get(linked))
        .filter((linked): linked is string => Boolean(linked));
      markCross(linkedKeys);
      if (linkedKeys.some((linked) => treeNodes.has(linked))) {
        ownership.unboundCrossEdges.set(id, [...new Set(linkedKeys)]);
      }
    }
  }
  return ownership;
}

function computeHorizontalReflow(
  paintedBounds: ReadonlyMap<string, PaintedBox>,
  nodeBoxes: ReadonlyMap<string, PaintedBox>,
  directChildren: ReadonlyMap<string, string[]>,
  foldControls: Readonly<Record<string, [number, number]>>,
  semantics: ResolvedBindings,
  branchEntries: ReadonlyArray<[string, string[]]>,
  ownership: TreeEdgeOwnership,
  mode: "auto" | "horizontal",
): HtmlFoldReflowData | undefined {
  const empty = undefined;

  const rightOwners = Object.keys(foldControls);
  if (rightOwners.length === 0) return empty;

  if (mode === "auto") {
    // Every collapsible branch with non-edge children must be left-to-right;
    // rejects bidirectional roadmaps, radial graphs, and mixed-orientation diagrams.
    for (const [parentKey] of branchEntries) {
      const kids = directChildren.get(parentKey) ?? [];
      if (kids.length === 0) continue;
      if (!Object.prototype.hasOwnProperty.call(foldControls, parentKey)) {
        return empty;
      }
    }
  }

  const treeNodeSet = new Set<string>();
  for (const owner of rightOwners) {
    treeNodeSet.add(owner);
    for (const desc of semantics.branches[owner] ?? []) {
      const b = semantics.bindings.get(desc);
      if (b && b.target.kind !== "edge" && nodeBoxes.has(desc)) {
        treeNodeSet.add(desc);
      }
    }
  }
  if (treeNodeSet.size === 0) return empty;
  // A link outside the parent structure keeps its endpoints while siblings would
  // move, so tree reflow falls back to hiding folded branches in place.
  if ([...ownership.crossLinked].some((key) => treeNodeSet.has(key))) return empty;

  const bandMap = new Map<string, [number, number]>();
  const sortedChildrenMap = new Map<string, string[]>();
  const visiting = new Set<string>();

  function measureBand(key: string): [number, number] {
    const cached = bandMap.get(key);
    if (cached) return cached;
    const box = nodeBoxes.get(key)!;
    if (visiting.has(key)) return [box.top, box.bottom];
    visiting.add(key);

    const rawKids = (directChildren.get(key) ?? []).filter((k) => treeNodeSet.has(k));
    const measuredKids = rawKids.map((k) => ({ key: k, band: measureBand(k), box: nodeBoxes.get(k)! }));
    measuredKids.sort((a, b) => a.band[0] - b.band[0] || a.box.top - b.box.top || a.key.localeCompare(b.key));
    sortedChildrenMap.set(key, measuredKids.map((item) => item.key));

    let bandTop = box.top;
    let bandBottom = box.bottom;
    for (const item of measuredKids) {
      bandTop = Math.min(bandTop, item.band[0]);
      bandBottom = Math.max(bandBottom, item.band[1]);
    }
    visiting.delete(key);
    const band: [number, number] = [bandTop, bandBottom];
    bandMap.set(key, band);
    return band;
  }

  const roots: string[] = [];
  for (const key of treeNodeSet) {
    const parent = semantics.parents.get(key);
    if (!parent || !treeNodeSet.has(parent)) {
      roots.push(key);
    }
  }
  for (const root of roots) measureBand(root);
  roots.sort((a, b) => {
    const ba = bandMap.get(a)!;
    const bb = bandMap.get(b)!;
    return ba[0] - bb[0] || nodeBoxes.get(a)!.top - nodeBoxes.get(b)!.top || a.localeCompare(b);
  });

  // Reject overlapping sibling/root vertical bands in both auto and explicit horizontal
  // mode so side-by-side horizontal trees are never stacked out of the SVG viewBox.
  for (let i = 1; i < roots.length; i += 1) {
    if (bandMap.get(roots[i])![0] < bandMap.get(roots[i - 1])![1] - BAND_OVERLAP_TOL) {
      return empty;
    }
  }
  for (const kids of sortedChildrenMap.values()) {
    for (let i = 1; i < kids.length; i += 1) {
      if (bandMap.get(kids[i])![0] < bandMap.get(kids[i - 1])![1] - BAND_OVERLAP_TOL) {
        return empty;
      }
    }
  }

  const branchSpans: Record<string, [number, number]> = {};
  for (const owner of rightOwners) {
    if (!treeNodeSet.has(owner)) continue;
    const box = nodeBoxes.get(owner)!;
    const band = bandMap.get(owner);
    if (band && (band[1] - band[0]) > (box.bottom - box.top) + 1) {
      branchSpans[owner] = [r2(band[0]), r2(band[1])];
    }
  }
  // If no branch's subtree band is taller than the branch node itself (e.g. a single
  // same-row chain), collapsing never changes vertical layout, so no reflow is needed.
  if (Object.keys(branchSpans).length === 0) return empty;

  const edges: HtmlHorizontalReflowEdge[] = [];
  const treeBoundEdges = new Set<string>();
  const treeLines = new Set<string>();
  const inTree = (link: { from: string; to: string }) => treeNodeSet.has(link.from) && treeNodeSet.has(link.to);
  const reflowEdge = (key: string, link: { from: string; to: string }): HtmlHorizontalReflowEdge => ({
    key,
    from: link.from,
    to: link.to,
    ...(ownership.stemEdges.has(key) ? { stem: true as const } : {}),
    ...(ownership.reverseEdges.has(key) ? { rev: true as const } : {}),
  });
  for (const [key, link] of ownership.boundEdges) {
    if (!inTree(link)) continue;
    treeBoundEdges.add(key);
    edges.push(reflowEdge(key, link));
  }
  for (const [id, link] of ownership.unboundEdges) {
    if (!inTree(link)) continue;
    treeLines.add(id);
    edges.push(reflowEdge(link.key, link));
  }
  for (const [id, owner] of ownership.unboundStems) {
    if (treeNodeSet.has(owner)) treeLines.add(id);
  }

  let treeLeft = Infinity;
  let treeTop = Infinity;
  let treeRight = -Infinity;
  let treeBottom = -Infinity;
  for (const key of treeNodeSet) {
    const box = nodeBoxes.get(key)!;
    treeLeft = Math.min(treeLeft, box.left);
    treeTop = Math.min(treeTop, box.top);
    treeRight = Math.max(treeRight, box.right);
    treeBottom = Math.max(treeBottom, box.bottom);
    const port = foldControls[key];
    if (port) {
      treeRight = Math.max(treeRight, port[0] + 10);
    }
  }
  const bandTop = Math.min(...roots.map((rk) => bandMap.get(rk)![0]));
  const bandBottom = Math.max(...roots.map((rk) => bandMap.get(rk)![1]));

  if (mode === "auto") {
    const SEP_TOL = 2;
    const fitsTreeBand = (box: PaintedBox) => {
      if (box.bottom <= treeTop + SEP_TOL || box.top >= treeBottom - SEP_TOL) return true;
      return (
        box.top <= treeTop + SEP_TOL
        && box.bottom >= treeBottom - SEP_TOL
        && box.left <= treeLeft + SEP_TOL
        && box.right >= treeRight - SEP_TOL
      );
    };

    for (const [otherKey, otherBinding] of semantics.bindings) {
      if (treeNodeSet.has(otherKey) || treeBoundEdges.has(otherKey)) continue;
      for (const id of otherBinding.elementIds) {
        const box = paintedBounds.get(id);
        if (!isFiniteBox(box)) continue;
        if (!fitsTreeBand(box)) return empty;
      }
    }
    for (const [id, box] of paintedBounds) {
      if (semantics.byElement.has(id) || treeLines.has(id)) continue;
      if (!isFiniteBox(box)) continue;
      if (!fitsTreeBand(box)) return empty;
    }
  }

  const nodes: Record<string, HtmlHorizontalReflowNode> = {};
  for (const key of treeNodeSet) {
    const box = nodeBoxes.get(key)!;
    const band = bandMap.get(key) ?? [box.top, box.bottom];
    const port = foldControls[key];
    nodes[key] = {
      box: [r2(box.left), r2(box.top), r2(box.right), r2(box.bottom)],
      band: [r2(band[0]), r2(band[1])],
      children: sortedChildrenMap.get(key) ?? [],
      ...(port ? { port } : {}),
    };
  }

  const edgeEndpoints = Object.keys(semantics.edgeEndpoints).length > 0
    ? { ...semantics.edgeEndpoints }
    : undefined;

  return {
    mode: "horizontal",
    branchSpans,
    ...(edgeEndpoints ? { edgeEndpoints } : {}),
    roots,
    nodes,
    edges,
    treeBand: [r2(bandTop), r2(bandBottom)],
  };
}

function computeTopDownReflow(
  paintedBounds: ReadonlyMap<string, PaintedBox>,
  nodeBoxes: ReadonlyMap<string, PaintedBox>,
  directChildren: ReadonlyMap<string, string[]>,
  bottomFoldControls: Readonly<Record<string, [number, number]>>,
  semantics: ResolvedBindings,
  branchEntries: ReadonlyArray<[string, string[]]>,
  ownership: TreeEdgeOwnership,
  mode: "auto" | "top-down",
): HtmlFoldReflowData | undefined {
  const empty = undefined;

  const bottomOwners = Object.keys(bottomFoldControls);
  if (bottomOwners.length === 0) return empty;

  if (mode === "auto") {
    // Every collapsible branch with non-edge children must be a bottom-side column-tree owner;
    // rejects mixed-orientation diagrams (e.g. indentedTree + vertical mind-map).
    for (const [parentKey] of branchEntries) {
      const kids = directChildren.get(parentKey) ?? [];
      if (kids.length === 0) continue;
      if (!Object.prototype.hasOwnProperty.call(bottomFoldControls, parentKey)) {
        return empty;
      }
    }
  }

  const treeNodeSet = new Set<string>();
  for (const owner of bottomOwners) {
    treeNodeSet.add(owner);
    for (const desc of semantics.branches[owner] ?? []) {
      const b = semantics.bindings.get(desc);
      if (b && b.target.kind !== "edge" && nodeBoxes.has(desc)) {
        treeNodeSet.add(desc);
      }
    }
  }
  if (treeNodeSet.size === 0) return empty;
  // A link outside the parent structure keeps its endpoints while siblings would
  // move, so tree reflow falls back to hiding folded branches in place.
  if ([...ownership.crossLinked].some((key) => treeNodeSet.has(key))) return empty;

  const bandMap = new Map<string, [number, number]>();
  const sortedChildrenMap = new Map<string, string[]>();
  const visiting = new Set<string>();

  function measureBand(key: string): [number, number] {
    const cached = bandMap.get(key);
    if (cached) return cached;
    const box = nodeBoxes.get(key)!;
    if (visiting.has(key)) return [box.left, box.right];
    visiting.add(key);

    const rawKids = (directChildren.get(key) ?? []).filter((k) => treeNodeSet.has(k));
    const measuredKids = rawKids.map((k) => ({ key: k, band: measureBand(k), box: nodeBoxes.get(k)! }));
    measuredKids.sort((a, b) => a.band[0] - b.band[0] || a.box.left - b.box.left || a.key.localeCompare(b.key));
    sortedChildrenMap.set(key, measuredKids.map((item) => item.key));

    let bandLeft = box.left;
    let bandRight = box.right;
    for (const item of measuredKids) {
      bandLeft = Math.min(bandLeft, item.band[0]);
      bandRight = Math.max(bandRight, item.band[1]);
    }
    visiting.delete(key);
    const band: [number, number] = [bandLeft, bandRight];
    bandMap.set(key, band);
    return band;
  }

  const roots: string[] = [];
  for (const key of treeNodeSet) {
    const parent = semantics.parents.get(key);
    if (!parent || !treeNodeSet.has(parent)) {
      roots.push(key);
    }
  }
  for (const root of roots) measureBand(root);
  roots.sort((a, b) => {
    const ba = bandMap.get(a)!;
    const bb = bandMap.get(b)!;
    return ba[0] - bb[0] || nodeBoxes.get(a)!.left - nodeBoxes.get(b)!.left || a.localeCompare(b);
  });

  // Reject multiple independent top-down trees in auto mode so collapsing one column never shifts another horizontally,
  // and reject overlapping root/sibling X-bands in explicit top-down mode too so vertically stacked trees are never pushed past viewBox.
  if (mode === "auto" && roots.length !== 1) return empty;
  for (let i = 1; i < roots.length; i += 1) {
    if (bandMap.get(roots[i])![0] < bandMap.get(roots[i - 1])![1] - BAND_OVERLAP_TOL) {
      return empty;
    }
  }
  for (const kids of sortedChildrenMap.values()) {
    for (let i = 1; i < kids.length; i += 1) {
      if (bandMap.get(kids[i])![0] < bandMap.get(kids[i - 1])![1] - BAND_OVERLAP_TOL) {
        return empty;
      }
    }
  }

  const branchSpans: Record<string, [number, number]> = {};
  for (const owner of bottomOwners) {
    if (!treeNodeSet.has(owner)) continue;
    const box = nodeBoxes.get(owner)!;
    const band = bandMap.get(owner);
    if (band && (band[1] - band[0]) > (box.right - box.left) + 1) {
      branchSpans[owner] = [r2(band[0]), r2(band[1])];
    }
  }
  // If no branch's subtree horizontal band is wider than the branch node itself
  // (e.g. a narrow single-column chain or equal-width side-by-side columns), skip reflow.
  if (Object.keys(branchSpans).length === 0) return empty;

  const edges: HtmlHorizontalReflowEdge[] = [];
  const treeBoundEdges = new Set<string>();
  const treeLines = new Set<string>();
  const inTree = (link: { from: string; to: string }) => treeNodeSet.has(link.from) && treeNodeSet.has(link.to);
  const reflowEdge = (key: string, link: { from: string; to: string }): HtmlHorizontalReflowEdge => ({
    key,
    from: link.from,
    to: link.to,
    ...(ownership.stemEdges.has(key) ? { stem: true as const } : {}),
    ...(ownership.reverseEdges.has(key) ? { rev: true as const } : {}),
  });
  for (const [key, link] of ownership.boundEdges) {
    if (!inTree(link)) continue;
    treeBoundEdges.add(key);
    edges.push(reflowEdge(key, link));
  }
  for (const [id, link] of ownership.unboundEdges) {
    if (!inTree(link)) continue;
    treeLines.add(id);
    edges.push(reflowEdge(link.key, link));
  }
  for (const [id, owner] of ownership.unboundStems) {
    if (treeNodeSet.has(owner)) treeLines.add(id);
  }

  let treeLeft = Infinity;
  let treeTop = Infinity;
  let treeRight = -Infinity;
  let treeBottom = -Infinity;
  for (const key of treeNodeSet) {
    const box = nodeBoxes.get(key)!;
    treeLeft = Math.min(treeLeft, box.left);
    treeTop = Math.min(treeTop, box.top);
    treeRight = Math.max(treeRight, box.right);
    treeBottom = Math.max(treeBottom, box.bottom);
    const port = bottomFoldControls[key];
    if (port) {
      treeLeft = Math.min(treeLeft, port[0] - 10);
      treeRight = Math.max(treeRight, port[0] + 10);
      treeBottom = Math.max(treeBottom, port[1] + 10);
    }
  }
  const bandLeft = Math.min(...roots.map((rk) => bandMap.get(rk)![0]));
  const bandRight = Math.max(...roots.map((rk) => bandMap.get(rk)![1]));

  let otherRight = -Infinity;
  let otherBottom = -Infinity;
  const SEP_TOL = 2;
  const fitsTreeBand = (box: PaintedBox) => {
    if (box.bottom <= treeTop + SEP_TOL || box.top >= treeBottom - SEP_TOL) return true;
    return (
      box.top <= treeTop + SEP_TOL
      && box.bottom >= treeBottom - SEP_TOL
      && box.left <= treeLeft + SEP_TOL
      && box.right >= treeRight - SEP_TOL
    );
  };

  for (const [otherKey, otherBinding] of semantics.bindings) {
    if (treeNodeSet.has(otherKey) || treeBoundEdges.has(otherKey)) continue;
    for (const id of otherBinding.elementIds) {
      const box = paintedBounds.get(id);
      if (!isFiniteBox(box)) continue;
      if (mode === "auto" && !fitsTreeBand(box)) return empty;
      otherRight = Math.max(otherRight, box.right);
      if (box.top < treeBottom - SEP_TOL) otherBottom = Math.max(otherBottom, box.bottom);
    }
  }
  for (const [id, box] of paintedBounds) {
    if (semantics.byElement.has(id) || treeLines.has(id)) continue;
    if (!isFiniteBox(box)) continue;
    if (mode === "auto" && !fitsTreeBand(box)) return empty;
    otherRight = Math.max(otherRight, box.right);
    if (box.top < treeBottom - SEP_TOL) otherBottom = Math.max(otherBottom, box.bottom);
  }

  const nodes: Record<string, HtmlHorizontalReflowNode> = {};
  for (const key of treeNodeSet) {
    const box = nodeBoxes.get(key)!;
    const band = bandMap.get(key) ?? [box.left, box.right];
    const port = bottomFoldControls[key];
    nodes[key] = {
      box: [r2(box.left), r2(box.top), r2(box.right), r2(box.bottom)],
      band: [r2(band[0]), r2(band[1])],
      children: sortedChildrenMap.get(key) ?? [],
      ...(port ? { port } : {}),
    };
  }

  const edgeEndpoints = Object.keys(semantics.edgeEndpoints).length > 0
    ? { ...semantics.edgeEndpoints }
    : undefined;

  return {
    mode: "top-down",
    branchSpans,
    ...(edgeEndpoints ? { edgeEndpoints } : {}),
    roots,
    nodes,
    edges,
    treeBand: [r2(bandLeft), r2(bandRight)],
    treeVerticalBand: [r2(treeTop), r2(treeBottom)],
    ...(otherRight > -Infinity ? { otherRight: r2(otherRight) } : {}),
    ...(otherBottom > -Infinity ? { otherBottom: r2(otherBottom) } : {}),
  };
}

/**
 * Analyze collapsible branches on a rendered page to compute:
 * - right-side or bottom-side chevron fold button positions for LR or TB column-tree owners, and
 * - vertical, horizontal, or top-down fold reflow metadata when the hierarchy is separable.
 */
export function computeFoldAnalysis(
  elementById: ReadonlyMap<string, NormalizedElement>,
  paintedBounds: ReadonlyMap<string, PaintedBox>,
  semantics: ResolvedBindings,
  mode: HtmlFoldReflowMode = "auto",
): FoldAnalysisResult {
  const empty: FoldAnalysisResult = {
    boundEdges: new Map(), unboundEdges: new Map(), unboundCrossEdges: new Map(), unboundStems: new Map(), stemEdges: new Set(), reverseEdges: new Set(), crossLinked: new Set(),
  };
  const branchEntries = Object.entries(semantics.branches).filter(([, list]) => list.length > 0);
  if (branchEntries.length === 0) return empty;

  const coreBounds = computeCoreBounds(elementById, paintedBounds, semantics);
  const nodeBoxes = computeNodeBoxes(elementById, coreBounds, semantics);
  const directChildren = buildDirectChildrenMap(semantics, nodeBoxes);

  const foldControls: Record<string, [number, number]> = {};
  const foldControlSides: Record<string, HtmlFoldControlSide> = {};
  const rightFoldControls: Record<string, [number, number]> = {};
  const bottomFoldControls: Record<string, [number, number]> = {};

  for (const [parentKey] of branchEntries) {
    const pBox = nodeBoxes.get(parentKey);
    if (!pBox) continue;
    const kids = directChildren.get(parentKey) ?? [];
    if (isRightSideBranch(pBox, kids, nodeBoxes)) {
      const port: [number, number] = [
        r2(pBox.right + TREE_PORT_OFFSET),
        r2((pBox.top + pBox.bottom) / 2),
      ];
      foldControls[parentKey] = port;
      foldControlSides[parentKey] = "right";
      rightFoldControls[parentKey] = port;
    }
  }

  // Detect top-down column-tree owners per connected component so a single-child
  // branch inside a vertically stacked indentedTree is never misclassified.
  const nonEdgeTreeKeys = new Set<string>();
  for (const [parentKey, descendants] of branchEntries) {
    if (nodeBoxes.has(parentKey)) nonEdgeTreeKeys.add(parentKey);
    for (const d of descendants) {
      const b = semantics.bindings.get(d);
      if (b && b.target.kind !== "edge" && nodeBoxes.has(d)) nonEdgeTreeKeys.add(d);
    }
  }
  const xBands = computeHorizontalBands(nonEdgeTreeKeys, directChildren, nodeBoxes);
  const componentRootOf = (key: string): string => {
    let cur = key;
    const seen = new Set<string>();
    while (semantics.parents.has(cur) && !seen.has(cur)) {
      seen.add(cur);
      const next = semantics.parents.get(cur)!;
      if (!nodeBoxes.has(next)) break;
      cur = next;
    }
    return cur;
  };
  const ownersByComponent = new Map<string, string[]>();
  for (const [parentKey] of branchEntries) {
    if (!nodeBoxes.has(parentKey)) continue;
    const kids = directChildren.get(parentKey) ?? [];
    if (kids.length === 0) continue;
    const rootKey = componentRootOf(parentKey);
    const list = ownersByComponent.get(rootKey) ?? [];
    list.push(parentKey);
    ownersByComponent.set(rootKey, list);
  }
  const lineElements: NormalizedLine[] = [];
  for (const el of elementById.values()) {
    if (el.type === "line" || el.type === "arrow") lineElements.push(el);
  }
  for (const owners of ownersByComponent.values()) {
    if (owners.some((k) => foldControlSides[k] === "right")) continue;
    const allBottomColumn = owners.every((k) => {
      const pBox = nodeBoxes.get(k);
      const kids = directChildren.get(k) ?? [];
      return Boolean(
        pBox
        && isBottomSideColumnBranch(pBox, kids, nodeBoxes, xBands)
        && kids.every((childKey) =>
          hasBottomPortConnector(k, childKey, pBox, nodeBoxes.get(childKey)!, lineElements, semantics),
        ),
      );
    });
    if (!allBottomColumn) continue;
    for (const parentKey of owners) {
      const pBox = nodeBoxes.get(parentKey)!;
      const port: [number, number] = [
        r2((pBox.left + pBox.right) / 2),
        r2(pBox.bottom + TREE_PORT_OFFSET),
      ];
      foldControls[parentKey] = port;
      foldControlSides[parentKey] = "bottom";
      bottomFoldControls[parentKey] = port;
    }
  }

  const hasFoldControls = Object.keys(foldControls).length > 0;
  const hasBottomControls = Object.keys(bottomFoldControls).length > 0;
  const ownership = classifyTreeEdges(elementById, nodeBoxes, foldControls, foldControlSides, semantics);
  const unflowed: FoldAnalysisResult = {
    ...ownership,
    ...(hasFoldControls ? { foldControls } : {}),
    ...(hasBottomControls ? { foldControlSides } : {}),
  };

  if (mode === "none") return unflowed;

  if ((mode === "auto" || mode === "top-down") && hasBottomControls) {
    const topDown = computeTopDownReflow(
      paintedBounds,
      nodeBoxes,
      directChildren,
      bottomFoldControls,
      semantics,
      branchEntries,
      ownership,
      mode,
    );
    if (topDown) return { ...unflowed, reflow: topDown };
    if (mode === "top-down") return unflowed;
  }

  if (mode === "auto" || mode === "vertical") {
    // When 2D top-down reflow does not apply (e.g. two independent trees stacked one
    // above the other, a mixed indentedTree + mind-map page, or a single vertical chain),
    // fall back to 1D vertical band-span reflow for separable bands; in "auto", exclude
    // cross-linked bottom-port components so outer secondary routes stay intact.
    const crossLinkedRoots = new Set<string>();
    if (mode === "auto" && hasBottomControls) {
      for (const key of ownership.crossLinked) {
        crossLinkedRoots.add(componentRootOf(key));
      }
    }
    const stackedBranchEntries = crossLinkedRoots.size > 0
      ? branchEntries.filter(([parentKey]) =>
          foldControlSides[parentKey] !== "bottom" || !crossLinkedRoots.has(componentRootOf(parentKey)),
        )
      : branchEntries;
    const vertical = stackedBranchEntries.length > 0
      ? computeVerticalReflow(
          elementById,
          paintedBounds,
          coreBounds,
          semantics,
          stackedBranchEntries,
          ownership,
          bottomFoldControls,
        )
      : undefined;
    if (vertical) return { ...unflowed, reflow: vertical };
    if (mode === "vertical") return unflowed;
  }

  if (mode === "auto" || mode === "horizontal") {
    const horizontal = computeHorizontalReflow(
      paintedBounds,
      nodeBoxes,
      directChildren,
      rightFoldControls,
      semantics,
      branchEntries,
      ownership,
      mode,
    );
    return horizontal ? { ...unflowed, reflow: horizontal } : unflowed;
  }

  return unflowed;
}

/**
 * Determine whether collapsible branches in a rendered page form a separable
 * vertical or left-to-right horizontal hierarchy and compute its fold reflow data.
 */
export function computeFoldReflow(
  elementById: ReadonlyMap<string, NormalizedElement>,
  paintedBounds: ReadonlyMap<string, PaintedBox>,
  semantics: ResolvedBindings,
  mode: HtmlFoldReflowMode = "auto",
): HtmlFoldReflowData | undefined {
  return computeFoldAnalysis(elementById, paintedBounds, semantics, mode).reflow;
}
