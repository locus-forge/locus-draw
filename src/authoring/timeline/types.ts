import type { Bounds, ElementLike, PlacedBlock, PointTuple } from "../bounds.js";
import type { LegendItem } from "../primitives.js";

export type TimelineStatus = "accepted" | "done" | "active" | "inconclusive" | "killed" | "planned";

export interface DotNodeOptions {
  id?: string;
  title?: string;
  label?: string;
  sublabel?: string;
  code?: string;
  kind?: string;
  status?: TimelineStatus;
  branch?: string;
  summary?: string;
  details?: string;
  tags?: readonly string[];
  links?: readonly { label: string; href: string }[];
  color?: string;
  radius?: number;
  merge?: boolean;
  deadEnd?: boolean;
  labelPlacement?: "above" | "below" | "right";
}

/** The point on the native target and optional bends leading out to a shared spine. */
export interface TimelinePort {
  point: PointTuple;
  anchor: PlacedBlock;
  via?: PointTuple[];
  id?: string;
}

export interface DotNodeResult extends PlacedBlock {
  center: PointTuple;
  entry: TimelinePort;
  exit: TimelinePort;
  dot: ElementLike;
  labelBounds?: Bounds;
}

export interface ForkListItem extends DotNodeOptions {
  id: string;
  outgoing?: boolean;
}

export interface ForkListOptions {
  style?: "list" | "ladder";
  inline?: boolean;
  color?: string;
  /** Supply stems through the individual ports when drawing bound external curves. */
  connected?: boolean;
}

export interface ForkListResult {
  block: PlacedBlock;
  entry: PointTuple;
  exit: PointTuple;
  items: Record<string, DotNodeResult>;
  edges: BranchCurveResult[];
}

export type BranchCurveEndpoint = DotNodeResult | TimelinePort | PointTuple;

export interface BranchCurveOptions {
  kind?: "fork" | "merge" | "straight" | "corridor";
  color?: string;
  status?: TimelineStatus;
  corridorY?: number;
  /** Scene-space waypoints between the ports, rounded at turns. */
  via?: PointTuple[];
}

export interface BranchCurveResult {
  arrow: ElementLike;
  points: PointTuple[];
}

export interface TimeSlice {
  label: string;
  x: number;
  width: number;
  gapDays?: number;
}

export interface TimeBandsOptions {
  y?: number;
  height: number;
}

export interface TimelineNode extends DotNodeOptions {
  id: string;
  title: string;
  parents?: readonly string[];
  time?: string;
  order?: number;
}

export interface TimelineBranch {
  id: string;
  label?: string;
  color?: string;
  style?: "chain" | "list" | "ladder";
  inline?: boolean;
}

export interface TimelineTreeSpec {
  nodes: readonly TimelineNode[];
  branches?: readonly TimelineBranch[];
  axis?: { mode: "slice" | "none"; slices?: readonly string[]; showGaps?: boolean };
  laneMode?: "compact" | "branch";
  branchStyle?: "tree" | "git";
  legend?: readonly LegendItem[];
}

export interface TimelineTreeResult {
  block: PlacedBlock;
  nodes: Record<string, DotNodeResult>;
  forks: ForkListResult[];
  edges: BranchCurveResult[];
  slices: TimeSlice[];
  lanes: Record<string, number>;
  legend?: PlacedBlock;
}

/** Distances from a placement origin to each edge of its measured footprint. */
export interface Footprint {
  left: number;
  right: number;
  above: number;
  below: number;
}
