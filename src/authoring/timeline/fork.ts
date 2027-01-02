import {
  Bounds,
  PlacedBlock,
  REFRESH_BLOCK_BOUNDS,
  TRANSLATE_BLOCK,
  boundsFor,
  elementBounds,
  type ElementLike,
  type PointTuple,
} from "../bounds.js";
import type { Scene } from "../scene.js";
import { drawBranchCurve, refreshCurvePoints } from "./curve.js";
import { bindTimelineNode, occupiedEdgeIds } from "./metadata.js";
import {
  FORK_ROW_DOT_RADIUS,
  ROW_ANCHOR_RIGHT_PAD,
  rowAnchor,
  TIMELINE_LINE_WIDTH,
  TimelineDotBlock,
  buildDotVisuals,
  computeDotLayout,
  resolveTimelineColor,
  validatePoint,
  type DotLayout,
} from "./nodes.js";
import type {
  BranchCurveResult,
  DotNodeOptions,
  DotNodeResult,
  Footprint,
  ForkListItem,
  ForkListOptions,
  ForkListResult,
  TimelinePort,
} from "./types.js";

const MIN_ROW_STEP = 26;
const ROW_VERTICAL_GAP = 8;
const LADDER_STEP_X = 18;
const LEFT_SPINE_GAP = 14;
const RIGHT_SPINE_GAP = 14;
const OUTSIDE_STUB = 10;
const SPINE_CORNER_RADIUS = 8;
const COORD_EPS = 1e-6;

interface RowPlan {
  item: ForkListItem;
  rowOpts: DotNodeOptions;
  dotLayout: DotLayout;
  /** Offset relative to fork origin [0, 0]. */
  dotX: number;
  rowY: number;
  hasRowRect: boolean;
  anchorLeft: number;
  anchorRight: number;
  anchorHalfHeight: number;
  outgoing: boolean;
}

interface ForkLayout {
  style: "list" | "ladder";
  inline: boolean;
  color: string;
  rows: RowPlan[];
  leftSpineX: number;
  outsideEntryX: number;
  entryY: number;
  hasOutgoing: boolean;
  rightSpineX: number;
  outsideExitX: number;
  exitY: number;
  footprint: Footprint;
}

function validateForkInputs(items: readonly ForkListItem[], opts: ForkListOptions): "list" | "ladder" {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("forkList requires a non-empty array of items.");
  }
  const style = opts.style ?? "list";
  if (style !== "list" && style !== "ladder") {
    throw new Error(`forkList received unsupported style '${String(style)}'.`);
  }
  const seen = new Set<string>();
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    if (!item || typeof item.id !== "string" || item.id.trim().length === 0) {
      throw new Error(`forkList item at index ${index} requires a non-empty string id.`);
    }
    if (seen.has(item.id)) {
      throw new Error(`forkList received duplicate item id '${item.id}'.`);
    }
    seen.add(item.id);
  }
  return style;
}

function computeForkLayout(
  scene: Scene,
  items: readonly ForkListItem[],
  opts: ForkListOptions = {},
): ForkLayout {
  const style = validateForkInputs(items, opts);
  const inline = Boolean(opts.inline);
  const groupColor = resolveTimelineColor(opts.color, items[0]?.kind);

  const initialLayouts = items.map((item) => {
    const rowOpts: DotNodeOptions = {
      ...item,
      color: item.color ?? opts.color,
      labelPlacement: "right",
    };
    return { item, rowOpts, dotLayout: computeDotLayout(scene, rowOpts, FORK_ROW_DOT_RADIUS) };
  });

  // In a vertical list, align all row labels to a common left edge even if one row carries a halo or merge ring.
  const sharedListLabelLeft = style === "list"
    ? Math.max(0, ...initialLayouts.map((entry) => entry.dotLayout.labelBounds?.left ?? 0))
    : 0;

  const rowLayouts = initialLayouts.map(({ item, rowOpts, dotLayout }) => {
    const alignedLayout = dotLayout.labelBounds && dotLayout.labelBounds.left < sharedListLabelLeft
      ? computeDotLayout(scene, rowOpts, FORK_ROW_DOT_RADIUS, sharedListLabelLeft)
      : dotLayout;
    const hasRowRect = Boolean(alignedLayout.labelBounds || alignedLayout.deadEnd);
    const anchorHalfHeight = hasRowRect
      ? Math.max(alignedLayout.radius + 2, alignedLayout.footprint.above, alignedLayout.footprint.below)
      : alignedLayout.radius;
    return { item, rowOpts, dotLayout: alignedLayout, hasRowRect, anchorHalfHeight };
  });

  // Compute vertical positions without overlaps even when rows carry sublabels or halos.
  const rawY: number[] = [0];
  for (let i = 1; i < rowLayouts.length; i += 1) {
    const prev = rowLayouts[i - 1];
    const curr = rowLayouts[i];
    const prevBelow = Math.max(prev.anchorHalfHeight, prev.dotLayout.footprint.below);
    const currAbove = Math.max(curr.anchorHalfHeight, curr.dotLayout.footprint.above);
    const step = Math.max(MIN_ROW_STEP, prevBelow + currAbove + ROW_VERTICAL_GAP);
    rawY.push(rawY[i - 1] + step);
  }
  const yOffset = inline ? 0 : (rawY[0] + rawY[rawY.length - 1]) / 2;

  // Compute horizontal positions (aligned for list, stepped right for ladder).
  const dotXs: number[] = [0];
  for (let i = 1; i < rowLayouts.length; i += 1) {
    if (style === "ladder") {
      const nextR = rowLayouts[i].dotLayout.radius;
      const stepX = Math.max(LADDER_STEP_X, nextR + 12);
      dotXs.push(dotXs[i - 1] + stepX);
    } else {
      dotXs.push(0);
    }
  }

  const rows: RowPlan[] = rowLayouts.map((entry, index) => {
    const dotX = dotXs[index];
    const rowY = rawY[index] - yOffset;
    const { dotLayout, hasRowRect, anchorHalfHeight, item, rowOpts } = entry;
    const anchorLeft = dotX - dotLayout.radius;
    const anchorRight = hasRowRect
      ? dotX + Math.max(dotLayout.footprint.right, dotLayout.labelBounds?.right ?? dotLayout.radius) + ROW_ANCHOR_RIGHT_PAD
      : dotX + dotLayout.radius;
    return {
      item,
      rowOpts,
      dotLayout,
      dotX,
      rowY,
      hasRowRect,
      anchorLeft,
      anchorRight,
      anchorHalfHeight,
      outgoing: Boolean(item.outgoing),
    };
  });

  const maxDotLeft = Math.max(...rows.map((row) => row.dotLayout.radius));
  const leftSpineX = -maxDotLeft - LEFT_SPINE_GAP;
  const outsideEntryX = leftSpineX - OUTSIDE_STUB;
  const entryY = style === "list" ? (inline ? rows[0].rowY : 0) : rows[0].rowY;

  const maxAnchorRight = Math.max(...rows.map((row) => row.anchorRight));
  const outgoingRows = rows.filter((row) => row.outgoing);
  const hasOutgoing = outgoingRows.length > 0;
  const rightSpineX = maxAnchorRight + RIGHT_SPINE_GAP;
  const outsideExitX = rightSpineX + OUTSIDE_STUB;

  let exitY: number;
  if (outgoingRows.length === 1) {
    exitY = outgoingRows[0].rowY;
  } else if (outgoingRows.length >= 2) {
    const topOutY = Math.min(...outgoingRows.map((row) => row.rowY));
    const botOutY = Math.max(...outgoingRows.map((row) => row.rowY));
    exitY = inline && topOutY <= COORD_EPS && botOutY >= -COORD_EPS
      ? 0
      : (topOutY + botOutY) / 2;
  } else {
    exitY = style === "ladder" ? rows[rows.length - 1].rowY : entryY;
  }

  const minRowLeft = Math.min(...rows.map((row) => row.dotX - row.dotLayout.footprint.left));
  const minX = style === "list" ? Math.min(outsideEntryX, minRowLeft) : minRowLeft;
  const maxRowRight = Math.max(...rows.map((row) => Math.max(row.anchorRight, row.dotX + row.dotLayout.footprint.right)));
  const maxX = hasOutgoing ? Math.max(outsideExitX, maxRowRight) : maxRowRight;
  const minY = Math.min(...rows.map((row) => row.rowY - Math.max(row.anchorHalfHeight, row.dotLayout.footprint.above)));
  const maxY = Math.max(...rows.map((row) => row.rowY + Math.max(row.anchorHalfHeight, row.dotLayout.footprint.below)));

  return {
    style,
    inline,
    color: groupColor,
    rows,
    leftSpineX,
    outsideEntryX,
    entryY,
    hasOutgoing,
    rightSpineX,
    outsideExitX,
    exitY,
    footprint: {
      left: Math.max(0, -minX),
      right: Math.max(0, maxX),
      above: Math.max(0, -minY),
      below: Math.max(0, maxY),
    },
  };
}

function drawCombSpine(
  scene: Scene,
  side: "left" | "right",
  spineX: number,
  outsideX: number,
  joinY: number,
  contacts: readonly { x: number; y: number }[],
  color: string,
): ElementLike[] {
  if (contacts.length === 0) return [];
  const lineOpts = {
    color,
    strokeWidth: TIMELINE_LINE_WIDTH,
    roughness: 0,
  };
  const straightOpts = {
    ...lineOpts,
    roundness: null,
  };
  const roundedOpts = {
    ...lineOpts,
    cornerRadius: SPINE_CORNER_RADIUS,
  };
  const lines: ElementLike[] = [];

  if (contacts.length === 1) {
    const contact = contacts[0];
    if (Math.abs(contact.y - joinY) <= COORD_EPS) {
      lines.push(scene.line([[outsideX, joinY], [contact.x, contact.y]], straightOpts));
    } else {
      lines.push(scene.line([[outsideX, joinY], [spineX, joinY], [spineX, contact.y], [contact.x, contact.y]], roundedOpts));
    }
    return lines;
  }

  const ordered = [...contacts].sort((a, b) => a.y - b.y);
  const top = ordered[0];
  const bottom = ordered[ordered.length - 1];

  // Outer stub connecting outside entry/exit to the vertical spine.
  lines.push(
    side === "left"
      ? scene.line([[outsideX, joinY], [spineX, joinY]], straightOpts)
      : scene.line([[spineX, joinY], [outsideX, joinY]], straightOpts),
  );

  // Decompose the vertical spine into three disjoint intervals: [top, topBreak], [topBreak, botBreak], [botBreak, bottom].
  const topBreakY = Math.min(joinY, ordered[1].y);
  const botBreakY = Math.max(joinY, ordered[ordered.length - 2].y);

  if (top.y < topBreakY - COORD_EPS) {
    lines.push(
      side === "left"
        ? scene.line([[spineX, topBreakY], [spineX, top.y], [top.x, top.y]], roundedOpts)
        : scene.line([[top.x, top.y], [spineX, top.y], [spineX, topBreakY]], roundedOpts),
    );
  } else {
    lines.push(scene.line([[spineX, top.y], [top.x, top.y]], straightOpts));
  }

  if (botBreakY > topBreakY + COORD_EPS) {
    lines.push(scene.line([[spineX, topBreakY], [spineX, botBreakY]], straightOpts));
  }

  if (bottom.y > botBreakY + COORD_EPS) {
    lines.push(
      side === "left"
        ? scene.line([[spineX, botBreakY], [spineX, bottom.y], [bottom.x, bottom.y]], roundedOpts)
        : scene.line([[bottom.x, bottom.y], [spineX, bottom.y], [spineX, botBreakY]], roundedOpts),
    );
  } else {
    lines.push(scene.line([[spineX, bottom.y], [bottom.x, bottom.y]], straightOpts));
  }

  for (let i = 1; i < ordered.length - 1; i += 1) {
    const mid = ordered[i];
    lines.push(scene.line([[spineX, mid.y], [mid.x, mid.y]], straightOpts));
  }

  return lines;
}

class TimelineForkBlock extends PlacedBlock {
  constructor(
    elements: ElementLike[],
    bounds: Bounds,
    private readonly entryPoint: PointTuple,
    private readonly exitPoint: PointTuple,
    private readonly rowBlocks: TimelineDotBlock[],
    private readonly ladderEdges: BranchCurveResult[],
  ) {
    super(elements, bounds);
  }

  translated(dx: number, dy: number): this {
    super.translated(dx, dy);
    this.entryPoint[0] += dx;
    this.entryPoint[1] += dy;
    this.exitPoint[0] += dx;
    this.exitPoint[1] += dy;
    for (const row of this.rowBlocks) {
      row.shiftMetadata(dx, dy);
    }
    for (const edge of this.ladderEdges) {
      edge.points = edge.points.map(([px, py]) => [px + dx, py + dy]);
    }
    return this;
  }

  [TRANSLATE_BLOCK](dx: number, dy: number): this {
    return this.translated(dx, dy);
  }

  [REFRESH_BLOCK_BOUNDS](): void {
    super[REFRESH_BLOCK_BOUNDS]();
    const firstRow = this.rowBlocks[0];
    if (firstRow) {
      const dotBox = elementBounds(firstRow.dot);
      const dx = dotBox.centerX - firstRow.center[0];
      const dy = dotBox.centerY - firstRow.center[1];
      if (dx !== 0 || dy !== 0) {
        this.entryPoint[0] += dx;
        this.entryPoint[1] += dy;
        this.exitPoint[0] += dx;
        this.exitPoint[1] += dy;
      }
    }
    for (const row of this.rowBlocks) {
      row[REFRESH_BLOCK_BOUNDS]();
    }
    for (const edge of this.ladderEdges) {
      refreshCurvePoints(edge);
    }
  }
}

export function measureForkList(
  scene: Scene,
  items: readonly ForkListItem[],
  opts: ForkListOptions = {},
): Footprint {
  return computeForkLayout(scene, items, opts).footprint;
}

export function forkList(
  scene: Scene,
  at: PointTuple,
  items: readonly ForkListItem[],
  opts: ForkListOptions = {},
): ForkListResult {
  return buildForkList(scene, at, items, opts);
}

/** Internal entry point allowing timelineTree to share its single-operation occupied edge set. */
export function buildForkList(
  scene: Scene,
  at: PointTuple,
  items: readonly ForkListItem[],
  opts: ForkListOptions = {},
  occupiedEdges?: Set<string>,
): ForkListResult {
  validatePoint("forkList", at);
  const [originX, originY] = at;
  const plan = computeForkLayout(scene, items, opts);
  const takenEdges = plan.style === "ladder" && plan.rows.length > 1
    ? (occupiedEdges ?? occupiedEdgeIds(scene))
    : undefined;
  const connected = Boolean(opts.connected);

  const leftSpineX = originX + plan.leftSpineX;
  const outsideEntryX = originX + plan.outsideEntryX;
  const entryY = originY + plan.entryY;
  const rightSpineX = originX + plan.rightSpineX;
  const outsideExitX = originX + plan.outsideExitX;
  const exitY = originY + plan.exitY;

  const allElements: ElementLike[] = [];

  // In standalone mode, draw decorative shared spines behind the row dots.
  if (!connected) {
    if (plan.style === "list") {
      const leftContacts = plan.rows.map((row) => ({
        x: originX + row.anchorLeft,
        y: originY + row.rowY,
      }));
      allElements.push(...drawCombSpine(scene, "left", leftSpineX, outsideEntryX, entryY, leftContacts, plan.color));
    }
    if (plan.hasOutgoing) {
      const rightContacts = plan.rows
        .filter((row) => row.outgoing)
        .map((row) => ({
          x: originX + row.anchorRight,
          y: originY + row.rowY,
        }));
      allElements.push(...drawCombSpine(scene, "right", rightSpineX, outsideExitX, exitY, rightContacts, plan.color));
    }
  }

  const itemMap: Record<string, DotNodeResult> = Object.create(null);
  const rowBlocks: TimelineDotBlock[] = [];

  for (const row of plan.rows) {
    const cx = originX + row.dotX;
    const cy = originY + row.rowY;
    const visuals = buildDotVisuals(scene, [cx, cy], row.dotLayout);
    const rowElements = [...visuals.elements];

    let bindingTarget: ElementLike = visuals.dot;
    if (row.hasRowRect) {
      const anchorLeft = originX + row.anchorLeft;
      const anchorRight = originX + row.anchorRight;
      const anchorRect = rowAnchor(scene, anchorLeft, anchorRight, cy, row.anchorHalfHeight);
      rowElements.push(anchorRect);
      bindingTarget = anchorRect;
    }

    scene.group(rowElements);
    allElements.push(...rowElements);

    const targetBox = elementBounds(bindingTarget);
    const anchor = new PlacedBlock([bindingTarget], targetBox).withBindingTarget(bindingTarget);

    let entryVia: PointTuple[] | undefined;
    if (plan.style === "list") {
      entryVia = Math.abs(cy - entryY) <= COORD_EPS
        ? [[outsideEntryX, entryY]]
        : [[leftSpineX, cy], [leftSpineX, entryY], [outsideEntryX, entryY]];
    }

    let exitVia: PointTuple[] | undefined;
    if (row.outgoing) {
      exitVia = Math.abs(cy - exitY) <= COORD_EPS
        ? [[outsideExitX, exitY]]
        : [[rightSpineX, cy], [rightSpineX, exitY], [outsideExitX, exitY]];
    }

    const entry: TimelinePort = {
      point: [targetBox.left, cy],
      anchor,
      ...(entryVia ? { via: entryVia } : {}),
      id: row.item.id,
    };
    const exit: TimelinePort = {
      point: [targetBox.right, cy],
      anchor,
      ...(exitVia ? { via: exitVia } : {}),
      id: row.item.id,
    };

    const rowBlock = new TimelineDotBlock(rowElements, boundsFor(rowElements), {
      center: [cx, cy],
      entry,
      exit,
      dot: visuals.dot,
      bindingTarget,
      labelBounds: visuals.labelBounds,
    });
    bindTimelineNode(rowBlock, row.rowOpts);

    itemMap[row.item.id] = rowBlock;
    rowBlocks.push(rowBlock);
  }

  // Ladders emit native bound staircase elbows from each step to the next.
  const edges: BranchCurveResult[] = [];
  if (plan.style === "ladder" && rowBlocks.length > 1) {
    for (let i = 0; i < rowBlocks.length - 1; i += 1) {
      const prev = rowBlocks[i];
      const next = rowBlocks[i + 1];
      const prevRow = plan.rows[i];
      const nextRow = plan.rows[i + 1];
      // A second line of text makes the row taller, but the stem still starts beside the dot.
      const stemY = Math.min(prev.exit.anchor.bounds.bottom, prev.center[1] + prevRow.dotLayout.glyphRadius + 2);
      const fromPort: TimelinePort = {
        point: [prev.center[0], stemY],
        anchor: prev.exit.anchor,
        id: prevRow.item.id,
      };
      const toPort: TimelinePort = {
        point: [next.entry.point[0], next.entry.point[1]],
        anchor: next.entry.anchor,
        id: nextRow.item.id,
      };
      const edge = drawBranchCurve(scene, fromPort, toPort, {
        via: [[prev.center[0], next.center[1]]],
        color: nextRow.dotLayout.color,
        status: nextRow.item.status,
      }, takenEdges);
      edges.push(edge);
      allElements.push(edge.arrow);
    }
  }

  const entryPoint: PointTuple = plan.style === "list"
    ? [outsideEntryX, entryY]
    : [rowBlocks[0].entry.point[0], rowBlocks[0].entry.point[1]];
  const exitPoint: PointTuple = plan.hasOutgoing
    ? [outsideExitX, exitY]
    : [originX + Math.max(...plan.rows.map((row) => row.anchorRight)), exitY];

  const block = new TimelineForkBlock(
    allElements,
    boundsFor(allElements),
    entryPoint,
    exitPoint,
    rowBlocks,
    edges,
  );

  return {
    block,
    entry: entryPoint,
    exit: exitPoint,
    items: itemMap,
    edges,
  };
}
