import type { ColorRole } from "../authoring/colors.js";
import type { SourceDiagnostic } from "../source/types.js";

export type HtmlThemeMode = "t3-adaptive" | "editorial" | "sketch";

export type HtmlSketchPalette = "adaptive" | "paper";

export type HtmlPackagingTarget = "t3" | "standalone" | "embed";

export type HtmlViewerLayout = "stacked" | "split-right" | "popover";

export type HtmlViewerLocale = "en" | "ru";

export type HtmlFoldReflowMode = "auto" | "vertical" | "horizontal" | "top-down" | "none";

export type HtmlFoldControlSide = "right" | "bottom";

export type HtmlInitialSelection = SemanticTarget | string;

export interface HtmlHorizontalReflowNode {
  /** Own node box [left, top, right, bottom] in scene units. */
  box: [number, number, number, number];
  /** Original subtree band along the sibling packing axis ([bandTop, bandBottom] for horizontal, [bandLeft, bandRight] for top-down). */
  band: [number, number];
  /** Direct child node keys ordered along the sibling packing axis (top-to-bottom or left-to-right). */
  children: string[];
  /** Outgoing fold port [px, py] when this node has right-side or bottom-side children. */
  port?: [number, number];
}

export interface HtmlHorizontalReflowEdge {
  from: string;
  to: string;
  key: string;
  /** The path starts with the parent's straight stem from its outgoing edge midpoint to the port. */
  stem?: true;
  /** The authored line's first point sits at the child rather than the parent. */
  rev?: true;
}

export interface HtmlFoldReflowData {
  mode: "vertical" | "horizontal" | "top-down";
  branchSpans: Record<string, [number, number]>;
  edgeEndpoints?: Record<string, string[]>;
  roots?: string[];
  nodes?: Record<string, HtmlHorizontalReflowNode>;
  edges?: HtmlHorizontalReflowEdge[];
  treeBand?: [number, number];
  /** Original [treeTop, treeBottom] extent for top-down trees so collapsing deep rows shrinks SVG height. */
  treeVerticalBand?: [number, number];
  /** Rightmost X of non-tree elements above/below/enclosing a top-down tree so viewBox width never clips them. */
  otherRight?: number;
  /** Bottommost Y of non-tree elements not strictly below a top-down tree so viewBox height never clips them. */
  otherBottom?: number;
}

export interface SemanticTarget {
  kind: "node" | "edge" | "area";
  id: string;
}

export interface SceneBinding {
  target: SemanticTarget;
  title: string;
  elementIds: readonly string[];
  anchorId?: string;
  role?: ColorRole;
  parentId?: string;
  endpoints?: {
    from: string;
    to: string;
  };
  breadcrumb?: readonly string[];
  kindLabel?: string;
  statusLabel?: string;
  /** Details authored on the object. Render-time details can override individual fields. */
  content?: HtmlObjectContent;
}

export interface HtmlObjectContent {
  summary?: string;
  details?: string;
  detailsFormat?: "commonmark-v1";
  code?: string;
  tags?: readonly string[];
  links?: readonly { label: string; href: string }[];
}

export interface HtmlObjectDetailsInput extends HtmlObjectContent {
  target: SemanticTarget;
  sources?: readonly string[];
  breadcrumb?: readonly string[];
  kindLabel?: string;
  statusLabel?: string;
}

export interface HtmlObjectDetails extends HtmlObjectContent {
  id: string;
  kind: "node" | "edge" | "area";
  title: string;
  role?: ColorRole;
  detailsHtml?: string;
  sources?: string[];
  breadcrumb?: string[];
  kindLabel?: string;
  statusLabel?: string;
}

export interface HtmlArtifactPage {
  id: string;
  svg: string;
  width: number;
  height: number;
  viewBox: [number, number, number, number];
  minFontSize: number;
  objects: Record<string, HtmlObjectDetails>;
  adjacency: Record<string, string[]>;
  branches: Record<string, string[]>;
  edgeEndpoints?: Record<string, string[]>;
  roles: ColorRole[];
  foldControls?: Record<string, [number, number]>;
  foldControlSides?: Record<string, HtmlFoldControlSide>;
  reflow?: HtmlFoldReflowData;
  /** Optional [x, y, width, height] anchor box for ordered reading entry on 1:1 zoom (e.g. first sequence message). */
  readingStart?: [number, number, number, number];
}

export interface HtmlDiagramArtifact {
  format: "locus-draw-html";
  version: 1;
  id: string;
  title: string;
  theme: HtmlThemeMode;
  sketchPalette?: HtmlSketchPalette;
  resources: Record<string, { mediaType: string; dataUrl: string }>;
  pages: HtmlArtifactPage[];
}

export interface RenderHtmlOptions {
  id?: string;
  title?: string;
  theme?: HtmlThemeMode;
  sketchPalette?: HtmlSketchPalette;
  padding?: number;
  bindings?: readonly SceneBinding[];
  details?: readonly HtmlObjectDetailsInput[];
  autoBindings?: boolean;
  foldReflow?: HtmlFoldReflowMode;
}

export interface HtmlRenderResult {
  artifact: HtmlDiagramArtifact;
  diagnostics: SourceDiagnostic[];
}

export type ExternalHitGeometry =
  | { readonly kind: "boxes"; readonly boxes: readonly (readonly [x: number, y: number, w: number, h: number])[] }
  | {
      readonly kind: "path";
      readonly d: string;
      readonly labelBoxes?: readonly (readonly [x: number, y: number, w: number, h: number])[];
    };

export interface ExternalSvgTargetBinding extends Omit<SceneBinding, "elementIds" | "anchorId"> {
  readonly hit: ExternalHitGeometry;
}

export interface ExternalSvgPageInput {
  readonly id: string;
  /** Already sanitized SVG markup (full `<svg>...</svg>` root) with `data-locus-object` attributes on visual groups. */
  readonly svg: string;
  readonly viewBox: readonly [number, number, number, number];
  readonly minFontSize?: number;
  readonly bindings: readonly ExternalSvgTargetBinding[];
  readonly details?: readonly HtmlObjectDetailsInput[];
}

export interface ExternalSvgArtifactInput {
  readonly id?: string;
  readonly title?: string;
  readonly theme?: HtmlThemeMode;
  readonly sketchPalette?: HtmlSketchPalette;
  readonly pages: readonly ExternalSvgPageInput[];
}

export interface HtmlFragmentOptions {
  instanceId: string;
  target?: HtmlPackagingTarget;
  nonce?: string;
  interactive?: boolean;
  zoom?: boolean;
  legend?: boolean;
  layout?: HtmlViewerLayout;
  initialSelection?: HtmlInitialSelection;
  headerMeta?: string;
  locale?: HtmlViewerLocale;
}

export interface HtmlDocumentOptions {
  instanceId?: string;
  target?: "t3" | "standalone";
  title?: string;
  lang?: string;
  nonce?: string;
  interactive?: boolean;
  zoom?: boolean;
  legend?: boolean;
  layout?: HtmlViewerLayout;
  initialSelection?: HtmlInitialSelection;
  headerMeta?: string;
  locale?: HtmlViewerLocale;
}

export type SceneToHtmlOptions = RenderHtmlOptions & HtmlDocumentOptions;
