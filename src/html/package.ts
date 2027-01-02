import { isColorRole } from "../authoring/colors.js";
import type { ColorRole } from "../authoring/colors.js";
import { TREE_PORT_OFFSET } from "../geometry/treePort.js";
import { getViewerStrings, resolveViewerLocale, type ViewerStrings } from "./i18n.js";
import {
  assertSafeRenderedSvg,
  describeInteractiveSvg,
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
  HtmlFoldControlSide,
  HtmlFragmentOptions,
  HtmlInitialSelection,
  HtmlObjectDetails,
  HtmlPackagingTarget,
  HtmlViewerLayout,
  HtmlViewerLocale,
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
  const hasStructuredMeta = Boolean(obj.code || obj.tags?.length || obj.links?.length)
    || (Array.isArray(obj.breadcrumb) && obj.breadcrumb.length > 0)
    || Boolean(normText(obj.kindLabel))
    || Boolean(normText(obj.statusLabel));
  return hasExtraSummary || hasDetails || hasSources || hasStructuredMeta;
}

function safeLink(href: string): boolean {
  if (/^#[\w.-]+$/.test(href)) return true;
  if (!/^https:\/\//i.test(href)) return false;
  try {
    const url = new URL(href);
    return Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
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
    if (Array.isArray(copy.breadcrumb)) {
      const crumbs = copy.breadcrumb
        .map((segment) => String(segment).trim())
        .filter((segment) => segment.length > 0);
      if (crumbs.length > 0) copy.breadcrumb = crumbs;
      else delete copy.breadcrumb;
    } else {
      delete copy.breadcrumb;
    }
    if (typeof copy.kindLabel === "string" && copy.kindLabel.trim().length > 0) {
      copy.kindLabel = copy.kindLabel.trim();
    } else {
      delete copy.kindLabel;
    }
    if (typeof copy.statusLabel === "string" && copy.statusLabel.trim().length > 0) {
      copy.statusLabel = copy.statusLabel.trim();
    } else {
      delete copy.statusLabel;
    }
    if (typeof copy.code === "string" && copy.code.trim()) copy.code = copy.code.trim();
    else delete copy.code;
    const tags = Array.isArray(copy.tags) ? copy.tags.filter(tag => typeof tag === "string" && tag.trim()) : [];
    const links = Array.isArray(copy.links) ? copy.links.filter(link =>
      typeof link?.label === "string" && link.label.trim() && typeof link.href === "string" && safeLink(link.href)) : [];
    if (tags.length) copy.tags = tags;
    else delete copy.tags;
    if (links.length) copy.links = links;
    else delete copy.links;
    if (tags.length || links.length) {
      const pills = tags.map(tag => `<span class="ld-badge">${escapeHtml(tag)}</span>`);
      const anchors = links.map(({ href, label }) => {
        const external = href.startsWith("#") ? "" : ' target="_blank" rel="noopener noreferrer"';
        return `<a href="${escapeHtml(href)}"${external}>${escapeHtml(label)}</a>`;
      });
      copy.detailsHtml = renderInitialDrawerBody(copy)
        + ` <div class="ld-resources">${[...pills, ...anchors].join(" ")}</div>`;
    }
    clean[key] = copy;
  }
  return clean;
}

function hasOwnKey(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function resolveInitialSelectionKey(
  selection: HtmlInitialSelection | undefined,
  objects: Record<string, HtmlObjectDetails>,
): string | undefined {
  if (!selection) return undefined;
  if (typeof selection === "string") {
    const trimmed = selection.trim();
    if (!trimmed) return undefined;
    if (hasOwnKey(objects, trimmed) && objectHasDetails(objects[trimmed])) return trimmed;
    for (const kind of ["node", "edge", "area"] as const) {
      const candidate = `${kind}:${trimmed}`;
      if (hasOwnKey(objects, candidate) && objectHasDetails(objects[candidate])) return candidate;
    }
    return undefined;
  }
  if (
    typeof selection === "object" &&
    typeof selection.kind === "string" &&
    typeof selection.id === "string"
  ) {
    const candidate = `${selection.kind}:${selection.id.trim()}`;
    if (hasOwnKey(objects, candidate) && objectHasDetails(objects[candidate])) return candidate;
  }
  return undefined;
}

function resolveLayout(layout: HtmlViewerLayout | undefined): HtmlViewerLayout {
  if (layout === "split-right" || layout === "popover") return layout;
  return "stacked";
}

function normalizeHeaderMeta(headerMeta: string | undefined): string | undefined {
  if (typeof headerMeta !== "string") return undefined;
  const trimmed = headerMeta.trim();
  return trimmed.length > 0 ? trimmed : undefined;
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

function renderLegend(
  roles: readonly ColorRole[],
  interactive: boolean,
  ui: ViewerStrings,
): string {
  if (roles.length <= 1) {
    return "";
  }
  const chips = roles.map((role) => {
    const label = isColorRole(role) ? ui.roleLabels[role] : role;
    const escapedRole = escapeHtml(role);
    const escapedLabel = escapeHtml(label);
    if (interactive) {
      return `<button type="button" class="ld-chip" data-ld-role="${escapedRole}" aria-pressed="false"><span class="ld-chip-dot" aria-hidden="true"></span><span>${escapedLabel}</span></button>`;
    }
    return `<span class="ld-chip" data-ld-role="${escapedRole}"><span class="ld-chip-dot" aria-hidden="true"></span><span>${escapedLabel}</span></span>`;
  });
  return `<div class="ld-legend" role="group" aria-label="${escapeHtml(ui.legendAria)}">${chips.join("")}</div>`;
}

const ICON_THEME_AUTO = `<svg class="ld-tb-icon ld-tb-icon-auto" viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.5" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2.4 2"/><circle cx="8" cy="8" r="3.8" stroke="currentColor" stroke-width="1.2"/><path d="M8 4.2A3.8 3.8 0 0 1 8 11.8Z" fill="currentColor"/></svg>`;
const ICON_THEME_LIGHT = `<svg class="ld-tb-icon ld-tb-icon-light" viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="3" stroke="currentColor" stroke-width="1.4"/><path d="M8 1.5v1.7M8 12.8v1.7M1.5 8h1.7M12.8 8h1.7M3.4 3.4l1.2 1.2M11.4 11.4l1.2 1.2M12.6 3.4l-1.2 1.2M4.6 11.4l-1.2 1.2" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`;
const ICON_THEME_DARK = `<svg class="ld-tb-icon ld-tb-icon-dark" viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true"><path d="M12.8 10.2A5.5 5.5 0 0 1 5.8 3.2a5.5 5.5 0 1 0 7 7Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
const ICON_FIT = `<svg class="ld-tb-icon" viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true"><path d="M2.5 5.5V3.5a1 1 0 0 1 1-1h2M10.5 2.5h2a1 1 0 0 1 1 1v2M13.5 10.5v2a1 1 0 0 1-1 1h-2M5.5 13.5h-2a1 1 0 0 1-1-1v-2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON_BRANCH_COLLAPSE = `<svg class="ld-tb-icon ld-tb-icon-collapse" viewBox="0 0 16 16" width="15" height="15" fill="none" aria-hidden="true"><path d="M4.5 2.5L8 6l3.5-3.5M4.5 13.5L8 10l3.5 3.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON_BRANCH_EXPAND = `<svg class="ld-tb-icon ld-tb-icon-expand" viewBox="0 0 16 16" width="15" height="15" fill="none" aria-hidden="true"><path d="M4.5 6.5L8 3l3.5 3.5M4.5 9.5L8 13l3.5-3.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function renderToolbar(opts: {
  zoom: boolean;
  hasNestedBranches: boolean;
  locale: HtmlViewerLocale;
  ui: ViewerStrings;
}): string {
  const { zoom, hasNestedBranches, locale, ui } = opts;
  const branchBtn = hasNestedBranches
    ? `<button type="button" class="ld-tb-btn ld-tb-round ld-tb-branch" data-ld-branches-toggle="collapse" aria-label="${escapeHtml(ui.foldAllAria)}" title="${escapeHtml(ui.foldAllAria)}">${ICON_BRANCH_COLLAPSE}${ICON_BRANCH_EXPAND}</button>`
    : "";
  const zoomControls = zoom
    ? `<div class="ld-tb-zoom" role="group" aria-label="${escapeHtml(ui.toolbarAria)}"><button type="button" class="ld-tb-btn" data-ld-zoom="in" aria-label="${escapeHtml(ui.zoomInAria)}" title="${escapeHtml(ui.zoomInAria)}">+</button><button type="button" class="ld-tb-btn" data-ld-zoom="out" aria-label="${escapeHtml(ui.zoomOutAria)}" title="${escapeHtml(ui.zoomOutAria)}">&minus;</button></div><button type="button" class="ld-tb-btn ld-tb-round ld-tb-zoom-pct" data-ld-zoom="reset" aria-label="Zoom 100%, reset to fit" title="Reset zoom (0)">100%</button><button type="button" class="ld-tb-btn ld-tb-round ld-tb-fit" data-ld-zoom="fit" aria-label="${escapeHtml(ui.zoomFitAria)}" title="${escapeHtml(ui.zoomFitTitle)}" aria-pressed="true">${ICON_FIT}</button><button type="button" class="ld-tb-btn ld-tb-round ld-tb-actual" data-ld-zoom="actual" aria-label="${escapeHtml(ui.zoomActualAria)}" title="${escapeHtml(ui.zoomActualAria)}" aria-pressed="false">${escapeHtml(ui.zoomActualLabel)}</button>`
    : "";
  const themeBtn = `<button type="button" class="ld-tb-btn ld-tb-round ld-tb-theme" data-ld-theme-toggle data-ld-theme-state="auto" data-ld-locale="${escapeHtml(locale)}" aria-label="${escapeHtml(ui.themeAuto)}" title="${escapeHtml(ui.themeAuto)}">${ICON_THEME_AUTO}${ICON_THEME_LIGHT}${ICON_THEME_DARK}</button>`;
  return `<div class="ld-toolbar" role="toolbar" aria-label="${escapeHtml(ui.toolbarAria)}">${branchBtn}${zoomControls}${themeBtn}</div>`;
}

function renderFoldControlsSvg(
  foldControls: Record<string, [number, number]> | undefined,
  foldControlSides: Record<string, HtmlFoldControlSide> | undefined,
  objects: Record<string, HtmlObjectDetails>,
  ui: ViewerStrings,
  hasReflow: boolean,
): string {
  if (!foldControls || typeof foldControls !== "object") return "";
  const entries = Object.entries(foldControls).filter(
    ([, coords]) =>
      Array.isArray(coords)
      && coords.length === 2
      && coords.every((n) => typeof n === "number" && Number.isFinite(n)),
  );
  if (entries.length === 0) return "";
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const items = entries.map(([key, [px, py]]) => {
    const obj = hasOwnKey(objects, key) ? objects[key] : undefined;
    const title = normText(obj?.title || obj?.id);
    const label = title ? `${ui.collapseBranch} ${title}` : ui.collapseBranch;
    const cx = r2(px);
    const cy = r2(py);
    const side: HtmlFoldControlSide = foldControlSides && hasOwnKey(foldControlSides, key)
      ? foldControlSides[key]
      : "right";
    const isBottom = side === "bottom";
    // Right-side ports use left (<) / right (>) chevrons; bottom-side ports use up (^) / down (v) chevrons.
    const expPath = isBottom
      ? `M${r2(cx - 4)} ${r2(cy + 1.8)}L${cx} ${r2(cy - 2.2)}L${r2(cx + 4)} ${r2(cy + 1.8)}`
      : `M${r2(cx + 1.8)} ${r2(cy - 4)}L${r2(cx - 2.2)} ${cy}L${r2(cx + 1.8)} ${r2(cy + 4)}`;
    const colPath = isBottom
      ? `M${r2(cx - 4)} ${r2(cy - 1.8)}L${cx} ${r2(cy + 2.2)}L${r2(cx + 4)} ${r2(cy - 1.8)}`
      : `M${r2(cx - 1.8)} ${r2(cy - 4)}L${r2(cx + 2.2)} ${cy}L${r2(cx - 1.8)} ${r2(cy + 4)}`;
    const sideAttr = isBottom ? ` data-ld-fold-side="bottom"` : "";
    // Anchor vertical reflow displacement to the owner's border Y so a bottom button never shifts into its folded owner.
    const ownerY = isBottom ? r2(cy - TREE_PORT_OFFSET) : cy;
    const yAttr = hasReflow ? ` data-ld-y="${ownerY},${ownerY}"` : "";
    return `<g class="ld-fold-btn" data-ld-fold-btn="${escapeHtml(key)}"${sideAttr} data-locus-object="${escapeHtml(key)}"${yAttr} role="button" tabindex="0" aria-expanded="true" aria-label="${escapeHtml(label)}">`
      + `<circle class="ld-fold-hit" cx="${cx}" cy="${cy}" r="14" fill="transparent" stroke="transparent"/>`
      + `<circle class="ld-fold-bg" cx="${cx}" cy="${cy}" r="10"/>`
      + `<path class="ld-fold-glyph ld-fold-glyph-exp" d="${expPath}" fill="none"/>`
      + `<path class="ld-fold-glyph ld-fold-glyph-col" d="${colPath}" fill="none"/>`
      + `</g>`;
  });
  return `<g class="ld-fold-controls">${items.join("")}</g>`;
}

function renderInitialDrawerBody(obj: HtmlObjectDetails | undefined): string {
  if (!obj) return "";
  if (typeof obj.detailsHtml === "string" && obj.detailsHtml.trim().length > 0) {
    return obj.detailsHtml;
  }
  const titleKey = normText(obj.title);
  const extraSummary = normText(obj.summary) && normText(obj.summary) !== titleKey
    ? obj.summary!.trim()
    : "";
  const fallback = extraSummary || (typeof obj.details === "string" ? obj.details.trim() : "");
  return fallback ? `<p>${escapeHtml(fallback)}</p>` : "";
}

function renderBreadcrumbHtml(crumbs: readonly string[] | undefined): string {
  if (!crumbs || crumbs.length === 0) return "";
  return crumbs
    .map((segment, index) => {
      const sep = index > 0 ? `<span class="ld-crumb-sep" aria-hidden="true">/</span>` : "";
      return `${sep}<span class="ld-crumb">${escapeHtml(segment)}</span>`;
    })
    .join("");
}

function renderDrawer(opts: {
  layout: HtmlViewerLayout;
  locale: HtmlViewerLocale;
  interactive: boolean;
  ui: ViewerStrings;
  initialKey?: string;
  initialObj?: HtmlObjectDetails;
  initialHasBranch: boolean;
}): string {
  const { layout, interactive, ui, initialKey, initialObj, initialHasBranch } = opts;
  const isSplit = layout === "split-right";
  const hasInitial = Boolean(initialKey && initialObj);

  const drawerHidden = !isSplit && !hasInitial ? " hidden" : "";
  const emptyHidden = !isSplit || hasInitial ? " hidden" : "";
  const contentHidden = isSplit && !hasInitial ? " hidden" : "";

  const searchHtml = isSplit && interactive
    ? `<div class="ld-drawer-search"><input type="search" class="ld-search-input" placeholder="${escapeHtml(ui.searchPlaceholder)}" aria-label="${escapeHtml(ui.searchAria)}" autocomplete="off" spellcheck="false"><span class="ld-search-status" hidden></span></div>`
    : "";

  const emptyHtml = isSplit
    ? `<div class="ld-drawer-empty"${emptyHidden}><div class="ld-drawer-empty-title">${escapeHtml(ui.emptyTitle)}</div><p class="ld-drawer-empty-hint">${escapeHtml(ui.emptyHint)}</p></div>`
    : "";

  const crumbs = initialObj?.breadcrumb;
  const breadcrumbHtml = renderBreadcrumbHtml(crumbs);
  const breadcrumbHidden = breadcrumbHtml ? "" : " hidden";

  const titleText = hasInitial
    ? escapeHtml(initialObj!.title || initialObj!.id || initialKey!)
    : "";
  const kindDisplay = hasInitial
    ? (initialObj!.kindLabel
      || (hasOwnKey(ui.kinds, initialObj!.kind) ? ui.kinds[initialObj!.kind] : initialObj!.kind)
      || ui.kinds.node)
    : "";
  const kindText = hasInitial ? escapeHtml(kindDisplay) : "";

  const hasStatus = Boolean(initialObj?.statusLabel);
  const statusRoleAttr = hasStatus && initialObj?.role
    ? ` data-ld-role="${escapeHtml(initialObj.role)}"`
    : "";
  const statusHidden = hasStatus ? "" : " hidden";
  const statusText = hasStatus ? escapeHtml(initialObj!.statusLabel!) : "";

  const hasRole = Boolean(initialObj?.role);
  const roleAttr = hasRole ? ` data-ld-role="${escapeHtml(initialObj!.role!)}"` : "";
  const roleHidden = hasRole ? "" : " hidden";
  const roleDisplay = hasRole
    ? (opts.locale === "ru" && isColorRole(initialObj!.role!) ? ui.roleLabels[initialObj!.role!] : initialObj!.role!)
    : "";
  const roleText = hasRole ? escapeHtml(roleDisplay) : "";

  const actionsHtml = interactive
    ? `<div class="ld-drawer-actions"><button type="button" class="ld-drawer-btn ld-drawer-fold"${initialHasBranch ? "" : " hidden"}>${escapeHtml(ui.collapseBranch)}</button><button type="button" class="ld-drawer-btn ld-drawer-copy">${escapeHtml(ui.copy)}</button><button type="button" class="ld-drawer-btn ld-drawer-close" aria-label="${escapeHtml(ui.closeDetailsAria)}">&times;</button></div>`
    : "";

  const bodyHtml = renderInitialDrawerBody(initialObj);
  const code = initialObj?.code;
  const codeBadge = `<span class="ld-badge ld-drawer-code"${code ? "" : " hidden"}>${escapeHtml(code ?? "")}</span>`;

  const sources = Array.isArray(initialObj?.sources) ? initialObj!.sources : [];
  const sourcesPills = sources
    .map((source) => `<span class="ld-source-pill">${escapeHtml(String(source))}</span>`)
    .join("");
  const sourcesHidden = sources.length > 0 ? "" : " hidden";

  const isPopover = layout === "popover";
  const popoverAttrs = isPopover ? ' role="dialog" aria-modal="false" data-ld-popover="true"' : "";
  const liveAttr = isPopover ? "" : ' aria-live="polite"';
  const popoverGripHtml = isPopover && interactive
    ? `<span class="ld-popover-grip" data-ld-popover-grip="true" aria-hidden="true"><svg viewBox="0 0 10 14" width="10" height="14" fill="currentColor" aria-hidden="true"><circle cx="3" cy="3" r="1.15"/><circle cx="7" cy="3" r="1.15"/><circle cx="3" cy="7" r="1.15"/><circle cx="7" cy="7" r="1.15"/><circle cx="3" cy="11" r="1.15"/><circle cx="7" cy="11" r="1.15"/></svg></span>`
    : "";
  const popoverHandlesHtml = isPopover && interactive
    ? ["n", "s", "e", "w", "ne", "nw", "se", "sw"]
      .map(dir => `<div class="ld-popover-resize ld-popover-resize-${dir}" data-ld-resize="${dir}" aria-hidden="true"></div>`)
      .join("")
    : "";

  return `<aside class="ld-drawer"${popoverAttrs}${drawerHidden}${liveAttr} aria-label="${escapeHtml(ui.detailsLabel)}">${searchHtml}${emptyHtml}<div class="ld-drawer-content"${contentHidden}><div class="ld-drawer-breadcrumb" aria-label="${escapeHtml(ui.breadcrumbAria)}"${breadcrumbHidden}>${breadcrumbHtml}</div><div class="ld-drawer-header"><div class="ld-drawer-heading">${popoverGripHtml}<h3 class="ld-drawer-title">${titleText}</h3>${codeBadge}<span class="ld-badge ld-drawer-kind">${kindText}</span><span class="ld-badge ld-drawer-status"${statusRoleAttr}${statusHidden}>${statusText}</span><span class="ld-badge ld-drawer-role"${roleAttr}${roleHidden}>${roleText}</span></div>${actionsHtml}</div><div class="ld-drawer-body">${bodyHtml}</div><div class="ld-sources-section"${sourcesHidden}><div class="ld-sources-label">${escapeHtml(ui.sourcesLabel)}</div><div class="ld-sources"${sourcesHidden}>${sourcesPills}</div></div></div>${popoverHandlesHtml}</aside>`;
}

function renderPageBlock(
  page: HtmlArtifactPage,
  pageIndex: number,
  instanceId: string,
  opts: {
    interactive: boolean;
    zoom: boolean;
    legend: boolean;
    layout: HtmlViewerLayout;
    locale: HtmlViewerLocale;
    ui: ViewerStrings;
    initialSelection?: HtmlInitialSelection;
  },
): string {
  const prefix = `${instanceId}-p${pageIndex}`;
  const scopedSvg = namespaceSvgIds(page.svg, prefix);
  const namespacedSvg = opts.interactive ? describeInteractiveSvg(scopedSvg, prefix) : scopedSvg;
  const branches = page.branches ?? {};
  // Fold all closes only owners nested in another owner; a shallow tree has nothing to fold all.
  const owners = Object.keys(branches).filter((key) => Array.isArray(branches[key]) && branches[key].length > 0);
  const descendants = new Set(owners.flatMap((key) => branches[key]));
  const hasNestedBranches = owners.some((key) => descendants.has(key));

  const cleanObjects = sanitizePageObjects(page.objects);
  const foldControlsSvg = opts.interactive
    ? renderFoldControlsSvg(page.foldControls, page.foldControlSides, cleanObjects, opts.ui, Boolean(page.reflow))
    : "";
  const renderedSvg = foldControlsSvg
    ? namespacedSvg.replace(/<\/svg>\s*$/, `${foldControlsSvg}</svg>`)
    : namespacedSvg;
  const hasAnyDetails = Object.values(cleanObjects).some(objectHasDetails);
  const initialKey = resolveInitialSelectionKey(opts.initialSelection, cleanObjects);
  const initialObj = initialKey ? cleanObjects[initialKey] : undefined;
  const initialHasBranch = Boolean(initialKey && Array.isArray(branches[initialKey]) && branches[initialKey].length > 0);
  const isSplit = opts.layout === "split-right";

  const tooltipHtml = opts.interactive && hasAnyDetails
    ? `<div class="ld-tooltip" role="tooltip" hidden><div class="ld-tooltip-title"></div><span class="ld-badge ld-tooltip-code" hidden></span><span class="ld-tooltip-meta" hidden></span><div class="ld-tooltip-summary" hidden></div></div>`
    : "";
  const toolbarHtml = opts.interactive
    ? renderToolbar({
        zoom: opts.zoom,
        hasNestedBranches,
        locale: opts.locale,
        ui: opts.ui,
      })
    : "";
  const legendHtml = opts.legend
    ? renderLegend(uniqueRoles(page.roles), opts.interactive, opts.ui)
    : "";

  const shouldRenderDrawer = isSplit
    ? (opts.interactive && (hasAnyDetails || Object.keys(cleanObjects).length > 0)) || Boolean(initialObj)
    : (opts.interactive && hasAnyDetails) || Boolean(initialObj);

  const drawerHtml = shouldRenderDrawer
    ? renderDrawer({
        layout: opts.layout,
        locale: opts.locale,
        interactive: opts.interactive,
        ui: opts.ui,
        initialKey,
        initialObj,
        initialHasBranch,
      })
    : "";

  const payload: Record<string, unknown> = {
    pageId: page.id,
    viewBox: page.viewBox,
    minFontSize: page.minFontSize,
    objects: cleanObjects,
    adjacency: page.adjacency ?? {},
    branches,
    layout: opts.layout,
    locale: opts.locale,
    ...(page.edgeEndpoints && Object.keys(page.edgeEndpoints).length > 0 ? { edgeEndpoints: page.edgeEndpoints } : {}),
    ...(page.reflow ? { reflow: page.reflow } : {}),
    ...(page.readingStart ? { readingStart: page.readingStart } : {}),
    ...(initialKey ? { initialSelection: initialKey } : {}),
  };
  const dataScript = `<script type="application/json" class="ld-data">${escapeJsonForScript(payload)}</script>`;

  const pageIdAttr = escapeHtml(page.id || `page-${pageIndex}`);
  if (isSplit && shouldRenderDrawer) {
    return `<div class="ld-page-block ld-page-split" data-ld-page-index="${pageIndex}" data-ld-page-id="${pageIdAttr}"><div class="ld-split"><div class="ld-canvas-pane"><div class="ld-stage">${renderedSvg}${tooltipHtml}${toolbarHtml}</div>${legendHtml}</div>${drawerHtml}</div>${dataScript}</div>`;
  }

  const pageClass = opts.layout === "popover" ? "ld-page-block ld-page-popover" : "ld-page-block";
  return `<div class="${pageClass}" data-ld-page-index="${pageIndex}" data-ld-page-id="${pageIdAttr}"><div class="ld-stage">${renderedSvg}${tooltipHtml}${toolbarHtml}</div>${legendHtml}${drawerHtml}${dataScript}</div>`;
}

interface InternalFragmentOptions {
  instanceId: string;
  target: HtmlPackagingTarget;
  nonceAttr: string;
  interactive: boolean;
  zoom: boolean;
  legend: boolean;
  layout: HtmlViewerLayout;
  locale: HtmlViewerLocale;
  initialSelection?: HtmlInitialSelection;
  headerMeta?: string;
  includeStyle: boolean;
  includeScript: boolean;
}

function renderFragmentInternal(
  artifact: HtmlDiagramArtifact,
  opts: InternalFragmentOptions,
): string {
  const ui = getViewerStrings(opts.locale);
  const styleBlock = opts.includeStyle
    ? `<style${opts.nonceAttr}>${buildViewerStyles({
        target: opts.target,
        theme: artifact.theme,
        sketchPalette: artifact.sketchPalette,
      })}</style>`
    : "";

  const metaBarHtml = opts.headerMeta
    ? `<div class="ld-meta-bar"><span class="ld-header-meta" title="${escapeHtml(opts.headerMeta)}">${escapeHtml(opts.headerMeta)}</span></div>`
    : "";

  const pagesHtml = artifact.pages
    .map((page, index) =>
      renderPageBlock(page, index, opts.instanceId, {
        interactive: opts.interactive,
        zoom: opts.zoom,
        legend: opts.legend,
        layout: opts.layout,
        locale: opts.locale,
        ui,
        initialSelection: opts.initialSelection,
      }),
    )
    .join("");

  const scriptBlock = opts.includeScript
    ? `<script${opts.nonceAttr}>${buildViewerScript()}</script>`
    : "";

  const paletteAttr = artifact.sketchPalette
    ? ` data-ld-sketch-palette="${escapeHtml(artifact.sketchPalette)}"`
    : "";

  return `<div class="ld-root" data-ld-instance="${escapeHtml(opts.instanceId)}" data-ld-theme="${escapeHtml(artifact.theme)}" data-ld-layout="${escapeHtml(opts.layout)}" data-ld-locale="${escapeHtml(opts.locale)}" data-ld-target="${escapeHtml(opts.target)}"${paletteAttr}>${styleBlock}${metaBarHtml}${pagesHtml}${scriptBlock}</div>`;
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
  const layout = resolveLayout(options.layout);
  const locale = resolveViewerLocale(options.locale);
  const headerMeta = normalizeHeaderMeta(options.headerMeta);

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
    layout,
    locale,
    initialSelection: options.initialSelection,
    headerMeta,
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
  const locale = resolveViewerLocale(options.locale);
  const ui = getViewerStrings(locale);
  const lang =
    typeof options.lang === "string" && options.lang.trim().length > 0
      ? options.lang.trim()
      : locale;
  const interactive = options.interactive !== false;
  const zoom = options.zoom !== false;
  const legend = options.legend !== false;
  const layout = resolveLayout(options.layout);
  const headerMeta = normalizeHeaderMeta(options.headerMeta);

  if (target === "t3") {
    const fragment = renderFragmentInternal(artifact, {
      instanceId,
      target: "t3",
      nonceAttr,
      interactive,
      zoom,
      legend,
      layout,
      locale,
      initialSelection: options.initialSelection,
      headerMeta,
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
    layout,
    locale,
    initialSelection: options.initialSelection,
    headerMeta: undefined,
    includeStyle: false,
    includeScript: interactive,
  });
  const themeToggle = interactive
    ? `<button type="button" class="ld-theme-toggle" data-ld-theme-toggle data-ld-locale="${escapeHtml(locale)}" aria-label="${escapeHtml(ui.themeAuto)}">${escapeHtml(ui.themeAuto)}</button>`
    : "";
  const headerMetaHtml = headerMeta
    ? `<span class="ld-header-meta" title="${escapeHtml(headerMeta)}">${escapeHtml(headerMeta)}</span>`
    : "";
  const pageLayoutAttr = layout === "split-right" ? ` data-ld-layout="split-right"` : "";

  return `<!doctype html><html lang="${escapeHtml(lang)}" data-ld-locale="${escapeHtml(locale)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>${escapeHtml(title)}</title><style${nonceAttr}>${styles}</style></head><body><main class="ld-page"${pageLayoutAttr}><header class="ld-doc-header"><div class="ld-doc-heading"><h1 class="ld-doc-title">${escapeHtml(title)}</h1>${headerMetaHtml}</div>${themeToggle}</header>${fragment}</main></body></html>`;
}
