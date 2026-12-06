import type {
  Box,
  EdgeRoute,
  CompiledConstraints,
  FitComparison,
} from "../graph-layout/types.js";
import type { LayoutRuntime } from "../graph-layout/runtime-types.js";
import type {
  SourceDiagnostic,
  NodeSize,
  CardWidthPolicy,
  SourceHint,
  SourceLegend,
  SourceNote,
  SourcePoint,
  SourceStatus,
  SourceSide,
} from "../source/types.js";
export type DrawProfile =
  | "legacy"
  | "e2"
  | "c4-2b"
  | "compact-b-structure-v1"
  | "compact-b-scenario-candidate-v1"
  | "archimate-application-v1"
  | "c4-reference-v1"
  | "editorial-v1"
  | "editorial-v2"
  | "editorial-v4"
  | "editorial-v5"
  | "c4-modern-v2"
  | "editorial-v3"
  | "c4-modern-v1"
  | "task-card-v1";
export interface DrawNode {
  id: string;
  label: string;
  kind: string;
  status: SourceStatus;
  technical: {
    type?: string;
    /** Required when template ?? profile is c4-2b or either compact profile; empty text is valid. */
    responsibility?: string;
    outcome?: string;
    technology?: string;
    language?: string;
    tag?: string;
    external?: boolean;
  };
  /** Required for ArchiMate profile OR effective template; vocabulary belongs to the caller. */
  notation?: { type: string };
  invalidRole?: boolean;
}
export interface DrawEdge {
  id: string;
  from: string;
  to: string;
  label: string;
  kind: string;
  status: SourceStatus;
  displayText: string;
  authoredText: string;
  technology?: string;
  condition?: string;
  order?: number;
  /** Required for the ArchiMate profile, independently of a card template override. */
  notation?: { type: string; mode?: string; owner?: string };
}
export interface LabelAnchor {
  /** Finite fraction in [0.1, 0.9]. */
  at: number;
  side: "above" | "below" | "left" | "right";
  /** Finite pixel distance in [8, 24]. */
  gap: number;
}
export interface RelativeBox {
  dx: number;
  dy: number;
  width: number;
  height: number;
}
export interface ScenePart {
  elementId: string;
  kind: "node" | "edge" | "page" | "area" | "guide";
  subjectId: string;
  role: string;
  presentation?: string;
  groupId?: string;
  protectedAnchorId?: string;
}
export interface PresentationGeometry {
  parts: readonly ScenePart[];
  labelAnchors: Readonly<Record<string, LabelAnchor>>;
  /** Engine interior points relative to the first point; absent in legacy scenes. */
  autoRoutes?: Readonly<Record<string, readonly (readonly [number, number])[]>>;
  groupGeometry: Readonly<Record<string, RelativeBox>>;
}
export type DrawLayoutHint = (SourceHint | { mainPath: string[] }) & {
  row?: string[];
  column?: string[];
  lane?: string[];
  mainPath?: string[];
  node?: string;
  place?: SourceSide;
  below?: string;
  rightOf?: string;
};
export interface DrawLayoutInput {
  family: "semantic" | "component" | "sequence" | "decision";
  mode?: "auto" | "grid" | "explicit";
  direction?: "LR" | "TB";
  hints?: DrawLayoutHint[];
  nodeHints?: Record<string, { lane?: number; order?: number; rank?: number }>;
  /** Coordinates are finite scene units in [-2**24, 2**24]. */
  positions?: Record<string, SourcePoint>;
  /** Waypoint x/y use the same [-2**24, 2**24] input domain. */
  routes?: Record<
    string,
    { sourceSide: SourceSide; targetSide: SourceSide; waypoints?: SourcePoint[] }
  >;
  /** Dense indexes 0..4095; finite gaps in (0, 2**24], independent of source quotas. */
  grid?: { cells: Record<string, [number, number]>; gap?: [number, number] };
  areas?: {
    id: string;
    title: string;
    nodeIds: string[];
    parentId?: string;
    subtitle?: string;
    style?: "dashed" | "tinted" | "outline";
    notes?: { id: string; text: string }[];
  }[];
  presentation?: {
    nodeSizes: Record<string, NodeSize>;
    nodeWidths?: Record<string, number>;
    cardWidthPolicy?: CardWidthPolicy;
    nodeAppearance?: Record<string, import('../source/nodeAppearance.js').NodeAppearance>;
    nodeTones?: Record<string, import("../source/profiles.js").EditorialTone>;
    relations: Record<
      string,
      {
        display: boolean;
        shape?: import("../source/types.js").RelationShape;
        line: DrawStrokeStyle;
        colour: "default" | "api" | "accent" | "muted";
        labelPosition?: "auto" | LabelAnchor;
        ports?: {
          from?: { side: SourceSide; at: number };
          to?: { side: SourceSide; at: number };
        };
      }
    >;
    routing: import("../source/types.js").RelationShape;
    /** Optional identity of an existing node to highlight, not a paint string. */
    accent?: string;
  };
}
export type DrawStrokeStyle = "solid" | "dashed" | "dotted";
/** Pinned Excalidraw 0.18.1 arrowhead vocabulary; no runtime/browser import. */
export type DrawArrowhead = "arrow" | "bar" | "dot" | "circle" | "circle_outline"
  | "triangle" | "triangle_outline" | "diamond" | "diamond_outline"
  | "crowfoot_one" | "crowfoot_many" | "crowfoot_one_or_many";
export type DrawGlyph = "person" | "software-system" | "container" | "component"
  | "data-store" | "artifact" | "decision" | "application-process"
  | "application-component" | "data-object";
/** Closed visual samples used by the native reading key. */
export interface DrawGuideRole {
  id: string;
  label: string;
  shape: "rectangle" | "diamond" | "ellipse";
  glyph?: DrawGlyph | null;
  iconId?: string;
  body?: "rectangle" | "hexagon" | "cylinder" | "document";
  strokeStyle?: DrawStrokeStyle;
  strokeWidth?: number;
  fill: string;
  stroke: string;
  ink: string;
  panel: string;
  /** Optional radius value is finite in [0, 2**24]. */
  roundness?: { type: 1 | 2 | 3; value?: number } | null;
}
export interface DrawGuideRelation {
  id: string;
  label: string;
  stroke: string;
  arrowhead: DrawArrowhead | null;
  startArrowhead?: DrawArrowhead | null;
  strokeWidth?: number;
  strokeStyle?: DrawStrokeStyle;
}

/** Structural record plus runtime prerequisites and budgets in docs/contracts/scene.md.
 * IDs are nonempty, well-formed Unicode and unique per namespace. Visual refs
 * resolve within their node/relation/area namespace.
 * Node responsibility follows template ?? profile; node notation follows either
 * ArchiMate profile or template; edge notation follows the ArchiMate profile.
 * New builds enforce per-call traversal, text and work limits and distinguish
 * invalid input from LAYOUT_RESOURCE_LIMIT.
 */
export interface DrawSceneInput {
  id: string;
  title: string;
  description?: string;
  profile: DrawProfile;
  template?: DrawProfile;
  nodes: DrawNode[];
  edges: DrawEdge[];
  layout: DrawLayoutInput;
  page?: {
    title: string;
    question?: string;
    eyebrow?: string;
    footer?: string;
    /** Cell indexes 0..4095, span 1..4096; finite group offsets in [-2**24, 2**24]. */
    notes: (SourceNote & { groupOffset?: { dx: number; dy: number } })[];
    legend?: false | SourceLegend;
  };
  /** Complete visible reading-key content, prepared by the caller. */
  guide?: {
    title: string;
    scope: string;
    roles: DrawGuideRole[];
    relationKeys: DrawGuideRelation[];
    fillLabel: string;
    appearance: string;
    claims: string;
    orderHint: string;
  };
}
/** Shared visual fields used by the scene builder and document presentation adapters. */
export interface DrawingModel extends Omit<DrawSceneInput, "profile"> {
  handwritten?: boolean;
  hatchedNodes?: ReadonlySet<string>;
  cardHatches?: ReadonlyMap<string, import("./handwritten.js").CardHatch>;
  savedNarrowEditorial?: boolean;
  savedFlatLegendSamples?: boolean;
  savedFlatPersonLegend?: boolean;
  savedLegacyBullets?: boolean;
  profile?: DrawProfile;
  presentationProfile?: Exclude<DrawProfile, "legacy">;
  persistedGroups?: Readonly<Record<string, RelativeBox>>;
}
/** Extensible official Excalidraw primitive; metadata belongs to the consumer. */
export interface SceneElement {
  customData?: never;
  id: string;
  type: string;
  x: number;
  y: number;
  width?: number;
  height?: number;
  points?: number[][];
  [field: string]: unknown;
}
/** Transient presentation geometry used to build and inspect native elements. */
export interface SceneElementView extends SceneElement {
  part?: Omit<ScenePart, "elementId">;
  groupIds?: readonly string[];
  labelAnchor?: LabelAnchor;
  autoRoute?: readonly (readonly [number, number])[];
  groupGeometry?: RelativeBox;
  label?: Partial<SceneElementView> & Pick<SceneElementView, "id">;
  isDeleted?: boolean;
  angle?: number;
  elbowed?: boolean;
  strokeColor?: string;
  strokeWidth?: number;
  strokeStyle?: DrawStrokeStyle;
  backgroundColor?: string;
  fillStyle?: string;
  roughness?: number;
  opacity?: number;
  text?: string;
  originalText?: string;
  fontSize?: number;
  fontFamily?: number;
  lineHeight?: number;
  containerId?: string | null;
  textAlign?: string;
  verticalAlign?: string;
  roundness?: { type: number; value?: number } | null;
  startArrowhead?: DrawArrowhead | null;
  endArrowhead?: DrawArrowhead | null;
  start?: { id: string };
  end?: { id: string };
  startBinding?: { elementId: string; focus: number; gap: number; fixedPoint?: readonly [number, number] | null } | null;
  endBinding?: SceneElementView["startBinding"];
  boundElements?: readonly { id: string; type: "text" | "arrow" }[] | null;
}
export interface DrawLayout {
  boxes: Map<string, Box>;
  orderedEdges: DrawEdge[];
  containers: Set<string>;
  edgeRoutes?: Map<string, Omit<EdgeRoute, "edge"> & { edge: DrawEdge }>;
  edgeGeometry?: Map<string, { x: number; y: number; points: number[][] }>;
  lifelines?: Map<string, Box>;
  messageLabels?: Map<string, { text: string }>;
  constraints?: CompiledConstraints & { defaultInitiators?: Set<string> };
  diagnostics: SourceDiagnostic[];
  fitComparison?: FitComparison;
  grid?: {
    positions: Record<string, SourcePoint>;
    columns: { index: number; x: number; width: number }[];
    rows: { index: number; y: number; height: number }[];
    noteCells: Map<string, Box>;
    columnGaps: number[];
    rowGaps: number[];
    gap: number[];
  };
}
export interface DrawSceneBuild {
  elements: SceneElement[];
  parts: ScenePart[];
  geometry: PresentationGeometry;
  layout: DrawLayout;
  textSlots: { id: string; width: number; height: number; maxLines: number }[];
  diagnostics: SourceDiagnostic[];
  profile: DrawProfile;
  id: string;
}
export interface PresentationSnapshot {
  elements: readonly SceneElement[];
  geometry: PresentationGeometry;
}
export interface GeometryPatch {
  elementId: string;
  changes: Partial<
    Pick<
      SceneElement,
      | "x"
      | "y"
      | "width"
      | "height"
      | "points"
      | "startBinding"
      | "endBinding"
      | "boundElements"
    >
  >;
}
export interface SaveGeometry {
  protectedGroups?: Readonly<Record<string, RelativeBox>>;
  noteGroupOffsets: Readonly<Record<string, { dx: number; dy: number } | null>>;
}
export interface PresentationInspection {
  valid: boolean;
  /** Explicitly incomplete on inspection resource exhaustion. */
  complete?: boolean;
  limited?: boolean;
  diagnostics: SourceDiagnostic[];
  counts: Record<string, number>;
  verifiedGeometry?: PresentationGeometry;
  saveGeometry?: SaveGeometry;
}
export interface PresentationReconciliation {
  complete?: boolean;
  limited?: boolean;
  status: "unchanged" | "repaired" | "refused";
  /** Explicit nonspatial provenance updates on refusal; merge only these arrow IDs. */
  retainedAutoRoutes?: Readonly<Record<string, readonly (readonly [number, number])[]>>;
  patches: GeometryPatch[];
  geometry: PresentationGeometry;
  diagnostics: SourceDiagnostic[];
}
export type BuildOptions = { runtime?: LayoutRuntime; style?: "default" | "handwritten"; handwrittenCardFill?: "solid" | "hachure" };
