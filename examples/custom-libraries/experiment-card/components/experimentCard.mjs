import {
  MONOSPACE,
  divider,
  fitText,
  insetPanel,
  keyValueRow,
  layout,
  measureText,
  segmentBar,
} from "@locus-forge/locus-draw";
import { RESEARCH_THEME, STATUS_ALIASES } from "../themes/research.mjs";

function assertNonEmptyString(value, fieldName) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`experimentCard requires a non-empty string '${fieldName}'.`);
  }
}

function assertSingleLineString(value, fieldName) {
  assertNonEmptyString(value, fieldName);
  if (/[\r\n]/.test(value)) {
    throw new Error(`experimentCard requires single-line '${fieldName}' without line breaks.`);
  }
}

function resolveStatusSpec(status, theme) {
  const key = STATUS_ALIASES[status] ?? status;
  const spec = theme.statuses[key];
  if (!spec) {
    const valid = Object.keys(theme.statuses).join(", ");
    throw new Error(`experimentCard unknown status "${String(status)}". Expected one of: ${valid}.`);
  }
  return spec;
}

function normalizeSetupRows(setup) {
  if (!setup || typeof setup !== "object" || Array.isArray(setup)) {
    throw new Error(
      "experimentCard requires a 'setup' object with hypothesis, baseline, horizon, and decisionRule (ADR-015 block 3).",
    );
  }
  assertNonEmptyString(setup.hypothesis, "setup.hypothesis");
  assertNonEmptyString(setup.baseline, "setup.baseline");
  assertNonEmptyString(setup.horizon, "setup.horizon");
  assertNonEmptyString(setup.decisionRule, "setup.decisionRule");
  const rows = [
    { label: "Hypothesis", value: setup.hypothesis },
    { label: "Baseline", value: setup.baseline, monospace: true },
    { label: "Horizon", value: setup.horizon },
    { label: "Decision rule", value: setup.decisionRule, monospace: true },
  ];
  if (setup.extraRows !== undefined) {
    if (!Array.isArray(setup.extraRows)) {
      throw new Error("experimentCard 'setup.extraRows' must be an array of { label, value }.");
    }
    for (let i = 0; i < setup.extraRows.length; i += 1) {
      const row = setup.extraRows[i];
      if (!row || typeof row !== "object") {
        throw new Error(`experimentCard setup.extraRows[${i}] must be an object with 'label' and 'value'.`);
      }
      assertNonEmptyString(row.label, `setup.extraRows[${i}].label`);
      assertNonEmptyString(row.value, `setup.extraRows[${i}].value`);
      rows.push(row);
    }
  }
  return rows;
}

function normalizeMathLines(math) {
  if (!math || typeof math !== "object") {
    throw new Error("experimentCard requires a 'math' block (ADR-015 block 4).");
  }
  if (Array.isArray(math.lines)) {
    const clean = math.lines.filter((line) => typeof line === "string" && line.trim().length > 0);
    if (clean.length === 0) {
      throw new Error("experimentCard 'math.lines' must contain at least one non-empty formula line.");
    }
    return clean;
  }
  const lines = [];
  if (typeof math.target === "string" && math.target.trim().length > 0) lines.push(`target : ${math.target}`);
  if (typeof math.feature === "string" && math.feature.trim().length > 0) lines.push(`delta  : ${math.feature}`);
  if (typeof math.model === "string" && math.model.trim().length > 0) lines.push(`model  : ${math.model}`);
  if (typeof math.metric === "string" && math.metric.trim().length > 0) lines.push(`metric : ${math.metric}`);
  if (lines.length === 0) {
    throw new Error(
      "experimentCard 'math' must provide non-empty 'lines' or at least one of 'target', 'feature', 'model', 'metric'.",
    );
  }
  return lines;
}

function assertResultPlane(plane, planeName) {
  if (!plane || typeof plane !== "object") {
    throw new Error(`experimentCard requires a '${planeName}' result plane (ADR-015 block 5).`);
  }
  if (!Array.isArray(plane.metrics) || plane.metrics.length === 0) {
    throw new Error(
      `experimentCard '${planeName}.metrics' must be a non-empty array (use an explicit N/A row for diagnostics or failed runs).`,
    );
  }
  for (let i = 0; i < plane.metrics.length; i += 1) {
    const row = plane.metrics[i];
    if (!row || typeof row !== "object") {
      throw new Error(`experimentCard ${planeName}.metrics[${i}] must be an object with 'label' and 'value'.`);
    }
    assertNonEmptyString(row.label, `${planeName}.metrics[${i}].label`);
    assertNonEmptyString(row.value, `${planeName}.metrics[${i}].value`);
  }
  if (plane.gate !== undefined) {
    if (!plane.gate || typeof plane.gate !== "object") {
      throw new Error(`experimentCard '${planeName}.gate' must be an object with integer 'filled' and 'total'.`);
    }
    const { filled, total, label } = plane.gate;
    if (typeof total !== "number" || !Number.isInteger(total) || total < 1) {
      throw new Error(`experimentCard '${planeName}.gate.total' must be an integer >= 1 (got ${String(total)}).`);
    }
    if (typeof filled !== "number" || !Number.isInteger(filled) || filled < 0 || filled > total) {
      throw new Error(
        `experimentCard '${planeName}.gate.filled' must be an integer between 0 and ${total} (got ${String(filled)}).`,
      );
    }
    if (label !== undefined) {
      assertSingleLineString(label, `${planeName}.gate.label`);
    }
  }
}

/**
 * Draw an ADR-015 structured ML experiment card composed strictly from core
 * analytical primitives (`divider`, `insetPanel`, `keyValueRow`, `segmentBar`)
 * and `fitText`. Validates all five mandatory ADR-015 blocks and card width
 * before mutating the scene, and returns a grouped `PlacedBlock` with
 * `.withBindingTarget(frame)` and optional semantic HTML inspector metadata.
 */
export function experimentCard(scene, ...args) {
  const [x, y, props] = args.length === 1 ? [0, 0, args[0]] : args;
  if (!props || typeof props !== "object") {
    throw new Error("experimentCard requires a props object.");
  }
  assertNonEmptyString(props.title, "title");
  assertNonEmptyString(props.experimentId, "experimentId");

  const theme = props.theme ?? RESEARCH_THEME;
  const width = props.width ?? 460;
  if (typeof width !== "number" || !Number.isFinite(width) || width <= 0) {
    throw new Error(`experimentCard requires a finite positive 'width' (got ${String(width)}).`);
  }

  const statusSpec = resolveStatusSpec(props.status, theme);
  const setupRows = normalizeSetupRows(props.setup);
  const mathLines = normalizeMathLines(props.math);
  assertResultPlane(props.forecast, "forecast");
  assertResultPlane(props.account, "account");

  const pad = theme.padding;
  const innerW = width - pad * 2;
  if (props.statusLabel !== undefined) {
    assertSingleLineString(props.statusLabel, "statusLabel");
  }
  const badgeText = props.statusLabel ?? statusSpec.label;
  const metrics = scene.textMetrics;
  const badgeH = 22;
  const badgePadX = 8;
  const badgeW = Math.ceil(
    measureText(badgeText, { size: theme.badgeSize, metrics, family: MONOSPACE }).width,
  ) + 4 + badgePadX * 2;

  const minInnerW = Math.max(168, badgeW);
  if (innerW < minInnerW) {
    throw new Error(
      `experimentCard width (${width}) is too narrow; need at least ${Math.ceil(minInnerW + pad * 2)} px for padding and status badge "${badgeText}".`,
    );
  }

  const innerX = x + pad;
  const stackHeader = innerW - badgeW - 10 < 120;
  const sideBySidePlanes = (innerW - theme.planeGap) / 2 >= 180;
  const setupLabelWidth = Math.min(
    props.labelWidth ?? theme.labelWidth,
    Math.floor((innerW - 10) * 0.42),
  );

  // Snapshot scene length so any unexpected downstream layout error rolls back cleanly.
  const initialElementCount = scene.elements.length;
  try {
  // Create outer frame first so it sits strictly behind all inner elements in z-order.
  // Its final height is written once all measured blocks have been placed.
  const frame = scene.rect(x, y, width, 120, {
    color: statusSpec.color,
    backgroundColor: theme.surface,
    fillStyle: "solid",
    strokeWidth: 1.5,
    cornerRadius: theme.radius,
    roughness: scene.style === "handwritten" ? 0.5 : 0,
  });
  const elements = [frame];

  let cursorY = y + pad;

  // -------------------------------------------------------------------------
  // Block 1 & 2: 3-second Idea Header + Equal-Prominence Status Badge + Monospace ID
  // -------------------------------------------------------------------------
  const badgeX = stackHeader ? innerX : innerX + innerW - badgeW;
  const statusPill = layout.pill(scene, badgeX, cursorY, badgeText, {
    fontSize: theme.badgeSize,
    paddingX: badgePadX,
    height: badgeH,
    color: statusSpec.color,
    backgroundColor: statusSpec.backgroundColor,
    textColor: statusSpec.textColor,
    role: statusSpec.role,
    family: MONOSPACE,
    textRole: "code",
    cornerRadius: 6,
    roughness: 0,
    group: false,
  });
  elements.push(...statusPill.elements);

  const titleY = stackHeader ? cursorY + statusPill.bounds.height + 6 : cursorY;
  const titleW = stackHeader ? innerW : innerW - statusPill.bounds.width - 10;
  const fittedTitle = fitText(props.title, {
    width: titleW,
    size: theme.titleSize,
    minSize: 13,
    maxLines: 3,
    lineHeight: 1.22,
    metrics,
  });
  const titleEl = scene.text(innerX, titleY, fittedTitle.text, {
    size: fittedTitle.size,
    color: theme.ink,
    width: titleW,
    lineHeight: fittedTitle.lineHeight,
    textRole: "title",
    role: "default",
  });
  elements.push(titleEl);
  cursorY = stackHeader
    ? titleY + fittedTitle.height + 4
    : cursorY + Math.max(fittedTitle.height, statusPill.bounds.height) + 4;

  const traceText = props.protocolPath
    ? `${props.experimentId}  ·  ${props.protocolPath}`
    : props.experimentId;
  const fittedTrace = fitText(traceText, {
    width: innerW,
    size: theme.idSize,
    minSize: 9.5,
    maxLines: 2,
    lineHeight: 1.2,
    family: MONOSPACE,
    metrics,
  });
  const traceEl = scene.text(innerX, cursorY, fittedTrace.text, {
    size: fittedTrace.size,
    color: theme.muted,
    width: innerW,
    family: MONOSPACE,
    lineHeight: fittedTrace.lineHeight,
    textRole: "code",
    role: "note",
  });
  elements.push(traceEl);
  cursorY += fittedTrace.height + theme.sectionGap;

  // -------------------------------------------------------------------------
  // Block 3: Compact Setup Rows (Hypothesis, Baseline, Horizon, Decision Rule)
  // -------------------------------------------------------------------------
  const rule = divider(scene, innerX, cursorY, innerW, {
    color: theme.divider,
    role: "note",
    opacity: 45,
  });
  elements.push(...rule.elements);
  cursorY += theme.sectionGap;

  for (let i = 0; i < setupRows.length; i += 1) {
    const row = setupRows[i];
    const kv = keyValueRow(scene, innerX, cursorY, innerW, row.label, row.value, {
      labelWidth: setupLabelWidth,
      gap: 10,
      fontSize: theme.rowSize,
      minSize: 10,
      maxLines: 3,
      monospace: Boolean(row.monospace),
      labelColor: theme.muted,
      labelRole: "note",
      valueColor: row.role ? undefined : theme.ink,
      valueRole: row.role ?? "default",
      group: false,
    });
    elements.push(...kv.elements);
    cursorY = kv.bounds.bottom + (i < setupRows.length - 1 ? theme.rowGap : theme.sectionGap);
  }

  // -------------------------------------------------------------------------
  // Block 4: Compact Vector Monospace Math Block
  // -------------------------------------------------------------------------
  const mathPadX = theme.panelPaddingX;
  const mathPadY = theme.panelPaddingY;
  const mathTitle = props.math.title ?? "MODEL & METRIC";
  const mathInnerW = innerW - mathPadX * 2;
  const fittedLines = mathLines.map((line) =>
    fitText(line, {
      width: mathInnerW,
      size: theme.formulaSize,
      minSize: 9.5,
      maxLines: 2,
      lineHeight: 1.24,
      family: MONOSPACE,
      metrics,
    }),
  );
  const mathTitleBandH = Math.ceil(theme.sectionTitleSize * 1.2) + 5;
  const bodyH = fittedLines.reduce((sum, item, idx) => sum + item.height + (idx > 0 ? 3 : 0), 0);
  const mathPanelH = Math.ceil(mathPadY * 2 + mathTitleBandH + bodyH);

  const mathBox = insetPanel(scene, innerX, cursorY, innerW, mathPanelH, {
    title: mathTitle,
    titleSize: theme.sectionTitleSize,
    titleRole: "note",
    color: theme.border,
    backgroundColor: theme.insetFill,
    role: "note",
    cornerRadius: theme.insetRadius,
    paddingX: mathPadX,
    paddingY: mathPadY,
    group: false,
  });
  elements.push(...mathBox.elements);

  let lineY = cursorY + mathPadY + mathTitleBandH;
  for (const item of fittedLines) {
    elements.push(
      scene.text(innerX + mathPadX, lineY, item.text, {
        size: item.size,
        color: theme.ink,
        width: mathInnerW,
        family: MONOSPACE,
        lineHeight: item.lineHeight,
        textRole: "code",
        role: "default",
      }),
    );
    lineY += item.height + 3;
  }

  cursorY += mathPanelH + theme.sectionGap;

  // -------------------------------------------------------------------------
  // Block 5: Physically Separated Result Planes (Forecast RMSE vs Account ₽)
  // -------------------------------------------------------------------------
  const planeGap = theme.planeGap;
  const planePadX = theme.panelPaddingX;
  const planePadY = theme.panelPaddingY;
  const planeTitleBandH = Math.ceil(theme.sectionTitleSize * 1.2) + 6;
  const planeW = sideBySidePlanes ? (innerW - planeGap) / 2 : innerW;

  const placePlane = (planeX, planeTop, planeSpec, defaults) => {
    const panel = insetPanel(scene, planeX, planeTop, planeW, 60, {
      title: planeSpec.title ?? defaults.title,
      titleSize: theme.sectionTitleSize,
      titleRole: planeSpec.role ?? defaults.role,
      color: defaults.stroke,
      backgroundColor: defaults.fill,
      role: planeSpec.role ?? defaults.role,
      cornerRadius: theme.insetRadius,
      paddingX: planePadX,
      paddingY: planePadY,
      group: false,
    });
    elements.push(...panel.elements);

    const contentX = planeX + planePadX;
    const contentW = planeW - planePadX * 2;
    let py = planeTop + planePadY + planeTitleBandH;

    for (const row of planeSpec.metrics) {
      const kv = keyValueRow(scene, contentX, py, contentW, row.label, row.value, {
        gap: 6,
        fontSize: theme.rowSize,
        minSize: 9.5,
        maxLines: 2,
        labelMaxLines: 1,
        monospace: row.monospace ?? true,
        valueAlign: "right",
        labelColor: theme.muted,
        labelRole: "note",
        valueColor: row.role ? undefined : theme.ink,
        valueRole: row.role ?? "default",
        group: false,
      });
      elements.push(...kv.elements);
      py = kv.bounds.bottom + 5;
    }

    if (planeSpec.gate) {
      py += 2;
      const bar = segmentBar(scene, contentX, py, contentW, planeSpec.gate.filled, planeSpec.gate.total, {
        height: 9,
        gap: 3,
        cornerRadius: 3,
        role: planeSpec.gate.role ?? statusSpec.role,
        label: planeSpec.gate.label ?? `${planeSpec.gate.filled}/${planeSpec.gate.total}`,
        labelSize: 10.5,
        labelGap: 6,
        group: false,
      });
      elements.push(...bar.elements);
      py = bar.bounds.bottom + 4;
    }

    if (planeSpec.caveat) {
      py += 2;
      const fittedCaveat = fitText(planeSpec.caveat, {
        width: contentW,
        size: theme.caveatSize,
        minSize: 9,
        maxLines: 3,
        lineHeight: 1.2,
        metrics,
      });
      elements.push(
        scene.text(contentX, py, fittedCaveat.text, {
          size: fittedCaveat.size,
          color: theme.muted,
          width: contentW,
          lineHeight: fittedCaveat.lineHeight,
          textRole: "note",
          role: planeSpec.caveatRole ?? "note",
        }),
      );
      py += fittedCaveat.height + 2;
    }

    return { frame: panel.elements[0], contentBottom: py };
  };

  if (sideBySidePlanes) {
    const planeTop = cursorY;
    const forecastPlane = placePlane(innerX, planeTop, props.forecast, {
      title: "FORECAST (RMSE)",
      role: "default",
      stroke: "#93c5fd",
      fill: theme.forecastFill,
    });
    const accountPlane = placePlane(innerX + planeW + planeGap, planeTop, props.account, {
      title: "ACCOUNT (₽ ≠ RMSE)",
      role: "risk",
      stroke: "#fcd34d",
      fill: theme.accountFill,
    });
    const unifiedPlaneH = Math.ceil(
      Math.max(forecastPlane.contentBottom - planeTop, accountPlane.contentBottom - planeTop) + planePadY,
    );
    forecastPlane.frame.height = unifiedPlaneH;
    accountPlane.frame.height = unifiedPlaneH;
    cursorY = planeTop + unifiedPlaneH;
  } else {
    const forecastTop = cursorY;
    const forecastPlane = placePlane(innerX, forecastTop, props.forecast, {
      title: "FORECAST (RMSE)",
      role: "default",
      stroke: "#93c5fd",
      fill: theme.forecastFill,
    });
    const forecastH = Math.ceil(forecastPlane.contentBottom - forecastTop + planePadY);
    forecastPlane.frame.height = forecastH;

    const accountTop = forecastTop + forecastH + planeGap;
    const accountPlane = placePlane(innerX, accountTop, props.account, {
      title: "ACCOUNT (₽ ≠ RMSE)",
      role: "risk",
      stroke: "#fcd34d",
      fill: theme.accountFill,
    });
    const accountH = Math.ceil(accountPlane.contentBottom - accountTop + planePadY);
    accountPlane.frame.height = accountH;
    cursorY = accountTop + accountH;
  }

  // Finalize outer card frame height so bounds(block) === bounds(frame).
  frame.height = Math.ceil(cursorY - y + pad);

  const block = scene.group(elements).withBindingTarget(frame);
  if (props.id) {
    block.withSemanticId({
      kind: "node",
      id: props.id,
      title: props.title,
      role: statusSpec.role,
      breadcrumb: props.breadcrumb,
      kindLabel: props.kindLabel ?? "Experiment",
      statusLabel: badgeText,
    });
  }
  return block;
  } catch (error) {
    scene.elements.length = initialElementCount;
    throw error;
  }
}
