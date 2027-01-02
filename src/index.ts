export type { CompositionIssue, CompositionReport } from "./authoring/composition.js";
export { ModuleBlock, PortRef, defineComponent } from "./authoring/module.js";
export type { ModuleOptions, ModulePorts, ConnectionTarget, SvgComponentOptions } from "./authoring/module.js";
export type { AssetPort, AssetPorts } from "./assets/ports.js";
export {
  Asset,
  AssetRegistry,
  BUNDLED_PACKS,
  bundledManifest,
  detectImageMimeType,
  getAssetDescriptor,
  loadConfiguredAssets,
  loadConfiguredAssetsSync,
  loadCustomPack,
  searchAssets,
  searchCustomPack,
} from "./assets/registry.js";
export type {
  AssetOptions,
  AssetRegistryOptions,
  CustomAssetDescriptor,
  CustomAssetManifestItem,
  CustomAssetSearchResult,
  CustomPackManifest,
  ImageMimeType,
  LoadConfiguredAssetsOptions,
  LoadPackOptions,
  LoadedCustomPack,
  MergeRegistryEntry,
  PrefixRegistryOptions,
} from "./assets/registry.js";
export {
  ASSET_CATEGORIES,
  ASSET_DOMAINS,
  ASSET_VISUAL_KINDS,
  BUNDLED_ASSET_PACKS,
  catalogSha256,
  codeUnitCompare,
  parseAssetManifest,
  validateAssetManifestItems,
  validateBundledCatalog,
} from "./assets/catalog.js";
export type {
  AssetCategory,
  AssetDescriptor,
  AssetDomain,
  AssetLocalizedTerms,
  AssetLocalizedText,
  AssetManifestItem,
  AssetManifestV2,
  AssetManifestV3,
  AssetProvenance,
  AssetSearchMatch,
  AssetSearchOptions,
  AssetSearchReason,
  AssetSearchResult,
  AssetSvgReader,
  AssetVisualKind,
  BundledAssetPack,
  ParsedAssetManifest,
} from "./assets/catalog.js";
export {
  NativeBindingValidationError,
  assertNativeBindings,
  validateNativeBindings,
} from "./authoring/bindings.js";
export type {
  NativeBindingIssue,
  NativeBindingIssueCode,
  NativeBindingMode,
  NativeBindingValidationResult,
  NativeBoundElement,
  NativeFixedPoint,
  NativeFixedPointBinding,
  ValidateNativeBindingsOptions,
} from "./authoring/bindings.js";
export { BLUE, GRAY, GREEN, LIGHT_GRAY, RED } from "./authoring/colors.js";
export { measureText } from "./authoring/text.js";
export { EXCALIFONT, MONOSPACE, SCENE_EPOCH, Scene, TextStyle } from "./authoring/scene.js";
export type { AssetPlacementOptions, EmbedImageOptions, SceneOptions, TextOptions } from "./authoring/scene.js";
export { writeArchitectureSemanticRedraw, writeLocusDrawArchitecture } from "./authoring/examples.js";
export { readSemanticRedrawSpec, validateSemanticRedrawSpec, writeSemanticRedrawDiagram } from "./authoring/redraw/spec.js";
export { SEMANTIC_FIGURE_NAMES } from "./authoring/redraw/figure.js";
export type { SemanticFigureName } from "./authoring/redraw/figure.js";
export type {
  SemanticRedrawCardSpec,
  SemanticRedrawDensity,
  SemanticRedrawDirection,
  SemanticRedrawEdgeKind,
  SemanticRedrawEdgeSpec,
  SemanticRedrawExplicitCardSpec,
  SemanticRedrawIssueSeverity,
  SemanticRedrawLegacyCardSpec,
  SemanticRedrawResult,
  SemanticRedrawSectionSpec,
  SemanticRedrawSpecDocument,
  SemanticRedrawValidationIssue,
  SemanticRedrawValidationResult,
  SemanticRedrawWriteOptions,
} from "./authoring/redraw/spec.js";
export { buildDiagramSpec, validateDiagramSpec } from "./authoring/templates/diagram.js";
export {
  BAND_DIAGNOSTIC_REGISTRY,
  BAND_EDGE_KINDS,
  BAND_LOCALES,
  BAND_NODE_TYPES,
  DEFAULT_MAX_BAND_WIDTH,
  MAX_BANDS,
  MAX_CELL_NODES,
  MAX_SCENE_WIDTH,
  buildBandFlowSpec,
  diagnosticCodeFor,
  diagnosticPolicy,
  legendEntries,
  validateBandFlowSpec,
} from "./authoring/templates/band/index.js";
export type {
  BandDiagramBuildMetadata,
  BandDiagramBuildResult,
  BandDiagramBuildResultMetadata,
  BandDiagramValidationResult,
  BandEdgeKind,
  BandEdgeMetadata,
  BandEdgeSpec,
  BandEdgeWarning,
  BandFlowSpec,
  BandGeometryCode,
  BandInfo,
  BandLaneInstance,
  BandLaneSpec,
  BandLayoutSpec,
  BandLegendMode,
  BandLocale,
  BandNodeSpec,
  BandNodeType,
  BandOnlyCode,
  BandStageSpec,
  DiagnosticAction,
  DiagnosticPolicy,
  NormalizedBandEdgeSpec,
  NormalizedBandFlowSpec,
} from "./authoring/templates/band/index.js";
export type {
  DiagramBuildMetadata,
  DiagramContainerSpec,
  DiagramDiagnostic,
  DiagramDiagnosticCode,
  DiagramRelationshipSpec,
  DiagramSpec,
  DiagramSpecBuildResult,
  DiagramSpecOptions,
  DiagramSpecValidationResult,
  DiagramSystemSpec,
  NormalizedDiagramSpec,
  NormalizedSemanticDiagramSpec,
  NormalizedSequenceInteractionSpec,
  NormalizedSwimlaneActivitySpec,
  NormalizedSwimlaneFlowSpec,
  SemanticPaletteName,
  SemanticStatus,
  SemanticDiagramBuildResult,
  SemanticDiagramSpec,
  SemanticDiagramValidationResult,
  SequenceDiagramBuildMetadata,
  SequenceDiagramBuildResult,
  SequenceDiagramValidationResult,
  SequenceInteractionSpec,
  SequenceMessageKind,
  SequenceMessageSpec,
  SequenceNoteSpec,
  SequenceParticipantSpec,
  SequencePhaseSpec,
  SwimlaneActivitySpec,
  SwimlaneActivityType,
  SwimlaneDiagramBuildMetadata,
  SwimlaneDiagramBuildResult,
  SwimlaneDiagramValidationResult,
  SwimlaneFlowSpec,
  SwimlaneLaneSpec,
  SwimlaneTransitionSpec,
} from "./authoring/templates/diagram.js";
export { readTreeSpec, writeTreeSpecDiagram } from "./authoring/tree-spec.js";
export type { TreeSpecDocument, TreeSpecResult } from "./authoring/tree-spec.js";
export {
  Bounds,
  PlacedBlock,
  Point,
  Size,
  boundsFor,
  inflateBounds,
  polylineIntersectsBounds,
  translate,
} from "./authoring/bounds.js";
export type { ElementLike, PlacedModule, PointTuple } from "./authoring/bounds.js";
export * as layout from "./authoring/layout.js";
export type {
  BranchCurveEndpoint, BranchCurveOptions, BranchCurveResult, DotNodeOptions, DotNodeResult,
  ForkListItem, ForkListOptions, ForkListResult, TimeBandsOptions, TimeSlice, TimelineBranch,
  TimelineNode, TimelinePort, TimelineStatus, TimelineTreeResult, TimelineTreeSpec,
} from "./authoring/timeline/types.js";

// MVP measured-text + NodeCard + validation surface.
export { CHAR_WIDTH_RATIO, fitText, fit_text, isMonospaceFamily, monospaceTextWidth, textBox, text_box } from "./authoring/text.js";
export type { FitTextOptions, FittedText, PlacedTextBox, TextBoxOptions, TextMetrics, TextOverflow } from "./authoring/text.js";
export { fitCard, fit_card } from "./card/fit.js";
export type {
  CardIconLayout,
  ContentCardRow,
  FitCardOptions,
  FittedCard,
  FittedCardBadge,
  FittedCardIcon,
  FittedCardLine,
} from "./card/fit.js";
export {
  AMBER,
  Colors,
  PURPLE,
  accentRoles,
  colorLabel,
  isColorRole,
  legendNeeded,
  resolveColor,
} from "./authoring/colors.js";
export type { ColorRole } from "./authoring/colors.js";
export { nodeCard, node_card } from "./authoring/node.js";
export type { NodeCardSpec, NodePortSpec, NodeSide, PlacedNodeCard } from "./authoring/node.js";
export * as diagram from "./authoring/diagram.js";
export { FlowDiagram, flow, graphFlow, graph_flow, theme } from "./authoring/diagram.js";
export type {
  DiagramOverrides,
  FlowDiagramResult,
  GraphAnnotationItem,
  GraphAnnotationLineSpec,
  GraphDefaults,
  GraphEdgeDirection,
  GraphEdgeKind,
  GraphEdgeOverride,
  GraphEdgeSpec,
  GraphLayoutOptions,
  GraphLayoutPreset,
  GraphNodeOverride,
  GraphNodeSpec,
  GraphNoteSide,
  GraphNoteSpec,
  GraphSpec,
  GraphTextDefaults,
  ThemeSpec,
} from "./authoring/diagram.js";
export {
  assertDiagramHealthy,
  assert_diagram_healthy,
  avoidOverlap,
  avoid_overlap,
  validateDiagram,
  validate_diagram,
} from "./authoring/validate.js";
export type {
  AvoidOverlapOptions,
  AvoidOverlapResult,
  DiagramBlock,
  DiagramEdge,
  OverlapItem,
  OverlapKind,
  Severity,
  ValidateDiagramInput,
  ValidationCode,
  ValidationIssue,
  ValidationResult,
} from "./authoring/validate.js";
export { inspectSceneQuality } from "./authoring/quality.js";
export type {
  FrameBudget,
  QualityCheckOptions,
  QualityFinding,
  QualityFindingCode,
  QualitySeverity,
  SceneQualityMetrics,
  SceneQualityReport,
} from "./authoring/quality.js";
export {
  addHatchOverlay,
  divider,
  insetPanel,
  keyValueRow,
  legend,
  segmentBar,
} from "./authoring/primitives.js";
export type {
  DividerOptions,
  HatchOverlayOptions,
  HatchOverlayRect,
  InsetPanelOptions,
  KeyValueRowOptions,
  LegendFrameOptions,
  LegendItem,
  LegendItemKind,
  LegendOptions,
  SegmentBarOptions,
} from "./authoring/primitives.js";
export {
  renderSceneHtml,
  compileSvgHtmlArtifact,
  toHtmlFragment,
  toHtmlDocument,
  bindingsFromFlow,
  bindingsFromC4,
  bindingsFromTree,
  assertSafeRenderedSvg,
  renderSafeCommonMark,
} from "./html/index.js";
export type * from "./html/index.js";
