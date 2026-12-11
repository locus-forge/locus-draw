// `flow.band` edge compiler: grid-aware orthogonal routing, port-slot spreading,
// antiparallel side loops, and native bindings.
// Contract: docs/system-design/flow-band/flow-band.md (revision 1.2)
// — B4, S7, E5, E6, E7, E8 (label pass), R2.
import type { ColorRole } from "../../colors.js";
import { mergeElementMeta } from "../../htmlMeta.js";
import { SCENE_EPOCH, Scene } from "../../scene.js";
import type { NativeFixedPointBinding } from "../../bindings.js";
import {
  Bounds,
  ElementLike,
  PlacedBlock,
  PointTuple,
  boundsFor,
  elementBounds,
  inflateBounds,
  polylineIntersectsBounds,
  polylineLength,
  segmentIntersectsBounds,
  translate,
} from "../../bounds.js";
import { connectRouted, resolveLabelCollisions } from "../../layout.js";
import type {
  ConnectOptions,
  ConnectionSide,
  LabelCardObstacle,
  LabelPlacement,
} from "../../layout.js";
import { measureText } from "../../text.js";
import { resolveSemanticPalette } from "../../palette.js";
import { DiagramDiagnostic, error } from "../../schema.js";
import type { BandEdgeKind, NormalizedBandEdgeSpec, NormalizedBandFlowSpec } from "./schema.js";
import type {
  BandGridGeometry,
  BandNodeGridPosition,
  RenderedBandGrid,
  RenderedBandLayout,
} from "./render.js";

type ResolvedPalette = ReturnType<typeof resolveSemanticPalette>;

/** Routing budget (P4): fallback candidates are searched inside the bands the edge touches. */
const ROUTE_BOUNDS_PADDING = 48;
const OBSTACLE_CLEARANCE = 18;
/** Crossing test tolerance for obstacle clearance checks. */
const CROSSING_INSET = 2;
const CLEARANCE_MARGIN = 6;
const COLLINEAR_TOLERANCE = 4;
const COLLINEAR_MIN_OVERLAP = 4;
const EDGE_LABEL_WIDTH = 180;
const EDGE_LABEL_SIZE = 11;
const LABEL_PAD = 6;
const SCRATCH_SEED = 1;
const EPS = 1e-6;
const FIXED_POINT_MIDPOINT_EPSILON = 0.0001;
const MIN_STUB = 8;
const MIN_LOOP_STUB_X = 24;
const MIN_LOOP_STUB_Y = 20;

/** Track offsets (px) tried inside a corridor so parallel segments never overlap collinearly. */
const VERTICAL_TRACK_OFFSETS = [0, -12, 12, -24, 24] as const;
const CROSS_BAND_RIGHT_TRACK_OFFSETS = [0, 14, 28, 42, 56] as const;
const CROSS_BAND_LEFT_TRACK_OFFSETS = [0, -8, -16] as const;
const LOOP_TRACK_OFFSETS_RIGHT = [-12, 0, 12, 24] as const;
const LOOP_TRACK_OFFSETS_LEFT = [12, 0, -12, -24] as const;
const HORIZONTAL_TRACK_OFFSETS = [0, -10, 10, -20, 20] as const;

/**
 * Fallback routing ladder (P4 budget) used when grid-corridor candidates cannot avoid
 * every obstacle. `cornerRadius: 0` keeps orthogonal strategies strictly axis-aligned;
 * `straight` is kept strictly last as an absolute fallback.
 */
const FALLBACK_LADDER: Array<{ name: string; options: ConnectOptions }> = [
  { name: "orthogonal", options: { path: "orthogonal", cornerRadius: 0, routeBounds: undefined } },
  { name: "outer-top", options: { path: "outer", outerSide: "top", outerGap: 28, cornerRadius: 0, routeBounds: undefined } },
  { name: "outer-bottom", options: { path: "outer", outerSide: "bottom", outerGap: 28, cornerRadius: 0, routeBounds: undefined } },
  { name: "outer-left", options: { path: "outer", outerSide: "left", outerGap: 28, cornerRadius: 0, routeBounds: undefined } },
  { name: "outer-right", options: { path: "outer", outerSide: "right", outerGap: 28, cornerRadius: 0, routeBounds: undefined } },
  { name: "auto-in-band", options: { path: "auto", cornerRadius: 0 } },
  { name: "auto-scene", options: { path: "auto", cornerRadius: 0, routeBounds: undefined } },
  { name: "straight", options: { path: "straight", routeBounds: undefined } },
];

export interface BandEdgeMetadata {
  id: string;
  path: string;
  from: string;
  to: string;
  points: PointTuple[];
  elementIds: string[];
  labelBounds?: Bounds;
  /** Native start and end bindings are guaranteed before the build succeeds (P13/E7). */
  bound: true;
}

/**
 * A route that still crosses something after the whole ladder was tried. The diagram is
 * still produced — an unavoidable crossing is a readability defect, not a broken scene —
 * but the model is told which edge crosses which node, in spec terms.
 */
export interface BandEdgeWarning {
  code: "edge-through-node";
  path: string;
  message: string;
  hint: string;
  ids: string[];
}

export type BandEdgesResult =
  | { ok: true; edges: BandEdgeMetadata[]; warnings: BandEdgeWarning[] }
  | { ok: false; diagnostics: DiagramDiagnostic[] };

export interface SelectedGridSides {
  from: ConnectionSide;
  to: ConnectionSide;
  isSideLoop: boolean;
  isAntiparallelReverse: boolean;
  isSameStageBypass: boolean;
}

export interface AllocatedPortPair {
  from: { side: ConnectionSide; slot: number };
  to: { side: ConnectionSide; slot: number };
}

interface RouteObstacle {
  id: string;
  bounds: Bounds;
  isChrome: boolean;
}

interface CandidateScore {
  obstacleCrossings: number;
  selfBodyCrossings: number;
  nonOrthogonal: number;
  collinearOverlaps: number;
  edgeCrossings: number;
  clearanceHits: number;
  effectiveLength: number;
  length: number;
}

interface EvaluatedCandidate {
  points: PointTuple[];
  fromSide: ConnectionSide;
  toSide: ConnectionSide;
  crossed: string[];
  score: CandidateScore;
}

interface GridRoutingContext {
  edges: NormalizedBandEdgeSpec[];
  grid: RenderedBandGrid;
  nodeBounds: Map<string, Bounds>;
  nodeFrames: Map<string, ElementLike>;
  antiparallelReverse: Set<number>;
  antiparallelPartnerSide: Map<number, ConnectionSide>;
}

/**
 * Deterministically select source/target sides for an edge from grid coordinates
 * `(band, laneIndex, stageIndex, cellIndex)`, edge `kind`, antiparallel pairs, and
 * intermediate node blockers.
 */
export function selectGridSides(
  edge: NormalizedBandEdgeSpec,
  edgeIndex: number,
  context: GridRoutingContext,
): SelectedGridSides {
  const fromPos = context.grid.nodes.get(edge.from);
  const toPos = context.grid.nodes.get(edge.to);
  const fromBounds = context.nodeBounds.get(edge.from);
  const toBounds = context.nodeBounds.get(edge.to);
  const isAntiparallelReverse = context.antiparallelReverse.has(edgeIndex);

  if (!fromPos || !toPos || !fromBounds || !toBounds) {
    return {
      from: "right",
      to: "left",
      isSideLoop: false,
      isAntiparallelReverse,
      isSameStageBypass: false,
    };
  }

  // Cross-band edges route through the inter-band horizontal gutter via vertical stage gutters.
  if (fromPos.band !== toPos.band) {
    if (isAntiparallelReverse) {
      const side: ConnectionSide = toPos.band < fromPos.band ? "right" : "left";
      return {
        from: side,
        to: side,
        isSideLoop: true,
        isAntiparallelReverse: true,
        isSameStageBypass: false,
      };
    }
    if (toPos.band > fromPos.band) {
      return {
        from: fromPos.stageIndex === 0 ? "left" : "right",
        to: "left",
        isSideLoop: false,
        isAntiparallelReverse,
        isSameStageBypass: false,
      };
    }
    return {
      from: "left",
      to: "right",
      isSideLoop: false,
      isAntiparallelReverse,
      isSameStageBypass: false,
    };
  }

  const dStage = toPos.stageIndex - fromPos.stageIndex;
  const dLane = toPos.laneIndex - fromPos.laneIndex;
  const bandGrid = context.grid.bands[fromPos.band];

  // Antiparallel reverse edge: always route as a clean side loop so the pair never overlaps.
  if (isAntiparallelReverse) {
    if (dStage === 0) {
      const side = chooseVerticalBypassSide(edge.from, edge.to, fromPos, toPos, context);
      return {
        from: side,
        to: side,
        isSideLoop: true,
        isAntiparallelReverse: true,
        isSameStageBypass: false,
      };
    }
    if (dLane === 0) {
      const side = chooseHorizontalLoopSide(fromPos, toPos);
      return {
        from: side,
        to: side,
        isSideLoop: true,
        isAntiparallelReverse: true,
        isSameStageBypass: false,
      };
    }
    const side: ConnectionSide = dLane < 0 ? "bottom" : "top";
    return {
      from: side,
      to: side,
      isSideLoop: true,
      isAntiparallelReverse: true,
      isSameStageBypass: false,
    };
  }

  // Same stage (dStage === 0): vertical direct when unobstructed, else side-bypass loop.
  if (dStage === 0) {
    const blocked = hasVerticalBlockerInStage(edge.from, edge.to, fromPos, toPos, context);
    if (blocked) {
      const side = chooseVerticalBypassSide(edge.from, edge.to, fromPos, toPos, context);
      return {
        from: side,
        to: side,
        isSideLoop: true,
        isAntiparallelReverse: false,
        isSameStageBypass: true,
      };
    }
    const downward = toBounds.centerY >= fromBounds.centerY;
    return {
      from: downward ? "bottom" : "top",
      to: downward ? "top" : "bottom",
      isSideLoop: false,
      isAntiparallelReverse: false,
      isSameStageBypass: false,
    };
  }

  // Forward across stages (dStage > 0).
  if (dStage > 0) {
    if (dLane === 0) {
      if (dStage > 1 && hasHorizontalBlockerInLane(edge.from, edge.to, fromPos, toPos, context)) {
        const side = chooseHorizontalLoopSide(fromPos, toPos);
        return {
          from: side,
          to: side,
          isSideLoop: true,
          isAntiparallelReverse: false,
          isSameStageBypass: false,
        };
      }
      return {
        from: "right",
        to: "left",
        isSideLoop: false,
        isAntiparallelReverse: false,
        isSameStageBypass: false,
      };
    }

    // Forward diagonal across stages & lanes (dStage > 0, dLane !== 0).
    // For multi-lane jumps (|dLane| >= 2) where the target stage column is completely clear
    // between source and target lanes, a clean 2-segment L-elbow (`right -> top/bottom`)
    // eliminates extra bends and keeps the inter-stage gutter clear for local traffic.
    if (Math.abs(dLane) >= 2 && isRightToVerticalElbowClear(edge.from, edge.to, fromPos, toPos, context)) {
      return {
        from: "right",
        to: dLane > 0 ? "top" : "bottom",
        isSideLoop: false,
        isAntiparallelReverse: false,
        isSameStageBypass: false,
      };
    }

    return {
      from: "right",
      to: "left",
      isSideLoop: false,
      isAntiparallelReverse: false,
      isSameStageBypass: false,
    };
  }

  // Backward across stages (dStage < 0, typically feedback): route via horizontal gutter.
  const isTopLane = fromPos.laneIndex === 0 && toPos.laneIndex === 0;
  if (isTopLane && bandGrid && bandGrid.laneRows.length > 1) {
    const side = chooseHorizontalLoopSide(fromPos, toPos);
    return {
      from: side,
      to: side,
      isSideLoop: true,
      isAntiparallelReverse: false,
      isSameStageBypass: false,
    };
  }
  if (dLane === 0) {
    const side = chooseHorizontalLoopSide(fromPos, toPos);
    return {
      from: side,
      to: side,
      isSideLoop: true,
      isAntiparallelReverse: false,
      isSameStageBypass: false,
    };
  }
  if (dLane < 0) {
    // Going up and left (e.g., lane 2 -> lane 1): route cleanly via bottom corridor or bottom -> bottom.
    return {
      from: "bottom",
      to: "bottom",
      isSideLoop: true,
      isAntiparallelReverse: false,
      isSameStageBypass: false,
    };
  }
  // Going down and left (e.g., lane 0 -> lane 2): top -> top or bottom -> top.
  return {
    from: "bottom",
    to: "top",
    isSideLoop: false,
    isAntiparallelReverse: false,
    isSameStageBypass: false,
  };
}

/**
 * Count edges per `(nodeId, side)` and deterministically assign distinct port slot fractions
 * in `[0.25 .. 0.75]` (`0.5` when degree 1; tightened to `[0.32 .. 0.68]` on ellipse/diamond
 * shapes where anchors project onto the true shape perimeter). Ordering by polar angle
 * around the outward normal minimizes crossings immediately outside the node boundary.
 */
export function allocatePortSlots(
  edges: NormalizedBandEdgeSpec[],
  sides: SelectedGridSides[],
  nodeBounds: Map<string, Bounds>,
  nodeFrames: Map<string, ElementLike>,
): AllocatedPortPair[] {
  interface Attachment {
    edgeIndex: number;
    end: "from" | "to";
    nodeId: string;
    oppositeId: string;
    side: ConnectionSide;
    sortKey: number;
  }

  const buckets = new Map<string, Attachment[]>();
  const addAttachment = (
    edgeIndex: number,
    end: "from" | "to",
    nodeId: string,
    oppositeId: string,
    side: ConnectionSide,
  ) => {
    const selfBounds = nodeBounds.get(nodeId);
    const oppBounds = nodeBounds.get(oppositeId);
    const sortKey = selfBounds && oppBounds ? portOrderKey(selfBounds, oppBounds, side) : 0;
    const key = `${nodeId}\u0000${side}`;
    const list = buckets.get(key) ?? [];
    list.push({ edgeIndex, end, nodeId, oppositeId, side, sortKey });
    buckets.set(key, list);
  };

  for (const [index, edge] of edges.entries()) {
    addAttachment(index, "from", edge.from, edge.to, sides[index].from);
    addAttachment(index, "to", edge.to, edge.from, sides[index].to);
  }

  const slots: AllocatedPortPair[] = edges.map((_, index) => ({
    from: { side: sides[index].from, slot: 0.5 },
    to: { side: sides[index].to, slot: 0.5 },
  }));

  for (const list of buckets.values()) {
    list.sort((a, b) => {
      if (Math.abs(a.sortKey - b.sortKey) > EPS) {
        return a.sortKey - b.sortKey;
      }
      if (a.oppositeId !== b.oppositeId) {
        return a.oppositeId < b.oppositeId ? -1 : 1;
      }
      // Antiparallel pair on a vertical side: nest the outer (reverse/later) track on the
      // upper slot when the partner is below so its horizontal stub never crosses the inner track.
      if (a.side === "left" || a.side === "right") {
        const selfBounds = nodeBounds.get(a.nodeId);
        const oppBounds = nodeBounds.get(a.oppositeId);
        if (selfBounds && oppBounds && oppBounds.centerY > selfBounds.centerY + EPS) {
          return b.edgeIndex - a.edgeIndex;
        }
      }
      return a.edgeIndex - b.edgeIndex;
    });

    const count = list.length;
    const frameType = String(nodeFrames.get(list[0].nodeId)?.type ?? "rectangle");
    const isCurvedOrAngled = frameType === "ellipse" || frameType === "diamond";
    const minSlot = isCurvedOrAngled ? 0.32 : 0.25;
    const maxSlot = isCurvedOrAngled ? 0.68 : 0.75;

    for (const [slotIndex, attachment] of list.entries()) {
      const slot = count === 1
        ? 0.5
        : minSlot + (slotIndex / (count - 1)) * (maxSlot - minSlot);
      if (attachment.end === "from") {
        slots[attachment.edgeIndex].from.slot = slot;
      } else {
        slots[attachment.edgeIndex].to.slot = slot;
      }
    }
  }

  return slots;
}

/**
 * Compute an anchor point strictly on the visible shape boundary for rectangles, ellipses,
 * and diamonds so endpoints touch the stroke cleanly and remain inside `[0, 1] x [0, 1]`
 * for native Excalidraw fixed-point bindings.
 */
export function shapeAnchor(
  frameType: string,
  bounds: Bounds,
  side: ConnectionSide,
  slot: number,
): PointTuple {
  const s = Math.min(1, Math.max(0, slot));
  if (frameType === "ellipse" && Math.abs(s - 0.5) > EPS) {
    const u = 2 * s - 1;
    const v = Math.sqrt(Math.max(0, 1 - u * u));
    const rx = bounds.width / 2;
    const ry = bounds.height / 2;
    switch (side) {
      case "left":
        return [bounds.centerX - rx * v, bounds.centerY + ry * u];
      case "right":
        return [bounds.centerX + rx * v, bounds.centerY + ry * u];
      case "top":
        return [bounds.centerX + rx * u, bounds.centerY - ry * v];
      case "bottom":
        return [bounds.centerX + rx * u, bounds.centerY + ry * v];
    }
  }
  if (frameType === "diamond" && Math.abs(s - 0.5) > EPS) {
    const u = 2 * s - 1;
    const v = Math.max(0, 1 - Math.abs(u));
    const rx = bounds.width / 2;
    const ry = bounds.height / 2;
    switch (side) {
      case "left":
        return [bounds.centerX - rx * v, bounds.centerY + ry * u];
      case "right":
        return [bounds.centerX + rx * v, bounds.centerY + ry * u];
      case "top":
        return [bounds.centerX + rx * u, bounds.centerY - ry * v];
      case "bottom":
        return [bounds.centerX + rx * u, bounds.centerY + ry * v];
    }
  }
  switch (side) {
    case "left":
      return [bounds.left, bounds.top + bounds.height * s];
    case "right":
      return [bounds.right, bounds.top + bounds.height * s];
    case "top":
      return [bounds.left + bounds.width * s, bounds.top];
    case "bottom":
      return [bounds.left + bounds.width * s, bounds.bottom];
  }
}

export function renderBandEdges(
  scene: Scene,
  spec: NormalizedBandFlowSpec,
  rendered: RenderedBandLayout,
): BandEdgesResult {
  const palette = resolveSemanticPalette(spec.palette);
  const diagnostics: DiagramDiagnostic[] = [];

  for (const [index, edge] of spec.edges.entries()) {
    const source = rendered.connectBlocks.get(edge.from);
    const target = rendered.connectBlocks.get(edge.to);
    if (!source || !target) {
      diagnostics.push(error(
        "UNKNOWN_EDGE_ENDPOINT",
        `$.edges[${index}]`,
        `edge ${edge.from} -> ${edge.to} has no placed endpoint`,
      ));
    }
  }
  if (diagnostics.length > 0) {
    return { ok: false, diagnostics };
  }

  const { reverseIndices, partnerMap } = findAntiparallelPairs(spec.edges, rendered.grid, rendered.nodeBounds);
  const routingContext: GridRoutingContext = {
    edges: spec.edges,
    grid: rendered.grid,
    nodeBounds: rendered.nodeBounds,
    nodeFrames: rendered.nodeFrames,
    antiparallelReverse: reverseIndices,
    antiparallelPartnerSide: new Map(),
  };

  // Phase 1: deterministically pick exit/entry sides for every edge.
  const selectedSides = spec.edges.map((edge, index) => selectGridSides(edge, index, routingContext));
  for (const [forwardIndex, reverseIndex] of partnerMap.entries()) {
    routingContext.antiparallelPartnerSide.set(forwardIndex, selectedSides[reverseIndex].from);
  }

  // Phase 2: spread port slots per (nodeId, side) to prevent crossings at node boundaries.
  const portSlots = allocatePortSlots(spec.edges, selectedSides, rendered.nodeBounds, rendered.nodeFrames);

  // Phase 3: route edges in priority order (direct primary spine first, then bypasses, then
  // feedback/antiparallel loops) so secondary edges cleanly route around the primary spine.
  const routingOrder = spec.edges
    .map((edge, index) => ({ edge, index, priority: routingPriority(edge, selectedSides[index], rendered.grid) }))
    .sort((a, b) => a.priority - b.priority || a.index - b.index)
    .map((entry) => entry.index);

  const bandOf = new Map(rendered.metadata.nodes.map((node) => [node.id, node.band]));
  const bandBounds = new Map(rendered.metadata.bands.map((band) => [band.index, band.bounds]));
  const priorRoutes: PointTuple[][] = [];
  const reservedSlots = new Map<string, number[]>();
  const reserveSlot = (nodeId: string, side: ConnectionSide, slot: number) => {
    const key = `${nodeId}\u0000${side}`;
    const list = reservedSlots.get(key) ?? [];
    if (!list.some((existing) => Math.abs(existing - slot) < 0.02)) {
      list.push(slot);
      reservedSlots.set(key, list);
    }
  };
  for (let i = 0; i < spec.edges.length; i += 1) {
    reserveSlot(spec.edges[i].from, portSlots[i].from.side, portSlots[i].from.slot);
    reserveSlot(spec.edges[i].to, portSlots[i].to.side, portSlots[i].to.slot);
  }

  interface PlannedEdgeRoute {
    points: PointTuple[];
    fromSide: ConnectionSide;
    toSide: ConnectionSide;
    fromSlot: number;
    toSlot: number;
    crossed: string[];
    strategiesTried: number;
  }
  const planned = new Array<PlannedEdgeRoute>(spec.edges.length);

  for (const index of routingOrder) {
    const edge = spec.edges[index];
    const source = rendered.connectBlocks.get(edge.from)!;
    const target = rendered.connectBlocks.get(edge.to)!;
    const fromBounds = rendered.nodeBounds.get(edge.from)!;
    const toBounds = rendered.nodeBounds.get(edge.to)!;
    const fromType = String(rendered.nodeFrames.get(edge.from)?.type ?? "rectangle");
    const toType = String(rendered.nodeFrames.get(edge.to)?.type ?? "rectangle");

    const obstacles: RouteObstacle[] = [
      ...[...rendered.nodeBounds.entries()]
        .filter(([id]) => id !== edge.from && id !== edge.to)
        .map(([id, bounds]) => ({ id, bounds, isChrome: false })),
      ...rendered.chromeBounds.map((bounds, chromeIndex) => ({
        id: `caption#${chromeIndex}`,
        bounds,
        isChrome: true,
      })),
    ];

    const style = edgeStyle(edge.kind, palette);
    const baseOptions: ConnectOptions = {
      kind: edge.kind === "provenance" ? "provenance" : edge.kind,
      color: style.color,
      strokeWidth: style.strokeWidth,
      dashed: style.dashed,
      obstacles: obstacles.map((obstacle) => obstacle.bounds),
      clearance: OBSTACLE_CLEARANCE,
      routeBounds: routeBoundsFor(edge.from, edge.to, bandOf, bandBounds),
    };

    const result = routeSingleEdge({
      edge,
      sides: selectedSides[index],
      ports: portSlots[index],
      source,
      target,
      fromBounds,
      toBounds,
      fromType,
      toType,
      grid: rendered.grid,
      obstacles,
      priorRoutes,
      reservedSlots,
      baseOptions,
    });

    planned[index] = result;
    reserveSlot(edge.from, result.fromSide, result.fromSlot);
    reserveSlot(edge.to, result.toSide, result.toSlot);
    priorRoutes.push(result.points);
  }

  // Phase 4: emit arrows, native bindings, and labels in exact spec order (R2/A6).
  const edges: BandEdgeMetadata[] = [];
  const labels: LabelPlacement[] = [];
  const labelElements = new Map<string, ElementLike>();
  const warnings: BandEdgeWarning[] = [];

  for (const [index, edge] of spec.edges.entries()) {
    const path = `$.edges[${index}]`;
    const route = planned[index];
    const style = edgeStyle(edge.kind, palette);
    const sourceFrame = rendered.nodeFrames.get(edge.from)!;
    const targetFrame = rendered.nodeFrames.get(edge.to)!;

    const arrow = scene.arrow(route.points, {
      color: style.color,
      strokeWidth: style.strokeWidth,
      dashed: style.dashed,
      roundness: null,
    });
    attachNativeBindings(arrow, sourceFrame, targetFrame, route.points);
    const edgeRole: ColorRole = edge.kind === "provenance" ? "note" : "default";
    mergeElementMeta(arrow, { role: edgeRole });

    const elements: ElementLike[] = [arrow];
    if (edge.label) {
      const partnerSide = routingContext.antiparallelPartnerSide.get(index);
      const labelEl = placeEdgeLabel(
        scene,
        edge.label,
        route.points,
        route.fromSide,
        route.toSide,
        selectedSides[index].isSideLoop,
        partnerSide,
        palette.swimlane.neutral,
      );
      mergeElementMeta(labelEl, { role: "note" });
      elements.push(labelEl);
      labels.push({ element: labelEl, points: route.points, ownerIds: [edge.from, edge.to] });
      labelElements.set(edge.id, labelEl);
    }

    if (route.crossed.length > 0) {
      warnings.push({
        code: "edge-through-node",
        path,
        message: `edge ${edge.from} -> ${edge.to} crosses ${route.crossed.join(", ")}`
          + ` — all ${route.strategiesTried} routing strategies were tried`,
        hint: "Move one endpoint to another stage or lane, or split the stage, to open a corridor.",
        ids: [edge.from, edge.to, ...route.crossed],
      });
    }

    edges.push({
      id: edge.id,
      path,
      from: edge.from,
      to: edge.to,
      points: route.points,
      elementIds: elements.map((element) => String(element.id)),
      bound: true,
    });
  }

  // E8: separating labels is the compiler's job, not the caller's. Cards carry their own
  // text bounds so a label never lands on a node's title.
  const cards: LabelCardObstacle[] = [...rendered.nodeBounds.entries()].map(([id, bounds]) => ({
    id,
    bounds,
    textBounds: rendered.nodeTextBounds.get(id) ?? [],
  }));
  resolveLabelCollisions(labels, { cards });
  clearLabelRouteIntersections(labels, cards, edges);
  for (const edge of edges) {
    const label = labelElements.get(edge.id);
    if (label) {
      edge.labelBounds = boundsFor([label]);
    }
  }

  return { ok: true, edges, warnings };
}

function clearLabelRouteIntersections(
  labels: LabelPlacement[],
  cards: LabelCardObstacle[],
  edges: BandEdgeMetadata[],
): void {
  // Unlabeled neighbors also occupy the gutter. Keep a displaced label beside
  // its own segment, including the inside of a retry loop when the outside is busy.
  for (const label of labels) {
    const box = elementBounds(label.element);
    if (!edges.some(edge => edge.points !== label.points && polylineIntersectsBounds(edge.points, box))) continue;
    const obstacles = [
      ...cards.map(card => card.bounds),
      ...labels.filter(other => other !== label).map(other => elementBounds(other.element)),
    ];
    let bestDistance = Infinity;
    let best = box;
    for (let i = 1; i < label.points.length; i++) {
      const [x, y] = label.points[i - 1];
      const [endX, endY] = label.points[i];
      const vertical = x === endX;
      if (!vertical && y !== endY) continue;
      const room = (Math.abs(vertical ? endY - y : endX - x) - (vertical ? box.height : box.width)) / 2;
      for (const slide of [0, 10, -10, 20, -20, 30, -30]) {
        if (Math.abs(slide) > room) continue;
        for (const side of [-1, 1]) {
          const cx = (x + endX) / 2 + (vertical ? side * (box.width / 2 + LABEL_PAD) : slide);
          const cy = (y + endY) / 2 + (vertical ? slide : side * (box.height / 2 + LABEL_PAD));
          const distance = Math.hypot(cx - box.centerX, cy - box.centerY);
          if (distance >= bestDistance) continue;
          const candidate = new Bounds(cx - box.width / 2, cy - box.height / 2, box.width, box.height);
          const padded = inflateBounds(candidate, 2);
          if (obstacles.some(b => b.left < padded.right && b.right > padded.left
            && b.top < padded.bottom && b.bottom > padded.top)) continue;
          if (edges.some(edge => polylineIntersectsBounds(edge.points, padded))) continue;
          bestDistance = distance;
          best = candidate;
        }
      }
    }
    if (best !== box) translate(label.element, best.x - box.x, best.y - box.y);
  }
}

function pickFreeSlot(
  nodeId: string,
  side: ConnectionSide,
  reservedSlots: Map<string, number[]>,
): number {
  const existing = reservedSlots.get(`${nodeId}\u0000${side}`) ?? [];
  for (const candidate of [0.5, 0.32, 0.68, 0.25, 0.75, 0.4, 0.6]) {
    if (!existing.some((slot) => Math.abs(slot - candidate) < 0.05)) {
      return candidate;
    }
  }
  return 0.5;
}

function inferSideFromPoint(
  point: PointTuple,
  bounds: Bounds,
  fallback: ConnectionSide,
): ConnectionSide {
  const distances: Array<[ConnectionSide, number]> = [
    ["left", Math.abs(point[0] - bounds.left)],
    ["right", Math.abs(point[0] - bounds.right)],
    ["top", Math.abs(point[1] - bounds.top)],
    ["bottom", Math.abs(point[1] - bounds.bottom)],
  ];
  distances.sort((a, b) => a[1] - b[1]);
  return distances[0][1] <= 4 ? distances[0][0] : fallback;
}

function inferSlotFromPoint(point: PointTuple, bounds: Bounds, side: ConnectionSide): number {
  if (side === "left" || side === "right") {
    return bounds.height > 0 ? Math.min(1, Math.max(0, (point[1] - bounds.top) / bounds.height)) : 0.5;
  }
  return bounds.width > 0 ? Math.min(1, Math.max(0, (point[0] - bounds.left) / bounds.width)) : 0.5;
}

function routeSingleEdge(params: {
  edge: NormalizedBandEdgeSpec;
  sides: SelectedGridSides;
  ports: AllocatedPortPair;
  source: PlacedBlock;
  target: PlacedBlock;
  fromBounds: Bounds;
  toBounds: Bounds;
  fromType: string;
  toType: string;
  grid: RenderedBandGrid;
  obstacles: RouteObstacle[];
  priorRoutes: PointTuple[][];
  reservedSlots: Map<string, number[]>;
  baseOptions: ConnectOptions;
}): {
  points: PointTuple[];
  fromSide: ConnectionSide;
  toSide: ConnectionSide;
  fromSlot: number;
  toSlot: number;
  crossed: string[];
  strategiesTried: number;
} {
  const {
    edge,
    sides,
    ports,
    source,
    target,
    fromBounds,
    toBounds,
    fromType,
    toType,
    grid,
    obstacles,
    priorRoutes,
    reservedSlots,
    baseOptions,
  } = params;

  const fromPos = grid.nodes.get(edge.from);
  const toPos = grid.nodes.get(edge.to);
  const strategies = new Set<string>();
  const state: { best: (EvaluatedCandidate & { fromSlot: number; toSlot: number }) | null } = {
    best: null,
  };

  const evaluate = (
    points: PointTuple[],
    fromSide: ConnectionSide,
    toSide: ConnectionSide,
    fromSlot: number,
    toSlot: number,
    strategyName: string,
  ) => {
    const clean = simplifyOrthogonal(points);
    if (clean.length < 2) {
      return;
    }
    strategies.add(strategyName);
    const candidate = scoreCandidate(clean, fromSide, toSide, fromBounds, toBounds, obstacles, priorRoutes);
    if (state.best === null || isBetterCandidate(candidate.score, state.best.score)) {
      state.best = { ...candidate, fromSlot, toSlot };
    }
  };

  // Stage A: preferred side pair with allocated port slots through grid corridors.
  const prefStart = shapeAnchor(fromType, fromBounds, ports.from.side, ports.from.slot);
  const prefEnd = shapeAnchor(toType, toBounds, ports.to.side, ports.to.slot);
  for (const candidatePoints of buildGridCandidates(
    prefStart,
    prefEnd,
    ports.from.side,
    ports.to.side,
    fromPos,
    toPos,
    grid,
  )) {
    evaluate(
      candidatePoints,
      ports.from.side,
      ports.to.side,
      ports.from.slot,
      ports.to.slot,
      `grid:${ports.from.side}->${ports.to.side}`,
    );
  }

  // Stage B: if preferred sides could not produce a zero-obstacle, zero-overlap, zero-crossing
  // orthogonal path, explore alternative orthogonal side pairs through known grid corridors.
  if (!isCleanCandidate(state.best)) {
    const altPairs = alternativeSidePairs(ports.from.side, ports.to.side, fromPos, toPos, sides);
    for (const [altFrom, altTo] of altPairs) {
      const fromSlot = altFrom === ports.from.side
        ? ports.from.slot
        : pickFreeSlot(edge.from, altFrom, reservedSlots);
      const toSlot = altTo === ports.to.side
        ? ports.to.slot
        : pickFreeSlot(edge.to, altTo, reservedSlots);
      const start = shapeAnchor(fromType, fromBounds, altFrom, fromSlot);
      const end = shapeAnchor(toType, toBounds, altTo, toSlot);
      for (const candidatePoints of buildGridCandidates(
        start,
        end,
        altFrom,
        altTo,
        fromPos,
        toPos,
        grid,
      )) {
        evaluate(candidatePoints, altFrom, altTo, fromSlot, toSlot, `grid-alt:${altFrom}->${altTo}`);
      }
    }
  }

  // Stage C: fallback `connectRouted` ladder when grid corridors still cross an obstacle,
  // cut through an endpoint body, or overlap an earlier route collinearly.
  if (
    state.best === null
    || state.best.score.obstacleCrossings > 0
    || state.best.score.selfBodyCrossings > 0
    || state.best.score.collinearOverlaps > 0
  ) {
    for (const step of FALLBACK_LADDER) {
      const scratch = new Scene({ seed: SCRATCH_SEED, now: SCENE_EPOCH, assetRegistry: null });
      let points: PointTuple[];
      try {
        points = connectRouted(scratch, source, target, {
          ...baseOptions,
          ...step.options,
          bindings: false,
        }).points;
      } catch {
        continue;
      }
      const actualFromSide = inferSideFromPoint(points[0], fromBounds, ports.from.side);
      const actualToSide = inferSideFromPoint(points[points.length - 1], toBounds, ports.to.side);
      const actualFromSlot = inferSlotFromPoint(points[0], fromBounds, actualFromSide);
      const actualToSlot = inferSlotFromPoint(points[points.length - 1], toBounds, actualToSide);
      evaluate(points, actualFromSide, actualToSide, actualFromSlot, actualToSlot, `fallback:${step.name}`);
    }
  }

  const chosen = state.best ?? {
    points: [prefStart, prefEnd],
    fromSide: ports.from.side,
    toSide: ports.to.side,
    fromSlot: ports.from.slot,
    toSlot: ports.to.slot,
    crossed: [],
    score: {
      obstacleCrossings: 0,
      selfBodyCrossings: 0,
      nonOrthogonal: 1,
      collinearOverlaps: 0,
      edgeCrossings: 0,
      clearanceHits: 0,
      effectiveLength: polylineLength([prefStart, prefEnd]),
      length: polylineLength([prefStart, prefEnd]),
    },
  };

  return {
    points: chosen.points,
    fromSide: chosen.fromSide,
    toSide: chosen.toSide,
    fromSlot: chosen.fromSlot,
    toSlot: chosen.toSlot,
    crossed: chosen.crossed,
    strategiesTried: Math.max(strategies.size, FALLBACK_LADDER.length),
  };
}

function isCleanCandidate(candidate: EvaluatedCandidate | null): boolean {
  return candidate !== null
    && candidate.score.obstacleCrossings === 0
    && candidate.score.selfBodyCrossings === 0
    && candidate.score.nonOrthogonal === 0
    && candidate.score.collinearOverlaps === 0
    && candidate.score.edgeCrossings === 0;
}

/**
 * Generate deterministic, strictly orthogonal candidate polylines between `start` and `end`
 * through the known stage/lane/inter-band corridors.
 */
function buildGridCandidates(
  start: PointTuple,
  end: PointTuple,
  fromSide: ConnectionSide,
  toSide: ConnectionSide,
  fromPos: BandNodeGridPosition | undefined,
  toPos: BandNodeGridPosition | undefined,
  grid: RenderedBandGrid,
): PointTuple[][] {
  const candidates: PointTuple[][] = [];
  const fromHorizontal = fromSide === "left" || fromSide === "right";
  const toHorizontal = toSide === "left" || toSide === "right";

  // 1. Direct axis-aligned segment when opposite sides align cleanly.
  if (isOppositeSide(fromSide, toSide)) {
    if (fromHorizontal && Math.abs(start[1] - end[1]) < EPS && isForwardAxis(start, end, fromSide)) {
      candidates.push([start, [end[0], start[1]]]);
    } else if (!fromHorizontal && Math.abs(start[0] - end[0]) < EPS && isForwardAxis(start, end, fromSide)) {
      candidates.push([start, [start[0], end[1]]]);
    }
  }

  // 2. 2-segment L-elbow when exit and entry sides are perpendicular.
  if (fromHorizontal !== toHorizontal) {
    if (fromHorizontal) {
      const corner: PointTuple = [end[0], start[1]];
      if (isOutwardStep(start, corner, fromSide) && isInwardStep(corner, end, toSide)) {
        candidates.push([start, corner, end]);
      }
    } else {
      const corner: PointTuple = [start[0], end[1]];
      if (isOutwardStep(start, corner, fromSide) && isInwardStep(corner, end, toSide)) {
        candidates.push([start, corner, end]);
      }
    }
  }

  // Cross-band corridor routes (band A -> inter-band gutter -> band B).
  if (fromPos && toPos && fromPos.band !== toPos.band) {
    const bandA = grid.bands[fromPos.band];
    const bandB = grid.bands[toPos.band];
    if (bandA && bandB) {
      const minBandIdx = Math.min(fromPos.band, toPos.band);
      const maxBandIdx = Math.max(fromPos.band, toPos.band);
      const interBandBaseYs: number[] = [];
      for (let b = minBandIdx; b < maxBandIdx; b += 1) {
        const upper = grid.bands[b];
        const lower = grid.bands[b + 1];
        if (upper && lower) {
          interBandBaseYs.push((upper.bounds.bottom + lower.bounds.top) / 2);
        }
      }
      const fromTracksX = crossBandVerticalTracks(fromPos.stageIndex, fromSide, bandA);
      const toTracksX = crossBandVerticalTracks(toPos.stageIndex, toSide, bandB);

      // Direct single-vertical-corridor cross-band tracks (e.g. right->right or left->left),
      // offset across bounded parallel tracks so antiparallel/fan-in runs never share one X.
      if (fromHorizontal && toHorizontal) {
        const sharedTracksX = uniqueNumbers([...fromTracksX, ...toTracksX]);
        for (const gx of sharedTracksX) {
          const p1: PointTuple = [gx, start[1]];
          const p2: PointTuple = [gx, end[1]];
          if (isOutwardStep(start, p1, fromSide) && isInwardStep(p2, end, toSide)) {
            candidates.push([start, p1, p2, end]);
          }
        }
      }

      const fromPairTracks = fromTracksX.slice(0, 5);
      const toPairTracks = toTracksX.slice(0, 5);
      for (const interBandBaseY of interBandBaseYs) {
        for (const yOff of HORIZONTAL_TRACK_OFFSETS) {
          const midY = interBandBaseY + yOff;
          if (!fromHorizontal && !toHorizontal) {
            const p1: PointTuple = [start[0], midY];
            const p2: PointTuple = [end[0], midY];
            if (isOutwardStep(start, p1, fromSide) && isInwardStep(p2, end, toSide)) {
              candidates.push([start, p1, p2, end]);
            }
          } else if (fromHorizontal && !toHorizontal) {
            for (const gx1 of fromPairTracks) {
              const p1: PointTuple = [gx1, start[1]];
              const p3: PointTuple = [end[0], midY];
              if (isOutwardStep(start, p1, fromSide) && isInwardStep(p3, end, toSide)) {
                candidates.push([start, p1, [gx1, midY], p3, end]);
              }
            }
          } else if (!fromHorizontal && toHorizontal) {
            for (const gx2 of toPairTracks) {
              const p1: PointTuple = [start[0], midY];
              const p3: PointTuple = [gx2, end[1]];
              if (isOutwardStep(start, p1, fromSide) && isInwardStep(p3, end, toSide)) {
                candidates.push([start, p1, [gx2, midY], p3, end]);
              }
            }
          } else {
            for (const gx1 of fromPairTracks) {
              for (const gx2 of toPairTracks) {
                if (Math.abs(gx1 - gx2) < EPS) {
                  continue;
                }
                const p1: PointTuple = [gx1, start[1]];
                const p4: PointTuple = [gx2, end[1]];
                if (isOutwardStep(start, p1, fromSide) && isInwardStep(p4, end, toSide)) {
                  candidates.push([start, p1, [gx1, midY], [gx2, midY], p4, end]);
                }
              }
            }
          }
        }
      }
    }
    return candidates;
  }

  const bandGrid = fromPos ? grid.bands[fromPos.band] : grid.bands[0];
  if (!bandGrid) {
    return candidates;
  }

  // 3. Same-side U-loops (right->right, left->left, bottom->bottom, top->top).
  if (fromSide === toSide) {
    if (fromSide === "right") {
      const minX = Math.max(start[0], end[0]) + MIN_LOOP_STUB_X;
      const baseGutters = orderedVerticalLoopGutters(fromPos, toPos, "right", bandGrid);
      for (const baseX of baseGutters) {
        for (const offset of LOOP_TRACK_OFFSETS_RIGHT) {
          const gx = baseX + offset;
          if (gx >= minX) {
            candidates.push([start, [gx, start[1]], [gx, end[1]], end]);
          }
        }
      }
    } else if (fromSide === "left") {
      const maxX = Math.min(start[0], end[0]) - MIN_LOOP_STUB_X;
      const baseGutters = orderedVerticalLoopGutters(fromPos, toPos, "left", bandGrid);
      for (const baseX of baseGutters) {
        for (const offset of LOOP_TRACK_OFFSETS_LEFT) {
          const gx = baseX + offset;
          if (gx <= maxX) {
            candidates.push([start, [gx, start[1]], [gx, end[1]], end]);
          }
        }
      }
    } else if (fromSide === "bottom") {
      const minY = Math.max(start[1], end[1]) + MIN_LOOP_STUB_Y;
      const baseGutters = orderedHorizontalLoopGutters(fromPos, toPos, "bottom", bandGrid);
      for (const baseY of baseGutters) {
        for (const offset of HORIZONTAL_TRACK_OFFSETS) {
          const gy = baseY + offset;
          if (gy >= minY) {
            candidates.push([start, [start[0], gy], [end[0], gy], end]);
          }
        }
      }
    } else if (fromSide === "top") {
      const maxY = Math.min(start[1], end[1]) - MIN_LOOP_STUB_Y;
      const baseGutters = orderedHorizontalLoopGutters(fromPos, toPos, "top", bandGrid);
      for (const baseY of baseGutters) {
        for (const offset of HORIZONTAL_TRACK_OFFSETS) {
          const gy = baseY + offset;
          if (gy <= maxY) {
            candidates.push([start, [start[0], gy], [end[0], gy], end]);
          }
        }
      }
    }
    return candidates;
  }

  // 4. Opposite horizontal sides (right -> left or left -> right):
  //    3-segment Z-channel through inter-stage vertical gutters, plus 5-segment
  //    corridor channel through a horizontal lane gutter when skipping stages.
  if (fromHorizontal && toHorizontal) {
    const lowX = Math.min(start[0], end[0]) + MIN_STUB;
    const highX = Math.max(start[0], end[0]) - MIN_STUB;
    const midX = (start[0] + end[0]) / 2;

    if (isForwardAxis(start, end, fromSide) && lowX <= highX) {
      const betweenGutters = bandGrid.stageGutters
        .filter((gx) => gx >= lowX && gx <= highX)
        .sort((a, b) => Math.abs(a - midX) - Math.abs(b - midX));
      if (betweenGutters.length === 0) {
        betweenGutters.push(midX);
      }
      for (const baseX of betweenGutters) {
        for (const offset of VERTICAL_TRACK_OFFSETS) {
          const gx = baseX + offset;
          if (gx >= lowX && gx <= highX) {
            candidates.push([start, [gx, start[1]], [gx, end[1]], end]);
          }
        }
      }
    }

    // 5-segment corridor route through nearest vertical gutters + horizontal lane gutter.
    const fromGxList = fromPos
      ? preferredVerticalGutters(fromPos.stageIndex, fromSide, bandGrid)
      : [fromSide === "right" ? start[0] + 24 : start[0] - 24];
    const toGxList = toPos
      ? preferredVerticalGutters(toPos.stageIndex, toSide, bandGrid)
      : [toSide === "left" ? end[0] - 24 : end[0] + 24];
    const laneGutters = orderedLaneGuttersNear((start[1] + end[1]) / 2, bandGrid);

    for (const gx1Base of fromGxList.slice(0, 1)) {
      for (const gx2Base of toGxList.slice(0, 1)) {
        for (const gyBase of laneGutters) {
          for (const yOff of [0, -10, 10]) {
            const gy = gyBase + yOff;
            for (const xOff of [0, -12, 12]) {
              const gx1 = gx1Base + xOff;
              const gx2 = gx2Base - xOff;
              if (isOutwardX(start[0], gx1, fromSide) && isOutwardX(end[0], gx2, toSide)) {
                candidates.push([start, [gx1, start[1]], [gx1, gy], [gx2, gy], [gx2, end[1]], end]);
              }
            }
          }
        }
      }
    }
    return candidates;
  }

  // 5. Opposite vertical sides (bottom -> top or top -> bottom):
  //    3-segment Z-channel through horizontal lane gutters, plus 5-segment
  //    channel via a vertical stage gutter if obstructed.
  if (!fromHorizontal && !toHorizontal) {
    const lowY = Math.min(start[1], end[1]) + MIN_STUB;
    const highY = Math.max(start[1], end[1]) - MIN_STUB;
    const midY = (start[1] + end[1]) / 2;

    if (isForwardAxis(start, end, fromSide) && lowY <= highY) {
      const betweenGutters = bandGrid.laneGutters
        .filter((gy) => gy >= lowY && gy <= highY)
        .sort((a, b) => Math.abs(a - midY) - Math.abs(b - midY));
      if (betweenGutters.length === 0) {
        betweenGutters.push(midY);
      }
      for (const baseY of betweenGutters) {
        for (const offset of HORIZONTAL_TRACK_OFFSETS) {
          const gy = baseY + offset;
          if (gy >= lowY && gy <= highY) {
            candidates.push([start, [start[0], gy], [end[0], gy], end]);
          }
        }
      }
    }

    // 5-segment bypass through adjacent horizontal lane gutters + a vertical stage gutter.
    const fromGy = fromPos ? adjacentLaneGutter(fromPos.laneIndex, fromSide, bandGrid) : midY;
    const toGy = toPos ? adjacentLaneGutter(toPos.laneIndex, toSide, bandGrid) : midY;
    const stageGutters = [...bandGrid.stageGutters].sort(
      (a, b) => Math.abs(a - (start[0] + end[0]) / 2) - Math.abs(b - (start[0] + end[0]) / 2),
    );
    for (const gxBase of stageGutters.slice(0, 3)) {
      for (const xOff of [0, -12, 12]) {
        const gx = gxBase + xOff;
        if (isOutwardY(start[1], fromGy, fromSide) && isOutwardY(end[1], toGy, toSide)) {
          candidates.push([start, [start[0], fromGy], [gx, fromGy], [gx, toGy], [end[0], toGy], end]);
        }
      }
    }
    return candidates;
  }

  // 6. Perpendicular sides (4-segment corridor doglegs when the 2-segment L-elbow is blocked).
  if (fromHorizontal && !toHorizontal) {
    const gxList = fromPos
      ? preferredVerticalGutters(fromPos.stageIndex, fromSide, bandGrid)
      : [fromSide === "right" ? start[0] + 24 : start[0] - 24];
    const gyList = orderedLaneGuttersNear(end[1], bandGrid);
    for (const gxBase of gxList.slice(0, 2)) {
      for (const gyBase of gyList) {
        for (const xOff of [0, -12, 12]) {
          for (const yOff of [0, -10, 10]) {
            const gx = gxBase + xOff;
            const gy = gyBase + yOff;
            if (isOutwardX(start[0], gx, fromSide) && isOutwardY(end[1], gy, toSide)) {
              candidates.push([start, [gx, start[1]], [gx, gy], [end[0], gy], end]);
            }
          }
        }
      }
    }
  } else if (!fromHorizontal && toHorizontal) {
    const gyList = orderedLaneGuttersNear(start[1], bandGrid);
    const gxList = toPos
      ? preferredVerticalGutters(toPos.stageIndex, toSide, bandGrid)
      : [toSide === "left" ? end[0] - 24 : end[0] + 24];
    for (const gyBase of gyList) {
      for (const gxBase of gxList.slice(0, 2)) {
        for (const yOff of [0, -10, 10]) {
          for (const xOff of [0, -12, 12]) {
            const gy = gyBase + yOff;
            const gx = gxBase + xOff;
            if (isOutwardY(start[1], gy, fromSide) && isOutwardX(end[0], gx, toSide)) {
              candidates.push([start, [start[0], gy], [gx, gy], [gx, end[1]], end]);
            }
          }
        }
      }
    }
  }

  return candidates;
}

function alternativeSidePairs(
  prefFrom: ConnectionSide,
  prefTo: ConnectionSide,
  fromPos: BandNodeGridPosition | undefined,
  toPos: BandNodeGridPosition | undefined,
  sides: SelectedGridSides,
): Array<[ConnectionSide, ConnectionSide]> {
  const raw: Array<[ConnectionSide, ConnectionSide]> = [];
  if (fromPos && toPos && fromPos.band !== toPos.band) {
    if (toPos.band > fromPos.band) {
      raw.push(
        ["right", "left"],
        ["left", "left"],
        ["right", "right"],
        ["left", "right"],
        ["bottom", "left"],
        ["bottom", "right"],
        ["bottom", "top"],
        ["right", "top"],
        ["left", "top"],
      );
    } else {
      raw.push(
        ["right", "right"],
        ["left", "left"],
        ["left", "right"],
        ["right", "left"],
        ["top", "right"],
        ["top", "left"],
        ["top", "bottom"],
        ["right", "bottom"],
        ["left", "bottom"],
      );
    }
  } else if (sides.isSideLoop) {
    if (prefFrom === "right" && prefTo === "right") {
      raw.push(["left", "left"], ["bottom", "bottom"], ["top", "top"]);
    } else if (prefFrom === "left" && prefTo === "left") {
      raw.push(["right", "right"], ["bottom", "bottom"], ["top", "top"]);
    } else if (prefFrom === "bottom" && prefTo === "bottom") {
      raw.push(["top", "top"], ["left", "bottom"], ["right", "bottom"], ["left", "right"]);
    } else {
      raw.push(["bottom", "bottom"], ["left", "top"], ["right", "top"], ["left", "right"]);
    }
  } else if (fromPos && toPos && fromPos.stageIndex === toPos.stageIndex) {
    raw.push(["right", "right"], ["left", "left"], ["bottom", "top"], ["top", "bottom"]);
  } else {
    raw.push(
      ["right", "left"],
      ["right", "top"],
      ["right", "bottom"],
      ["bottom", "left"],
      ["top", "left"],
      ["bottom", "bottom"],
      ["top", "top"],
      ["left", "right"],
      ["left", "bottom"],
      ["left", "top"],
      ["right", "right"],
      ["left", "left"],
    );
  }
  return raw.filter(([f, t]) => !(f === prefFrom && t === prefTo));
}

function scoreCandidate(
  points: PointTuple[],
  fromSide: ConnectionSide,
  toSide: ConnectionSide,
  fromBounds: Bounds,
  toBounds: Bounds,
  obstacles: RouteObstacle[],
  priorRoutes: PointTuple[][],
): EvaluatedCandidate {
  const crossed: string[] = [];
  let clearanceHits = 0;

  for (const obstacle of obstacles) {
    // Non-chrome nodes must not touch even the outer edge (validateDiagram checks full bounds);
    // chrome captions use slight inset to avoid false hits on text padding.
    const hitBounds = obstacle.isChrome ? inset(obstacle.bounds, CROSSING_INSET) : obstacle.bounds;
    if (polylineIntersectsBounds(points, hitBounds)) {
      crossed.push(obstacle.id);
    } else if (polylineIntersectsBounds(points, inflateBounds(obstacle.bounds, CLEARANCE_MARGIN))) {
      clearanceHits += 1;
    }
  }

  const selfBodyCrossings = countSelfBodyCrossings(points, fromSide, toSide, fromBounds, toBounds);
  const nonOrthogonal = isStrictlyOrthogonal(points) ? 0 : 1;
  const collinearOverlaps = countCollinearOverlaps(points, priorRoutes);
  const edgeCrossings = countEdgeCrossings(points, priorRoutes);
  const bends = Math.max(0, points.length - 2);
  const length = Math.round(polylineLength(points) * 100) / 100;
  const effectiveLength = Math.round((length + bends * 40) * 100) / 100;

  return {
    points,
    fromSide,
    toSide,
    crossed,
    score: {
      obstacleCrossings: crossed.length,
      selfBodyCrossings,
      nonOrthogonal,
      collinearOverlaps,
      edgeCrossings,
      clearanceHits,
      effectiveLength,
      length,
    },
  };
}

function isBetterCandidate(a: CandidateScore, b: CandidateScore): boolean {
  if (a.obstacleCrossings !== b.obstacleCrossings) {
    return a.obstacleCrossings < b.obstacleCrossings;
  }
  if (a.selfBodyCrossings !== b.selfBodyCrossings) {
    return a.selfBodyCrossings < b.selfBodyCrossings;
  }
  if (a.nonOrthogonal !== b.nonOrthogonal) {
    return a.nonOrthogonal < b.nonOrthogonal;
  }
  if (a.collinearOverlaps !== b.collinearOverlaps) {
    return a.collinearOverlaps < b.collinearOverlaps;
  }
  if (a.edgeCrossings !== b.edgeCrossings) {
    return a.edgeCrossings < b.edgeCrossings;
  }
  if (a.clearanceHits !== b.clearanceHits) {
    return a.clearanceHits < b.clearanceHits;
  }
  if (a.effectiveLength !== b.effectiveLength) {
    return a.effectiveLength < b.effectiveLength;
  }
  return a.length < b.length;
}

/**
 * No segment of a polyline should cut back through the interior of its own source or
 * target node — including a first segment departing inward or a last segment arriving
 * from inside the target.
 */
function countSelfBodyCrossings(
  points: PointTuple[],
  fromSide: ConnectionSide,
  toSide: ConnectionSide,
  fromBounds: Bounds,
  toBounds: Bounds,
): number {
  let count = 0;
  const fromInner = inset(fromBounds, CROSSING_INSET);
  const toInner = inset(toBounds, CROSSING_INSET);
  for (let i = 0; i < points.length - 1; i += 1) {
    const segStart = points[i];
    const segEnd = points[i + 1];
    if (i === 0) {
      if (!isOutwardStep(segStart, segEnd, fromSide) && segmentIntersectsBounds(segStart, segEnd, fromInner)) {
        count += 1;
      }
    } else if (segmentIntersectsBounds(segStart, segEnd, fromInner)) {
      count += 1;
    }
    if (i === points.length - 2) {
      if (!isInwardStep(segStart, segEnd, toSide) && segmentIntersectsBounds(segStart, segEnd, toInner)) {
        count += 1;
      }
    } else if (segmentIntersectsBounds(segStart, segEnd, toInner)) {
      count += 1;
    }
  }
  return count;
}

export function isStrictlyOrthogonal(points: PointTuple[]): boolean {
  if (points.length < 2) {
    return false;
  }
  for (let i = 0; i < points.length - 1; i += 1) {
    const dx = Math.abs(points[i + 1][0] - points[i][0]);
    const dy = Math.abs(points[i + 1][1] - points[i][1]);
    if (dx > EPS && dy > EPS) {
      return false;
    }
  }
  return true;
}

function simplifyOrthogonal(points: PointTuple[]): PointTuple[] {
  const deduped: PointTuple[] = [];
  for (const point of points) {
    const snapped: PointTuple = [point[0], point[1]];
    if (deduped.length > 0) {
      const prev = deduped[deduped.length - 1];
      if (Math.abs(snapped[0] - prev[0]) < EPS) {
        snapped[0] = prev[0];
      }
      if (Math.abs(snapped[1] - prev[1]) < EPS) {
        snapped[1] = prev[1];
      }
      if (Math.abs(snapped[0] - prev[0]) < EPS && Math.abs(snapped[1] - prev[1]) < EPS) {
        continue;
      }
    }
    deduped.push(snapped);
  }

  const simplified: PointTuple[] = [];
  for (const point of deduped) {
    simplified.push(point);
    while (simplified.length >= 3) {
      const a = simplified[simplified.length - 3];
      const b = simplified[simplified.length - 2];
      const c = simplified[simplified.length - 1];
      const sameX = Math.abs(a[0] - b[0]) < EPS && Math.abs(b[0] - c[0]) < EPS;
      const sameY = Math.abs(a[1] - b[1]) < EPS && Math.abs(b[1] - c[1]) < EPS;
      if (sameX && (b[1] - a[1]) * (c[1] - b[1]) >= 0) {
        simplified.splice(simplified.length - 2, 1);
      } else if (sameY && (b[0] - a[0]) * (c[0] - b[0]) >= 0) {
        simplified.splice(simplified.length - 2, 1);
      } else {
        break;
      }
    }
  }
  return simplified;
}

function countCollinearOverlaps(points: PointTuple[], priorRoutes: PointTuple[][]): number {
  let overlaps = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a1 = points[i];
    const a2 = points[i + 1];
    const aVert = Math.abs(a1[0] - a2[0]) < EPS;
    const aHoriz = Math.abs(a1[1] - a2[1]) < EPS;
    if (!aVert && !aHoriz) {
      continue;
    }
    for (const prior of priorRoutes) {
      for (let j = 0; j < prior.length - 1; j += 1) {
        const b1 = prior[j];
        const b2 = prior[j + 1];
        if (aVert && Math.abs(b1[0] - b2[0]) < EPS) {
          if (Math.abs(a1[0] - b1[0]) <= COLLINEAR_TOLERANCE) {
            const ov = Math.min(Math.max(a1[1], a2[1]), Math.max(b1[1], b2[1]))
              - Math.max(Math.min(a1[1], a2[1]), Math.min(b1[1], b2[1]));
            if (ov > COLLINEAR_MIN_OVERLAP) {
              overlaps += 1;
            }
          }
        } else if (aHoriz && Math.abs(b1[1] - b2[1]) < EPS) {
          if (Math.abs(a1[1] - b1[1]) <= COLLINEAR_TOLERANCE) {
            const ov = Math.min(Math.max(a1[0], a2[0]), Math.max(b1[0], b2[0]))
              - Math.max(Math.min(a1[0], a2[0]), Math.min(b1[0], b2[0]));
            if (ov > COLLINEAR_MIN_OVERLAP) {
              overlaps += 1;
            }
          }
        }
      }
    }
  }
  return overlaps;
}

function countEdgeCrossings(points: PointTuple[], priorRoutes: PointTuple[][]): number {
  let crossings = 0;
  for (const prior of priorRoutes) {
    for (let i = 0; i < points.length - 1; i += 1) {
      for (let j = 0; j < prior.length - 1; j += 1) {
        if (segmentsCross(points[i], points[i + 1], prior[j], prior[j + 1])) {
          crossings += 1;
        }
      }
    }
  }
  return crossings;
}

function segmentsCross(p1: PointTuple, p2: PointTuple, p3: PointTuple, p4: PointTuple): boolean {
  const d1 = cross(p3, p4, p1);
  const d2 = cross(p3, p4, p2);
  const d3 = cross(p1, p2, p3);
  const d4 = cross(p1, p2, p4);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0))
    && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

function cross(a: PointTuple, b: PointTuple, point: PointTuple): number {
  return (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]);
}

function findAntiparallelPairs(
  edges: NormalizedBandEdgeSpec[],
  grid: RenderedBandGrid,
  nodeBounds: Map<string, Bounds>,
): { reverseIndices: Set<number>; partnerMap: Map<number, number> } {
  const reverseIndices = new Set<number>();
  const partnerMap = new Map<number, number>();
  const pairIndex = new Map<string, number[]>();

  for (const [index, edge] of edges.entries()) {
    const key = edge.from < edge.to ? `${edge.from}\u0000${edge.to}` : `${edge.to}\u0000${edge.from}`;
    const list = pairIndex.get(key) ?? [];
    list.push(index);
    pairIndex.set(key, list);
  }

  for (const indices of pairIndex.values()) {
    if (indices.length < 2) {
      continue;
    }
    for (let i = 0; i < indices.length; i += 1) {
      for (let j = i + 1; j < indices.length; j += 1) {
        const aIdx = indices[i];
        const bIdx = indices[j];
        const a = edges[aIdx];
        const b = edges[bIdx];
        if (a.from === b.to && a.to === b.from) {
          const reverseIdx = pickReverseEdge(aIdx, bIdx, a, b, grid, nodeBounds);
          const forwardIdx = reverseIdx === aIdx ? bIdx : aIdx;
          reverseIndices.add(reverseIdx);
          partnerMap.set(forwardIdx, reverseIdx);
        }
      }
    }
  }

  return { reverseIndices, partnerMap };
}

function pickReverseEdge(
  aIdx: number,
  bIdx: number,
  a: NormalizedBandEdgeSpec,
  b: NormalizedBandEdgeSpec,
  grid: RenderedBandGrid,
  nodeBounds: Map<string, Bounds>,
): number {
  if (a.kind === "feedback" && b.kind !== "feedback") {
    return aIdx;
  }
  if (b.kind === "feedback" && a.kind !== "feedback") {
    return bIdx;
  }
  const aForward = isForwardGridEdge(a, grid, nodeBounds);
  const bForward = isForwardGridEdge(b, grid, nodeBounds);
  if (aForward && !bForward) {
    return bIdx;
  }
  if (bForward && !aForward) {
    return aIdx;
  }
  return bIdx;
}

function isForwardGridEdge(
  edge: NormalizedBandEdgeSpec,
  grid: RenderedBandGrid,
  nodeBounds: Map<string, Bounds>,
): boolean {
  const fromPos = grid.nodes.get(edge.from);
  const toPos = grid.nodes.get(edge.to);
  if (fromPos && toPos) {
    if (fromPos.band !== toPos.band) return toPos.band > fromPos.band;
    if (fromPos.stageIndex !== toPos.stageIndex) return toPos.stageIndex > fromPos.stageIndex;
    if (fromPos.laneIndex !== toPos.laneIndex) return toPos.laneIndex > fromPos.laneIndex;
    return toPos.cellIndex > fromPos.cellIndex;
  }
  const fb = nodeBounds.get(edge.from);
  const tb = nodeBounds.get(edge.to);
  if (!fb || !tb) return true;
  return tb.centerX !== fb.centerX ? tb.centerX > fb.centerX : tb.centerY > fb.centerY;
}

function hasVerticalBlockerInStage(
  fromId: string,
  toId: string,
  fromPos: BandNodeGridPosition,
  toPos: BandNodeGridPosition,
  context: GridRoutingContext,
): boolean {
  const fb = context.nodeBounds.get(fromId);
  const tb = context.nodeBounds.get(toId);
  if (!fb || !tb) {
    return false;
  }
  const minY = Math.min(fb.bottom, tb.bottom);
  const maxY = Math.max(fb.top, tb.top);
  for (const [id, pos] of context.grid.nodes.entries()) {
    if (id === fromId || id === toId) {
      continue;
    }
    if (pos.band !== fromPos.band || pos.stageIndex !== fromPos.stageIndex) {
      continue;
    }
    const b = context.nodeBounds.get(id);
    if (b && b.top < maxY - EPS && b.bottom > minY + EPS) {
      return true;
    }
  }
  return false;
}

function hasHorizontalBlockerInLane(
  fromId: string,
  toId: string,
  fromPos: BandNodeGridPosition,
  toPos: BandNodeGridPosition,
  context: GridRoutingContext,
): boolean {
  const minStage = Math.min(fromPos.stageIndex, toPos.stageIndex);
  const maxStage = Math.max(fromPos.stageIndex, toPos.stageIndex);
  for (const [id, pos] of context.grid.nodes.entries()) {
    if (id === fromId || id === toId) {
      continue;
    }
    if (
      pos.band === fromPos.band
      && pos.laneIndex === fromPos.laneIndex
      && pos.stageIndex > minStage
      && pos.stageIndex < maxStage
    ) {
      return true;
    }
  }
  return false;
}

function isRightToVerticalElbowClear(
  fromId: string,
  toId: string,
  fromPos: BandNodeGridPosition,
  toPos: BandNodeGridPosition,
  context: GridRoutingContext,
): boolean {
  const goingDown = toPos.laneIndex > fromPos.laneIndex;
  // Target must sit on the edge of its cell facing the source so no cell sibling blocks entry.
  if (goingDown && toPos.cellIndex > 0) {
    return false;
  }
  if (!goingDown && toPos.cellIndex < toPos.cellCount - 1) {
    return false;
  }
  const minLane = Math.min(fromPos.laneIndex, toPos.laneIndex);
  const maxLane = Math.max(fromPos.laneIndex, toPos.laneIndex);
  const fb = context.nodeBounds.get(fromId);
  const tb = context.nodeBounds.get(toId);
  if (!fb || !tb) {
    return false;
  }
  const corner: PointTuple = [tb.centerX, fb.centerY];
  const elbow: PointTuple[] = [
    [fb.right, fb.centerY],
    corner,
    [tb.centerX, goingDown ? tb.top : tb.bottom],
  ];

  for (const [id, pos] of context.grid.nodes.entries()) {
    if (id === fromId || id === toId || pos.band !== fromPos.band) {
      continue;
    }
    if (
      (pos.stageIndex === toPos.stageIndex && pos.laneIndex >= minLane && pos.laneIndex <= maxLane)
      || (pos.laneIndex === fromPos.laneIndex && pos.stageIndex > fromPos.stageIndex && pos.stageIndex <= toPos.stageIndex)
    ) {
      const bounds = context.nodeBounds.get(id);
      if (bounds && polylineIntersectsBounds(elbow, inflateBounds(bounds, CLEARANCE_MARGIN))) {
        return false;
      }
    }
  }
  return true;
}

function chooseVerticalBypassSide(
  fromId: string,
  toId: string,
  fromPos: BandNodeGridPosition,
  toPos: BandNodeGridPosition,
  context: GridRoutingContext,
): "left" | "right" {
  const fb = context.nodeBounds.get(fromId)!;
  const tb = context.nodeBounds.get(toId)!;
  const minY = Math.min(fb.bottom, tb.bottom);
  const maxY = Math.max(fb.top, tb.top);

  // Check edges attached to intermediate nodes strictly between `from` and `to` in this stage.
  const intermediateIds = new Set<string>();
  for (const [id, pos] of context.grid.nodes.entries()) {
    if (id === fromId || id === toId) continue;
    if (pos.band !== fromPos.band || pos.stageIndex !== fromPos.stageIndex) continue;
    const b = context.nodeBounds.get(id);
    if (b && b.top < maxY - EPS && b.bottom > minY + EPS) {
      intermediateIds.add(id);
    }
  }

  let leftBlockers = 0;
  let rightBlockers = 0;
  for (const candidate of context.edges) {
    if (intermediateIds.has(candidate.from) || intermediateIds.has(candidate.to)) {
      const otherId = intermediateIds.has(candidate.from) ? candidate.to : candidate.from;
      const otherPos = context.grid.nodes.get(otherId);
      if (!otherPos || otherPos.band !== fromPos.band) continue;
      if (otherPos.stageIndex > fromPos.stageIndex) rightBlockers += 1;
      if (otherPos.stageIndex < fromPos.stageIndex) leftBlockers += 1;
    }
  }

  if (rightBlockers !== leftBlockers) {
    return rightBlockers < leftBlockers ? "right" : "left";
  }

  // Tie-break: prefer right (open reading direction), unless right neighbor cells are occupied
  // and left neighbor cells are empty.
  const bandGrid = context.grid.bands[fromPos.band];
  if (bandGrid && fromPos.stageIndex === bandGrid.stageColumns.length - 1) {
    return "right";
  }
  return "right";
}

function chooseHorizontalLoopSide(
  fromPos: BandNodeGridPosition,
  toPos: BandNodeGridPosition,
): "top" | "bottom" {
  const hasBelow = fromPos.cellIndex < fromPos.cellCount - 1 || toPos.cellIndex < toPos.cellCount - 1;
  const hasAbove = fromPos.cellIndex > 0 || toPos.cellIndex > 0;
  if (hasBelow && !hasAbove) {
    return "top";
  }
  return "bottom";
}

function portOrderKey(self: Bounds, opp: Bounds, side: ConnectionSide): number {
  switch (side) {
    case "right": {
      const dy = opp.centerY - self.centerY;
      if (opp.centerX <= self.right + EPS && Math.abs(dy) > EPS) {
        // Vertical corridor nesting: closer targets take outermost slots beyond ±π/2
        // so farther outer tracks wrap cleanly around them while staying ordered relative to horizontal neighbors.
        return dy < 0
          ? -Math.PI / 2 - 1 / (1 + Math.abs(dy))
          : Math.PI / 2 + 1 / (1 + Math.abs(dy));
      }
      const outward = Math.max(24, opp.centerX - self.right);
      return Math.atan2(dy, outward);
    }
    case "left": {
      const dy = opp.centerY - self.centerY;
      if (opp.centerX >= self.left - EPS && Math.abs(dy) > EPS) {
        return dy < 0
          ? -Math.PI / 2 - 1 / (1 + Math.abs(dy))
          : Math.PI / 2 + 1 / (1 + Math.abs(dy));
      }
      const outward = Math.max(24, self.left - opp.centerX);
      return Math.atan2(dy, outward);
    }
    case "bottom": {
      const outward = Math.max(24, opp.centerY - self.bottom);
      return Math.atan2(opp.centerX - self.centerX, outward);
    }
    case "top": {
      const outward = Math.max(24, self.top - opp.centerY);
      return Math.atan2(opp.centerX - self.centerX, outward);
    }
  }
}

function routingPriority(
  edge: NormalizedBandEdgeSpec,
  sides: SelectedGridSides,
  grid: RenderedBandGrid,
): number {
  const fromPos = grid.nodes.get(edge.from);
  const toPos = grid.nodes.get(edge.to);
  const dist = fromPos && toPos
    ? Math.abs(toPos.band - fromPos.band) * 100
      + Math.abs(toPos.stageIndex - fromPos.stageIndex) * 4
      + Math.abs(toPos.laneIndex - fromPos.laneIndex) * 2
      + Math.abs(toPos.cellIndex - fromPos.cellIndex)
    : 50;

  if (sides.isAntiparallelReverse || edge.kind === "feedback") {
    return 2000 + dist;
  }
  if (sides.isSameStageBypass || sides.isSideLoop) {
    return 1000 + dist;
  }
  return dist;
}

function preferredVerticalGutters(
  stageIndex: number,
  side: ConnectionSide,
  bandGrid: BandGridGeometry,
): number[] {
  const gutters = bandGrid.stageGutters;
  if (gutters.length === 0) {
    return [];
  }
  const preferredIdx = side === "left" ? stageIndex : stageIndex + 1;
  const clamped = Math.max(0, Math.min(gutters.length - 1, preferredIdx));
  const result = [gutters[clamped]];
  for (let delta = 1; delta < gutters.length; delta += 1) {
    if (clamped + delta < gutters.length) result.push(gutters[clamped + delta]);
    if (clamped - delta >= 0) result.push(gutters[clamped - delta]);
  }
  return result;
}

/**
 * Expand preferred cross-band vertical gutters into bounded parallel X tracks so
 * multiple cross-band and antiparallel runs never collapse onto the same vertical line.
 */
function crossBandVerticalTracks(
  stageIndex: number,
  side: ConnectionSide,
  bandGrid: BandGridGeometry,
): number[] {
  const gutters = bandGrid.stageGutters;
  if (gutters.length === 0) {
    return [];
  }
  const baseGutters = preferredVerticalGutters(stageIndex, side, bandGrid).slice(0, 2);
  const lastIdx = gutters.length - 1;
  const tracks: number[] = [];
  for (const baseX of baseGutters) {
    const idx = gutters.indexOf(baseX);
    const offsets: readonly number[] = idx === lastIdx
      ? CROSS_BAND_RIGHT_TRACK_OFFSETS
      : idx === 0
        ? CROSS_BAND_LEFT_TRACK_OFFSETS
        : VERTICAL_TRACK_OFFSETS;
    for (const offset of offsets) {
      tracks.push(baseX + offset);
    }
  }
  return uniqueNumbers(tracks);
}

function uniqueNumbers(values: number[]): number[] {
  const result: number[] = [];
  for (const value of values) {
    if (!result.some((existing) => Math.abs(existing - value) < EPS)) {
      result.push(value);
    }
  }
  return result;
}

function orderedVerticalLoopGutters(
  fromPos: BandNodeGridPosition | undefined,
  toPos: BandNodeGridPosition | undefined,
  side: "left" | "right",
  bandGrid: BandGridGeometry,
): number[] {
  const gutters = bandGrid.stageGutters;
  if (gutters.length === 0) {
    return [];
  }
  const result: number[] = [];
  if (side === "right") {
    const maxStage = Math.max(fromPos?.stageIndex ?? 0, toPos?.stageIndex ?? 0);
    for (let i = maxStage + 1; i < gutters.length; i += 1) {
      result.push(gutters[i]);
    }
    result.push(bandGrid.bounds.right + 28);
  } else {
    const minStage = Math.min(fromPos?.stageIndex ?? 0, toPos?.stageIndex ?? 0);
    for (let i = minStage; i >= 0; i -= 1) {
      result.push(gutters[i]);
    }
    result.push(bandGrid.bounds.left - 24);
  }
  return result;
}

function orderedHorizontalLoopGutters(
  fromPos: BandNodeGridPosition | undefined,
  toPos: BandNodeGridPosition | undefined,
  side: "top" | "bottom",
  bandGrid: BandGridGeometry,
): number[] {
  const gutters = bandGrid.laneGutters;
  if (gutters.length === 0) {
    return [];
  }
  const result: number[] = [];
  if (side === "bottom") {
    const maxLane = Math.max(fromPos?.laneIndex ?? 0, toPos?.laneIndex ?? 0);
    for (let i = maxLane + 1; i < gutters.length; i += 1) {
      result.push(gutters[i]);
    }
    result.push(bandGrid.bounds.bottom + 28);
  } else {
    const minLane = Math.min(fromPos?.laneIndex ?? 0, toPos?.laneIndex ?? 0);
    for (let i = minLane; i >= 0; i -= 1) {
      result.push(gutters[i]);
    }
    result.push(bandGrid.bounds.top - 16);
  }
  return result;
}

function orderedLaneGuttersNear(targetY: number, bandGrid: BandGridGeometry): number[] {
  return [...bandGrid.laneGutters].sort((a, b) => Math.abs(a - targetY) - Math.abs(b - targetY));
}

function adjacentLaneGutter(laneIndex: number, side: ConnectionSide, bandGrid: BandGridGeometry): number {
  const gutters = bandGrid.laneGutters;
  if (gutters.length === 0) {
    return side === "top" ? bandGrid.bounds.top : bandGrid.bounds.bottom;
  }
  const idx = side === "top" ? laneIndex : laneIndex + 1;
  return gutters[Math.max(0, Math.min(gutters.length - 1, idx))];
}

function isOppositeSide(a: ConnectionSide, b: ConnectionSide): boolean {
  return (a === "left" && b === "right")
    || (a === "right" && b === "left")
    || (a === "top" && b === "bottom")
    || (a === "bottom" && b === "top");
}

function isForwardAxis(start: PointTuple, end: PointTuple, fromSide: ConnectionSide): boolean {
  switch (fromSide) {
    case "right":
      return end[0] > start[0] + EPS;
    case "left":
      return end[0] < start[0] - EPS;
    case "bottom":
      return end[1] > start[1] + EPS;
    case "top":
      return end[1] < start[1] - EPS;
  }
}

function isOutwardX(originX: number, targetX: number, side: ConnectionSide): boolean {
  if (side === "right") return targetX >= originX + MIN_STUB;
  if (side === "left") return targetX <= originX - MIN_STUB;
  return true;
}

function isOutwardY(originY: number, targetY: number, side: ConnectionSide): boolean {
  if (side === "bottom") return targetY >= originY + MIN_STUB;
  if (side === "top") return targetY <= originY - MIN_STUB;
  return true;
}

function isOutwardStep(start: PointTuple, next: PointTuple, side: ConnectionSide): boolean {
  switch (side) {
    case "right":
      return next[0] > start[0] + 4;
    case "left":
      return next[0] < start[0] - 4;
    case "bottom":
      return next[1] > start[1] + 4;
    case "top":
      return next[1] < start[1] - 4;
  }
}

function isInwardStep(prev: PointTuple, end: PointTuple, toSide: ConnectionSide): boolean {
  switch (toSide) {
    case "left":
      return prev[0] < end[0] - 4;
    case "right":
      return prev[0] > end[0] + 4;
    case "top":
      return prev[1] < end[1] - 4;
    case "bottom":
      return prev[1] > end[1] + 4;
  }
}

function attachNativeBindings(
  arrow: ElementLike,
  sourceFrame: ElementLike,
  targetFrame: ElementLike,
  points: PointTuple[],
): void {
  const startBinding = buildFixedPointBinding(sourceFrame, points[0]);
  const endBinding = buildFixedPointBinding(targetFrame, points[points.length - 1]);
  arrow.startBinding = startBinding;
  arrow.endBinding = endBinding;
  const arrowId = String(arrow.id);
  const targets = sourceFrame === targetFrame ? [sourceFrame] : [sourceFrame, targetFrame];
  for (const target of targets) {
    const existing = Array.isArray(target.boundElements) ? [...target.boundElements] : [];
    const alreadyBound = existing.some(
      (entry) =>
        typeof entry === "object"
        && entry !== null
        && (entry as Record<string, unknown>).id === arrowId
        && (entry as Record<string, unknown>).type === "arrow",
    );
    target.boundElements = alreadyBound ? existing : [...existing, { id: arrowId, type: "arrow" }];
  }
}

function buildFixedPointBinding(target: ElementLike, endpoint: PointTuple): NativeFixedPointBinding {
  const x = Number(target.x);
  const y = Number(target.y);
  const width = Number(target.width);
  const height = Number(target.height);
  const rx = width > 0 ? Math.min(1, Math.max(0, (endpoint[0] - x) / width)) : 0.5;
  const ry = height > 0 ? Math.min(1, Math.max(0, (endpoint[1] - y) / height)) : 0.5;
  return {
    elementId: String(target.id),
    fixedPoint: [normalizeFixedPointRatio(rx), normalizeFixedPointRatio(ry)],
    mode: "inside",
  };
}

function normalizeFixedPointRatio(ratio: number): number {
  return Math.abs(ratio - 0.5) < FIXED_POINT_MIDPOINT_EPSILON ? 0.5001 : ratio;
}

function placeEdgeLabel(
  scene: Scene,
  text: string,
  points: PointTuple[],
  fromSide: ConnectionSide,
  toSide: ConnectionSide,
  isSideLoop: boolean,
  antiparallelLoopSide: ConnectionSide | undefined,
  color: string,
): ElementLike {
  const metrics = scene.textMetrics === "approximate" ? undefined : scene.textMetrics;
  const natural = measureText(text, { size: EDGE_LABEL_SIZE, metrics });
  const width = Math.min(EDGE_LABEL_WIDTH, Math.max(36, Math.ceil(natural.width) + 8));
  const height = measureText(text, { size: EDGE_LABEL_SIZE, width, metrics }).height;

  // For same-side U-loops (4-point [p0, p1, p2, p3]), pin the label to the outer run (p1 -> p2)
  // so it always stays separated from the forward edge's label.
  if (isSideLoop && fromSide === toSide && points.length >= 4) {
    const p1 = points[1];
    const p2 = points[2];
    const midX = (p1[0] + p2[0]) / 2;
    const midY = (p1[1] + p2[1]) / 2;
    if (fromSide === "right") {
      return scene.text(p1[0] + LABEL_PAD, midY - height / 2, text, {
        size: EDGE_LABEL_SIZE,
        color,
        width,
        align: "left",
      });
    }
    if (fromSide === "left") {
      return scene.text(p1[0] - width - LABEL_PAD, midY - height / 2, text, {
        size: EDGE_LABEL_SIZE,
        color,
        width,
        align: "right",
      });
    }
    if (fromSide === "bottom") {
      return scene.text(midX - width / 2, p1[1] + LABEL_PAD, text, {
        size: EDGE_LABEL_SIZE,
        color,
        width,
        align: "center",
      });
    }
    return scene.text(midX - width / 2, p1[1] - height - LABEL_PAD, text, {
      size: EDGE_LABEL_SIZE,
      color,
      width,
      align: "center",
    });
  }

  // Otherwise place on the longest segment.
  let bestStart = points[0];
  let bestEnd = points[1];
  let bestLen = -1;
  for (let i = 0; i < points.length - 1; i += 1) {
    const len = Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1]);
    if (len > bestLen) {
      bestLen = len;
      bestStart = points[i];
      bestEnd = points[i + 1];
    }
  }

  const midX = (bestStart[0] + bestEnd[0]) / 2;
  const midY = (bestStart[1] + bestEnd[1]) / 2;
  const horizontal = Math.abs(bestEnd[1] - bestStart[1]) <= Math.abs(bestEnd[0] - bestStart[0]);

  if (horizontal) {
    const y = antiparallelLoopSide === "top" ? midY + 4 : midY - height - 4;
    return scene.text(midX - width / 2, y, text, {
      size: EDGE_LABEL_SIZE,
      color,
      width,
      align: "center",
    });
  }

  // Vertical segment: if an antiparallel reverse loop sits on the right, place the forward
  // label on the left of the arrow (and vice versa) for generous separation.
  if (antiparallelLoopSide === "right") {
    return scene.text(midX - width - LABEL_PAD, midY - height / 2, text, {
      size: EDGE_LABEL_SIZE,
      color,
      width,
      align: "right",
    });
  }
  return scene.text(midX + LABEL_PAD, midY - height / 2, text, {
    size: EDGE_LABEL_SIZE,
    color,
    width,
    align: "left",
  });
}

/** S7: kind is semantics; the stroke only makes the semantics visible. */
function edgeStyle(
  kind: BandEdgeKind,
  palette: ResolvedPalette,
): { color: string; strokeWidth: number; dashed: boolean } {
  switch (kind) {
    case "provenance":
      return { color: palette.swimlane.neutral, strokeWidth: 1, dashed: true };
    case "feedback":
      return { color: palette.swimlane.accent, strokeWidth: 2, dashed: true };
    default:
      return { color: palette.swimlane.primary, strokeWidth: 2, dashed: false };
  }
}

/**
 * E6: confine fallback search to the bands the edge actually touches.
 */
function routeBoundsFor(
  from: string,
  to: string,
  bandOf: Map<string, number>,
  bandBounds: Map<number, Bounds>,
): Bounds | undefined {
  const first = bandBounds.get(bandOf.get(from) ?? -1);
  const second = bandBounds.get(bandOf.get(to) ?? -1);
  if (!first || !second) {
    return undefined;
  }
  const union = boundsFor([boundsElement(first), boundsElement(second)]);
  return new Bounds(
    union.x - ROUTE_BOUNDS_PADDING,
    union.y - ROUTE_BOUNDS_PADDING,
    union.width + ROUTE_BOUNDS_PADDING * 2,
    union.height + ROUTE_BOUNDS_PADDING * 2,
  );
}

function boundsElement(bounds: Bounds): ElementLike {
  return { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height };
}

function inset(bounds: Bounds, padding: number): Bounds {
  return new Bounds(
    bounds.x + padding,
    bounds.y + padding,
    Math.max(1, bounds.width - padding * 2),
    Math.max(1, bounds.height - padding * 2),
  );
}
