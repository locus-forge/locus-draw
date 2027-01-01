// Purpose: Compare two rates that share a numerator by counting each observation once.
// Output format: Editable Excalidraw scene, PNG and SVG.
// Composition: One grouped envelope per message, solid vs dashed set boundaries and substituted fractions.
// Authored with: Locus Draw 0.14.0
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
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

export function formatIdSummary(ids) {
  if (ids.length === 0) return "none";
  if (ids.length === 1) return `#${ids[0]}`;
  const numeric = ids.every((id) => Number.isSafeInteger(id));
  if (numeric && ids.length >= 3) {
    let contiguous = true;
    for (let i = 1; i < ids.length; i += 1) {
      if (ids[i] !== ids[i - 1] + 1) {
        contiguous = false;
        break;
      }
    }
    if (contiguous) return `#${ids[0]}–${ids.at(-1)}`;
  }
  return ids.map((id) => `#${id}`).join(", ");
}

export function evaluateSetOverlap(input) {
  const isPartialObject = input && !Array.isArray(input) && typeof input === "object";
  const unflaggedSpamKnown = isPartialObject ? input.unflaggedSpamKnown !== false && input.actualPositiveCount !== null : true;
  const rawMessages = Array.isArray(input) ? input : input?.messages;

  if (Array.isArray(rawMessages)) {
    assert.ok(rawMessages.length >= 1 && rawMessages.length <= 20, "Expected 1 to 20 countable observations.");
    const ids = rawMessages.map((item) => item.id);
    assert.equal(new Set(ids).size, rawMessages.length, "Observation IDs must be unique.");
    for (const item of rawMessages) {
      assert.equal(typeof item.flagged, "boolean", `Observation ${item.id} must declare boolean "flagged".`);
      assert.equal(typeof item.spam, "boolean", `Observation ${item.id} must declare boolean "spam".`);
    }

    const hits = rawMessages.filter((item) => item.flagged && item.spam);
    const falseAlarms = rawMessages.filter((item) => item.flagged && !item.spam);
    const misses = unflaggedSpamKnown ? rawMessages.filter((item) => !item.flagged && item.spam) : null;
    const regulars = unflaggedSpamKnown ? rawMessages.filter((item) => !item.flagged && !item.spam) : null;

    const tp = hits.length;
    const fp = falseAlarms.length;
    const fn = misses === null ? null : misses.length;
    const flaggedCount = tp + fp;
    const actualCount = fn === null ? null : tp + fn;

    assert.ok(flaggedCount > 0, "Expected at least one flagged observation for precision.");
    if (actualCount !== null) assert.ok(actualCount > 0, "Expected at least one actual positive observation for recall.");

    return Object.freeze({
      unflaggedSpamKnown,
      messages: Object.freeze(rawMessages.map((item) => Object.freeze({ ...item }))),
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

  assert.ok(isPartialObject, "Expected an array of observations or a partial count descriptor.");
  const { flaggedCount, truePositiveCount, actualPositiveCount = null } = input;
  assert.ok(
    Number.isSafeInteger(flaggedCount) &&
      Number.isSafeInteger(truePositiveCount) &&
      flaggedCount > 0 &&
      truePositiveCount >= 0 &&
      truePositiveCount <= flaggedCount,
    "Invalid flaggedCount / truePositiveCount.",
  );
  const synthesized = [];
  const fpCount = flaggedCount - truePositiveCount;
  for (let i = 1; i <= fpCount; i += 1) synthesized.push({ id: i, flagged: true, spam: false });
  for (let i = fpCount + 1; i <= flaggedCount; i += 1) synthesized.push({ id: i, flagged: true, spam: true });
  if (actualPositiveCount !== null) {
    assert.ok(
      Number.isSafeInteger(actualPositiveCount) && actualPositiveCount >= truePositiveCount && actualPositiveCount > 0,
      "Invalid actualPositiveCount.",
    );
    const fnCount = actualPositiveCount - truePositiveCount;
    for (let i = 1; i <= fnCount; i += 1) {
      synthesized.push({ id: flaggedCount + i, flagged: false, spam: true });
    }
    return evaluateSetOverlap(synthesized);
  }
  return evaluateSetOverlap({ messages: synthesized, unflaggedSpamKnown: false });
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
  const page = createScaledPage(592);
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

  const hitIds = hits.map((item) => item.id);
  const falseIds = falseAlarms.map((item) => item.id);

  // Set boundaries encode membership qualitatively; discrete envelopes carry the exact counts.
  if (!unflaggedSpamKnown) {
    rect(17, 93, 236, 214, PALETTE.pale, PALETTE.blue, 17, 1.9, "precision-area");
    text(135, 114, `${flaggedCount} flagged (solid)`, 15.2, PALETTE.blue, "center", false, "precision-population");

    text(180, 148, `${hits.length} caught (${formatIdSummary(hitIds)})`, 15, PALETTE.blue, "center", false, "hit-label");
    hits.forEach((item, index) => {
      const col = index % 3;
      const row = Math.floor(index / 3);
      drawEnvelope(page, 137 + col * 42, 184 + row * 38, 26, "hit", `mail-${item.id}`);
    });

    falseAlarms.forEach((item, index) => {
      drawEnvelope(page, 61, 178 + index * 32, 28, "extra", `mail-${item.id}`);
    });
    if (falseAlarms.length > 0) {
      const labelY = 178 + (falseAlarms.length - 1) * 32 + 34;
      text(61, labelY, `${falseAlarms.length} false`, 14.2, PALETTE.rust);
      text(61, labelY + 18, falseAlarms.length === 1 ? "alarm" : "alarms", 14.2, PALETTE.rust);
      text(61, labelY + 36, formatIdSummary(falseIds), 14, PALETTE.rust, "center", true);
    }

    const unknownZone = rect(263, 138, 80, 169, "#f6eff8", PALETTE.plum, 14, 1.8, "uncounted-spam-area");
    unknownZone.strokeStyle = "dashed";
    text(303, 182, "?", 25, PALETTE.plum, "center", true, "uncounted-spam-mark");
    text(303, 224, "Missed", 14.5, PALETTE.plum);
    text(303, 243, "spam", 14.5, PALETTE.plum);
    text(303, 266, "unknown", 14.2, PALETTE.gray);
    text(225, 331, "Actual spam total unknown", 15, PALETTE.plum, "center", false, "recall-population");
  } else if (falseAlarms.length > 0) {
    const missIds = misses.map((item) => item.id);
    rect(17, 93, 236, 214, PALETTE.pale, "transparent", 17, 0);
    rect(107, 138, 236, 214, "#f6eff8", "transparent", 17, 0);
    rect(107, 138, 146, 169, "#e8e9fa", "transparent", 17, 0);
    rect(17, 93, 236, 214, "transparent", PALETTE.blue, 17, 1.9, "precision-area");
    const recallRect = rect(107, 138, 236, 214, "transparent", PALETTE.plum, 17, 1.9, "recall-area");
    recallRect.strokeStyle = "dashed";

    text(135, 114, `${flaggedCount} flagged by the filter`, 15.2, PALETTE.blue, "center", false, "precision-population");
    text(225, 331, `${actualCount} actual spam messages`, 15.2, PALETTE.plum, "center", false, "recall-population");
    text(180, 156, `${hits.length} caught (${formatIdSummary(hitIds)})`, 15.2, PALETTE.blue, "center", false, "hit-label");

    const cols = Math.min(3, Math.max(1, hits.length));
    const colXs = cols === 1 ? [180] : cols === 2 ? [159, 201] : [136, 180, 224];
    hits.forEach((item, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      drawEnvelope(page, colXs[col], 190 + row * 38, 27, "hit", `mail-${item.id}`);
    });

    const fpStartY = falseAlarms.length === 1 ? 186 : 164;
    falseAlarms.forEach((item, index) => {
      drawEnvelope(page, 61, fpStartY + index * 34, 28, "extra", `mail-${item.id}`);
    });
    const fpTextY = fpStartY + (falseAlarms.length - 1) * 34 + 36;
    text(61, fpTextY, `${falseAlarms.length} false`, 14.3, PALETTE.rust);
    text(61, fpTextY + 18, falseAlarms.length === 1 ? "alarm" : "alarms", 14.3, PALETTE.rust);
    text(61, fpTextY + 36, formatIdSummary(falseIds), 14, PALETTE.rust, "center", true);

    misses.forEach((item, index) => {
      drawEnvelope(page, 298, 165 + index * 34, 26, "miss", `mail-${item.id}`);
    });
    if (misses.length > 0) {
      const missTextY = Math.max(256, 165 + (misses.length - 1) * 34 + 32);
      text(298, missTextY, `${misses.length} missed`, 14.3, PALETTE.plum);
      text(298, missTextY + 18, formatIdSummary(missIds), 14, PALETTE.plum, "center", true);
    }

    regulars.forEach((item, index) => {
      drawEnvelope(page, 42 + index * 28, 331, 22, "extra", `mail-${item.id}`, false);
    });
  } else {
    const missIds = misses.map((item) => item.id);
    const recallRect = rect(107, 93, 236, 259, "#f6eff8", PALETTE.plum, 17, 1.9, "recall-area");
    recallRect.strokeStyle = "dashed";
    rect(115, 105, 140, 202, "#e8e9fa", PALETTE.blue, 13, 1.9, "precision-area");

    text(185, 124, `${flaggedCount} flagged`, 15.2, PALETTE.blue, "center", false, "precision-population");
    text(185, 148, `${hits.length} caught (${formatIdSummary(hitIds)})`, 14.8, PALETTE.blue, "center", false, "hit-label");
    text(225, 331, `${actualCount} actual spam messages`, 15.2, PALETTE.plum, "center", false, "recall-population");

    const cols = Math.min(3, Math.max(1, hits.length));
    const colXs = cols === 1 ? [185] : cols === 2 ? [164, 206] : [143, 185, 227];
    hits.forEach((item, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      drawEnvelope(page, colXs[col], 184 + row * 37, 26, "hit", `mail-${item.id}`);
    });

    misses.forEach((item, index) => {
      drawEnvelope(page, 299, 165 + index * 34, 26, "miss", `mail-${item.id}`);
    });
    if (misses.length > 0) {
      const missTextY = Math.max(256, 165 + (misses.length - 1) * 34 + 32);
      text(299, missTextY, `${misses.length} missed`, 14.3, PALETTE.plum);
      text(299, missTextY + 18, formatIdSummary(missIds), 14, PALETTE.plum, "center", true);
    }

    regulars.forEach((item, index) => {
      drawEnvelope(page, 59, 188 + index * 34, 30, "extra", `mail-${item.id}`, false);
    });
    if (regulars.length > 0) {
      const regIds = regulars.map((item) => item.id);
      const regY = 188 + (regulars.length - 1) * 34 + 36;
      text(59, regY, `${regulars.length} regular`, 14.3, PALETTE.gray);
      text(59, regY + 18, "unflagged", 14.3, PALETTE.gray);
      text(59, regY + 36, formatIdSummary(regIds), 14, PALETTE.gray, "center", true);
    }
  }

  const cards = [
    ["Precision", "How often was a flag correct?", precision, PALETTE.blue, PALETTE.sky],
    ["Recall", "What share of spam was caught?", recall, PALETTE.plum, PALETTE.lilac],
  ];
  cards.forEach(([label, question, stat, ink, fill], index) => {
    const y = 378 + index * 116;
    const slug = label.toLowerCase();
    text(18, y, label, 20, ink, "left", false, `${slug}-title`);
    text(18, y + 26, question, 15.8, PALETTE.ink, "left", false, `${slug}-question`);
    text(18, y + 65, stat.formulaText, 17.5, PALETTE.ink, "left", true, `${slug}-fraction`);
    const badgeX = stat.value === null ? 225 : 245;
    const badgeWidth = stat.value === null ? 118 : 98;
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
  rule(470);

  const quality = inspectSceneQuality(scene, { targetDisplayWidth: 320, reportFitOverflow: true });
  return {
    scene,
    evaluation,
    quality,
    dimensions: { width: 720, height: 1184 },
  };
}

function parseCliArgs(argv) {
  let variant = "spamOverlap";
  let outDir = "out/countable-set-overlap";
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--variant") {
      variant = argv[++i] ?? "";
    } else {
      outDir = argv[i];
    }
  }
  const config = VARIANT_CONFIG[variant];
  if (!config) {
    throw new Error(
      `Unknown --variant "${variant}". Expected one of: ${Object.keys(VARIANT_CONFIG).join(", ")}`,
    );
  }
  return { variant, config, outDir };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { config, outDir } = parseCliArgs(process.argv.slice(2));
  const { scene } = buildCountableOverlapScene(config.input, { title: config.title });
  await scene.export(outDir, { svg: true });
}
