// Single import surface for the `flow.band` template, so the dispatcher does not need to
// know which module owns the schema, the layout, the edges or the legend.
export {
  BAND_EDGE_KINDS,
  BAND_LOCALES,
  BAND_NODE_TYPES,
  DEFAULT_MAX_BAND_WIDTH,
  MAX_BANDS,
  MAX_CELL_NODES,
  validateBandFlowSpec,
} from "./schema.js";
export type {
  BandDiagramValidationResult,
  BandEdgeKind,
  BandEdgeSpec,
  BandFlowSpec,
  BandLaneSpec,
  BandLayoutSpec,
  BandLegendMode,
  BandLocale,
  BandNodeSpec,
  BandNodeType,
  BandStageSpec,
  NormalizedBandEdgeSpec,
  NormalizedBandFlowSpec,
} from "./schema.js";
export { MAX_SCENE_WIDTH, buildBandFlowSpec } from "./build.js";
export type {
  BandDiagramBuildResult,
  BandDiagramBuildResultMetadata,
} from "./build.js";
export type { BandDiagramBuildMetadata, BandInfo, BandLaneInstance } from "./render.js";
export type { BandEdgeMetadata, BandEdgeWarning } from "./edges.js";
export { legendEntries } from "./legend.js";
export {
  BAND_DIAGNOSTIC_REGISTRY,
  diagnosticCodeFor,
  diagnosticPolicy,
} from "./diagnostics.js";
export type {
  BandGeometryCode,
  BandOnlyCode,
  DiagnosticAction,
  DiagnosticPolicy,
} from "./diagnostics.js";
