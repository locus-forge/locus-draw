import type { PointTuple } from "../bounds.js";
import type { TimelineNode, TimelineBranch, TimeSlice, Footprint } from "./types.js";

export interface TimelineGroup {
  nodes: TimelineNode[];
  branch: TimelineBranch;
  placement: "above" | "below" | "right";
  at: PointTuple;
  lane: number;
  column: number;
  size: Footprint;
}

export interface TimelinePlan {
  groups: TimelineGroup[];
  slices: TimeSlice[];
  width: number;
  height: number;
  lanes: Record<string, number>;
}

export type MeasureGroup = (nodes: TimelineNode[], branch: TimelineBranch, placement: TimelineGroup["placement"]) => Footprint;

export type BranchStyleKind = "chain" | "list" | "ladder";

export interface NormalizedBranch {
  id: string;
  label?: string;
  color?: string;
  style: BranchStyleKind;
  inline: boolean;
  orderIdx: number;
}

export interface NodeRecord {
  node: TimelineNode;
  index: number;
  branchId: string;
  parents: readonly string[];
  children: string[];
  sliceIndex: number;
}

export interface SliceMeta {
  key: string;
  label: string;
  gapDays?: number;
  startCol: number;
  colCount: number;
}

export interface GroupDraft {
  id: number;
  branchId: string;
  style: BranchStyleKind;
  sliceIndex: number;
  nodes: TimelineNode[];
  firstNodeIndex: number;
  effectiveOrder: number | null;
  column: number;
}

export interface SolvedGraph {
  axisMode: "slice" | "none";
  laneMode: "compact" | "branch";
  branchStyle: "tree" | "git";
  nodeById: Map<string, NodeRecord>;
  branches: NormalizedBranch[];
  slices: SliceMeta[];
  groups: GroupDraft[];
  groupByNodeId: Map<string, GroupDraft>;
  columnCount: number;
}
