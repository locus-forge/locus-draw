import * as geometry from "./index.js";
import type { GeometryReporter } from "./catalog.js";
import type { Box } from "../graph-layout/types.js";
import type { LabelAnchor } from "../scene/types.js";

export type {
  LabelAnchor,
  RelativeBox,
  ScenePart,
  PresentationGeometry,
  PresentationSnapshot,
  GeometryPatch,
  SaveGeometry,
  PresentationInspection,
  PresentationReconciliation,
} from "../scene/types.js";
export * from "./index.js";
export { compactTreeCaption, compactTreeCard, layoutCompactTree } from "./compactTree.js";
export {
  TREE_PORT_CURVE_SAMPLES,
  TREE_PORT_OFFSET,
  treePort,
  treePortPath,
  treePortRoute,
  verticalTreePort,
  verticalTreePortPath,
  verticalTreePortRoute,
  type TreePortPath,
} from "./treePort.js";

// Public calls own their budgets. Internal callers use the same functions
// through their implementation modules when forwarding a valid capability.
export const measureRoute: (
  arrow: geometry.RouteArrow, internalOptions?: never,
) => ReturnType<typeof geometry.measureRoute> = geometry.measureRoute;
export const pointAt: (
  points: number[][], fraction: number, internalOptions?: never,
) => ReturnType<typeof geometry.pointAt> = geometry.pointAt;
export const distanceBoxToPolyline: (
  box: Box, points: number[][], internalOptions?: never,
) => number = geometry.distanceBoxToPolyline;
export const anchoredLabelBox: (
  points: Parameters<typeof geometry.anchoredLabelBox>[0],
  width: number, height: number, anchor: LabelAnchor, internalOptions?: never,
) => ReturnType<typeof geometry.anchoredLabelBox> = geometry.anchoredLabelBox;

type RouteArgs = Parameters<typeof geometry.diagramRoute>;
export const diagramRoute: (
  model: RouteArgs[0], edge: RouteArgs[1], route: RouteArgs[2], boxes: RouteArgs[3],
  obstacles?: RouteArgs[4], internalBudget?: never,
) => ReturnType<typeof geometry.diagramRoute> = geometry.diagramRoute;

type LabelArgs = Parameters<typeof geometry.relationLabelGeometry>;
export const relationLabelGeometry: (
  model: LabelArgs[0], edge: LabelArgs[1], points: LabelArgs[2], boxes: LabelArgs[3],
  occupied?: LabelArgs[4], routes?: LabelArgs[5], areaBoundaries?: LabelArgs[6],
  internalBudget?: never, preferredAnchor?: LabelArgs[8],
) => ReturnType<typeof geometry.relationLabelGeometry> = geometry.relationLabelGeometry;

type PairArgs = Parameters<typeof geometry.selectRelationPair>;
export const selectRelationPair: (
  model: PairArgs[0], edge: PairArgs[1], route: PairArgs[2], points: PairArgs[3],
  boxes: PairArgs[4], occupied: PairArgs[5], routes: PairArgs[6], areaBoundaries: PairArgs[7],
  internalBudget?: never, options?: PairArgs[9],
) => ReturnType<typeof geometry.selectRelationPair> = geometry.selectRelationPair;

type PageGeometry = typeof geometry.pageGeometry;
type PageLayerArgs = Parameters<PageGeometry["createPageLayer"]>;
// Document consumers can supply just the visual record for an area layer.
// Both calls retain the same implementation and library-owned budget.
export const pageGeometry = geometry.pageGeometry as Omit<PageGeometry, "createPageLayer" | "inspectPageScene"> & {
  createPageLayer(
    model: object, layout: PageLayerArgs[1], internalOptions?: never,
  ): ReturnType<PageGeometry["createPageLayer"]>;
  inspectPageScene(
    model: object, elements: object[], report: GeometryReporter, options?: { baselineElements?: object[] },
  ): ReturnType<PageGeometry["inspectPageScene"]>;
};
