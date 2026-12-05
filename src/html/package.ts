import { colorLabel, isColorRole } from "../authoring/colors.js";
import type { ColorRole } from "../authoring/colors.js";
import {
  assertSafeRenderedSvg,
  escapeHtml,
  escapeJsonForScript,
  namespaceSvgIds,
  renderSafeCommonMark,
} from "./sanitize.js";
import { buildViewerStyles } from "./styles.js";
import type {
  HtmlArtifactPage,
  HtmlDiagramArtifact,
  HtmlDocumentOptions,
  HtmlFragmentOptions,
  HtmlObjectDetails,
  HtmlPackagingTarget,
} from "./types.js";
import { buildViewerScript } from "./viewerScript.js";

export { namespaceSvgIds } from "./sanitize.js";

const INSTANCE_ID_RE = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
const NONCE_RE = /^[A-Za-z0-9+/=_-]{1,128}$/;

function assertValidArtifact(artifact: HtmlDiagramArtifact): void {
  if (
    !artifact ||
    typeof artifact !== "object" ||
    artifact.format !== "locus-draw-html" ||
    artifact.version !== 1 ||
    !Array.isArray(artifact.pages) ||
    artifact.pages.length === 0
  ) {
    throw new Error(
      'Invalid HtmlDiagramArtifact: expected format "locus-draw-html", version 1, and at least one page.',
    );
  }
  for (let i = 0; i < artifact.pages.length; i += 1) {
    const page = artifact.pages[i];
    if (
      !page ||
      typeof page !== "object" ||
      typeof page.svg !== "string" ||
      !Array.isArray(page.viewBox) ||
      page.viewBox.length !== 4 ||
      !page.viewBox.every((n) => typeof n === "number" && Number.isFinite(n)) ||
      page.viewBox[2] <= 0 ||
      page.viewBox[3] <= 0
    ) {
      throw new Error(
        `Invalid HtmlDiagramArtifact page at index ${i}: expected svg string and finite positive viewBox.`,
      );
    }
    assertSafeRenderedSvg(page.svg);
  }
}

const normText = (value?: string) => (value ?? "").replace(/\s+/g, " ").trim();

function objectHasDetails(obj: HtmlObjectDetails | undefined): boolean {
  if (!obj) return false;
  const titleKey = normText(obj.title);
  const hasExtraSummary = Boolean(normText(obj.summary) && normText(obj.summary) !== titleKey);
  const hasDetails = Boolean(typeof obj.detailsHtml === "string" && obj.detailsHtml.trim().length > 0)
    || Boolean(typeof obj.details === "string" && normText(obj.details).length > 0);
  const hasSources = Array.isArray(obj.sources) && obj.sources.length > 0;
  return hasExtraSummary || hasDetails || hasSources;
}

function sanitizePageObjects(
  objects: Record<string, HtmlObjectDetails> | undefined,
): Record<string, HtmlObjectDetails> {
  if (!objects || typeof objects !== "object") {
    return {};
  }
  const clean: Record<string, HtmlObjectDetails> = {};
  for (const [key, obj] of Object.entries(objects)) {
    if (!obj || typeof obj !== "object") continue;
    const copy: HtmlObjectDetails = { ...obj };
    if (typeof copy.details === "string" && copy.details.trim().length > 0) {
      copy.detailsHtml = copy.detailsFormat === "commonmark-v1"
        ? renderSafeCommonMark(copy.details)
        : `<p>${escapeHtml(copy.details)}</p>`;
    } else {
      delete copy.detailsHtml;
    }
    clean[key] = copy;
  }
  return clean;
}

function assertValidInstanceId(instanceId: string): string {
  if (typeof instanceId !== "string" || !INSTANCE_ID_RE.test(instanceId)) {
    throw new Error(
      `Invalid instanceId "${String(instanceId)}": must match ${INSTANCE_ID_RE.source}.`,
    );
  }
  return instanceId;
}

function resolveDocumentInstanceId(
  artifact: HtmlDiagramArtifact,
  instanceId: string | undefined,
): string {
  if (instanceId !== undefined) {
    return assertValidInstanceId(instanceId);
  }
  const raw = typeof artifact.id === "string" && artifact.id.length > 0
    ? artifact.id
    : "diagram";
  let cleaned = raw.replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^[^A-Za-z0-9]+/, "");
  if (cleaned.length === 0) {
    cleaned = "diagram";
  }
  if (!/^[A-Za-z]/.test(cleaned)) {
    cleaned = `ld-${cleaned}`;
  }
  const candidate = cleaned.slice(0, 64);
  return INSTANCE_ID_RE.test(candidate) ? candidate : "diagram";
}

function validateNonce(nonce: string | undefined): string {
  if (nonce === undefined) {
    return "";
  }
  if (typeof nonce !== "string" || !NONCE_RE.test(nonce)) {
    throw new Error(
      `Invalid CSP nonce: must match ${NONCE_RE.source}.`,
    );
  }
  return ` nonce="${nonce}"`;
}

function uniqueRoles(roles: readonly ColorRole[] | undefined): ColorRole[] {
  if (!Array.isArray(roles)) {
    return [];
  }
  const seen: ColorRole[] = [];
  for (const role of roles) {
    if (isColorRole(role) && !seen.includes(role)) {
      seen.push(role);
    }
  }
  return seen;
}

function renderLegend(roles: readonly ColorRole[], interactive: boolean): string {
  if (roles.length <= 1) {
    return "";
  }
  const chips = roles.map((role) => {
    const label = isColorRole(role) ? colorLabel(role) : role;
    const escapedRole = escapeHtml(role);
    const escapedLabel = escapeHtml(label);
    if (interactive) {
      return `<button type="button" class="ld-chip" data-ld-role="${escapedRole}" aria-pressed="false"><span class="ld-chip-dot" aria-hidden="true"></span><span>${escapedLabel}</span></button>`;
    }
    return `<span class="ld-chip" data-ld-role="${escapedRole}"><span class="ld-chip-dot" aria-hidden="true"></span><span>${escapedLabel}</span></span>`;
  });
  return `<div class="ld-legend" role="group" aria-label="Diagram legend">${chips.join("")}</div>`;
}

function renderToolbar(hasBranches: boolean): string {
  const branchBtn = hasBranches
    ? `<button type="button" class="ld-tb-btn" data-ld-branches-toggle="collapse" aria-label="Collapse all branches" title="Collapse or expand branches">Fold</button>`
    : "";
  return `<div class="ld-toolbar" role="toolbar" aria-label="Diagram view controls"><button type="button" class="ld-tb-btn" data-ld-zoom="out" aria-label="Zoom out" title="Zoom out">&minus;</button><button type="button" class="ld-tb-btn" data-ld-zoom="fit" aria-label="Fit diagram to view" title="Fit to view" aria-pressed="true">Fit</button><button type="button" class="ld-tb-btn" data-ld-zoom="actual" aria-label="Actual size (1:1)" title="Actual size (1:1)" aria-pressed="false">1:1</button><button type="button" class="ld-tb-btn" data-ld-zoom="in" aria-label="Zoom in" title="Zoom in">+</button>${branchBtn}</div>`;
}

function renderDrawer(): string {
  return `<aside class="ld-drawer" hidden aria-live="polite"><div class="ld-drawer-header"><div class="ld-drawer-heading"><h3 class="ld-drawer-title"></h3><span class="ld-badge ld-drawer-kind"></span><span class="ld-badge ld-drawer-role" hidden></span></div><div class="ld-drawer-actions"><button type="button" class="ld-drawer-btn ld-drawer-fold" hidden>Collapse branch</button><button type="button" class="ld-drawer-btn ld-drawer-copy">Copy</button><button type="button" class="ld-drawer-btn ld-drawer-close" aria-label="Close details">&times;</button></div></div><div class="ld-drawer-body"></div><div class="ld-sources" hidden></div></aside>`;
}

function renderPageBlock(
  page: HtmlArtifactPage,
  pageIndex: number,
  instanceId: string,
  opts: {
    interactive: boolean;
    zoom: boolean;
    legend: boolean;
  },
): string {
  const prefix = `${instanceId}-p${pageIndex}`;
  const namespacedSvg = namespaceSvgIds(page.svg, prefix);
  const branches = page.branches ?? {};
  const hasBranches = Object.values(branches).some(
    (desc) => Array.isArray(desc) && desc.length > 0,
  );

  const cleanObjects = sanitizePageObjects(page.objects);
  const hasAnyDetails = Object.values(cleanObjects).some(objectHasDetails);

  const tooltipHtml = opts.interactive && hasAnyDetails
    ? `<div class="ld-tooltip" role="tooltip" hidden><div class="ld-tooltip-title"></div><div class="ld-tooltip-summary" hidden></div></div>`
    : "";
  const toolbarHtml =
    opts.interactive && opts.zoom ? renderToolbar(hasBranches) : "";
  const legendHtml = opts.legend
    ? renderLegend(uniqueRoles(page.roles), opts.interactive)
    : "";
  const drawerHtml = opts.interactive && hasAnyDetails ? renderDrawer() : "";

  const payload = {
    pageId: page.id,
    viewBox: page.viewBox,
    minFontSize: page.minFontSize,
    objects: cleanObjects,
    adjacency: page.adjacency ?? {},
    branches,
  };
  const dataScript = `<script type="application/json" class="ld-data">${escapeJsonForScript(payload)}</script>`;

  return `<div class="ld-page-block" data-ld-page-index="${pageIndex}" data-ld-page-id="${escapeHtml(page.id || `page-${pageIndex}`)}"><div class="ld-stage">${namespacedSvg}${tooltipHtml}${toolbarHtml}</div>${legendHtml}${drawerHtml}${dataScript}</div>`;
}

interface InternalFragmentOptions {
  instanceId: string;
  target: HtmlPackagingTarget;
  nonceAttr: string;
  interactive: boolean;
  zoom: boolean;
  legend: boolean;
  includeStyle: boolean;
  includeScript: boolean;
}

function renderFragmentInternal(
  artifact: HtmlDiagramArtifact,
  opts: InternalFragmentOptions,
): string {
  const styleBlock = opts.includeStyle
    ? `<style${opts.nonceAttr}>${buildViewerStyles({
        target: opts.target,
        theme: artifact.theme,
        sketchPalette: artifact.sketchPalette,
      })}</style>`
    : "";

  const pagesHtml = artifact.pages
    .map((page, index) =>
      renderPageBlock(page, index, opts.instanceId, {
        interactive: opts.interactive,
        zoom: opts.zoom,
        legend: opts.legend,
      }),
    )
    .join("");

  const scriptBlock = opts.includeScript
    ? `<script${opts.nonceAttr}>${buildViewerScript()}</script>`
    : "";

  const paletteAttr = artifact.sketchPalette
    ? ` data-ld-sketch-palette="${escapeHtml(artifact.sketchPalette)}"`
    : "";

  return `<div class="ld-root" data-ld-instance="${escapeHtml(opts.instanceId)}" data-ld-theme="${escapeHtml(artifact.theme)}"${paletteAttr}>${styleBlock}${pagesHtml}${scriptBlock}</div>`;
}

export function toHtmlFragment(
  artifact: HtmlDiagramArtifact,
  options: HtmlFragmentOptions,
): string {
  assertValidArtifact(artifact);
  if (!options || typeof options !== "object") {
    throw new Error("HtmlFragmentOptions with a valid instanceId is required.");
  }
  const instanceId = assertValidInstanceId(options.instanceId);
  const nonceAttr = validateNonce(options.nonce);
  const target: HtmlPackagingTarget = options.target ?? "t3";
  const interactive = options.interactive !== false;
  const zoom = options.zoom !== false;
  const legend = options.legend !== false;

  const includeStyle = target !== "embed";
  const includeScript =
    target === "embed" ? options.interactive === true : interactive;
  const effectiveInteractive = target === "embed" ? includeScript : interactive;

  return renderFragmentInternal(artifact, {
    instanceId,
    target,
    nonceAttr,
    interactive: effectiveInteractive,
    zoom,
    legend,
    includeStyle,
    includeScript,
  });
}

export function toHtmlDocument(
  artifact: HtmlDiagramArtifact,
  options: HtmlDocumentOptions = {},
): string {
  assertValidArtifact(artifact);
  const target = options.target ?? "standalone";
  const instanceId = resolveDocumentInstanceId(artifact, options.instanceId);
  const nonceAttr = validateNonce(options.nonce);
  const lang =
    typeof options.lang === "string" && options.lang.trim().length > 0
      ? options.lang.trim()
      : "en";
  const interactive = options.interactive !== false;
  const zoom = options.zoom !== false;
  const legend = options.legend !== false;

  if (target === "t3") {
    const fragment = renderFragmentInternal(artifact, {
      instanceId,
      target: "t3",
      nonceAttr,
      interactive,
      zoom,
      legend,
      includeStyle: true,
      includeScript: interactive,
    });
    return `<!doctype html><html lang="${escapeHtml(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>${fragment}</body></html>`;
  }

  const title = options.title ?? artifact.title ?? "Diagram";
  const styles = buildViewerStyles({
    target: "standalone",
    theme: artifact.theme,
    sketchPalette: artifact.sketchPalette,
  });
  const fragment = renderFragmentInternal(artifact, {
    instanceId,
    target: "standalone",
    nonceAttr,
    interactive,
    zoom,
    legend,
    includeStyle: false,
    includeScript: interactive,
  });
  const themeToggle = interactive
    ? `<button type="button" class="ld-theme-toggle" data-ld-theme-toggle aria-label="Toggle color theme">Theme: Auto</button>`
    : "";

  return `<!doctype html><html lang="${escapeHtml(lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>${escapeHtml(title)}</title><style${nonceAttr}>${styles}</style></head><body><main class="ld-page"><header class="ld-doc-header"><h1 class="ld-doc-title">${escapeHtml(title)}</h1>${themeToggle}</header>${fragment}</main></body></html>`;
}
