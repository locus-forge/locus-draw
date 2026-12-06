import type { NodeAppearance } from './nodeAppearance.js';
/** Schema-v1 authoring data. Validation copies input and freezes only the root. */
export interface DiagramSource {
  schemaVersion: 1;
  id: string;
  title: string;
  question?: string;
  mainPath?: string[];
  readingTree?: import('./readingTree.js').ReadingTree;
  profile: 'c4-reference-v1' | 'editorial-v1' | 'editorial-v2' | 'editorial-v3' | 'editorial-v4' | 'editorial-v5' | 'c4-modern-v2' | 'c4-modern-v1' | 'task-card-v1';
  language?: 'en' | 'ru';
  nodes: SourceNode[];
  relations?: SourceRelation[];
  areas?: SourceArea[];
  page?: SourcePage;
  accent?: string;
  layout: SourceLayout;
}

export type SourceStatus = 'current' | 'proposed' | 'unknown';
export type DetailsFormat = 'commonmark-v1';
export type SourceSide = 'top' | 'right' | 'bottom' | 'left';
export interface SourcePoint { x: number; y: number }
export type NodeSize = 'compact' | 'normal' | 'wide' | 'extra-wide';
export interface SourceNode extends NodeAppearance {
  id: string;
  label: string;
  kind?: 'person' | 'system' | 'container' | 'component' | 'store' | 'external' | 'library' | 'artifact' | 'decision';
  tag?: string | null;
  technology?: string;
  body?: string;
  outcome?: string;
  details?: string;
  detailsFormat?: DetailsFormat;
  sources?: string[];
  external?: boolean;
  size?: NodeSize;
  width?: number;
  tone?: import('./profiles.js').EditorialTone;
  status?: SourceStatus;
}
export type RelationShape = 'orthogonal' | 'rounded' | 'straight' | 'curved';
export interface SourceRelation {
  shape?: RelationShape;
  id: string;
  from: string;
  to: string;
  kind?: 'flow' | 'data' | 'call' | 'dependency';
  label?: string;
  technology?: string;
  details?: string;
  detailsFormat?: DetailsFormat;
  sources?: string[];
  condition?: string;
  status?: SourceStatus;
  displayLabel?: boolean;
  line?: 'solid' | 'dashed' | 'dotted';
  colour?: 'default' | 'api' | 'accent' | 'muted';
  labelPosition?: 'auto' | { at: number; side: 'above' | 'below' | 'left' | 'right'; gap?: number };
  ports?: { from?: SourcePort; to?: SourcePort };
  route?: { waypoints: SourcePoint[] };
}
export interface SourcePort { side: SourceSide; at?: number }
export interface SourceArea {
  id: string;
  title: string;
  nodes: string[];
  subtitle?: string;
  notes?: { id: string; text: string }[];
  parent?: string;
  style?: 'dashed' | 'tinted' | 'outline';
}
export interface SourcePage {
  eyebrow?: string;
  footer?: string;
  notes?: SourceNote[];
  legend?: false | SourceLegend;
}
export interface SourceNote {
  id: string;
  text: string;
  area?: string;
  cell?: [number, number] | [number, number, number];
  below?: string;
  tone?: 'normal' | 'aside';
}
export interface SourceCardAnatomy {
  title?: string;
  slots?: string[];
  note?: string;
}
export type SourceLegend = {
  title?: string;
  position?: 'bottom' | 'bottom-right';
  cardAnatomy?: boolean | SourceCardAnatomy;
} & ({ mode: 'auto'; items?: never } | { mode: 'declared'; items: SourceLegendItem[] });
export interface SourceLegendItem {
  id: string;
  label: string;
  sample: { node: string; relation?: never; area?: never }
    | { relation: string; node?: never; area?: never }
    | { area: string; node?: never; relation?: never };
}
export type CardWidthPolicy = { mode: 'tier' } | { mode: 'fit-title'; maxWidth?: number; hexagonMaxWidth?: number };
export type SourceLayout = { routing?: RelationShape; cardWidthPolicy?: CardWidthPolicy } & (
  { mode: 'auto'; direction?: 'TB' | 'LR'; hints?: SourceHint[] }
  | { mode: 'grid'; cells: Record<string, [number, number]>; gap?: [number, number] }
  | { mode: 'explicit'; positions: Record<string, SourcePoint> }
);
export type SourceHint = { row: string[] } | { column: string[] } | { lane: string[] }
  | { node: string; place: SourceSide } | { node: string; below: string } | { node: string; rightOf: string };

export interface SourceLocation { line: number; column: number }
export type SourceLocations = Record<string, SourceLocation>;
export interface SourceDiagnostic {
  /** ROUTE_COMPARISON_LIMIT: true when search received less than its normal allowance.
   * False means expansion reached only its own per-relation ceiling. */
  searchReduced?: boolean;
  code: string;
  path: string;
  message: string;
  severity?: 'error' | 'warning';
  ids?: string[];
  sourcePath?: string;
  line?: number;
  column?: number;
}
export type LocatedSourceDiagnostic = SourceDiagnostic & SourceLocation & {
  severity: 'error' | 'warning';
  sourcePath: string;
};
export interface PlantumlSourceResult {
  source: Readonly<DiagramSource>;
  diagnostics: LocatedSourceDiagnostic[];
  locations: SourceLocations;
}
export type SourceReporter = (code: string, path: string, message: string) => void;
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
export type RelationshipBlock = { type: 'paragraph' | 'heading'; text: string }
  | { type: 'code'; language: string; text: string }
  | { type: 'list'; items: string[] };
export interface RelationshipBody { blocks: RelationshipBlock[]; error: string | null }
