import { boundsFor, type ElementLike } from "./bounds.js";
import { getElementFitOverflow, type ElementFitOverflowMeta } from "./htmlMeta.js";
import type { Scene } from "./scene.js";

export type QualitySeverity = "pass" | "warn" | "fail";

export type QualityFindingCode =
  | "AREA_PER_NODE"
  | "ASPECT_RATIO_EXTREME"
  | "EFFECTIVE_READABILITY_FLOOR"
  | "DESCRIPTION_REPEATS_TITLE"
  | "MICRO_ICON_LEGIBILITY"
  | "LABEL_WORD_BUDGET"
  | "FRAME_BUDGET_EXCEEDED"
  | "CONTENT_FIT_OVERFLOW";

export interface FrameBudget {
  /** Maximum allowed scene content width in px (compared against unrounded content bounds). */
  maxWidth?: number;
  /** Maximum allowed scene content height in px (compared against unrounded content bounds). */
  maxHeight?: number;
}

export interface QualityFinding {
  code: QualityFindingCode;
  severity: Exclude<QualitySeverity, "pass">;
  message: string;
  suggestion: string;
  details?: Record<string, number | string>;
}

export interface SceneQualityMetrics {
  width: number;
  height: number;
  aspectRatio: number;
  areaMegapixels: number;
  estimatedNodeCount: number;
  areaPerNodePx2: number;
  minPrimaryFontSize: number | null;
  effectiveFontAtTargetWidth: number | null;
  redundantDescriptionPairs: number;
  microIconIssues: number;
  maxLabelWords: number;
  avgLabelWords: number;
}

export interface SceneQualityReport {
  score: number;
  ok: boolean;
  metrics: SceneQualityMetrics;
  findings: QualityFinding[];
}

export interface QualityCheckOptions {
  /** Expected rendered display width in px for effective readability check (default 728). */
  targetDisplayWidth?: number;
  /** Optional expected rendered display height in px for aspect-preserving readability check. */
  targetDisplayHeight?: number;
  /** Optional content-dimension cap for grading (independent of display scaling; use validateDiagram({ renderBounds }) for coordinate-aware clipping). */
  frameBudget?: FrameBudget;
  /** Opt-in reporting for card/text elements that overflowed during fitCard / textBox / iconPanel fitting. */
  reportFitOverflow?: boolean;
  /** Optional explicit node count when known by caller. */
  nodeCount?: number;
  /** Whether the diagram intentionally uses multi-line annotated cards (relaxes area/node ceiling). */
  annotatedCards?: boolean;
}

function positiveFiniteOption(value: number | undefined, name: string): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new RangeError(`inspectSceneQuality option '${name}' must be a finite positive number (got ${String(value)}).`);
  }
  return value;
}

function formatExtentPx(actual: number, limit?: number): number {
  const cleaned = Number(actual.toPrecision(12));
  if (limit !== undefined && actual > limit && cleaned <= limit) {
    return actual;
  }
  return cleaned;
}

function formatOverflowPx(actual: number, limit: number): number {
  const diff = actual - limit;
  if (diff <= 0) return 0;
  const cleaned = Number(diff.toPrecision(12));
  return cleaned > 0 ? cleaned : diff;
}

function isTextInsideRect(text: ElementLike, rect: ElementLike): boolean {
  const rx = Number(rect.x ?? 0);
  const ry = Number(rect.y ?? 0);
  const rw = Number(rect.width ?? 0);
  const rh = Number(rect.height ?? 0);
  const tx = Number(text.x ?? 0);
  const ty = Number(text.y ?? 0);
  return tx >= rx - 2 && tx <= rx + rw + 2 && ty >= ry - 2 && ty <= ry + rh + 2;
}

const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "in", "into",
  "is", "it", "of", "on", "or", "that", "the", "to", "with", "all", "each", "via",
]);

function normalizeTokens(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .map((word) => word.replace(/(?:ing|ed|es|s)$/, ""))
    .filter((word) => word.length >= 2 && !STOPWORDS.has(word));
  return new Set(tokens);
}

function tokenOverlap(a: string, b: string): { containment: number; jaccard: number } {
  const ta = normalizeTokens(a);
  const tb = normalizeTokens(b);
  if (ta.size === 0 || tb.size === 0) return { containment: 0, jaccard: 0 };
  let shared = 0;
  for (const t of ta) {
    if (tb.has(t)) shared += 1;
  }
  const minSize = Math.min(ta.size, tb.size);
  const unionSize = ta.size + tb.size - shared;
  return {
    containment: shared / minSize,
    jaccard: unionSize > 0 ? shared / unionSize : 0,
  };
}

function inspectSvgDataUrl(dataUrl: string): { viewBoxMax: number; subpaths: number; commands: number } | null {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return null;
  const header = dataUrl.slice(0, comma);
  const payload = dataUrl.slice(comma + 1);
  let svg: string;
  try {
    svg = header.includes(";base64")
      ? Buffer.from(payload, "base64").toString("utf8")
      : decodeURIComponent(payload);
  } catch {
    return null;
  }
  const vbMatch = svg.match(/viewBox=["']([^"']+)["']/i);
  let viewBoxMax = 0;
  if (vbMatch) {
    const nums = vbMatch[1].trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
    if (nums.length >= 4) viewBoxMax = Math.max(nums[2], nums[3]);
  }
  let subpaths = 0;
  let commands = 0;
  for (const m of svg.matchAll(/\bd=["']([^"']+)["']/gi)) {
    const d = m[1];
    subpaths += (d.match(/[Mm]/g) ?? []).length;
    commands += (d.match(/[A-Za-z]/g) ?? []).length;
  }
  // Count primitive shapes as subpaths too
  subpaths += (svg.match(/<(?:circle|ellipse|rect|polygon|polyline|line)\b/gi) ?? []).length;
  return { viewBoxMax, subpaths, commands };
}

export function inspectSceneQuality(
  input: Scene | { elements: ElementLike[]; files?: Record<string, { dataURL?: string }> },
  options: QualityCheckOptions = {},
): SceneQualityReport {
  const elements = input.elements ?? [];
  const files = "files" in input && input.files ? input.files : {};
  const targetWidth = options.targetDisplayWidth ?? 728;
  const targetHeight = positiveFiniteOption(options.targetDisplayHeight, "targetDisplayHeight");
  const maxWidth = positiveFiniteOption(options.frameBudget?.maxWidth, "frameBudget.maxWidth");
  const maxHeight = positiveFiniteOption(options.frameBudget?.maxHeight, "frameBudget.maxHeight");

  if (elements.length === 0) {
    return {
      score: 100,
      ok: true,
      metrics: {
        width: 0,
        height: 0,
        aspectRatio: 1,
        areaMegapixels: 0,
        estimatedNodeCount: 0,
        areaPerNodePx2: 0,
        minPrimaryFontSize: null,
        effectiveFontAtTargetWidth: null,
        redundantDescriptionPairs: 0,
        microIconIssues: 0,
        maxLabelWords: 0,
        avgLabelWords: 0,
      },
      findings: [],
    };
  }

  const sceneBounds = boundsFor(elements);
  const width = Math.max(1, Math.round(sceneBounds.width));
  const height = Math.max(1, Math.round(sceneBounds.height));
  const aspectRatio = Number((width / height).toFixed(2));
  const areaPx2 = width * height;
  const areaMegapixels = Number((areaPx2 / 1_000_000).toFixed(3));

  const texts = elements.filter((e) => e.type === "text" && typeof e.text === "string");
  const rects = elements.filter((e) => e.type === "rectangle");
  const images = elements.filter((e) => e.type === "image");

  // Exclude outer full-canvas containers (> 40% of scene area)
  const cardRects = rects.filter((r) => {
    const rw = Number(r.width ?? 0);
    const rh = Number(r.height ?? 0);
    return rw >= 40 && rh >= 22 && rw * rh < areaPx2 * 0.4;
  });

  // Identify likely header texts (top 12% of scene & large title or subtitle)
  const headerCutoff = sceneBounds.top + Math.min(90, height * 0.14);
  const minCardTop = cardRects.length > 0
    ? Math.min(...cardRects.map((r) => Number(r.y ?? 0)))
    : Number.POSITIVE_INFINITY;
  const bodyTexts = texts.filter((t) => {
    const ty = Number(t.y ?? 0);
    const th = Number(t.height ?? 0);
    const fs = Number(t.fontSize ?? 16);
    if (ty <= headerCutoff && fs >= 20) return false;
    // Exclude shrunk diagram titles (e.g. long sequence titles shrunk to 18px) sitting above all cards.
    if (
      ty <= headerCutoff
      && fs >= 18
      && cardRects.length > 0
      && ty + th <= minCardTop + 2
      && !cardRects.some((r) => isTextInsideRect(t, r))
    ) {
      return false;
    }
    return true;
  });

  // Primary node labels: fontSize >= 13.5 and not pure counters/legends
  const primaryTexts = bodyTexts.filter((t) => {
    const fs = Number(t.fontSize ?? 14);
    const txt = String(t.text ?? "").trim();
    if (fs < 13.5) return false;
    if (/^\d+\/\d+/.test(txt)) return false;
    return txt.length > 0;
  });

  // Sequence diagrams render message labels at 11-13px and note text at 11-12px below vertical
  // dashed lifelines; measure those actual labels instead of only 14-17px participant headers.
  const arrows = elements.filter((e) => e.type === "arrow");
  const dashedLines = elements.filter(
    (e) => e.type === "line" && e.strokeStyle === "dashed",
  );
  const verticalLifelineBounds = dashedLines
    .map((line) => boundsFor([line]))
    .filter((b) => b.width <= 2 && b.height >= 40);
  const horizontalDashedBounds = dashedLines
    .map((line) => boundsFor([line]))
    .filter((b) => b.width >= 40 && b.height <= 2);
  const isSequenceScene = verticalLifelineBounds.length >= 2 && arrows.length >= 1;

  let sequenceMinMessageFont: number | null = null;
  let sequenceMinNoteFont: number | null = null;
  if (isSequenceScene) {
    const lifelineTop = Math.min(...verticalLifelineBounds.map((b) => b.top));
    const maxLifelineX = Math.max(...verticalLifelineBounds.map((b) => b.right));
    const isPhaseBannerRect = (rect: ElementLike): boolean => {
      const rx = Number(rect.x ?? 0);
      const ry = Number(rect.y ?? 0);
      const rw = Number(rect.width ?? 0);
      const rh = Number(rect.height ?? 0);
      return rx < maxLifelineX && horizontalDashedBounds.some(
        (lb) => lb.top >= ry && lb.top <= ry + rh && lb.left <= rx + 2 && lb.right >= rx + rw - 2,
      );
    };
    const sequenceMessageTexts = bodyTexts.filter((t) => {
      const ty = Number(t.y ?? 0);
      const fs = Number(t.fontSize ?? 13);
      const txt = String(t.text ?? "").trim();
      if (ty < lifelineTop - 2) return false;
      if (fs < 10 || txt.length === 0 || /^\d+\/\d+/.test(txt)) return false;
      return !cardRects.some((r) => isTextInsideRect(t, r));
    });
    const sequenceNoteTexts = bodyTexts.filter((t) => {
      const ty = Number(t.y ?? 0);
      const fs = Number(t.fontSize ?? 12);
      const txt = String(t.text ?? "").trim();
      if (ty < lifelineTop - 2) return false;
      if (fs < 10 || txt.length === 0 || /^\d+\/\d+/.test(txt)) return false;
      const hostRect = cardRects.find((r) => isTextInsideRect(t, r));
      if (!hostRect || isPhaseBannerRect(hostRect)) return false;
      const hasLargerTitleInside = texts.some(
        (other) => isTextInsideRect(other, hostRect) && Number(other.fontSize ?? 14) >= 13.5,
      );
      return !hasLargerTitleInside;
    });
    if (sequenceMessageTexts.length > 0) {
      sequenceMinMessageFont = Math.min(
        ...sequenceMessageTexts.map((t) => Number(t.fontSize ?? 13)),
      );
    }
    if (sequenceNoteTexts.length > 0) {
      sequenceMinNoteFont = Math.min(
        ...sequenceNoteTexts.map((t) => Number(t.fontSize ?? 12)),
      );
    }
  }

  const estimatedNodeCount = options.nodeCount ?? Math.max(1, cardRects.length > 0 ? Math.max(cardRects.length, primaryTexts.length) : primaryTexts.length);
  const areaPerNodePx2 = Math.round(areaPx2 / estimatedNodeCount);

  const sequenceContentFonts = [sequenceMinMessageFont, sequenceMinNoteFont]
    .filter((v): v is number => v !== null);
  const minPrimaryFontSize = sequenceContentFonts.length > 0
    ? Math.min(...sequenceContentFonts)
    : primaryTexts.length > 0
      ? Math.min(...primaryTexts.map((t) => Number(t.fontSize ?? 14)))
      : null;
  const scaleWidth = targetHeight !== undefined ? Math.max(1, sceneBounds.width) : width;
  const scaleHeight = Math.max(1, sceneBounds.height);
  const widthScale = targetWidth / scaleWidth;
  const heightScale = targetHeight !== undefined ? targetHeight / scaleHeight : Number.POSITIVE_INFINITY;
  const scaleAtTarget = Math.min(1, widthScale, heightScale);
  const heightLimited = targetHeight !== undefined && heightScale < widthScale;
  const effectiveFontAtTargetWidth = minPrimaryFontSize !== null
    ? Number((minPrimaryFontSize * scaleAtTarget).toFixed(1))
    : null;
  const effectiveSequenceMessageFont = sequenceMinMessageFont !== null
    ? Number((sequenceMinMessageFont * scaleAtTarget).toFixed(1))
    : null;
  const effectiveSequenceNoteFont = sequenceMinNoteFont !== null
    ? Number((sequenceMinNoteFont * scaleAtTarget).toFixed(1))
    : null;

  const wordCounts = primaryTexts.map((t) =>
    String(t.text ?? "").trim().split(/\s+/).filter(Boolean).length,
  );
  const maxLabelWords = wordCounts.length > 0 ? Math.max(...wordCounts) : 0;
  const avgLabelWords = wordCounts.length > 0
    ? Number((wordCounts.reduce((a, b) => a + b, 0) / wordCounts.length).toFixed(1))
    : 0;

  // Check redundant title + description pairs inside card rects
  let redundantDescriptionPairs = 0;
  for (const rect of cardRects) {
    const rx = Number(rect.x ?? 0);
    const ry = Number(rect.y ?? 0);
    const rw = Number(rect.width ?? 0);
    const rh = Number(rect.height ?? 0);
    const inside = texts
      .filter((t) => {
        const tx = Number(t.x ?? 0);
        const ty = Number(t.y ?? 0);
        return tx >= rx - 2 && tx <= rx + rw + 2 && ty >= ry - 2 && ty <= ry + rh + 2;
      })
      .sort((a, b) => Number(a.y ?? 0) - Number(b.y ?? 0));
    if (inside.length < 2) continue;
    const titleStr = String(inside[0].text ?? "");
    const bodyStr = inside.slice(1).map((t) => String(t.text ?? "")).join(" ");
    if (!titleStr.trim() || !bodyStr.trim()) continue;
    const { containment, jaccard } = tokenOverlap(titleStr, bodyStr);
    if (containment >= 0.5 || jaccard >= 0.35) {
      redundantDescriptionPairs += 1;
    }
  }

  // Check micro-icon legibility
  let microIconIssues = 0;
  for (const img of images) {
    const minDim = Math.min(Number(img.width ?? 0), Number(img.height ?? 0));
    if (minDim <= 0 || minDim >= 24) continue;
    const fileId = typeof img.fileId === "string" ? img.fileId : "";
    const entry = fileId ? files[fileId] : undefined;
    const dataUrl = entry && typeof entry === "object" && "dataURL" in entry && typeof entry.dataURL === "string"
      ? entry.dataURL
      : null;
    const svgInfo = dataUrl ? inspectSvgDataUrl(dataUrl) : null;
    if (!svgInfo) continue;
    const scaleRatio = svgInfo.viewBoxMax > 0 ? svgInfo.viewBoxMax / minDim : 0;
    if (svgInfo.subpaths >= 6 || svgInfo.commands >= 80 || scaleRatio > 12) {
      microIconIssues += 1;
    }
  }

  const findings: QualityFinding[] = [];
  let penalty = 0;

  // 1. Area per node
  const areaWarn = options.annotatedCards ? 70_000 : 48_000;
  const areaFail = options.annotatedCards ? 110_000 : 75_000;
  if (areaPerNodePx2 > areaFail) {
    penalty += 25;
    findings.push({
      code: "AREA_PER_NODE",
      severity: "fail",
      message: `High canvas area per node (${areaPerNodePx2.toLocaleString()} px²/node across ${estimatedNodeCount} nodes).`,
      suggestion: "Switch to nodeStyle: 'open-leaf', 'pill', or 'slim-card', or tighten gaps and remove redundant card descriptions.",
      details: { areaPerNodePx2, estimatedNodeCount },
    });
  } else if (areaPerNodePx2 > areaWarn) {
    penalty += 10;
    findings.push({
      code: "AREA_PER_NODE",
      severity: "warn",
      message: `Elevated canvas area per node (${areaPerNodePx2.toLocaleString()} px²/node).`,
      suggestion: "Consider compact single-line nodes or tighter level/sibling spacing.",
      details: { areaPerNodePx2, estimatedNodeCount },
    });
  }

  // 2. Aspect ratio
  const minAspect = estimatedNodeCount >= 18 ? 0.4 : 0.55;
  if (aspectRatio < minAspect || aspectRatio > 2.8) {
    penalty += 15;
    findings.push({
      code: "ASPECT_RATIO_EXTREME",
      severity: "fail",
      message: `Extreme canvas aspect ratio (${aspectRatio}:1 for ${width}×${height} px).`,
      suggestion: aspectRatio > 2.8
        ? "Switch wide top-down trees to horizontal open-leaf or wbsTree / indentedTaskTree."
        : "Use horizontal branching or WBS columns to reduce vertical stretch.",
      details: { aspectRatio, width, height },
    });
  } else if (aspectRatio > 2.35) {
    penalty += 6;
    findings.push({
      code: "ASPECT_RATIO_EXTREME",
      severity: "warn",
      message: `Wide aspect ratio (${aspectRatio}:1) may shrink text when scaled into narrow panes.`,
      suggestion: "Limit horizontal branch count to ≤ 4 columns or switch to open-leaf / indentedTaskTree.",
      details: { aspectRatio, width, height },
    });
  }

  // 3. Effective readability at target display frame
  if (effectiveFontAtTargetWidth !== null) {
    const readabilityDetails: Record<string, number | string> = targetHeight !== undefined
      ? {
          effectiveFontAtTargetWidth,
          targetWidth,
          targetHeight,
          width,
          height,
          limitingAxis: heightLimited ? "height" : "width",
        }
      : { effectiveFontAtTargetWidth, targetWidth, width };
    if (effectiveSequenceMessageFont !== null) {
      readabilityDetails.effectiveMessageFont = effectiveSequenceMessageFont;
    }
    if (effectiveSequenceNoteFont !== null) {
      readabilityDetails.effectiveNoteFont = effectiveSequenceNoteFont;
    }
    const isSequenceReadability = sequenceContentFonts.length > 0;
    const sequenceSubject = effectiveSequenceMessageFont !== null && effectiveSequenceNoteFont !== null
      ? `Sequence message labels (${effectiveSequenceMessageFont}px) and notes (${effectiveSequenceNoteFont}px)`
      : effectiveSequenceMessageFont !== null
        ? `Sequence message labels (${effectiveSequenceMessageFont}px)`
        : `Sequence note text (${effectiveSequenceNoteFont}px)`;
    if (effectiveFontAtTargetWidth < 9.5) {
      penalty += 20;
      findings.push({
        code: "EFFECTIVE_READABILITY_FLOOR",
        severity: "fail",
        message: isSequenceReadability
          ? heightLimited
            ? `${sequenceSubject} shrink below readable floor at ${targetWidth}×${targetHeight}px display frame (height-limited; canvas ${width}×${height}px).`
            : `${sequenceSubject} shrink below readable floor at ${targetWidth}px display width (canvas width ${width}px).`
          : heightLimited
            ? `Primary node font shrinks to ${effectiveFontAtTargetWidth}px at ${targetWidth}×${targetHeight}px display frame (height-limited; canvas ${width}×${height}px).`
            : `Primary node font shrinks to ${effectiveFontAtTargetWidth}px at ${targetWidth}px display width (canvas width ${width}px).`,
        suggestion: isSequenceReadability
          ? heightLimited
            ? "Split the sequence into focused views or fewer message rows so message and note labels remain readable inside the target frame."
            : "Shorten participant or message labels, reduce participants or side-rail notes, or split the trace into focused views."
          : heightLimited
            ? "Reduce overall canvas height (compact vertical rows, wrap into columns, or tighten vertical gaps) or increase node font size."
            : "Reduce overall canvas width (use compact single-line nodes or fewer horizontal columns) or increase node font size.",
        details: readabilityDetails,
      });
    } else if (effectiveFontAtTargetWidth < 11.5) {
      penalty += 8;
      findings.push({
        code: "EFFECTIVE_READABILITY_FLOOR",
        severity: "warn",
        message: isSequenceReadability
          ? heightLimited
            ? `${sequenceSubject} scale down at ${targetWidth}×${targetHeight}px display frame (height-limited; canvas ${width}×${height}px).`
            : `${sequenceSubject} scale down at ${targetWidth}px display width.`
          : heightLimited
            ? `Primary node font scales to ${effectiveFontAtTargetWidth}px at ${targetWidth}×${targetHeight}px display frame (height-limited; canvas ${width}×${height}px).`
            : `Primary node font scales to ${effectiveFontAtTargetWidth}px at ${targetWidth}px display width.`,
        suggestion: isSequenceReadability
          ? heightLimited
            ? "Tighten the trace or split into focused views for crisp message and note reading inside the target frame."
            : "Shorten participant or message labels, or split the trace for crisp message and note reading at the intended display width."
          : heightLimited
            ? "Tighten vertical height or bump leaf font size slightly for crisp reading inside the target frame."
            : "Tighten horizontal width or bump leaf font size slightly for crisp reading in docs/chat.",
        details: readabilityDetails,
      });
    }
  }

  // 4. Redundant title + description
  if (redundantDescriptionPairs > 0) {
    const ratio = cardRects.length > 0 ? redundantDescriptionPairs / cardRects.length : 1;
    const isFail = redundantDescriptionPairs >= 3 || ratio >= 0.3;
    penalty += isFail ? 25 : 10;
    findings.push({
      code: "DESCRIPTION_REPEATS_TITLE",
      severity: isFail ? "fail" : "warn",
      message: `${redundantDescriptionPairs} card(s) have a description/bullet that largely repeats the title.`,
      suggestion: "Drop redundant descriptions and use single-line nodes (nodeStyle: 'open-leaf' or 'pill'), or replace descriptions with distinct metadata (owner, metric, threshold).",
      details: { redundantDescriptionPairs, cardCount: cardRects.length },
    });
  }

  // 5. Micro-icon legibility
  if (microIconIssues > 0) {
    penalty += Math.min(20, 8 + microIconIssues * 2);
    findings.push({
      code: "MICRO_ICON_LEGIBILITY",
      severity: "fail",
      message: `${microIconIssues} detailed SVG illustration(s) are rendered smaller than 24px and lose legibility.`,
      suggestion: "Use icons: 'none' on compact leaves, keep detailed SVGs ≥ 26px (slim-card/branches only), or use native vector status glyphs.",
      details: { microIconIssues },
    });
  }

  // 6. Label word budget
  if (maxLabelWords > 8 || avgLabelWords > 5.5) {
    penalty += 10;
    findings.push({
      code: "LABEL_WORD_BUDGET",
      severity: "warn",
      message: `Tree labels are wordy (avg ${avgLabelWords} words, max ${maxLabelWords} words).`,
      suggestion: "Keep tree node titles to 2–5 plain words (verb + object for tasks) without repeating parent words.",
      details: { avgLabelWords, maxLabelWords },
    });
  }

  // 7. Fixed frame content-dimension budget (opt-in)
  const exceedsWidth = maxWidth !== undefined && sceneBounds.width > maxWidth;
  const exceedsHeight = maxHeight !== undefined && sceneBounds.height > maxHeight;
  if (exceedsWidth || exceedsHeight) {
    penalty += 20;
    const reportedWidth = formatExtentPx(sceneBounds.width, maxWidth);
    const reportedHeight = formatExtentPx(sceneBounds.height, maxHeight);
    const exceededParts: string[] = [];
    if (exceedsWidth) {
      exceededParts.push(`width ${reportedWidth}px > ${maxWidth}px`);
    }
    if (exceedsHeight) {
      exceededParts.push(`height ${reportedHeight}px > ${maxHeight}px`);
    }
    const details: Record<string, number | string> = {
      width: reportedWidth,
      height: reportedHeight,
    };
    if (maxWidth !== undefined) {
      details.maxWidth = maxWidth;
      details.widthOverflowPx = formatOverflowPx(sceneBounds.width, maxWidth);
    }
    if (maxHeight !== undefined) {
      details.maxHeight = maxHeight;
      details.heightOverflowPx = formatOverflowPx(sceneBounds.height, maxHeight);
    }
    findings.push({
      code: "FRAME_BUDGET_EXCEEDED",
      severity: "fail",
      message: `Scene content exceeds fixed frame budget (${exceededParts.join(", ")}).`,
      suggestion: exceedsHeight && !exceedsWidth
        ? "Reduce vertical height (tighten row/section gaps, use denser cards, or redistribute content into columns)."
        : exceedsWidth && !exceedsHeight
          ? "Reduce horizontal width (tighten column gaps, narrow cards, or wrap content into additional rows)."
          : "Tighten spacing, use more compact cards, or split the diagram to stay within the target frame budget.",
      details,
    });
  }

  // 8. Fitted card/text content overflow (opt-in)
  if (options.reportFitOverflow) {
    const seen = new Set<ElementLike>();
    const overflowedItems: ElementFitOverflowMeta[] = [];
    for (const element of elements) {
      if (seen.has(element)) continue;
      seen.add(element);
      const overflowMeta = getElementFitOverflow(element);
      if (overflowMeta) {
        overflowedItems.push(overflowMeta);
      }
    }
    if (overflowedItems.length > 0) {
      penalty += 10;
      const ids = overflowedItems.map((item) => item.id);
      const firstWarning = overflowedItems.find((item) => item.warnings.length > 0)?.warnings[0];
      const details: Record<string, number | string> = {
        overflowedCount: overflowedItems.length,
        ids: ids.join(", "),
      };
      if (firstWarning) {
        details.firstWarning = firstWarning;
      }
      findings.push({
        code: "CONTENT_FIT_OVERFLOW",
        severity: "warn",
        message: `${overflowedItems.length} fitted card/text element(s) reported content overflow (${ids.join(", ")}).`,
        suggestion: "Widen the card or text box, increase maxHeight/maxLines, or shorten the copy; pass strict: true to fitCard when overflow should throw.",
        details,
      });
    }
  }

  const score = Math.max(0, 100 - penalty);
  const ok = !findings.some((f) => f.severity === "fail");
  return {
    score,
    ok,
    metrics: {
      width,
      height,
      aspectRatio,
      areaMegapixels,
      estimatedNodeCount,
      areaPerNodePx2,
      minPrimaryFontSize,
      effectiveFontAtTargetWidth,
      redundantDescriptionPairs,
      microIconIssues,
      maxLabelWords,
      avgLabelWords,
    },
    findings,
  };
}
