import type { ColorRole } from "../authoring/colors.js";
import type { SourceDiagnostic } from "../source/types.js";

export type HtmlThemeMode = "t3-adaptive" | "editorial" | "sketch";

export type HtmlSketchPalette = "adaptive" | "paper";

export type HtmlPackagingTarget = "t3" | "standalone" | "embed";

export type HtmlViewerLayout = "stacked" | "split-right";

export type HtmlViewerLocale = "en" | "ru";

export type HtmlFoldReflowMode = "auto" | "vertical" | "none";

export type HtmlInitialSelection = SemanticTarget | string;

export interface HtmlFoldReflowData {
  mode: "vertical";
  branchSpans: Record<string, [number, number]>;
  edgeEndpoints?: Record<string, string[]>;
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
}

export interface HtmlObjectDetailsInput {
  target: SemanticTarget;
  summary?: string;
  details?: string;
  detailsFormat?: "commonmark-v1";
  sources?: readonly string[];
  breadcrumb?: readonly string[];
  kindLabel?: string;
  statusLabel?: string;
}

export interface HtmlObjectDetails {
  id: string;
  kind: "node" | "edge" | "area";
  title: string;
  role?: ColorRole;
  summary?: string;
  details?: string;
  detailsHtml?: string;
  detailsFormat?: "commonmark-v1";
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
