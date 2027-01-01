// Purpose: Compare two rates that share a numerator by counting each observation once.
// Output format: Editable Excalidraw scene, PNG and SVG.
// Composition: One grouped envelope per message, solid vs dashed set boundaries and substituted fractions.
// Authored with: Locus Draw 0.14.0
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { Scene, SCENE_EPOCH, inspectSceneQuality } from "@locus-forge/locus-draw";

const PALETTE = Object.freeze({
  paper: "#fcfaf4",
  white: "#fffefa",
  ink: "#1c2533",
  gray: "#485563",
  line: "#b8c2cb",
  blue: "#204f96",
  sky: "#e1ecfc",
  pale: "#eff4fc",
  deep: "#153768",
  rust: "#963c22",
  peach: "#fbe6d9",
  plum: "#694181",
  lilac: "#f0e7f7",
  light: "#ebeae6",
  dim: "#7a828c",
});

function buildSpamMessages({ removeFlagOnFirst = false } = {}) {
  const items = [];
  for (let id = 1; id <= 13; id += 1) {
    const spam = id >= 2;
    const flagged = id <= 10 && !(removeFlagOnFirst && id === 1);
    items.push(Object.freeze({ id, spam, flagged }));
  }
  return Object.freeze(items);
}

export const OVERLAP_CASES = Object.freeze({
  spamOverlap: buildSpamMessages({ removeFlagOnFirst: false }),
  removedFlag: buildSpamMessages({ removeFlagOnFirst: true }),
  transferFiveMessages: Object.freeze([
    Object.freeze({ id: 1, flagged: true, spam: false }),
    Object.freeze({ id: 2, flagged: true, spam: true }),
    Object.freeze({ id: 3, flagged: true, spam: false }),
    Object.freeze({ id: 4, flagged: true, spam: true }),
    Object.freeze({ id: 5, flagged: false, spam: true }),
  ]),
  missingDenominator: Object.freeze({
    messages: Object.freeze(buildSpamMessages({ removeFlagOnFirst: false }).slice(0, 10)),
    unflaggedSpamKnown: false,
  }),
});

const VARIANT_CONFIG = Object.freeze({
  spamOverlap: { input: OVERLAP_CASES.spamOverlap, title: "Two ways to count spam" },
  removedFlag: { input: OVERLAP_CASES.removedFlag, title: "One fewer false alarm" },
  transferFiveMessages: { input: OVERLAP_CASES.transferFiveMessages, title: "Recall exceeds precision" },
  missingDenominator: { input: OVERLAP_CASES.missingDenominator, title: "Recall needs missed spam" },
});

export function formatRatePercent(numerator, denominator) {
  assert.ok(Number.isSafeInteger(numerator) && numerator >= 0, "Invalid rate numerator.");
  assert.ok(Number.isSafeInteger(denominator) && denominator > 0, "Rate denominator must be positive.");
  const pct = (100 * numerator) / denominator;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(1)}%`;
}

export function formatIdSummary(ids, { maxTokens = 3, maxChars = 14 } = {}) {
  if (ids.length === 0) return "none";
  const numeric = ids.every((id) => Number.isSafeInteger(id));
  const ordered = numeric ? [...ids].sort((left, right) => left - right) : [...ids];
  if (ordered.length === 1) return `#${ordered[0]}`;

  if (numeric) {
    const tokens = [];
    let runStart = ordered[0];
    let prev = ordered[0];
    let runCount = 1;
    const flushRun = (end, count, representedCount) => {
      if (count >= 3) tokens.push({ label: `#${runStart}–${end}`, count: representedCount });
      else if (count === 2) {
        tokens.push({ label: `#${runStart}`, count: 1 });
        tokens.push({ label: `#${end}`, count: 1 });
      } else {
        tokens.push({ label: `#${runStart}`, count: 1 });
      }
    };
    for (let i = 1; i < ordered.length; i += 1) {
      if (ordered[i] === prev + 1) {
        prev = ordered[i];
        runCount += 1;
      } else {
        flushRun(prev, runCount, runCount);
        runStart = ordered[i];
        prev = ordered[i];
        runCount = 1;
      }
    }
    flushRun(prev, runCount, runCount);

    if (tokens.length <= maxTokens) {
      const joined = tokens.map((item) => item.label).join(", ");
      if (joined.length <= maxChars) return joined;
    }
    for (let take = Math.min(tokens.length - 1, Math.max(1, maxTokens - 1)); take >= 1; take -= 1) {
      const shown = tokens.slice(0, take);
      const shownCount = shown.reduce((sum, item) => sum + item.count, 0);
      const candidate = `${shown.map((item) => item.label).join(", ")} +${ordered.length - shownCount}`;
      if (candidate.length <= maxChars || take === 1) return candidate;
    }
    return `#${ordered[0]} +${ordered.length - 1}`;
  }

  if (ordered.length <= maxTokens) {
    const joined = ordered.map((id) => `#${id}`).join(", ");
    if (joined.length <= maxChars) return joined;
  }
  return `#${ordered[0]} +${ordered.length - 1}`;
}

function synthesizeMessagesFromCounts({ flaggedCount, truePositiveCount, actualPositiveCount = null }) {
  assert.ok(
    Number.isSafeInteger(flaggedCount) &&
      Number.isSafeInteger(truePositiveCount) &&
      flaggedCount > 0 &&
      truePositiveCount >= 0 &&
      truePositiveCount <= flaggedCount,
    "Invalid flaggedCount / truePositiveCount.",
  );
  const fpCount = flaggedCount - truePositiveCount;
  const messages = [];
  for (let i = 1; i <= fpCount; i += 1) messages.push({ id: i, flagged: true, spam: false });
  for (let i = fpCount + 1; i <= flaggedCount; i += 1) messages.push({ id: i, flagged: true, spam: true });
  if (actualPositiveCount !== null) {
    assert.ok(
      Number.isSafeInteger(actualPositiveCount) &&
        actualPositiveCount >= truePositiveCount &&
        actualPositiveCount > 0,
      "Invalid actualPositiveCount.",
    );
    const fnCount = actualPositiveCount - truePositiveCount;
    for (let i = 1; i <= fnCount; i += 1) {
      messages.push({ id: flaggedCount + i, flagged: false, spam: true });
    }
  }
  return {
    messages,
    unflaggedSpamKnown: actualPositiveCount !== null,
  };
}

export function evaluateSetOverlap(input) {
  const isObject = Boolean(input) && !Array.isArray(input) && typeof input === "object";
  assert.ok(Array.isArray(input) || isObject, "Expected an array of observations or a count descriptor.");

  const normalized = Array.isArray(input)
    ? { messages: input, unflaggedSpamKnown: true }
    : Array.isArray(input.messages)
      ? {
          messages: input.messages,
          unflaggedSpamKnown: input.unflaggedSpamKnown !== false && input.actualPositiveCount !== null,
        }
      : synthesizeMessagesFromCounts(input);

  const { rawMessages, unflaggedSpamKnown } = {
    rawMessages: normalized.messages,
    unflaggedSpamKnown: normalized.unflaggedSpamKnown,
  };
  assert.ok(rawMessages.length >= 1 && rawMessages.length <= 20, "Expected 1 to 20 countable observations.");
  const ids = rawMessages.map((item) => item.id);
  assert.equal(new Set(ids).size, rawMessages.length, "Observation IDs must be unique.");

  for (const item of rawMessages) {
    assert.equal(typeof item.flagged, "boolean", `Observation ${item.id} must declare boolean "flagged".`);
    if (item.flagged || unflaggedSpamKnown) {
      assert.equal(typeof item.spam, "boolean", `Observation ${item.id} must declare boolean "spam".`);
    } else {
      assert.ok(
        item.spam === undefined || item.spam === null || typeof item.spam === "boolean",
        `Observation ${item.id} has invalid "spam" value.`,
      );
    }
  }

  // When unflagged spam is uncounted, only flagged observations have verified ground truth.
  const inspectedMessages = unflaggedSpamKnown
    ? rawMessages
    : rawMessages.filter((item) => item.flagged);

  const hits = inspectedMessages.filter((item) => item.flagged && item.spam === true);
  const falseAlarms = inspectedMessages.filter((item) => item.flagged && item.spam === false);
  const misses = unflaggedSpamKnown ? inspectedMessages.filter((item) => !item.flagged && item.spam === true) : null;
  const regulars = unflaggedSpamKnown
    ? inspectedMessages.filter((item) => !item.flagged && item.spam === false)
    : null;

  const tp = hits.length;
  const fp = falseAlarms.length;
  const fn = misses === null ? null : misses.length;
  const flaggedCount = tp + fp;
  const actualCount = fn === null ? null : tp + fn;

  assert.ok(flaggedCount > 0, "Expected at least one flagged observation for precision.");
  if (actualCount !== null) {
    assert.ok(actualCount > 0, "Expected at least one actual positive observation for recall.");
  }

  return Object.freeze({
    unflaggedSpamKnown,
    messages: Object.freeze(inspectedMessages.map((item) => Object.freeze({ ...item }))),
    hits: Object.freeze(hits),
    falseAlarms: Object.freeze(falseAlarms),
    misses: misses === null ? null : Object.freeze(misses),
    regulars: regulars === null ? null : Object.freeze(regulars),
    flaggedCount,
    actualCount,
    precision: Object.freeze({
      numerator: tp,
      denominator: flaggedCount,
      value: tp / flaggedCount,
      formulaText: `${tp} / (${tp} + ${fp}) = ${tp}/${flaggedCount} =`,
      percentText: formatRatePercent(tp, flaggedCount),
    }),
    recall: actualCount === null
      ? Object.freeze({
          numerator: tp,
          denominator: null,
          value: null,
          formulaText: `${tp} / (${tp} + ?) =`,
          percentText: "Unknown",
        })
      : Object.freeze({
          numerator: tp,
          denominator: actualCount,
          value: tp / actualCount,
          formulaText: `${tp} / (${tp} + ${fn}) = ${tp}/${actualCount} =`,
          percentText: formatRatePercent(tp, actualCount),
        }),
  });
}

function createScaledPage(logicalHeight = 592, seed = 29) {
  const u = 2;
  const scene = new Scene({
    style: "handwritten",
    seed,
    now: SCENE_EPOCH,
    background: PALETTE.paper,
  });
  const named = new Set();
  const mark = (element, id) => {
    if (id) {
      assert.ok(!named.has(id), `Duplicate example mark "${id}".`);
      named.add(id);
      element.customData = { ...element.customData, exampleId: id };
    }
    return element;
  };
  const scalePoints = (pts) => pts.map(([x, y]) => [x * u, y * u]);
  const stroke = (color, width, roughness = 0) => ({
    color,
    strokeWidth: width * u,
    roughness,
  });
  const rect = (x, y, w, h, fill, ink = "transparent", radius = 0, width = 1, id) =>
    mark(
      scene.rect(x * u, y * u, w * u, h * u, {
        ...stroke(ink, width),
        backgroundColor: fill,
        fillStyle: "solid",
        cornerRadius: radius * u,
      }),
      id,
    );
  const margin = 24 / u;
  rect(margin, margin, 360 - 2 * margin, logicalHeight - 2 * margin, PALETTE.paper, "transparent", 0, 0, "paper");

  const oval = (x, y, rx, ry, fill, ink = "transparent", width = 1, id) =>
    mark(
      scene.ellipse((x - rx) * u, (y - ry) * u, rx * 2 * u, ry * 2 * u, {
        ...stroke(ink, width),
        backgroundColor: fill,
        fillStyle: "solid",
      }),
      id,
    );
  const text = (x, y, value, size = 16, color = PALETTE.ink, align = "center", mono = false, id) => {
    const element = scene.text(x * u, y * u, String(value), {
      size: size * u,
      color,
      family: mono ? 3 : 5,
      align,
      lineHeight: 1.17,
    });
    element.x -= align === "center" ? element.width / 2 : align === "right" ? element.width : 0;
    element.y -= element.height / 2;
    return mark(element, id);
  };
  const line = (pts, ink = PALETTE.ink, width = 1.25, id, options = {}) =>
    mark(scene.line(scalePoints(pts), { ...stroke(ink, width), cornerRadius: 5 * u, ...options }), id);
  const group = (fn) => {
    const start = scene.elements.length;
    fn();
    scene.group(scene.elements.slice(start));
  };
  const rule = (y, x1 = 17, x2 = 343, ink = PALETTE.line) => line([[x1, y], [x2, y]], ink, 0.9);
  return { scene, rect, oval, text, line, group, rule, logicalWidth: 360, logicalHeight };
}

function drawEnvelope(page, x, y, width, kind, id, badged = true) {
  const { rect, line, group, oval } = page;
  const height = width * 0.68;
  const left = x - width / 2;
  const right = x + width / 2;
  const top = y - height / 2;
  const bottom = y + height / 2;
  const ink = !badged
    ? PALETTE.dim
    : kind === "hit"
      ? PALETTE.blue
      : kind === "extra"
        ? PALETTE.rust
        : PALETTE.plum;
  const fill = !badged
    ? PALETTE.light
    : kind === "hit"
      ? PALETTE.sky
      : kind === "extra"
        ? PALETTE.peach
        : PALETTE.white;
  const pen = Math.max(1.15, width * 0.042);

  group(() => {
    const frame = rect(left, top, width, height, fill, ink, width * 0.09, pen, id);
    frame.customData = { ...frame.customData, outcomeKind: badged ? kind : "regular" };
    line([[left + 1, bottom - 1.5], [x, y - height * 0.06], [right - 1, bottom - 1.5]], ink, pen * 0.74);
    line([[left + 0.65, top + 0.6], [x, y + height * 0.08], [right - 0.65, top + 0.6]], ink, pen, undefined, {
      roundness: null,
    });
    if (!badged) return;

    const radius = width * 0.24;
    const bx = right - width * 0.06;
    const by = bottom - width * 0.05;
    oval(bx, by, radius, radius, kind === "miss" ? PALETTE.white : ink, kind === "miss" ? ink : PALETTE.white, pen * 0.84);
    const z = radius * 0.48;
    if (kind === "hit") {
      line([[bx - z, by], [bx - z * 0.32, by + z * 0.63], [bx + z, by - z * 0.73]], PALETTE.white, pen);
    } else if (kind === "extra") {
      line([[bx - z * 0.72, by - z * 0.72], [bx + z * 0.72, by + z * 0.72]], PALETTE.white, pen);
      line([[bx + z * 0.72, by - z * 0.72], [bx - z * 0.72, by + z * 0.72]], PALETTE.white, pen);
    } else if (kind === "miss") {
      line([[bx - z * 0.85, by], [bx + z * 0.85, by]], ink, pen);
    }
  });
}

function planGrid(count, { maxCols = 3, singleColX, multiColXs, startY, rowStep, envWidth }) {
  if (count === 0) {
    return { cols: 0, colXs: [], startY, rowStep, envWidth, lastBottomY: startY };
  }
  const cols = Math.min(maxCols, count);
  const colXs = cols === 1 ? [singleColX] : multiColXs[cols];
  const rows = Math.ceil(count / cols);
  const envHeight = envWidth * 0.68;
  const lastCenterY = startY + (rows - 1) * rowStep;
  return {
    cols,
    colXs,
    startY,
    rowStep,
    envWidth,
    lastCenterY,
    lastBottomY: lastCenterY + envHeight / 2,
  };
}

export function buildCountableOverlapScene(
  input = OVERLAP_CASES.spamOverlap,
  { title } = {},
) {
  const evaluation = evaluateSetOverlap(input);
  const {
    unflaggedSpamKnown,
    messages,
    hits,
    falseAlarms,
    misses,
    regulars,
    flaggedCount,
    actualCount,
    precision,
    recall,
  } = evaluation;

  const resolvedTitle = title ?? (!unflaggedSpamKnown ? "Recall needs missed spam" : "Two ways to count spam");
  const hitIds = hits.map((item) => item.id);
  const falseIds = falseAlarms.map((item) => item.id);
  const missIds = misses ? misses.map((item) => item.id) : [];
  const regIds = regulars ? regulars.map((item) => item.id) : [];

  const rawHitIdSummary = formatIdSummary(hitIds, { maxTokens: 2, maxChars: 8 });
  const singleLineHitSummary = hits.length > 0 ? `${hits.length} caught (${rawHitIdSummary})` : "0 caught";
  const wrapHitSummary = singleLineHitSummary.length > 17;
  const formattedHitSummary = wrapHitSummary ? `${hits.length} caught\n(${rawHitIdSummary})` : singleLineHitSummary;
  const hitLabelSize = wrapHitSummary ? 14 : singleLineHitSummary.length >= 15 ? 13.8 : 14.6;

  // Pre-compute sub-grid vertical extents so set boundaries and page height never overflow across 1..20 observations.
  let cardsStartY = 378;
  let plan;

  if (!unflaggedSpamKnown) {
    const hitDense = hits.length > 9;
    const hitGrid = planGrid(hits.length, {
      maxCols: hitDense ? 4 : 3,
      singleColX: 180,
      multiColXs: { 2: [159, 201], 3: [137, 179, 221], 4: [128, 162, 196, 230] },
      startY: wrapHitSummary ? 198 : 184,
      rowStep: hitDense ? 30 : 38,
      envWidth: hitDense ? 21 : 26,
    });
    const fpDense = falseAlarms.length > 3;
    const fpGrid = planGrid(falseAlarms.length, {
      maxCols: fpDense ? 2 : 1,
      singleColX: 61,
      multiColXs: { 2: [45, 77] },
      startY: falseAlarms.length <= 1 ? 178 : 160,
      rowStep: fpDense ? 25 : 32,
      envWidth: fpDense ? 21 : 28,
    });
    const fpCaptionBottom = falseAlarms.length > 0 ? fpGrid.lastCenterY + 34 + 36 + 10 : 180;
    const precisionBottom = Math.max(307, Math.ceil(Math.max(hitGrid.lastBottomY + 18, fpCaptionBottom + 12)));
    const unknownZoneHeight = Math.max(169, precisionBottom - 138);
    const captionY = Math.max(331, precisionBottom + 24);
    cardsStartY = Math.max(378, captionY + 47);
    plan = { hitGrid, fpGrid, precisionBottom, unknownZoneHeight, captionY };
  } else if (falseAlarms.length > 0) {
    const hitDense = hits.length > 9;
    const hitGrid = planGrid(hits.length, {
      maxCols: hitDense ? 4 : 3,
      singleColX: 180,
      multiColXs: { 2: [159, 201], 3: [136, 180, 224], 4: [128, 162, 196, 230] },
      startY: wrapHitSummary ? 204 : 190,
      rowStep: hitDense ? 30 : 38,
      envWidth: hitDense ? 21 : 27,
    });
    const fpDense = falseAlarms.length > 3;
    const fpGrid = planGrid(falseAlarms.length, {
      maxCols: fpDense ? 2 : 1,
      singleColX: 61,
      multiColXs: { 2: [45, 77] },
      startY: falseAlarms.length === 1 ? 186 : 164,
      rowStep: fpDense ? 25 : 34,
      envWidth: fpDense ? 21 : 28,
    });
    const missDense = misses.length > 3;
    const missGrid = planGrid(misses.length, {
      maxCols: missDense ? 2 : 1,
      singleColX: 298,
      multiColXs: { 2: [282, 314] },
      startY: 165,
      rowStep: missDense ? 25 : 34,
      envWidth: missDense ? 21 : 26,
    });
    const fpTextY = fpGrid.lastCenterY + (fpDense ? 28 : 36);
    const fpBlockBottom = fpTextY + 36 + 9;
    const precisionBottom = Math.max(307, Math.ceil(Math.max(hitGrid.lastBottomY + 18, fpBlockBottom + 10)));
    const missTextY = misses.length > 0 ? Math.max(256, missGrid.lastCenterY + (missDense ? 26 : 32)) : 0;
    const missBlockBottom = misses.length > 0 ? missTextY + 18 + 9 : 190;
    const recallBottom = Math.max(352, precisionBottom + 45, Math.ceil(missBlockBottom + 38));

    let postDiagramBottom = recallBottom;
    let regGrid = null;
    if (regulars.length > 0) {
      regGrid = planGrid(regulars.length, {
        maxCols: 6,
        singleColX: 38,
        multiColXs: {
          2: [38, 70],
          3: [38, 70, 102],
          4: [38, 70, 102, 134],
          5: [38, 70, 102, 134, 166],
          6: [38, 70, 102, 134, 166, 198],
        },
        startY: recallBottom + 46,
        rowStep: 24,
        envWidth: 21,
      });
      postDiagramBottom = regGrid.lastBottomY + 10;
    }
    cardsStartY = Math.max(378, Math.ceil(postDiagramBottom + 26));
    plan = { hitGrid, fpGrid, missGrid, regGrid, fpTextY, missTextY, precisionBottom, recallBottom };
  } else {
    const hitDense = hits.length > 9;
    const hitGrid = planGrid(hits.length, {
      maxCols: hitDense ? 4 : 3,
      singleColX: 185,
      multiColXs: { 2: [164, 206], 3: [143, 185, 227], 4: [133, 167, 201, 235] },
      startY: wrapHitSummary ? 198 : 184,
      rowStep: hitDense ? 30 : 37,
      envWidth: hitDense ? 20 : 26,
    });
    const missDense = misses.length > 3;
    const missGrid = planGrid(misses.length, {
      maxCols: missDense ? 2 : 1,
      singleColX: 299,
      multiColXs: { 2: [283, 315] },
      startY: 165,
      rowStep: missDense ? 25 : 34,
      envWidth: missDense ? 21 : 26,
    });
    const regDense = regulars.length > 3;
    const regGrid = planGrid(regulars.length, {
      maxCols: regDense ? 2 : 1,
      singleColX: 59,
      multiColXs: { 2: [43, 75] },
      startY: regDense ? 132 : 188,
      rowStep: regDense ? 25 : 34,
      envWidth: regDense ? 21 : 30,
    });
    const precisionBottom = Math.max(307, Math.ceil(hitGrid.lastBottomY + 18));
    const missTextY = misses.length > 0 ? Math.max(256, missGrid.lastCenterY + (missDense ? 26 : 32)) : 0;
    const missBlockBottom = misses.length > 0 ? missTextY + 18 + 9 : 190;
    const recallBottom = Math.max(352, precisionBottom + 45, Math.ceil(missBlockBottom + 38));
    const regTextY = regulars.length > 0 ? regGrid.lastCenterY + (regDense ? 27 : 36) : 0;
    const regBlockBottom = regulars.length > 0 ? regTextY + 36 + 10 : 0;
    cardsStartY = Math.max(378, Math.ceil(Math.max(recallBottom, regBlockBottom) + 26));
    plan = { hitGrid, missGrid, regGrid, missTextY, regTextY, precisionBottom, recallBottom };
  }

  const logicalHeight = Math.max(592, cardsStartY + 214);
  const page = createScaledPage(logicalHeight);
  const { scene, rect, text, line, rule, oval } = page;

  const kicker = unflaggedSpamKnown
    ? `${messages.length} sample messages`
    : `${flaggedCount} flagged · misses uncounted`;
  text(18, 23, kicker, 14.5, PALETTE.blue, "left");
  text(17, 53, resolvedTitle, 21.2, PALETTE.ink, "left");
  oval(315, 38, 13.5, 13.5, PALETTE.sky, PALETTE.deep, 1.8);
  line([[326, 49], [338, 61]], PALETTE.deep, 4.1);
  line([[308, 38], [313, 43], [322, 32]], PALETTE.blue, 2.1);
  rule(76);

  const drawGridItems = (items, grid, kind, badged = true) => {
    items.forEach((item, index) => {
      const col = index % grid.cols;
      const row = Math.floor(index / grid.cols);
      drawEnvelope(
        page,
        grid.colXs[col],
        grid.startY + row * grid.rowStep,
        grid.envWidth,
        kind,
        `mail-${item.id}`,
        badged,
      );
    });
  };

  if (!unflaggedSpamKnown) {
    const precisionHeight = plan.precisionBottom - 93;
    rect(17, 93, 236, precisionHeight, PALETTE.pale, PALETTE.blue, 17, 1.9, "precision-area");
    text(135, 114, `${flaggedCount} flagged (solid)`, 15.2, PALETTE.blue, "center", false, "precision-population");

    text(180, wrapHitSummary ? 156 : 148, formattedHitSummary, hitLabelSize, PALETTE.blue, "center", false, "hit-label");
    drawGridItems(hits, plan.hitGrid, "hit");
    drawGridItems(falseAlarms, plan.fpGrid, "extra");

    if (falseAlarms.length > 0) {
      const labelY = plan.fpGrid.lastCenterY + 34;
      text(61, labelY, `${falseAlarms.length} false`, 14.2, PALETTE.rust);
      text(61, labelY + 18, falseAlarms.length === 1 ? "alarm" : "alarms", 14.2, PALETTE.rust);
      text(61, labelY + 36, formatIdSummary(falseIds, { maxTokens: 2 }), 14, PALETTE.rust, "center", true);
    }

    const unknownZone = rect(263, 138, 80, plan.unknownZoneHeight, "#f6eff8", PALETTE.plum, 14, 1.8, "uncounted-spam-area");
    unknownZone.strokeStyle = "dashed";
    text(303, 182, "?", 25, PALETTE.plum, "center", true, "uncounted-spam-mark");
    text(303, 224, "Missed", 14.5, PALETTE.plum);
    text(303, 243, "spam", 14.5, PALETTE.plum);
    text(303, 266, "unknown", 14.2, PALETTE.gray);
    text(225, plan.captionY, "Actual spam total unknown", 15, PALETTE.plum, "center", false, "recall-population");
  } else if (falseAlarms.length > 0) {
    const precisionHeight = plan.precisionBottom - 93;
    const recallHeight = plan.recallBottom - 138;
    const overlapHeight = plan.precisionBottom - 138;

    rect(17, 93, 236, precisionHeight, PALETTE.pale, "transparent", 17, 0);
    rect(107, 138, 236, recallHeight, "#f6eff8", "transparent", 17, 0);
    rect(107, 138, 146, overlapHeight, "#e8e9fa", "transparent", 17, 0);
    rect(17, 93, 236, precisionHeight, "transparent", PALETTE.blue, 17, 1.9, "precision-area");
    const recallRect = rect(107, 138, 236, recallHeight, "transparent", PALETTE.plum, 17, 1.9, "recall-area");
    recallRect.strokeStyle = "dashed";

    text(135, 114, `${flaggedCount} flagged by the filter`, 15.2, PALETTE.blue, "center", false, "precision-population");
    text(
      225,
      plan.recallBottom - 21,
      `${actualCount} actual spam ${actualCount === 1 ? "message" : "messages"}`,
      15.2,
      PALETTE.plum,
      "center",
      false,
      "recall-population",
    );
    text(180, wrapHitSummary ? 164 : 156, formattedHitSummary, hitLabelSize, PALETTE.blue, "center", false, "hit-label");

    drawGridItems(hits, plan.hitGrid, "hit");
    drawGridItems(falseAlarms, plan.fpGrid, "extra");
    text(61, plan.fpTextY, `${falseAlarms.length} false`, 14.3, PALETTE.rust);
    text(61, plan.fpTextY + 18, falseAlarms.length === 1 ? "alarm" : "alarms", 14.3, PALETTE.rust);
    text(61, plan.fpTextY + 36, formatIdSummary(falseIds, { maxTokens: 2 }), 14, PALETTE.rust, "center", true);

    drawGridItems(misses, plan.missGrid, "miss");
    if (misses.length > 0) {
      text(298, plan.missTextY, `${misses.length} missed`, 14.3, PALETTE.plum);
      text(298, plan.missTextY + 18, formatIdSummary(missIds, { maxTokens: 2 }), 14, PALETTE.plum, "center", true);
    }

    if (regulars.length > 0) {
      text(
        18,
        plan.recallBottom + 20,
        `${regulars.length} regular unflagged (${formatIdSummary(regIds)})`,
        14.2,
        PALETTE.gray,
        "left",
        false,
        "regular-population",
      );
      drawGridItems(regulars, plan.regGrid, "extra", false);
    }
  } else {
    const precisionHeight = plan.precisionBottom - 105;
    const recallHeight = plan.recallBottom - 93;
    const recallRect = rect(107, 93, 236, recallHeight, "#f6eff8", PALETTE.plum, 17, 1.9, "recall-area");
    recallRect.strokeStyle = "dashed";
    rect(115, 105, 140, precisionHeight, "#e8e9fa", PALETTE.blue, 13, 1.9, "precision-area");

    text(185, 124, `${flaggedCount} flagged`, 15.2, PALETTE.blue, "center", false, "precision-population");
    text(185, wrapHitSummary ? 157 : 148, formattedHitSummary, hitLabelSize, PALETTE.blue, "center", false, "hit-label");
    text(
      225,
      plan.recallBottom - 21,
      `${actualCount} actual spam ${actualCount === 1 ? "message" : "messages"}`,
      15.2,
      PALETTE.plum,
      "center",
      false,
      "recall-population",
    );

    drawGridItems(hits, plan.hitGrid, "hit");
    drawGridItems(misses, plan.missGrid, "miss");
    if (misses.length > 0) {
      text(299, plan.missTextY, `${misses.length} missed`, 14.3, PALETTE.plum);
      text(299, plan.missTextY + 18, formatIdSummary(missIds, { maxTokens: 2 }), 14, PALETTE.plum, "center", true);
    }

    drawGridItems(regulars, plan.regGrid, "extra", false);
    if (regulars.length > 0) {
      text(59, plan.regTextY, `${regulars.length} regular`, 14.3, PALETTE.gray);
      text(59, plan.regTextY + 18, "unflagged", 14.3, PALETTE.gray);
      text(59, plan.regTextY + 36, formatIdSummary(regIds, { maxTokens: 2 }), 14, PALETTE.gray, "center", true);
    }
  }

  const cards = [
    ["Precision", "How often was a flag correct?", precision, PALETTE.blue, PALETTE.sky],
    ["Recall", "What share of spam was caught?", recall, PALETTE.plum, PALETTE.lilac],
  ];
  cards.forEach(([label, question, stat, ink, fill], index) => {
    const y = cardsStartY + index * 116;
    const slug = label.toLowerCase();
    text(18, y, label, 20, ink, "left", false, `${slug}-title`);
    text(18, y + 26, question, 15.8, PALETTE.ink, "left", false, `${slug}-question`);
    const compactFormula = stat.formulaText.length > 20;
    text(18, y + 65, stat.formulaText, compactFormula ? 15.2 : 17.5, PALETTE.ink, "left", true, `${slug}-fraction`);
    const badgeX = stat.value === null ? 225 : compactFormula ? 250 : 245;
    const badgeWidth = stat.value === null ? 118 : compactFormula ? 93 : 98;
    rect(badgeX, y + 47, badgeWidth, 36, fill, "transparent", 8);
    text(
      badgeX + badgeWidth / 2,
      y + 65,
      stat.percentText,
      stat.value === null ? 19.5 : 21,
      ink,
      "center",
      true,
      `${slug}-result`,
    );
  });
  rule(cardsStartY + 92);

  const quality = inspectSceneQuality(scene, { targetDisplayWidth: 320, reportFitOverflow: true });
  return {
    scene,
    evaluation,
    quality,
    dimensions: { width: 720, height: logicalHeight * 2 },
  };
}

export function parseCliArgs(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    options: {
      variant: { type: "string", default: "spamOverlap" },
    },
    strict: true,
    allowPositionals: true,
  });
  if (positionals.length > 1) {
    throw new Error(`Expected at most one <outDir> positional argument, got ${positionals.length}.`);
  }
  const variant = values.variant ?? "spamOverlap";
  const config = VARIANT_CONFIG[variant];
  if (!config) {
    throw new Error(
      `Unknown --variant "${variant}". Expected one of: ${Object.keys(VARIANT_CONFIG).join(", ")}`,
    );
  }
  return {
    variant,
    config,
    outDir: positionals[0] ?? "out/countable-set-overlap",
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { config, outDir } = parseCliArgs(process.argv.slice(2));
  const { scene } = buildCountableOverlapScene(config.input, { title: config.title });
  await scene.export(outDir, { svg: true });
}
