import type { ResolvedBindings } from "./bindings.js";
import type { NormalizedElement } from "./normalize.js";
import type { HtmlFoldReflowData, HtmlFoldReflowMode } from "./types.js";

export interface PaintedBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const r2 = (value: number) => Math.round(value * 100) / 100;

function isFiniteBox(box: PaintedBox | undefined): box is PaintedBox {
  return Boolean(
    box
    && Number.isFinite(box.left)
    && Number.isFinite(box.top)
    && Number.isFinite(box.right)
    && Number.isFinite(box.bottom),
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

function ancestorsOf(key: string, parents: ReadonlyMap<string, string>): Set<string> {
  const result = new Set<string>();
  let cur = parents.get(key);
  while (cur && !result.has(cur)) {
    result.add(cur);
    cur = parents.get(cur);
  }
  return result;
}

/**
 * Determine whether collapsible branches in a rendered page form a vertically
 * separable hierarchy (such as an indented tree, vertical roadmap, or stacked
 * collapsible swimlanes) and compute the exact vertical collapse span
 * `[parentBottom, subtreeBottom]` for each qualifying branch.
 *
 * Non-tree, horizontal, multi-column, radial, or side-by-side layouts return
 * `undefined` in `"auto"` mode so collapsing branches hides descendants in place
 * without distorting unrelated geometry.
 */
export function computeFoldReflow(
  elementById: ReadonlyMap<string, NormalizedElement>,
  paintedBounds: ReadonlyMap<string, PaintedBox>,
  semantics: ResolvedBindings,
  mode: HtmlFoldReflowMode = "auto",
): HtmlFoldReflowData | undefined {
  if (mode === "none") return undefined;
  const branchEntries = Object.entries(semantics.branches).filter(([, list]) => list.length > 0);
  if (branchEntries.length === 0) return undefined;

  const coreBounds = computeCoreBounds(elementById, paintedBounds, semantics);
  const nonEdgeKeys: string[] = [];
  for (const [key, binding] of semantics.bindings) {
    if (binding.target.kind !== "edge" && coreBounds.has(key)) {
      nonEdgeKeys.push(key);
    }
  }
  const unboundItems: Array<{ el: NormalizedElement | undefined; box: PaintedBox }> = [];
  for (const [id, box] of paintedBounds) {
    if (semantics.byElement.has(id)) continue;
    if (!isFiniteBox(box)) continue;
    unboundItems.push({ el: elementById.get(id), box });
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
    if (!(dBottom > pCore.bottom + 1)) continue;

    if (mode === "auto") {
      // Every descendant must lie strictly below the branch header (rejects
      // horizontal trees, radial graphs, and enclosing container boxes).
      if (dTop < pCore.top - 1 || dTop < pCore.bottom - BORDER_TOL || dCenterYMin <= pCenterY + 1) {
        continue;
      }

      // Check 2D separability: unrelated bound objects or unbound elements may
      // sit strictly above or below the collapse band, or be an enclosing frame
      // that contains the branch BOTH vertically and horizontally, or a spanning
      // vertical guide line inside the branch's horizontal extent. A tall
      // sibling beside the tree fails horizontal containment and disqualifies
      // auto reflow so unrelated content is never resized.
      const family = new Set<string>([parentKey, ...descendants, ...ancestorsOf(parentKey, semantics.parents)]);
      const fitsBand = (box: PaintedBox, isVerticalGuide: boolean) => {
        if (box.bottom <= pCore.bottom + SEP_TOL || box.top >= dBottom - SEP_TOL) return true;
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
        for (const { el, box } of unboundItems) {
          const isVerticalGuide = el?.type === "line" && (box.right - box.left) <= Math.max(6, el.strokeWidth + 4);
          if (!fitsBand(box, isVerticalGuide)) {
            separated = false;
            break;
          }
        }
      }
      if (!separated) continue;
    }

    branchSpans[parentKey] = [r2(pCore.bottom), r2(dBottom)];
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
