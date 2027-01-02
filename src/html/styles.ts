import { Colors } from "../authoring/colors.js";
import type {
  HtmlPackagingTarget,
  HtmlSketchPalette,
  HtmlThemeMode,
} from "./types.js";

export interface BuildViewerStylesOptions {
  target: HtmlPackagingTarget;
  theme: HtmlThemeMode;
  sketchPalette?: HtmlSketchPalette;
}

export function buildViewerStyles(options: BuildViewerStylesOptions): string {
  const { target, theme, sketchPalette } = options;
  const isPaperSurface =
    theme === "editorial" || (theme === "sketch" && sketchPalette === "paper");

  const blocks: string[] = [];

  if (target === "t3") {
    blocks.push(
      `html, body, .ld-root {
  margin: 0;
  padding: 0;
  background: transparent;
  border: 0;
  box-shadow: none;
}`,
    );
  } else if (target === "standalone") {
    blocks.push(
      `html {
  margin: 0;
  padding: 0;
  color-scheme: light dark;
}
body {
  margin: 0;
  padding: 0;
  background: var(--background, light-dark(#ffffff, #0b1120));
  color: var(--foreground, light-dark(#0f172a, #e2e8f0));
  font-family: var(--font-sans, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
}
.ld-root {
  margin: 0;
  padding: 0;
  background: transparent;
  border: 0;
  box-shadow: none;
}`,
    );
  } else {
    blocks.push(
      `.ld-root {
  margin: 0;
  padding: 0;
  background: transparent;
  border: 0;
  box-shadow: none;
}`,
    );
  }

  blocks.push(
    `:root[data-ld-color-scheme="light"] {
  color-scheme: light;
}
:root[data-ld-color-scheme="dark"] {
  color-scheme: dark;
}
.ld-root {
  --ld-bg: var(--background, light-dark(#ffffff, #0b1120));
  --ld-fg: var(--foreground, light-dark(#0f172a, #e2e8f0));
  --ld-muted-fg: var(--muted-foreground, light-dark(#475569, #94a3b8));
  --ld-card: var(--card, light-dark(#f8fafc, #111827));
  --ld-secondary: var(--secondary, light-dark(#f1f5f9, #1e293b));
  --ld-border: var(--border, light-dark(#cbd5e1, #334155));
  --ld-primary: var(--primary, light-dark(#1d4ed8, #60a5fa));
  --ld-accent: light-dark(#6d28d9, #a78bfa);
  --ld-success: var(--success, light-dark(#15803d, #4ade80));
  --ld-warning: var(--warning, light-dark(#b45309, #fbbf24));
  --ld-destructive: var(--destructive, light-dark(#b91c1c, #f87171));
  --ld-code-bg: var(--code-background, light-dark(#f1f5f9, #0f172a));
  --ld-popover: var(--popover, var(--ld-card));
  --ld-popover-fg: var(--popover-foreground, var(--ld-fg));
  --ld-radius: var(--radius, 8px);
  --ld-font-sans: var(--font-sans, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
  --ld-font-mono: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace);
  --ld-font-sketch: "Virgil", "Segoe Print", "Bradley Hand", "Chalkboard SE", cursive, var(--ld-font-sans);
  color: var(--ld-fg);
  font-family: var(--ld-font-sans);
  box-sizing: border-box;
}
.ld-root[data-ld-color-scheme="light"] {
  color-scheme: light;
  color: var(--foreground, light-dark(#0f172a, #e2e8f0));
  --ld-bg: #ffffff;
  --ld-fg: #0f172a;
  --ld-muted-fg: #475569;
  --ld-card: #f8fafc;
  --ld-secondary: #f1f5f9;
  --ld-border: #cbd5e1;
  --ld-primary: #1d4ed8;
  --ld-accent: #6d28d9;
  --ld-success: #15803d;
  --ld-warning: #b45309;
  --ld-destructive: #b91c1c;
  --ld-code-bg: #f1f5f9;
  --ld-popover: #ffffff;
  --ld-popover-fg: #0f172a;
}
.ld-root[data-ld-color-scheme="dark"] {
  color-scheme: dark;
  color: var(--foreground, light-dark(#0f172a, #e2e8f0));
  --ld-bg: #0b1120;
  --ld-fg: #e2e8f0;
  --ld-muted-fg: #94a3b8;
  --ld-card: #111827;
  --ld-secondary: #1e293b;
  --ld-border: #334155;
  --ld-primary: #60a5fa;
  --ld-accent: #a78bfa;
  --ld-success: #4ade80;
  --ld-warning: #fbbf24;
  --ld-destructive: #f87171;
  --ld-code-bg: #0f172a;
  --ld-popover: #111827;
  --ld-popover-fg: #e2e8f0;
}
.ld-root[data-ld-color-scheme="light"] .ld-stage,
.ld-root[data-ld-color-scheme="dark"] .ld-stage {
  background: var(--ld-bg);
  color: var(--ld-fg);
  padding: 16px;
  border-radius: var(--ld-radius);
  border: 1px solid var(--ld-border);
}
.ld-root *, .ld-root *::before, .ld-root *::after {
  box-sizing: border-box;
}
.ld-page-block + .ld-page-block {
  margin-top: 16px;
}
.ld-meta-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  min-width: 0;
}
.ld-header-meta {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--ld-code-bg, var(--code-background, light-dark(#f1f5f9, #0f172a)));
  color: var(--ld-muted-fg, var(--muted-foreground, light-dark(#475569, #94a3b8)));
  border: 1px solid var(--ld-border, var(--border, light-dark(#cbd5e1, #334155)));
  font-family: var(--ld-font-mono, var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace));
  font-size: 11px;
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ld-split {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(240px, clamp(248px, 34%, 360px));
  gap: 12px;
  align-items: start;
}
.ld-canvas-pane {
  min-width: 0;
}
.ld-stage {
  position: relative;
  overflow-x: auto;
  overflow-y: hidden;
  width: 100%;
}`,
  );

  if (isPaperSurface) {
    blocks.push(
      `.ld-root[data-ld-theme="editorial"] .ld-stage,
.ld-root[data-ld-theme="sketch"][data-ld-sketch-palette="paper"] .ld-stage {
  background: #ffffff;
  color: #0f172a;
  padding: 16px;
  border-radius: var(--ld-radius);
  border: 1px solid var(--ld-border);
}`,
    );
  }

  blocks.push(
    `.ld-stage[data-ld-zoomed="true"] {
  cursor: grab;
  touch-action: none;
}
.ld-stage.ld-dragging {
  cursor: grabbing;
  user-select: none;
}
.ld-svg {
  display: block;
  max-width: 100%;
  height: auto;
  margin: 0 auto;
}
.ld-text {
  white-space: pre;
}
.ld-text-title {
  font-weight: 600;
}
.ld-font-sans {
  font-family: var(--ld-font-sans);
}
.ld-font-mono {
  font-family: var(--ld-font-mono);
}
.ld-font-sketch {
  font-family: var(--ld-font-sketch);
}
.ld-root [data-locus-object] {
  transition: opacity 140ms ease;
}
.ld-hit {
  fill: transparent;
  stroke: transparent;
  cursor: default;
  outline: none;
  transition: stroke 120ms ease;
}
.ld-hit[data-ld-clickable="true"] {
  cursor: pointer;
}
.ld-hit[data-ld-collapsed="true"],
.ld-hit[data-ld-collapsed="true"] .ld-hit-outline {
  stroke: var(--ld-primary);
  stroke-width: 1.5px;
  stroke-dasharray: 4 3;
}
.ld-hit[data-ld-clickable="true"]:hover,
.ld-hit[data-ld-clickable="true"]:focus-visible,
.ld-hit[data-ld-clickable="true"].ld-active,
.ld-hit[data-ld-clickable="true"]:hover .ld-hit-outline,
.ld-hit[data-ld-clickable="true"]:focus-visible .ld-hit-outline,
.ld-hit[data-ld-clickable="true"].ld-active .ld-hit-outline {
  stroke: var(--ld-primary);
  stroke-width: 2px;
  stroke-dasharray: none;
}
.ld-dimmed {
  opacity: 0.24;
  transition: opacity 140ms ease;
}
.ld-folded {
  display: none;
}
.ld-fold-btn {
  cursor: pointer;
  outline: none;
}
.ld-fold-bg {
  fill: color-mix(in oklab, var(--ld-secondary) 88%, var(--ld-card));
  stroke: var(--ld-border);
  stroke-width: 1.25px;
  transition: fill 120ms ease, stroke 120ms ease;
}
.ld-fold-glyph {
  stroke: var(--ld-muted-fg);
  stroke-width: 1.8px;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: stroke 120ms ease;
}
.ld-fold-btn .ld-fold-glyph-col {
  display: none;
}
.ld-fold-btn[aria-expanded="false"] .ld-fold-glyph-exp {
  display: none;
}
.ld-fold-btn[aria-expanded="false"] .ld-fold-glyph-col {
  display: block;
}
.ld-fold-btn[aria-expanded="false"] .ld-fold-bg {
  fill: color-mix(in oklab, var(--ld-primary) 16%, var(--ld-secondary));
  stroke: color-mix(in oklab, var(--ld-primary) 50%, var(--ld-border));
}
.ld-fold-btn[aria-expanded="false"] .ld-fold-glyph {
  stroke: var(--ld-primary);
}
.ld-fold-btn:hover .ld-fold-bg {
  fill: var(--ld-secondary);
  stroke: var(--ld-primary);
}
.ld-fold-btn:hover .ld-fold-glyph {
  stroke: var(--ld-fg);
}
.ld-fold-btn:focus-visible .ld-fold-bg {
  stroke: var(--ld-primary);
  stroke-width: 2px;
}
.ld-root[data-ld-theme="editorial"] .ld-fold-bg,
.ld-root[data-ld-theme="sketch"][data-ld-sketch-palette="paper"] .ld-fold-bg {
  fill: #f1f5f9;
  stroke: #cbd5e1;
}
.ld-root[data-ld-theme="editorial"] .ld-fold-glyph,
.ld-root[data-ld-theme="sketch"][data-ld-sketch-palette="paper"] .ld-fold-glyph {
  stroke: #475569;
}
.ld-root[data-ld-theme="editorial"] .ld-fold-btn[aria-expanded="false"] .ld-fold-bg,
.ld-root[data-ld-theme="sketch"][data-ld-sketch-palette="paper"] .ld-fold-btn[aria-expanded="false"] .ld-fold-bg {
  fill: #e0ecff;
  stroke: #3b82f6;
}
.ld-root[data-ld-theme="editorial"] .ld-fold-btn[aria-expanded="false"] .ld-fold-glyph,
.ld-root[data-ld-theme="sketch"][data-ld-sketch-palette="paper"] .ld-fold-btn[aria-expanded="false"] .ld-fold-glyph {
  stroke: #1d4ed8;
}
.ld-root[data-ld-theme="editorial"] .ld-fold-btn:hover .ld-fold-bg,
.ld-root[data-ld-theme="sketch"][data-ld-sketch-palette="paper"] .ld-fold-btn:hover .ld-fold-bg {
  fill: #e2e8f0;
  stroke: #1d4ed8;
}
.ld-root[data-ld-theme="editorial"] .ld-fold-btn:hover .ld-fold-glyph,
.ld-root[data-ld-theme="sketch"][data-ld-sketch-palette="paper"] .ld-fold-btn:hover .ld-fold-glyph {
  stroke: #0f172a;
}
.ld-toolbar {
  position: absolute;
  top: 4px;
  left: 4px;
  z-index: 10;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 0;
  background: transparent;
  border: 0;
  opacity: 0.85;
  transition: opacity 140ms ease;
}
.ld-toolbar:hover,
.ld-toolbar:focus-within {
  opacity: 1;
}
.ld-tb-zoom {
  display: flex;
  flex-direction: column;
  width: 32px;
  border-radius: 999px;
  overflow: hidden;
  background: color-mix(in oklab, var(--ld-secondary) 88%, var(--ld-card));
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  border: 1px solid var(--ld-border);
}
.ld-tb-btn {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--ld-fg);
  font-family: var(--ld-font-sans);
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
  padding: 0;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
}
.ld-tb-round {
  width: 32px;
  height: 32px;
  border-radius: 999px;
  background: color-mix(in oklab, var(--ld-secondary) 88%, var(--ld-card));
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  border: 1px solid var(--ld-border);
}
.ld-tb-theme[data-ld-theme-state="light"],
.ld-tb-theme[data-ld-theme-state="dark"] {
  color: var(--ld-primary);
  border-color: color-mix(in oklab, var(--ld-primary) 45%, var(--ld-border));
}
.ld-tb-actual {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: -0.02em;
}
.ld-tb-zoom-pct {
  font-size: 9px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.04em;
}
.ld-stage[data-ld-zoomed="true"] .ld-tb-zoom-pct {
  color: var(--ld-primary);
  border-color: color-mix(in oklab, var(--ld-primary) 45%, var(--ld-border));
}
.ld-tb-zoom .ld-tb-btn {
  width: 30px;
  height: 29px;
  font-size: 15px;
  font-weight: 400;
  border-radius: 0;
}
.ld-tb-zoom .ld-tb-btn + .ld-tb-btn {
  border-top: 1px solid var(--ld-border);
}
.ld-tb-icon {
  display: block;
  flex-shrink: 0;
}
.ld-tb-theme .ld-tb-icon,
.ld-tb-branch .ld-tb-icon {
  display: none;
}
.ld-tb-theme[data-ld-theme-state="auto"] .ld-tb-icon-auto,
.ld-tb-theme:not([data-ld-theme-state]) .ld-tb-icon-auto,
.ld-tb-theme[data-ld-theme-state="light"] .ld-tb-icon-light,
.ld-tb-theme[data-ld-theme-state="dark"] .ld-tb-icon-dark,
.ld-tb-branch[data-ld-branches-toggle="collapse"] .ld-tb-icon-collapse,
.ld-tb-branch:not([data-ld-branches-toggle]) .ld-tb-icon-collapse,
.ld-tb-branch[data-ld-branches-toggle="expand"] .ld-tb-icon-expand {
  display: block;
}
.ld-tb-btn:hover {
  background: color-mix(in oklab, var(--ld-primary) 12%, var(--ld-secondary));
}
.ld-tb-round:hover {
  border-color: var(--ld-primary);
}
.ld-tb-btn[aria-pressed="true"] {
  background: var(--ld-card);
  color: var(--ld-primary);
  font-weight: 600;
}
.ld-tb-round[aria-pressed="true"] {
  border-color: color-mix(in oklab, var(--ld-primary) 45%, var(--ld-border));
}
.ld-tb-btn:focus-visible {
  outline: 2px solid var(--ld-primary);
  outline-offset: 1px;
}
.ld-stage[data-ld-readability="dense"] .ld-tb-btn[data-ld-zoom="actual"] {
  color: var(--ld-primary);
  font-weight: 600;
}
.ld-legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
}
.ld-chip {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--ld-border);
  background: var(--ld-card);
  color: var(--ld-fg);
  font-family: var(--ld-font-sans);
  font-size: 11.5px;
  line-height: 1.3;
  cursor: pointer;
  transition: background 120ms ease, border-color 120ms ease;
}
span.ld-chip {
  cursor: default;
}
button.ld-chip:hover {
  background: var(--ld-secondary);
}
button.ld-chip:focus-visible {
  outline: 2px solid var(--ld-primary);
  outline-offset: 1px;
}
button.ld-chip[aria-pressed="true"] {
  border-color: var(--ld-primary);
  background: color-mix(in oklab, var(--ld-primary) 14%, var(--ld-card));
  font-weight: 600;
}
.ld-chip-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex-shrink: 0;
  background: var(--ld-primary);
}
.ld-chip[data-ld-role="default"] .ld-chip-dot {
  background: ${isPaperSurface ? Colors.default : "var(--ld-primary)"};
}
.ld-chip[data-ld-role="added"] .ld-chip-dot {
  background: ${isPaperSurface ? Colors.added : "var(--ld-success)"};
}
.ld-chip[data-ld-role="changed"] .ld-chip-dot {
  background: ${isPaperSurface ? Colors.changed : "var(--ld-accent)"};
}
.ld-chip[data-ld-role="removed"] .ld-chip-dot {
  background: ${isPaperSurface ? Colors.removed : "var(--ld-destructive)"};
}
.ld-chip[data-ld-role="risk"] .ld-chip-dot {
  background: ${isPaperSurface ? Colors.risk : "var(--ld-warning)"};
}
.ld-chip[data-ld-role="note"] .ld-chip-dot {
  background: ${isPaperSurface ? Colors.note : "var(--ld-muted-fg)"};
}
.ld-chip[data-ld-role="external"] .ld-chip-dot {
  background: ${isPaperSurface ? Colors.external : "var(--ld-muted-fg)"};
  opacity: 0.72;
}
.ld-tooltip {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 20;
  pointer-events: none;
  width: 360px;
  max-width: calc(100% - 16px);
  overflow: hidden;
  overflow-wrap: anywhere;
  background: var(--ld-popover);
  color: var(--ld-popover-fg);
  border: 1px solid var(--ld-border);
  border-radius: var(--ld-radius);
  padding: 8px 10px;
  font-size: 12px;
  line-height: 1.4;
  box-shadow: 0 4px 14px rgb(0 0 0 / 0.18);
}
.ld-tooltip[hidden] {
  display: none;
}
.ld-tooltip-title {
  font-weight: 600;
  color: inherit;
  margin: 0;
}
.ld-tooltip-meta, .ld-tooltip-summary {
  margin: 3px 0 0;
  color: var(--ld-muted-fg);
  font-size: 11.5px;
}
.ld-tooltip-summary {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
}
.ld-tooltip-summary[hidden], .ld-tooltip-meta[hidden] {
  display: none;
}
.ld-connections {
  margin-top: 10px;
  border-top: 1px solid var(--ld-border);
  padding-top: 8px;
}
.ld-connections summary {
  cursor: pointer;
  font-weight: 600;
}
.ld-drawer-body .ld-connections ul {
  list-style: none;
  margin: 6px 0 0;
  padding: 0;
  overflow-wrap: anywhere;
}
.ld-connections li + li {
  margin-top: 4px;
}
.ld-drawer {
  background: var(--ld-card);
  color: var(--ld-fg);
  border: 1px solid var(--ld-border);
  border-radius: var(--ld-radius);
  padding: 16px;
  margin-top: 10px;
  min-width: 0;
}
.ld-drawer[hidden] {
  display: none;
}
.ld-root .ld-stage:has(> .ld-toolbar) {
  padding-left: 44px;
  min-height: 44px;
}
.ld-root .ld-stage:has(> .ld-toolbar .ld-tb-branch) {
  min-height: 82px;
}
.ld-root .ld-stage:has(> .ld-toolbar .ld-tb-zoom) {
  min-height: 224px;
}
.ld-root .ld-stage:has(> .ld-toolbar .ld-tb-branch):has(> .ld-toolbar .ld-tb-zoom) {
  min-height: 262px;
}
.ld-root[data-ld-color-scheme="light"] .ld-stage:has(> .ld-toolbar),
.ld-root[data-ld-color-scheme="dark"] .ld-stage:has(> .ld-toolbar),
.ld-root[data-ld-theme="editorial"] .ld-stage:has(> .ld-toolbar),
.ld-root[data-ld-theme="sketch"][data-ld-sketch-palette="paper"] .ld-stage:has(> .ld-toolbar) {
  padding-left: 50px;
}
.ld-root[data-ld-color-scheme="light"] .ld-toolbar,
.ld-root[data-ld-color-scheme="dark"] .ld-toolbar,
.ld-root[data-ld-theme="editorial"] .ld-toolbar,
.ld-root[data-ld-theme="sketch"][data-ld-sketch-palette="paper"] .ld-toolbar {
  top: 8px;
  left: 8px;
}
.ld-root[data-ld-layout="split-right"] .ld-drawer {
  margin-top: 0;
  position: sticky;
  top: 8px;
  padding: 14px;
}
.ld-root[data-ld-target="t3"] .ld-page-popover:has(.ld-drawer:not([hidden])) {
  min-height: 190px;
}
.ld-root[data-ld-layout="popover"] .ld-page-block {
  position: relative;
}
.ld-root[data-ld-layout="popover"] .ld-drawer {
  position: absolute;
  top: 12px;
  left: 12px;
  z-index: 30;
  margin-top: 0;
  width: min(380px, calc(100% - 24px));
  max-width: calc(100% - 16px);
  max-height: 420px;
  overflow: hidden;
  background: var(--ld-popover);
  color: var(--ld-popover-fg);
  border: 1px solid var(--ld-border);
  border-radius: var(--ld-radius);
  padding: 14px 16px;
  box-shadow: 0 10px 28px rgb(0 0 0 / 0.18);
}
.ld-root[data-ld-layout="popover"] .ld-drawer:not([hidden]) {
  display: flex;
  flex-direction: column;
}
.ld-root[data-ld-layout="popover"] .ld-drawer-content:not([hidden]) {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
}
.ld-root[data-ld-layout="popover"] .ld-drawer-breadcrumb,
.ld-root[data-ld-layout="popover"] .ld-drawer-header {
  flex-shrink: 0;
}
.ld-root[data-ld-layout="popover"] .ld-drawer-body {
  flex: 1 1 auto;
  min-height: 0;
  max-height: none;
  overflow-y: auto;
}
.ld-root[data-ld-layout="popover"] .ld-sources-section {
  flex-shrink: 0;
  max-height: 40%;
  overflow-y: auto;
}
.ld-root[data-ld-layout="popover"] .ld-drawer:has(.ld-popover-grip) .ld-drawer-header {
  cursor: grab;
  user-select: none;
  touch-action: none;
}
.ld-root[data-ld-layout="popover"] .ld-drawer.ld-popover-dragging,
.ld-root[data-ld-layout="popover"] .ld-drawer.ld-popover-dragging .ld-drawer-header {
  cursor: grabbing;
  user-select: none;
}
.ld-root[data-ld-layout="popover"] .ld-drawer.ld-popover-resizing {
  user-select: none;
}
.ld-popover-grip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 12px;
  height: 16px;
  margin-left: -4px;
  color: var(--ld-muted-fg);
  opacity: 0.65;
  flex-shrink: 0;
  transition: opacity 120ms ease, color 120ms ease;
}
.ld-root[data-ld-layout="popover"] .ld-drawer-header:hover .ld-popover-grip,
.ld-root[data-ld-layout="popover"] .ld-drawer.ld-popover-dragging .ld-popover-grip {
  opacity: 1;
  color: var(--ld-fg);
}
.ld-popover-resize {
  position: absolute;
  z-index: 2;
  touch-action: none;
}
.ld-popover-resize-n {
  top: 0;
  left: 10px;
  right: 10px;
  height: 6px;
  cursor: ns-resize;
}
.ld-popover-resize-s {
  bottom: 0;
  left: 10px;
  right: 10px;
  height: 6px;
  cursor: ns-resize;
}
.ld-popover-resize-e {
  top: 10px;
  bottom: 10px;
  right: 0;
  width: 6px;
  cursor: ew-resize;
}
.ld-popover-resize-w {
  top: 10px;
  bottom: 10px;
  left: 0;
  width: 6px;
  cursor: ew-resize;
}
.ld-popover-resize-ne,
.ld-popover-resize-nw,
.ld-popover-resize-se,
.ld-popover-resize-sw {
  width: 12px;
  height: 12px;
  z-index: 3;
}
.ld-popover-resize-ne {
  top: 0;
  right: 0;
  cursor: nesw-resize;
}
.ld-popover-resize-nw {
  top: 0;
  left: 0;
  cursor: nwse-resize;
}
.ld-popover-resize-se {
  bottom: 0;
  right: 0;
  cursor: nwse-resize;
}
.ld-popover-resize-sw {
  bottom: 0;
  left: 0;
  cursor: nesw-resize;
}
.ld-popover-resize-se::after {
  content: "";
  position: absolute;
  right: 3px;
  bottom: 3px;
  width: 6px;
  height: 6px;
  border-right: 1.5px solid var(--ld-muted-fg);
  border-bottom: 1.5px solid var(--ld-muted-fg);
  border-bottom-right-radius: 1px;
  opacity: 0.45;
  transition: opacity 120ms ease, border-color 120ms ease;
}
.ld-popover-resize-se:hover::after,
.ld-root[data-ld-layout="popover"] .ld-drawer.ld-popover-resizing .ld-popover-resize-se::after {
  opacity: 0.9;
  border-color: var(--ld-primary);
}
.ld-drawer-search {
  margin-bottom: 10px;
}
.ld-search-input {
  width: 100%;
  appearance: none;
  background: var(--ld-secondary);
  color: var(--ld-fg);
  border: 1px solid var(--ld-border);
  border-radius: 6px;
  padding: 6px 9px;
  font-family: var(--ld-font-sans);
  font-size: 12px;
  line-height: 1.3;
  outline: none;
  transition: border-color 120ms ease;
}
.ld-search-input::placeholder {
  color: var(--ld-muted-fg);
}
.ld-search-input:focus {
  border-color: var(--ld-primary);
}
.ld-search-status {
  display: block;
  margin-top: 4px;
  font-size: 11px;
  color: var(--ld-muted-fg);
}
.ld-search-status[hidden] {
  display: none;
}
.ld-drawer-empty {
  padding: 8px 2px;
}
.ld-drawer-empty[hidden],
.ld-drawer-content[hidden] {
  display: none;
}
.ld-drawer-empty-title {
  margin: 0 0 4px;
  font-size: 13px;
  font-weight: 600;
  color: var(--ld-fg);
}
.ld-drawer-empty-hint {
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
  color: var(--ld-muted-fg);
}
.ld-drawer-breadcrumb {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  margin-bottom: 6px;
  font-family: var(--ld-font-mono);
  font-size: 11px;
  line-height: 1.35;
  color: var(--ld-muted-fg);
}
.ld-drawer-breadcrumb[hidden] {
  display: none;
}
.ld-crumb {
  min-width: 0;
  overflow-wrap: anywhere;
}
.ld-crumb-sep {
  opacity: 0.55;
}
.ld-drawer-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.ld-drawer-heading {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  min-width: 0;
}
.ld-drawer-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.3;
  color: var(--ld-fg);
}
.ld-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  background: var(--ld-secondary);
  color: var(--ld-muted-fg);
  border: 1px solid var(--ld-border);
}
.ld-badge[hidden] {
  display: none;
}
.ld-tooltip-code, .ld-drawer-code {
  font-family: var(--ld-font-mono);
}
.ld-tooltip-code {
  margin: 4px 6px 0 0;
}
.ld-resources {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  margin-top: 10px;
}
.ld-badge[data-ld-role="default"] {
  color: color-mix(in oklab, var(--ld-primary) 55%, var(--ld-fg));
  border-color: color-mix(in oklab, var(--ld-primary) 40%, var(--ld-border));
}
.ld-badge[data-ld-role="added"] {
  color: color-mix(in oklab, var(--ld-success) 55%, var(--ld-fg));
  border-color: color-mix(in oklab, var(--ld-success) 40%, var(--ld-border));
}
.ld-badge[data-ld-role="changed"] {
  color: color-mix(in oklab, var(--ld-accent) 55%, var(--ld-fg));
  border-color: color-mix(in oklab, var(--ld-accent) 40%, var(--ld-border));
}
.ld-badge[data-ld-role="removed"] {
  color: color-mix(in oklab, var(--ld-destructive) 55%, var(--ld-fg));
  border-color: color-mix(in oklab, var(--ld-destructive) 40%, var(--ld-border));
}
.ld-badge[data-ld-role="risk"] {
  color: color-mix(in oklab, var(--ld-warning) 55%, var(--ld-fg));
  border-color: color-mix(in oklab, var(--ld-warning) 40%, var(--ld-border));
}
.ld-drawer-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
.ld-drawer-btn {
  appearance: none;
  border: 1px solid var(--ld-border);
  background: var(--ld-secondary);
  color: var(--ld-fg);
  border-radius: 6px;
  padding: 4px 8px;
  font-size: 11.5px;
  font-family: var(--ld-font-sans);
  line-height: 1.2;
  cursor: pointer;
}
.ld-drawer-btn:hover {
  border-color: var(--ld-primary);
}
.ld-drawer-btn:focus-visible {
  outline: 2px solid var(--ld-primary);
  outline-offset: 1px;
}
.ld-drawer-btn[hidden] {
  display: none;
}
.ld-drawer-body {
  margin-top: 10px;
  max-height: 260px;
  overflow-y: auto;
  font-size: 13px;
  line-height: 1.5;
  color: var(--ld-fg);
}
.ld-drawer-body:empty {
  display: none;
}
.ld-root[data-ld-layout="split-right"] .ld-drawer-body {
  max-height: 420px;
}
.ld-drawer-body > :first-child {
  margin-top: 0;
}
.ld-drawer-body > :last-child {
  margin-bottom: 0;
}
.ld-drawer-body p {
  margin: 0 0 8px;
}
.ld-drawer-body ul,
.ld-drawer-body ol {
  margin: 6px 0 8px;
  padding-left: 20px;
}
.ld-drawer-body li + li {
  margin-top: 3px;
}
.ld-drawer-body code {
  font-family: var(--ld-font-mono);
  font-size: 0.9em;
  background: var(--ld-code-bg);
  padding: 1px 4px;
  border-radius: 4px;
}
.ld-drawer-body pre {
  margin: 8px 0;
  padding: 10px 12px;
  background: var(--ld-code-bg);
  border: 1px solid var(--ld-border);
  border-radius: 6px;
  overflow-x: auto;
  font-family: var(--ld-font-mono);
  font-size: 12px;
  line-height: 1.45;
}
.ld-drawer-body pre code {
  background: transparent;
  padding: 0;
}
.ld-drawer-body blockquote {
  margin: 8px 0;
  padding: 2px 0 2px 12px;
  border-left: 3px solid var(--ld-border);
  color: var(--ld-muted-fg);
}
.ld-drawer-body a {
  color: var(--ld-primary);
  text-decoration: underline;
  text-underline-offset: 2px;
}
.ld-sources-section {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--ld-border);
}
.ld-sources-section[hidden] {
  display: none;
}
.ld-sources-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--ld-muted-fg);
  margin-bottom: 6px;
  letter-spacing: 0.02em;
}
.ld-sources {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--ld-border);
}
.ld-sources-section .ld-sources {
  margin-top: 0;
  padding-top: 0;
  border-top: 0;
}
.ld-sources[hidden] {
  display: none;
}
.ld-source-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--ld-code-bg);
  color: var(--ld-muted-fg);
  border: 1px solid var(--ld-border);
  font-family: var(--ld-font-mono);
  font-size: 11px;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
@media (max-width: 640px) {
  .ld-split {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }
  .ld-root[data-ld-layout="split-right"] .ld-drawer {
    position: static;
  }
  .ld-root[data-ld-layout="split-right"] .ld-drawer-body {
    max-height: 260px;
  }
}
@media (max-width: 560px) {
  .ld-toolbar {
    top: 4px;
    left: 4px;
    gap: 4px;
    opacity: 0.78;
  }
  .ld-tb-round {
    width: 28px;
    height: 28px;
  }
  .ld-tb-zoom {
    width: 28px;
  }
  .ld-tb-zoom .ld-tb-btn {
    width: 26px;
    height: 25px;
    font-size: 13px;
  }
  .ld-tb-actual {
    font-size: 9.5px;
  }
  .ld-tb-zoom-pct {
    font-size: 8px;
  }
  .ld-root .ld-stage:has(> .ld-toolbar) {
    padding-left: 38px;
    min-height: 38px;
  }
  .ld-root .ld-stage:has(> .ld-toolbar .ld-tb-branch) {
    min-height: 70px;
  }
  .ld-root .ld-stage:has(> .ld-toolbar .ld-tb-zoom) {
    min-height: 190px;
  }
  .ld-root .ld-stage:has(> .ld-toolbar .ld-tb-branch):has(> .ld-toolbar .ld-tb-zoom) {
    min-height: 222px;
  }
  .ld-root[data-ld-color-scheme="light"] .ld-stage:has(> .ld-toolbar),
  .ld-root[data-ld-color-scheme="dark"] .ld-stage:has(> .ld-toolbar),
  .ld-root[data-ld-theme="editorial"] .ld-stage:has(> .ld-toolbar),
  .ld-root[data-ld-theme="sketch"][data-ld-sketch-palette="paper"] .ld-stage:has(> .ld-toolbar) {
    padding-left: 42px;
  }
}`,
  );

  if (target === "standalone") {
    blocks.push(
      `.ld-page {
  max-width: 1200px;
  margin: 0 auto;
  padding: 24px 16px;
}
.ld-page[data-ld-layout="split-right"] {
  max-width: 1360px;
}
.ld-doc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}
.ld-doc-heading {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  min-width: 0;
}
.ld-doc-title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  line-height: 1.3;
  color: var(--foreground, light-dark(#0f172a, #e2e8f0));
}
.ld-theme-toggle {
  appearance: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid var(--border, light-dark(#cbd5e1, #334155));
  background: var(--card, light-dark(#f8fafc, #111827));
  color: var(--foreground, light-dark(#0f172a, #e2e8f0));
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.2;
  cursor: pointer;
}
.ld-theme-toggle:hover {
  background: var(--secondary, light-dark(#f1f5f9, #1e293b));
}
.ld-theme-toggle:focus-visible {
  outline: 2px solid var(--primary, light-dark(#1d4ed8, #60a5fa));
  outline-offset: 2px;
}
@media (max-width: 560px) {
  .ld-page {
    padding: 14px 10px;
  }
}`,
    );
  }

  return blocks.join("\n");
}
