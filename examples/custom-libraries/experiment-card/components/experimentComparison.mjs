import { readFileSync, realpathSync, statSync } from "node:fs";
import { basename, isAbsolute, relative, resolve, sep } from "node:path";
import {
  Bounds,
  PlacedBlock,
  assertNativeBindings,
  boundsFor,
  inflateBounds,
  layout,
  polylineIntersectsBounds,
  validateDiagram,
} from "@locus-forge/locus-draw";
import { experimentCard } from "./experimentCard.mjs";
import { RESEARCH_THEME } from "../themes/research.mjs";

const DEFAULT_CARD_WIDTH = 464;
const MIN_CARD_WIDTH = 220;
const AUTO_GRID_MIN_CARD_WIDTH = 360;
const DEFAULT_COL_GAP = 112;
const DEFAULT_ROW_GAP = 76;
const DEFAULT_OUTER_GAP_BASE = 48;
const DEFAULT_OUTER_GAP_STEP = 28;
const SEGMENT_EPS = 0.5;
const MIN_SHARED_SEGMENT_LEN = 2;
const SELF_INTERIOR_INSET = 2;

function assertNonEmptyString(value, fieldName) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`experimentComparison requires a non-empty string '${fieldName}'.`);
  }
}

function assertFiniteNumber(value, fieldName, { positive = false } = {}) {
  if (typeof value !== "number" || !Number.isFinite(value) || (positive && value <= 0)) {
    const kind = positive ? "a finite positive number" : "a finite number";
    throw new Error(`experimentComparison requires '${fieldName}' to be ${kind} (got ${String(value)}).`);
  }
}

function assertOptionalStringArray(value, fieldName) {
  if (value === undefined) return;
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new Error(`experimentComparison requires '${fieldName}' to be an array of strings when provided.`);
  }
}

function parsePortableRelativePath(rawPath, fieldName) {
  assertNonEmptyString(rawPath, fieldName);
  if (
    rawPath.startsWith("/")
    || rawPath.startsWith("\\")
    || rawPath.startsWith("~/")
    || rawPath.includes("\\")
    || /^[A-Za-z]:/.test(rawPath)
  ) {
    throw new Error(
      `experimentComparison '${fieldName}' must be a portable forward-slash relative path inside the root directory (got ${JSON.stringify(rawPath)}).`,
    );
  }
  const segments = rawPath.split("/");
  if (segments.some((seg) => seg === "" || seg === "." || seg === "..")) {
    throw new Error(
      `experimentComparison '${fieldName}' cannot contain empty, '.', or '..' path segments (got ${JSON.stringify(rawPath)}).`,
    );
  }
  return { normalized: segments.join("/"), segments };
}

function isInsideCanonicalRoot(realRoot, realTarget) {
  const rel = relative(realRoot, realTarget);
  return rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

function resolveCanonicalRootDir(protocolRootDir) {
  assertNonEmptyString(protocolRootDir, "options.protocolRootDir");
  let info;
  try {
    info = statSync(protocolRootDir);
  } catch (error) {
    throw new Error(
      `experimentComparison options.protocolRootDir ${JSON.stringify(protocolRootDir)} does not exist or cannot be read: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!info.isDirectory()) {
    throw new Error(
      `experimentComparison options.protocolRootDir ${JSON.stringify(protocolRootDir)} must be a directory.`,
    );
  }
  return realpathSync(resolve(protocolRootDir));
}

function readContainedProtocolFile(realRoot, protocolPath, cardId) {
  const { normalized, segments } = parsePortableRelativePath(protocolPath, `cards[${cardId}].protocolPath`);
  const resolvedTarget = resolve(realRoot, ...segments);
  if (!isInsideCanonicalRoot(realRoot, resolvedTarget)) {
    throw new Error(
      `experimentComparison protocolPath ${JSON.stringify(normalized)} for card "${cardId}" escapes protocolRootDir.`,
    );
  }

  let info;
  try {
    info = statSync(resolvedTarget);
  } catch (error) {
    throw new Error(
      `experimentComparison protocolPath ${JSON.stringify(normalized)} for card "${cardId}" does not exist inside protocolRootDir: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!info.isFile()) {
    throw new Error(
      `experimentComparison protocolPath ${JSON.stringify(normalized)} for card "${cardId}" must resolve to a regular file.`,
    );
  }

  const realTarget = realpathSync(resolvedTarget);
  if (!isInsideCanonicalRoot(realRoot, realTarget)) {
    throw new Error(
      `experimentComparison protocolPath ${JSON.stringify(normalized)} for card "${cardId}" escapes protocolRootDir via symlink.`,
    );
  }

  return readFileSync(realTarget, "utf8").replace(/\r\n?/g, "\n").trim();
}

function normalizeProtocolBaseUrl(rawUrl) {
  assertNonEmptyString(rawUrl, "options.protocolBaseUrl");
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`experimentComparison options.protocolBaseUrl must be a valid http(s) URL (got ${JSON.stringify(rawUrl)}).`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(
      `experimentComparison options.protocolBaseUrl must use http: or https: protocol (got ${JSON.stringify(parsed.protocol)}).`,
    );
  }
  return parsed;
}

function buildProtocolLinkUrl(baseUrl, protocolPath) {
  const { segments } = parsePortableRelativePath(protocolPath, "protocolPath");
  const encodedPath = segments.map((seg) => encodeURIComponent(seg)).join("/");
  const url = new URL(baseUrl.toString());
  const cleanBasePath = url.pathname.replace(/\/+$/, "");
  url.pathname = `${cleanBasePath}/${encodedPath}`;
  return url.toString();
}

function escapeMarkdownLinkLabel(text) {
  return text.replace(/[\\[\]]/g, "\\$&");
}

function escapeMarkdownLinkDestination(href) {
  return href.replace(/\(/g, "%28").replace(/\)/g, "%29");
}

function normalizeRenderBounds(rawBounds) {
  if (rawBounds === undefined || rawBounds === null) {
    return undefined;
  }
  if (rawBounds instanceof Bounds) {
    assertFiniteNumber(rawBounds.x, "options.renderBounds.x");
    assertFiniteNumber(rawBounds.y, "options.renderBounds.y");
    assertFiniteNumber(rawBounds.width, "options.renderBounds.width", { positive: true });
    assertFiniteNumber(rawBounds.height, "options.renderBounds.height", { positive: true });
    return rawBounds;
  }
  if (typeof rawBounds !== "object") {
    throw new Error("experimentComparison options.renderBounds must be a Bounds instance or { x, y, width, height }.");
  }
  assertFiniteNumber(rawBounds.x, "options.renderBounds.x");
  assertFiniteNumber(rawBounds.y, "options.renderBounds.y");
  assertFiniteNumber(rawBounds.width, "options.renderBounds.width", { positive: true });
  assertFiniteNumber(rawBounds.height, "options.renderBounds.height", { positive: true });
  return new Bounds(rawBounds.x, rawBounds.y, rawBounds.width, rawBounds.height);
}

/**
 * Resolve layout mode ("grid" | "column") and effective card width against the
 * optional `availableWidth` budget. `availableWidth` covers the cards footprint
 * (header + card columns); outer skip-level routes and side labels may extend
 * beyond it, so use `renderBounds` to check total painted bounds (including
 * stroke half-widths).
 */
function resolveLayoutConfig(cardCount, options) {
  const x = options.x ?? 32;
  const y = options.y ?? 20;
  const colGap = options.colGap ?? DEFAULT_COL_GAP;
  const rowGap = options.rowGap ?? DEFAULT_ROW_GAP;
  const outerGapBase = options.outerGapBase ?? DEFAULT_OUTER_GAP_BASE;
  const outerGapStep = options.outerGapStep ?? DEFAULT_OUTER_GAP_STEP;

  assertFiniteNumber(x, "options.x");
  assertFiniteNumber(y, "options.y");
  assertFiniteNumber(colGap, "options.colGap", { positive: true });
  assertFiniteNumber(rowGap, "options.rowGap", { positive: true });
  assertFiniteNumber(outerGapBase, "options.outerGapBase", { positive: true });
  assertFiniteNumber(outerGapStep, "options.outerGapStep", { positive: true });

  if (options.cardWidth !== undefined) {
    assertFiniteNumber(options.cardWidth, "options.cardWidth", { positive: true });
    if (options.cardWidth < MIN_CARD_WIDTH) {
      throw new Error(
        `experimentComparison options.cardWidth (${options.cardWidth}) is too narrow; minimum supported card width is ${MIN_CARD_WIDTH}px.`,
      );
    }
  }
  if (options.availableWidth !== undefined) {
    assertFiniteNumber(options.availableWidth, "options.availableWidth", { positive: true });
  }
  if (options.layoutMode !== undefined && options.layoutMode !== "grid" && options.layoutMode !== "column") {
    throw new Error(
      `experimentComparison options.layoutMode must be "grid" or "column" (got ${JSON.stringify(options.layoutMode)}).`,
    );
  }

  const avail = options.availableWidth;
  let layoutMode = options.layoutMode;
  let cardWidth = options.cardWidth ?? DEFAULT_CARD_WIDTH;

  if (layoutMode === "grid") {
    if (options.cardWidth !== undefined) {
      const needed = cardCount >= 2 ? 2 * cardWidth + colGap : cardWidth;
      if (avail !== undefined && needed > avail) {
        throw new Error(
          `experimentComparison layoutMode "grid" needs ${needed}px (2 * ${cardWidth} + ${colGap}) which exceeds availableWidth (${avail}px). Use layoutMode: "column" or increase availableWidth.`,
        );
      }
    } else if (avail !== undefined) {
      cardWidth = cardCount >= 2 ? Math.floor((avail - colGap) / 2) : Math.min(DEFAULT_CARD_WIDTH, avail);
      if (cardWidth < MIN_CARD_WIDTH) {
        throw new Error(
          `experimentComparison availableWidth (${avail}px) leaves only ${cardWidth}px per card in 2-column "grid" mode (minimum ${MIN_CARD_WIDTH}px). Use layoutMode: "column" or increase availableWidth.`,
        );
      }
    }
  } else if (layoutMode === "column") {
    if (options.cardWidth !== undefined) {
      if (avail !== undefined && cardWidth > avail) {
        throw new Error(
          `experimentComparison cardWidth (${cardWidth}px) exceeds availableWidth (${avail}px) in "column" mode.`,
        );
      }
    } else if (avail !== undefined) {
      cardWidth = Math.min(DEFAULT_CARD_WIDTH, avail);
      if (cardWidth < MIN_CARD_WIDTH) {
        throw new Error(
          `experimentComparison availableWidth (${avail}px) is too narrow for a single experiment card (minimum ${MIN_CARD_WIDTH}px).`,
        );
      }
    }
  } else {
    // Auto mode: prefer 2-column grid only when effective card width fits.
    if (avail === undefined) {
      layoutMode = "grid";
      cardWidth = options.cardWidth ?? DEFAULT_CARD_WIDTH;
    } else if (cardCount >= 2 && 2 * cardWidth + colGap <= avail) {
      layoutMode = "grid";
    } else if (
      cardCount >= 2
      && options.cardWidth === undefined
      && Math.floor((avail - colGap) / 2) >= AUTO_GRID_MIN_CARD_WIDTH
    ) {
      layoutMode = "grid";
      cardWidth = Math.floor((avail - colGap) / 2);
    } else {
      layoutMode = "column";
      cardWidth = options.cardWidth ?? Math.min(DEFAULT_CARD_WIDTH, avail);
      if (cardWidth < MIN_CARD_WIDTH || cardWidth > avail) {
        throw new Error(
          `experimentComparison availableWidth (${avail}px) cannot fit a single card of width ${cardWidth}px (minimum ${MIN_CARD_WIDTH}px).`,
        );
      }
    }
  }

  return { x, y, layoutMode, cardWidth, colGap, rowGap, outerGapBase, outerGapStep };
}

function slotForIndex(index, layoutMode) {
  if (layoutMode === "column") {
    return { row: index, col: 0 };
  }
  return { row: Math.floor(index / 2), col: index % 2 };
}

function classifyRelation(fromSlot, toSlot) {
  const rowDiff = Math.abs(fromSlot.row - toSlot.row);
  const colDiff = Math.abs(fromSlot.col - toSlot.col);
  if (rowDiff === 0 && colDiff === 1) return "same-row-adj";
  if (colDiff === 0 && rowDiff === 1) return "same-col-adj";
  if (colDiff === 0 && rowDiff >= 2) return "same-col-skip";
  return "cross-col";
}

function collectExistingSemanticIds(scene) {
  const existingNodeIds = new Set();
  const existingEdgeIds = new Set();
  if (!scene) return { existingNodeIds, existingEdgeIds };

  if (typeof scene.getBindings === "function") {
    for (const binding of scene.getBindings()) {
      if (binding?.target?.kind === "node") existingNodeIds.add(binding.target.id);
      if (binding?.target?.kind === "edge") existingEdgeIds.add(binding.target.id);
    }
  }

  // Also inspect block-derived semantic IDs (e.g. standalone experimentCard via withSemanticId).
  if (Array.isArray(scene.elements) && scene.elements.length > 0 && typeof scene.renderHtml === "function") {
    const { artifact } = scene.renderHtml({ autoBindings: true });
    for (const key of Object.keys(artifact?.pages?.[0]?.objects ?? {})) {
      if (key.startsWith("node:")) existingNodeIds.add(key.slice(5));
      else if (key.startsWith("edge:")) existingEdgeIds.add(key.slice(5));
    }
  }

  return { existingNodeIds, existingEdgeIds };
}

function validateSpecAndTopology(scene, spec, options, layoutConfig) {
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
    throw new Error("experimentComparison requires a spec object.");
  }
  if (!Array.isArray(spec.cards) || spec.cards.length === 0) {
    throw new Error("experimentComparison requires a non-empty 'spec.cards' array.");
  }
  const relations = spec.relations ?? [];
  if (!Array.isArray(relations)) {
    throw new Error("experimentComparison 'spec.relations' must be an array when provided.");
  }

  const { existingNodeIds, existingEdgeIds } = collectExistingSemanticIds(scene);

  const realRoot = options.protocolRootDir !== undefined
    ? resolveCanonicalRootDir(options.protocolRootDir)
    : undefined;
  const protocolBaseUrl = options.protocolBaseUrl !== undefined
    ? normalizeProtocolBaseUrl(options.protocolBaseUrl)
    : undefined;

  const cardIndexById = new Map();
  const resolvedProtocolMarkdown = new Map();

  for (let i = 0; i < spec.cards.length; i += 1) {
    const card = spec.cards[i];
    if (!card || typeof card !== "object" || Array.isArray(card)) {
      throw new Error(`experimentComparison spec.cards[${i}] must be a card object.`);
    }
    assertNonEmptyString(card.id, `spec.cards[${i}].id`);
    assertOptionalStringArray(card.sources, `spec.cards[${i}].sources`);
    if (cardIndexById.has(card.id)) {
      throw new Error(`experimentComparison duplicate card id "${card.id}".`);
    }
    if (existingNodeIds.has(card.id)) {
      throw new Error(
        `experimentComparison card id "${card.id}" collides with an existing semantic node binding on this scene.`,
      );
    }
    cardIndexById.set(card.id, i);

    if (card.protocolPath !== undefined) {
      parsePortableRelativePath(card.protocolPath, `spec.cards[${i}].protocolPath`);
    }
    if (card.protocolMarkdown !== undefined) {
      if (typeof card.protocolMarkdown !== "string") {
        throw new Error(`experimentComparison spec.cards[${i}].protocolMarkdown must be a string when provided.`);
      }
      resolvedProtocolMarkdown.set(card.id, card.protocolMarkdown.replace(/\r\n?/g, "\n").trim());
    } else if (realRoot && card.protocolPath !== undefined) {
      resolvedProtocolMarkdown.set(card.id, readContainedProtocolFile(realRoot, card.protocolPath, card.id));
    }
  }

  const edgeIds = new Set();
  const unorderedPairs = new Map();
  const classifiedRelations = [];

  for (let i = 0; i < relations.length; i += 1) {
    const rel = relations[i];
    if (!rel || typeof rel !== "object" || Array.isArray(rel)) {
      throw new Error(`experimentComparison spec.relations[${i}] must be a relation object.`);
    }
    assertNonEmptyString(rel.id, `spec.relations[${i}].id`);
    assertOptionalStringArray(rel.sources, `spec.relations[${i}].sources`);
    if (edgeIds.has(rel.id)) {
      throw new Error(`experimentComparison duplicate relation id "${rel.id}".`);
    }
    if (existingEdgeIds.has(rel.id)) {
      throw new Error(
        `experimentComparison relation id "${rel.id}" collides with an existing semantic edge binding on this scene.`,
      );
    }
    edgeIds.add(rel.id);

    assertNonEmptyString(rel.from, `spec.relations[${i}].from`);
    assertNonEmptyString(rel.to, `spec.relations[${i}].to`);
    if (!cardIndexById.has(rel.from)) {
      throw new Error(`experimentComparison relation "${rel.id}" references unknown 'from' card "${rel.from}".`);
    }
    if (!cardIndexById.has(rel.to)) {
      throw new Error(`experimentComparison relation "${rel.id}" references unknown 'to' card "${rel.to}".`);
    }
    if (rel.from === rel.to) {
      throw new Error(`experimentComparison relation "${rel.id}" cannot connect card "${rel.from}" to itself.`);
    }

    const pairKey = rel.from < rel.to ? `${rel.from}\0${rel.to}` : `${rel.to}\0${rel.from}`;
    if (unorderedPairs.has(pairKey)) {
      const priorId = unorderedPairs.get(pairKey);
      throw new Error(
        `experimentComparison relations "${priorId}" and "${rel.id}" form a duplicate or reciprocal pair between "${rel.from}" and "${rel.to}". Use diagram.flow or @locus-forge/locus-draw/graph-layout for bidirectional or multi-edge topologies.`,
      );
    }
    unorderedPairs.set(pairKey, rel.id);

    const fromSlot = slotForIndex(cardIndexById.get(rel.from), layoutConfig.layoutMode);
    const toSlot = slotForIndex(cardIndexById.get(rel.to), layoutConfig.layoutMode);
    const kind = classifyRelation(fromSlot, toSlot);
    classifiedRelations.push({ rel, fromSlot, toSlot, kind });
  }

  // Upfront density guard (fine-grained crossings & gutter overlaps are verified on actual routed geometry).
  const maxRelations = Math.max(spec.cards.length, Math.floor(spec.cards.length * 1.25));
  if (relations.length > maxRelations) {
    throw new Error(
      `experimentComparison supports sparse card-grid lineages (at most ${maxRelations} relations for ${spec.cards.length} cards, got ${relations.length}). Use diagram.flow or @locus-forge/locus-draw/graph-layout for dense or non-planar lineages.`,
    );
  }

  const sameColSkips = classifiedRelations.filter((item) => item.kind === "same-col-skip");
  if (sameColSkips.length > 3) {
    throw new Error(
      `experimentComparison supports at most 3 skip-level outer routes (got ${sameColSkips.length}). Use diagram.flow or @locus-forge/locus-draw/graph-layout for dense skip-level graphs.`,
    );
  }

  return { cardIndexById, classifiedRelations, resolvedProtocolMarkdown, protocolBaseUrl };
}

function pointNear(a, b, eps = SEGMENT_EPS) {
  return Math.abs(a[0] - b[0]) <= eps && Math.abs(a[1] - b[1]) <= eps;
}

function cross2d(ax, ay, bx, by) {
  return ax * by - ay * bx;
}

function segmentsConflict(p1, p2, q1, q2) {
  // 1. Axis-aligned collinear overlap > MIN_SHARED_SEGMENT_LEN
  const aVertical = Math.abs(p1[0] - p2[0]) <= SEGMENT_EPS;
  const bVertical = Math.abs(q1[0] - q2[0]) <= SEGMENT_EPS;
  if (aVertical && bVertical && Math.abs(p1[0] - q1[0]) <= SEGMENT_EPS) {
    const overlap = Math.min(Math.max(p1[1], p2[1]), Math.max(q1[1], q2[1]))
      - Math.max(Math.min(p1[1], p2[1]), Math.min(q1[1], q2[1]));
    return overlap > MIN_SHARED_SEGMENT_LEN ? "overlap" : null;
  }

  const aHorizontal = Math.abs(p1[1] - p2[1]) <= SEGMENT_EPS;
  const bHorizontal = Math.abs(q1[1] - q2[1]) <= SEGMENT_EPS;
  if (aHorizontal && bHorizontal && Math.abs(p1[1] - q1[1]) <= SEGMENT_EPS) {
    const overlap = Math.min(Math.max(p1[0], p2[0]), Math.max(q1[0], q2[0]))
      - Math.max(Math.min(p1[0], p2[0]), Math.min(q1[0], q2[0]));
    return overlap > MIN_SHARED_SEGMENT_LEN ? "overlap" : null;
  }

  // 2. General 2D segment crossing / T-junction / diagonal collinear overlap
  const minAx = Math.min(p1[0], p2[0]) - SEGMENT_EPS;
  const maxAx = Math.max(p1[0], p2[0]) + SEGMENT_EPS;
  const minAy = Math.min(p1[1], p2[1]) - SEGMENT_EPS;
  const maxAy = Math.max(p1[1], p2[1]) + SEGMENT_EPS;
  const minBx = Math.min(q1[0], q2[0]) - SEGMENT_EPS;
  const maxBx = Math.max(q1[0], q2[0]) + SEGMENT_EPS;
  const minBy = Math.min(q1[1], q2[1]) - SEGMENT_EPS;
  const maxBy = Math.max(q1[1], q2[1]) + SEGMENT_EPS;
  if (maxAx < minBx || maxBx < minAx || maxAy < minBy || maxBy < minAy) {
    return null;
  }

  const rX = p2[0] - p1[0];
  const rY = p2[1] - p1[1];
  const sX = q2[0] - q1[0];
  const sY = q2[1] - q1[1];
  const denom = cross2d(rX, rY, sX, sY);
  const qpX = q1[0] - p1[0];
  const qpY = q1[1] - p1[1];

  if (Math.abs(denom) <= 1e-6) {
    // Parallel / collinear non-axis-aligned check
    const rLen = Math.hypot(rX, rY);
    if (rLen <= 1e-6) return null;
    const dist = Math.abs(cross2d(qpX, qpY, rX, rY)) / rLen;
    if (dist > SEGMENT_EPS) return null;
    const uX = rX / rLen;
    const uY = rY / rLen;
    const t0 = qpX * uX + qpY * uY;
    const t1 = (q2[0] - p1[0]) * uX + (q2[1] - p1[1]) * uY;
    const overlap = Math.min(rLen, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1));
    return overlap > MIN_SHARED_SEGMENT_LEN ? "overlap" : null;
  }

  const t = cross2d(qpX, qpY, sX, sY) / denom;
  const u = cross2d(qpX, qpY, rX, rY) / denom;
  if (t >= -1e-4 && t <= 1 + 1e-4 && u >= -1e-4 && u <= 1 + 1e-4) {
    // Allow touching only if it is an exact shared endpoint of both segments.
    const pt = [p1[0] + t * rX, p1[1] + t * rY];
    const onAEnd = pointNear(pt, p1) || pointNear(pt, p2);
    const onBEnd = pointNear(pt, q1) || pointNear(pt, q2);
    if (onAEnd && onBEnd) return null;
    return "crossing";
  }

  return null;
}

function findConflictingRoutePair(routedRecords) {
  for (let i = 0; i < routedRecords.length; i += 1) {
    const a = routedRecords[i];
    for (let j = i + 1; j < routedRecords.length; j += 1) {
      const b = routedRecords[j];
      for (let si = 0; si < a.points.length - 1; si += 1) {
        for (let sj = 0; sj < b.points.length - 1; sj += 1) {
          const reason = segmentsConflict(a.points[si], a.points[si + 1], b.points[sj], b.points[sj + 1]);
          if (reason) {
            return { a: a.rel.id, b: b.rel.id, reason };
          }
        }
      }
    }
  }
  return null;
}

function boundsOverlap(a, b, gap = 0) {
  return (
    a.left < b.right + gap - SEGMENT_EPS
    && b.left < a.right + gap - SEGMENT_EPS
    && a.top < b.bottom + gap - SEGMENT_EPS
    && b.top < a.bottom + gap - SEGMENT_EPS
  );
}

function buildAutoCardMarkdown(card) {
  const lines = [
    `### ${card.title}`,
    `- **Experiment ID:** \`${card.experimentId}\``,
    `- **Status:** \`${card.status}\``,
    `- **Hypothesis:** ${card.setup.hypothesis}`,
    `- **Baseline:** \`${card.setup.baseline}\``,
    `- **Decision rule:** \`${card.setup.decisionRule}\``,
  ];
  return lines.join("\n");
}

function buildCardDetailsEntry(card, protocolMarkdown, protocolBaseUrl) {
  const sources = [];
  for (const src of card.sources ?? []) {
    if (typeof src === "string" && src.trim() && !sources.includes(src)) {
      sources.push(src);
    }
  }
  if (card.protocolPath && !sources.includes(card.protocolPath)) {
    sources.push(card.protocolPath);
  }

  const sections = [];
  if (typeof card.details === "string" && card.details.trim().length > 0) {
    sections.push(card.details.trim());
  } else if (!protocolMarkdown) {
    sections.push(buildAutoCardMarkdown(card));
  }

  if (protocolMarkdown) {
    sections.push(protocolMarkdown);
  }

  if (protocolBaseUrl && card.protocolPath) {
    const href = escapeMarkdownLinkDestination(buildProtocolLinkUrl(protocolBaseUrl, card.protocolPath));
    const label = escapeMarkdownLinkLabel(basename(card.protocolPath));
    sections.push(`- **Protocol:** [${label}](${href})`);
  }

  return {
    target: { kind: "node", id: card.id },
    summary: card.summary ?? `${card.title} (${card.status})`,
    details: sections.join("\n\n---\n\n"),
    detailsFormat: "commonmark-v1",
    ...(sources.length > 0 ? { sources } : {}),
  };
}

function buildRelationDetailsEntry(rel) {
  const entry = {
    target: { kind: "edge", id: rel.id },
    summary: rel.summary ?? rel.title ?? rel.label ?? `${rel.from} -> ${rel.to}`,
  };
  if (typeof rel.details === "string" && rel.details.trim().length > 0) {
    entry.details = rel.details.trim();
    entry.detailsFormat = "commonmark-v1";
  }
  if (Array.isArray(rel.sources) && rel.sources.length > 0) {
    entry.sources = [...rel.sources];
  }
  return entry;
}

/**
 * Derive HTML inspector `details` entries from one canonical
 * `ExperimentComparisonSpec` without duplicating card or relation metadata.
 *
 * Precedence for protocol text: explicit `card.protocolMarkdown` overrides
 * reading `card.protocolPath` from `options.protocolRootDir`. Relative paths
 * stay in `detail.sources` pills; clickable HTTPS links are appended only when
 * the caller supplies a pinned-revision `options.protocolBaseUrl`.
 */
export function buildExperimentComparisonDetails(spec, options = {}) {
  const layoutConfig = resolveLayoutConfig(Array.isArray(spec?.cards) ? spec.cards.length : 1, options);
  const { resolvedProtocolMarkdown, protocolBaseUrl } = validateSpecAndTopology(null, spec, options, layoutConfig);
  const details = [];
  for (const card of spec.cards) {
    details.push(buildCardDetailsEntry(card, resolvedProtocolMarkdown.get(card.id), protocolBaseUrl));
  }
  for (const rel of spec.relations ?? []) {
    details.push(buildRelationDetailsEntry(rel));
  }
  return details;
}

/**
 * Compose a data-driven ADR-015 experiment comparison from one canonical spec.
 *
 * Signature mirrors `prioritizedGantt(scene, spec, options)`:
 * - Validates card IDs, relation endpoints, widths, protocol paths, semantic ID
 *   collisions (both explicit bindings and standalone block bindings), and
 *   sparse-grid topology before mutating `scene`.
 * - Places cards locally in 2-column `"grid"` or 1-column `"column"` layout.
 * - Routes lineage relations post-placement with `layout.connectRouted(..., { bindings: true })`
 *   using non-endpoint cards as `obstacles` and staggering `outerGap` for
 *   skip-level routes, then rejects crossing/overlapping routes and routes
 *   cutting through their own endpoint interiors.
 * - Evaluates fixed-frame overflow via `validateDiagram({ renderBounds, sceneBounds })`
 *   against painted stroke extents (`block.bounds` inflated by max `strokeWidth / 2`),
 *   diagnostic by default or throwing when `strictBounds: true`.
 * - Rolls back `scene.elements` and leaves `scene.getBindings()` untouched if
 *   any card placement, routing, details build, or validation check throws.
 */
export function experimentComparison(scene, spec, options = {}) {
  const theme = options.theme ?? RESEARCH_THEME;
  const renderBounds = normalizeRenderBounds(options.renderBounds);
  const layoutConfig = resolveLayoutConfig(Array.isArray(spec?.cards) ? spec.cards.length : 0, options);
  const { classifiedRelations, resolvedProtocolMarkdown, protocolBaseUrl } = validateSpecAndTopology(
    scene,
    spec,
    options,
    layoutConfig,
  );

  // Build details before mutating scene so any details error never leaves partial elements or bindings.
  const details = [];
  for (const card of spec.cards) {
    details.push(buildCardDetailsEntry(card, resolvedProtocolMarkdown.get(card.id), protocolBaseUrl));
  }
  for (const rel of spec.relations ?? []) {
    details.push(buildRelationDetailsEntry(rel));
  }

  const initialElementCount = scene.elements.length;

  try {
    const allElements = [];
    const totalColumns = layoutConfig.layoutMode === "grid" && spec.cards.length >= 2 ? 2 : 1;
    const headerWidth = totalColumns === 2
      ? layoutConfig.cardWidth * 2 + layoutConfig.colGap
      : layoutConfig.cardWidth;

    let cursorY = layoutConfig.y;
    if (spec.title) {
      const titleEl = scene.text(layoutConfig.x, cursorY, spec.title, {
        size: 20,
        color: theme.ink,
        width: headerWidth,
        textRole: "title",
        role: "default",
      });
      allElements.push(titleEl);
      cursorY = Math.max(cursorY + 28, Math.ceil(boundsFor([titleEl]).bottom) + 4);
      if (spec.subtitle) {
        const subEl = scene.text(layoutConfig.x, cursorY, spec.subtitle, {
          size: 12.5,
          color: theme.muted,
          width: headerWidth,
          textRole: "note",
          role: "note",
        });
        allElements.push(subEl);
        cursorY = Math.max(cursorY + 34, Math.ceil(boundsFor([subEl]).bottom) + 16);
      } else {
        cursorY += 16;
      }
    }

    // Local 2-column grid / 1-column row-height placement (~12 lines of grid math).
    const cards = Object.create(null);
    const placedCards = [];
    const cardBindingsToRegister = [];

    if (layoutConfig.layoutMode === "column") {
      for (const card of spec.cards) {
        const block = experimentCard(scene, layoutConfig.x, cursorY, {
          ...card,
          width: layoutConfig.cardWidth,
          theme,
        });
        cards[card.id] = block;
        placedCards.push({ card, block });
        allElements.push(...block.elements);
        cardBindingsToRegister.push({ card, block });
        cursorY = block.bounds.bottom + layoutConfig.rowGap;
      }
    } else {
      const col0X = layoutConfig.x;
      const col1X = layoutConfig.x + layoutConfig.cardWidth + layoutConfig.colGap;
      let rowY = cursorY;
      for (let i = 0; i < spec.cards.length; i += 2) {
        const leftCard = spec.cards[i];
        const leftBlock = experimentCard(scene, col0X, rowY, {
          ...leftCard,
          width: layoutConfig.cardWidth,
          theme,
        });
        cards[leftCard.id] = leftBlock;
        placedCards.push({ card: leftCard, block: leftBlock });
        allElements.push(...leftBlock.elements);
        cardBindingsToRegister.push({ card: leftCard, block: leftBlock });

        let rowBottom = leftBlock.bounds.bottom;
        const rightCard = spec.cards[i + 1];
        if (rightCard) {
          const rightBlock = experimentCard(scene, col1X, rowY, {
            ...rightCard,
            width: layoutConfig.cardWidth,
            theme,
          });
          cards[rightCard.id] = rightBlock;
          placedCards.push({ card: rightCard, block: rightBlock });
          allElements.push(...rightBlock.elements);
          cardBindingsToRegister.push({ card: rightCard, block: rightBlock });
          rowBottom = Math.max(rowBottom, rightBlock.bounds.bottom);
        }
        rowY = rowBottom + layoutConfig.rowGap;
      }
    }

    const cardsBounds = boundsFor(placedCards.flatMap((item) => item.block.elements));

    // Post-placement bound routing with non-endpoint card obstacles and staggered outer lanes.
    const edges = Object.create(null);
    const routedRecords = [];
    const usedPortSlots = new Map();
    const allocPort = (cardId, side, preferredSlots) => {
      const key = `${cardId}\0${side}`;
      const used = usedPortSlots.get(key) ?? [];
      const slot = preferredSlots.find((candidate) => used.every((u) => Math.abs(u - candidate) >= 0.12))
        ?? preferredSlots[0];
      used.push(slot);
      usedPortSlots.set(key, used);
      return slot === 0.5 ? side : { side, slot };
    };
    // Precompute staggered outerGap per same-col-skip relation sorted by row span
    // ascending so nested skip arcs (e.g. 2->4 inside 1->7) stay cleanly non-crossing.
    const skipLaneGapById = new Map();
    const skipItemsBySide = new Map();
    for (const item of classifiedRelations) {
      if (item.kind !== "same-col-skip") continue;
      const defaultSide = layoutConfig.layoutMode === "column"
        ? "right"
        : (item.fromSlot.col === 0 ? "left" : "right");
      const side = item.rel.outerSide ?? defaultSide;
      const list = skipItemsBySide.get(side) ?? [];
      list.push(item);
      skipItemsBySide.set(side, list);
    }
    for (const list of skipItemsBySide.values()) {
      list.sort(
        (a, b) => Math.abs(a.fromSlot.row - a.toSlot.row) - Math.abs(b.fromSlot.row - b.toSlot.row),
      );
      list.forEach((item, idx) => {
        skipLaneGapById.set(
          item.rel.id,
          layoutConfig.outerGapBase + idx * layoutConfig.outerGapStep,
        );
      });
    }

    let outerLaneIndex = 0;

    for (const item of classifiedRelations) {
      const { rel, fromSlot, toSlot, kind } = item;
      const sourceBlock = cards[rel.from];
      const targetBlock = cards[rel.to];
      const obstacles = placedCards
        .filter((entry) => entry.card.id !== rel.from && entry.card.id !== rel.to)
        .map((entry) => entry.block);

      const connectOpts = {
        bindings: true,
        obstacles,
        routeBounds: cardsBounds,
        ...(rel.color !== undefined ? { color: rel.color } : {}),
        ...(rel.dashed !== undefined ? { dashed: rel.dashed } : {}),
        ...(rel.strokeWidth !== undefined ? { strokeWidth: rel.strokeWidth } : {}),
        ...(rel.label !== undefined ? { label: rel.label } : {}),
        ...(rel.labelWidth !== undefined ? { labelWidth: rel.labelWidth } : {}),
        ...(rel.labelOffset !== undefined ? { labelOffset: rel.labelOffset } : {}),
      };

      if (kind === "same-row-adj") {
        const fromSide = rel.fromSide ?? (fromSlot.col < toSlot.col ? "right" : "left");
        const toSide = rel.toSide ?? (fromSlot.col < toSlot.col ? "left" : "right");
        connectOpts.from = rel.fromSide ?? allocPort(rel.from, fromSide, [0.5, 0.3, 0.7]);
        connectOpts.to = rel.toSide ?? allocPort(rel.to, toSide, [0.5, 0.3, 0.7]);
        connectOpts.path = rel.path ?? "straight";
        if (rel.label && connectOpts.labelOffset === undefined) {
          connectOpts.labelOffset = { dx: 0, dy: -16 };
        }
      } else if (kind === "same-col-adj") {
        const fromSide = rel.fromSide ?? (fromSlot.row < toSlot.row ? "bottom" : "top");
        const toSide = rel.toSide ?? (fromSlot.row < toSlot.row ? "top" : "bottom");
        connectOpts.from = rel.fromSide ?? allocPort(rel.from, fromSide, [0.5, 0.3, 0.7]);
        connectOpts.to = rel.toSide ?? allocPort(rel.to, toSide, [0.5, 0.3, 0.7]);
        connectOpts.path = rel.path ?? "straight";
      } else if (kind === "cross-col") {
        const fromSide = rel.fromSide ?? (fromSlot.col < toSlot.col ? "right" : "left");
        const toSide = rel.toSide ?? (fromSlot.col < toSlot.col ? "left" : "right");
        const goingDown = fromSlot.row < toSlot.row;
        connectOpts.from = rel.fromSide ?? allocPort(rel.from, fromSide, goingDown ? [0.72, 0.28, 0.5] : [0.28, 0.72, 0.5]);
        connectOpts.to = rel.toSide ?? allocPort(rel.to, toSide, goingDown ? [0.28, 0.72, 0.5] : [0.72, 0.28, 0.5]);
        connectOpts.path = rel.path ?? "orthogonal";
        connectOpts.outerGap = rel.outerGap ?? (layoutConfig.outerGapBase + outerLaneIndex * layoutConfig.outerGapStep);
        outerLaneIndex += 1;
      } else {
        // same-col-skip: route cleanly around the outside with staggered outerGap.
        const defaultSide = layoutConfig.layoutMode === "column"
          ? "right"
          : (fromSlot.col === 0 ? "left" : "right");
        const outerSide = rel.outerSide ?? defaultSide;
        const goingDown = fromSlot.row < toSlot.row;
        connectOpts.from = rel.fromSide ?? allocPort(rel.from, outerSide, goingDown ? [0.68, 0.32, 0.5, 0.82] : [0.32, 0.68, 0.5, 0.18]);
        connectOpts.to = rel.toSide ?? allocPort(rel.to, outerSide, goingDown ? [0.32, 0.68, 0.5, 0.18] : [0.68, 0.32, 0.5, 0.82]);
        connectOpts.path = rel.path ?? "outer";
        connectOpts.outerSide = outerSide;
        connectOpts.outerGap = rel.outerGap ?? skipLaneGapById.get(rel.id) ?? layoutConfig.outerGapBase;
      }

      const routed = layout.connectRouted(scene, sourceBlock, targetBlock, connectOpts);
      edges[rel.id] = routed;
      routedRecords.push({ rel, sourceBlock, targetBlock, routed, points: routed.points });
      allElements.push(routed.arrow);
      if (routed.label) allElements.push(routed.label);
    }

    // Reject routes that slice through the interior of their own source or target card.
    for (const record of routedRecords) {
      const sourceInner = inflateBounds(record.sourceBlock.bounds, -SELF_INTERIOR_INSET);
      const targetInner = inflateBounds(record.targetBlock.bounds, -SELF_INTERIOR_INSET);
      if (
        polylineIntersectsBounds(record.points, sourceInner)
        || polylineIntersectsBounds(record.points, targetInner)
      ) {
        throw new Error(
          `experimentComparison relation "${record.rel.id}" passes through the interior of its own endpoint card ("${record.rel.from}" or "${record.rel.to}"). Adjust fromSide/toSide/path or use diagram.flow / @locus-forge/locus-draw/graph-layout.`,
        );
      }
    }

    // Reject crossing or collinear-overlapping arrow segments deterministically.
    const conflict = findConflictingRoutePair(routedRecords);
    if (conflict) {
      throw new Error(
        `experimentComparison relations "${conflict.a}" and "${conflict.b}" conflict (${conflict.reason}) along routed segments. Use diagram.flow or @locus-forge/locus-draw/graph-layout for dense, crossing, or multi-branch lineages.`,
      );
    }

    // Check edge labels against unrelated cards (do not hide behind tolerateEdgeLabelOverlap).
    for (const record of routedRecords) {
      if (!record.routed.label) continue;
      const labelBounds = boundsFor([record.routed.label]);
      for (const entry of placedCards) {
        if (entry.card.id === record.rel.from || entry.card.id === record.rel.to) continue;
        if (boundsOverlap(labelBounds, entry.block.bounds, 4)) {
          throw new Error(
            `experimentComparison label for relation "${record.rel.id}" overlaps unrelated card "${entry.card.id}". Adjust labelOffset/labelWidth or use diagram.flow / @locus-forge/locus-draw/graph-layout.`,
          );
        }
      }
    }

    const block = new PlacedBlock(allElements, boundsFor(allElements));
    const maxStrokePad = allElements.reduce(
      (maxPad, el) => Math.max(maxPad, Number(el.strokeWidth ?? 0) / 2),
      0,
    );
    const paintedBounds = maxStrokePad > 0 ? inflateBounds(block.bounds, maxStrokePad) : block.bounds;

    const diagramBlocks = placedCards.map(({ card, block: cardBlock }) => ({
      id: card.id,
      bounds: cardBlock.bounds,
      kind: "node",
    }));
    const diagramEdges = routedRecords.map(({ rel, routed }) => ({
      id: rel.id,
      points: routed.points,
      from: rel.from,
      to: rel.to,
      ...(routed.label ? { label: { id: `label:${rel.id}`, bounds: boundsFor([routed.label]) } } : {}),
    }));

    const validation = validateDiagram({
      blocks: diagramBlocks,
      edges: diagramEdges,
      gap: 8,
      ...(renderBounds ? { renderBounds, sceneBounds: paintedBounds } : {}),
    });

    const arrowThrough = validation.errors.filter((issue) => issue.code === "arrow-through-block");
    if (arrowThrough.length > 0) {
      const summary = arrowThrough.map((issue) => issue.message).join("; ");
      throw new Error(
        `experimentComparison could not route without crossing unrelated cards (${summary}). Use diagram.flow or @locus-forge/locus-draw/graph-layout for dense or non-planar lineages.`,
      );
    }

    if (options.strictBounds === true) {
      const clipped = validation.errors.filter((issue) => issue.code === "output-clipped");
      if (clipped.length > 0) {
        throw new Error(
          `experimentComparison painted bounds (${Math.round(paintedBounds.width)}x${Math.round(paintedBounds.height)}) exceed requested renderBounds (${Math.round(renderBounds.width)}x${Math.round(renderBounds.height)}): [output-clipped].`,
        );
      }
    }

    if (options.validateBindings !== false) {
      assertNativeBindings(scene.elements);
      for (const { rel, sourceBlock, targetBlock, routed } of routedRecords) {
        const expectedStartId = String(sourceBlock.bindingTarget?.id ?? "");
        const expectedEndId = String(targetBlock.bindingTarget?.id ?? "");
        if (routed.arrow.startBinding?.elementId !== expectedStartId) {
          throw new Error(
            `experimentComparison relation "${rel.id}" arrow is missing native startBinding to "${rel.from}".`,
          );
        }
        if (routed.arrow.endBinding?.elementId !== expectedEndId) {
          throw new Error(
            `experimentComparison relation "${rel.id}" arrow is missing native endBinding to "${rel.to}".`,
          );
        }
      }
    }

    // Commit semantic bindings as the final non-throwing step after all geometry & validation checks pass.
    for (const { card, block: cardBlock } of cardBindingsToRegister) {
      scene.registerBinding({
        target: { kind: "node", id: card.id },
        title: card.title,
        elementIds: cardBlock.elements.map((el) => String(el.id)),
        anchorId: String(cardBlock.bindingTarget?.id ?? cardBlock.elements[0]?.id),
        ...(card.breadcrumb ? { breadcrumb: card.breadcrumb } : {}),
        kindLabel: card.kindLabel ?? "Experiment",
        ...(card.statusLabel ? { statusLabel: card.statusLabel } : {}),
      });
    }

    for (const { rel, routed } of routedRecords) {
      const connElements = routed.label ? [routed.arrow, routed.label] : [routed.arrow];
      scene.registerBinding({
        target: { kind: "edge", id: rel.id },
        title: rel.title ?? rel.label ?? `${rel.from} -> ${rel.to}`,
        elementIds: connElements.map((el) => String(el.id)),
        anchorId: String(routed.arrow.id),
        ...(rel.role ? { role: rel.role } : {}),
        endpoints: { from: rel.from, to: rel.to },
        kindLabel: rel.kindLabel ?? "Relation",
        ...(rel.statusLabel ? { statusLabel: rel.statusLabel } : {}),
      });
    }

    const defaultInitialSelection = spec.initialSelection ?? { kind: "node", id: spec.cards[0].id };
    const defaultTitle = spec.title ?? "Experiment Comparison";

    return {
      block,
      cards,
      edges,
      details,
      validation,
      renderHtml: (renderOptions = {}) => {
        const hasExplicitDetails = Object.prototype.hasOwnProperty.call(renderOptions, "details");
        return scene.renderHtml({
          title: defaultTitle,
          ...(spec.headerMeta ? { headerMeta: spec.headerMeta } : {}),
          ...(defaultInitialSelection ? { initialSelection: defaultInitialSelection } : {}),
          ...renderOptions,
          details: hasExplicitDetails ? renderOptions.details : details,
        });
      },
      toHtml: (htmlOptions = {}) => {
        const hasExplicitDetails = Object.prototype.hasOwnProperty.call(htmlOptions, "details");
        return scene.toHtml({
          title: defaultTitle,
          layout: "split-right",
          ...(spec.headerMeta ? { headerMeta: spec.headerMeta } : {}),
          ...(defaultInitialSelection ? { initialSelection: defaultInitialSelection } : {}),
          ...htmlOptions,
          details: hasExplicitDetails ? htmlOptions.details : details,
        });
      },
    };
  } catch (error) {
    scene.elements.length = initialElementCount;
    throw error;
  }
}
