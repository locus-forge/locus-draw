import {
  MONOSPACE,
  PlacedBlock,
  assertNativeBindings,
  boundsFor,
  fitText,
  layout,
  measureText,
  monospaceTextWidth,
} from "@locus-forge/locus-draw";
import { GANTT_THEME } from "../themes/gantt.mjs";

const clamp = (value, min, max) => (value < min ? min : value > max ? max : value);
const measureLabelWidth = (text, size, metrics) =>
  metrics === "monospace"
    ? monospaceTextWidth(text, size)
    : measureText(text, { size, metrics }).width;

function resolveTone(options, theme) {
  if (options.status && theme.status[options.status]) {
    return theme.status[options.status];
  }
  if (options.priority && theme.priorities[options.priority]) {
    return theme.priorities[options.priority];
  }
  return theme.status.active;
}

/**
 * Resolve completion ratio and display counter consistently from one source:
 * valid `done`/`total` counts take precedence; `progress` (0..1) is the fallback.
 */
function resolveProgress(done, total, explicitProgress, explicitLabel) {
  let ratio = 0;
  let defaultLabel = "";
  if (
    typeof done === "number"
    && typeof total === "number"
    && Number.isFinite(done)
    && Number.isFinite(total)
    && total > 0
  ) {
    ratio = clamp(done / total, 0, 1);
    defaultLabel = `${done}/${total}`;
  } else if (typeof explicitProgress === "number" && Number.isFinite(explicitProgress)) {
    ratio = clamp(explicitProgress, 0, 1);
    defaultLabel = `${Math.round(ratio * 100)}%`;
  }
  const label = typeof explicitLabel === "string" ? explicitLabel : defaultLabel;
  return { ratio, label };
}

/**
 * Draw a Gantt task bar with a proportional progress fill, bottom progress meter,
 * measured title, and monospace completion counter (e.g. `4/5`, `2/5`, `0/3`).
 *
 * All inner chrome stays strictly inside `frame`, returning a grouped
 * `PlacedBlock` whose `bounds` and `bindingTarget` match `frame` exactly.
 */
export function ganttTaskBar(scene, x, y, options) {
  const {
    id,
    title,
    width = 180,
    height = GANTT_THEME.barHeight,
    done,
    total,
    progress,
    progressLabel,
    priority,
    status,
    role,
    strokeColor,
    fillColor,
    parentId,
    breadcrumb,
    kindLabel = "Task",
    statusLabel,
    theme = GANTT_THEME,
  } = options;

  const tone = resolveTone({ priority, status }, theme);
  const stroke = strokeColor ?? tone.stroke;
  const fill = fillColor ?? tone.fill;
  const effectiveRole = role ?? tone.role;
  const { ratio, label: fractionText } = resolveProgress(done, total, progress, progressLabel);
  const metrics = scene.textMetrics;

  const frame = scene.rect(x, y, width, height, {
    color: stroke,
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 1.75,
    roughness: 0.3,
    cornerRadius: Math.min(theme.barRadius, Math.floor(Math.min(width, height) / 2)),
  });

  const elements = [frame];

  const innerW = Math.max(0, width - 2);
  const innerH = Math.max(0, height - 2);
  const fillW = ratio > 0 && innerW >= 2
    ? Math.max(2, Math.min(innerW, Math.round(innerW * ratio)))
    : 0;
  if (fillW > 0 && innerH >= 2) {
    const fillRect = scene.rect(x + 1, y + 1, fillW, innerH, {
      color: "transparent",
      backgroundColor: fill,
      fillStyle: "solid",
      strokeWidth: 0,
      roughness: 0,
      cornerRadius: Math.min(Math.max(0, theme.barRadius - 1), Math.floor(Math.min(fillW, innerH) / 2)),
    });
    elements.push(fillRect);

    if (fillW < innerW - 2 && height >= 8) {
      const divider = scene.line(
        [[x + 1 + fillW, y + 2], [x + 1 + fillW, y + height - 2]],
        {
          color: stroke,
          strokeWidth: 1,
          roughness: 0,
          roundness: null,
          opacity: 45,
        },
      );
      elements.push(divider);
    }

    const meterLeft = x + Math.min(4, Math.max(1, Math.floor(width / 4)));
    const meterRight = Math.min(x + width - 1, x + 1 + fillW - 1);
    if (meterRight - meterLeft >= 2 && height >= 8) {
      const meterY = y + height - 3;
      const meter = scene.line([[meterLeft, meterY], [meterRight, meterY]], {
        color: stroke,
        strokeWidth: 3,
        roughness: 0,
        roundness: null,
      });
      elements.push(meter);
    }
  }

  const padX = Math.min(8, Math.max(2, Math.floor(width / 8)));
  const fracSize = theme.metaFontSize;
  const fracW = fractionText
    ? Math.ceil(measureLabelWidth(fractionText, fracSize, "monospace")) + 6
    : 0;
  const showFraction = Boolean(fractionText) && width >= fracW + padX * 2 + 28;
  const labelGap = showFraction ? 6 : 0;
  const availTitleW = width - padX * 2 - (showFraction ? fracW + labelGap : 0);

  if (title && availTitleW >= 18) {
    const fittedTitle = fitText(title, {
      width: availTitleW,
      size: theme.barFontSize,
      minSize: 10,
      maxLines: 1,
      overflow: "ellipsis",
      lineHeight: 1.2,
      metrics,
    });
    const titleH = fittedTitle.size * fittedTitle.lineHeight;
    if (titleH <= height - 2) {
      const titleY = y + Math.max(1, (height - 3 - titleH) / 2);
      const titleEl = scene.text(x + padX, titleY, fittedTitle.text, {
        size: fittedTitle.size,
        color: theme.ink,
        width: availTitleW,
        lineHeight: fittedTitle.lineHeight,
        textRole: "title",
      });
      elements.push(titleEl);
    }
  }

  if (showFraction) {
    const fracH = fracSize * 1.15;
    if (fracH <= height - 2) {
      const fracEl = scene.text(
        x + width - padX - fracW,
        y + Math.max(1, (height - 3 - fracH) / 2),
        fractionText,
        {
          size: fracSize,
          color: stroke,
          family: MONOSPACE,
          width: fracW,
          align: "right",
          lineHeight: 1.15,
          textRole: "code",
        },
      );
      elements.push(fracEl);
    }
  }

  const block = scene.group(elements).withBindingTarget(frame);
  block.bounds = boundsFor([frame]);

  if (id) {
    block.withSemanticId({
      kind: "node",
      id,
      title,
      role: effectiveRole,
      parentId,
      breadcrumb,
      kindLabel,
      statusLabel: statusLabel ?? (fractionText ? `${fractionText} complete` : undefined),
    });
  }
  return block;
}

function measureMilestoneCaption(scene, title, maxLabelWidth, theme) {
  if (!title) return null;
  const labelSize = theme.metaFontSize + 0.5;
  const fitted = fitText(title, {
    width: maxLabelWidth,
    size: labelSize,
    minSize: 10,
    maxLines: 1,
    overflow: "ellipsis",
    lineHeight: 1.2,
    metrics: scene.textMetrics,
  });
  const labelW = Math.min(maxLabelWidth, Math.ceil(fitted.width) + 6);
  const labelH = fitted.size * fitted.lineHeight;
  return { fitted, labelW, labelH };
}

/**
 * Draw a Gantt decision or release milestone (`◆`) centered at `(cx, cy)` with
 * an optional measured caption placed beside the diamond.
 *
 * Returns a `PlacedBlock` containing only the bindable diamond so `bounds(block)`
 * matches `bounds(diamond)` exactly for native arrow routing. When `id` is set,
 * both the diamond and caption are bound together in the HTML viewer.
 */
export function ganttMilestone(scene, cx, cy, options) {
  const {
    id,
    title,
    size = GANTT_THEME.milestoneSize,
    labelSide = "right",
    maxLabelWidth = 148,
    color,
    fillColor,
    role = "risk",
    parentId,
    breadcrumb,
    kindLabel = "Milestone",
    statusLabel = "Decision gate",
    theme = GANTT_THEME,
  } = options;

  const stroke = color ?? theme.milestoneStroke;
  const fill = fillColor ?? theme.milestoneFill;
  const half = size / 2;

  const diamond = scene.diamond(cx - half, cy - half, size, size, {
    color: stroke,
    backgroundColor: fill,
    fillStyle: "solid",
    strokeWidth: 2,
    roughness: 0.3,
  });

  const block = scene.group([diamond]).withBindingTarget(diamond);

  let labelEl = null;
  const caption = measureMilestoneCaption(scene, title, maxLabelWidth, theme);
  if (caption) {
    const labelX = labelSide === "left"
      ? cx - half - 8 - caption.labelW
      : cx + half + 8;
    labelEl = scene.text(labelX, cy - caption.labelH / 2, caption.fitted.text, {
      size: caption.fitted.size,
      color: theme.ink,
      width: caption.labelW,
      align: labelSide === "left" ? "right" : "left",
      lineHeight: caption.fitted.lineHeight,
      textRole: "title",
    });
  }

  if (id) {
    scene.registerBinding({
      target: { kind: "node", id },
      title: title ? `◆ ${title}` : id,
      elementIds: labelEl ? [String(diamond.id), String(labelEl.id)] : [String(diamond.id)],
      anchorId: String(diamond.id),
      role,
      ...(parentId ? { parentId } : {}),
      ...(breadcrumb ? { breadcrumb } : {}),
      kindLabel,
      statusLabel,
    });
  }
  return block;
}

/**
 * Connect two Gantt task bars or milestones using native bound orthogonal routing
 * and optionally register an interactive semantic edge binding.
 */
export function ganttDependency(scene, source, target, options = {}) {
  const {
    id,
    fromId,
    toId,
    kind = "blocking",
    label = "",
    from = "right",
    to = "left",
    path = "orthogonal",
    parentId,
    kindLabel = "Dependency",
    statusLabel,
    theme = GANTT_THEME,
  } = options;

  const presets = {
    blocking: { color: theme.dependencyBlocking, dashed: false, role: "risk", strokeWidth: 1.75 },
    handoff: { color: theme.dependencyHandoff, dashed: false, role: "default", strokeWidth: 1.6 },
    advisory: { color: theme.dependencyAdvisory, dashed: true, role: "note", strokeWidth: 1.4 },
  };
  const preset = presets[kind] ?? presets.blocking;

  const routed = layout.connectRouted(scene, source, target, {
    from,
    to,
    path,
    label,
    color: options.color ?? preset.color,
    dashed: options.dashed ?? preset.dashed,
    strokeWidth: options.strokeWidth ?? preset.strokeWidth,
    ...(options.obstacles ? { obstacles: options.obstacles } : {}),
    bindings: true,
    labelOnLine: Boolean(label),
  });

  if (id) {
    const connElements = routed.label ? [routed.arrow, routed.label] : [routed.arrow];
    const elementIds = connElements.map((el) => String(el.id));
    scene.registerBinding({
      target: { kind: "edge", id },
      title: label || (fromId && toId ? `${fromId} -> ${toId}` : id),
      elementIds,
      anchorId: String(routed.arrow.id),
      role: options.role ?? preset.role,
      ...(parentId ? { parentId } : {}),
      ...(fromId && toId ? { endpoints: { from: fromId, to: toId } } : {}),
      kindLabel,
      statusLabel: statusLabel ?? (kind === "blocking" ? "Blocks" : kind === "advisory" ? "Advisory" : "Handoff"),
    });
  }

  return routed;
}

/**
 * Draw a collapsible priority swimlane (`P0`, `P1`, `P2`) composed of a bindable
 * header bar (`header`, `node:<id>`) and a bindable collapsible body band
 * (`body`, `area:<id>-body`, `parentId: id`).
 *
 * Collapsing the header hides the body band and every task/milestone whose
 * `parentId` points to `id`, allowing the HTML viewer to reflow lower lanes upward.
 */
export function ganttSwimlane(scene, x, y, options) {
  const {
    id,
    priority = "P1",
    title,
    summary = "",
    width,
    bodyHeight,
    trackHeight = GANTT_THEME.trackHeight,
    bodyPaddingY = GANTT_THEME.laneBodyPaddingY,
    trackLabels = [],
    gutterWidth = GANTT_THEME.gutterWidth,
    role,
    breadcrumb,
    statusLabel,
    theme = GANTT_THEME,
  } = options;

  const pTone = theme.priorities[priority] ?? theme.priorities.P1;
  const effectiveRole = role ?? pTone.role;
  const headerH = theme.laneHeaderHeight;

  const headerRect = scene.rect(x, y, width, headerH, {
    color: theme.border,
    backgroundColor: theme.headerFill,
    fillStyle: "solid",
    strokeWidth: 1.25,
    roughness: 0.25,
    cornerRadius: theme.radius,
  });

  const accentStripe = scene.rect(x + 1, y + 4, 4, headerH - 8, {
    color: pTone.stroke,
    backgroundColor: pTone.stroke,
    fillStyle: "solid",
    strokeWidth: 0,
    roughness: 0,
    cornerRadius: 2,
  });

  const badgeW = 34;
  const badgeH = 22;
  const badgeX = x + 14;
  const badgeY = y + (headerH - badgeH) / 2;
  const badgeRect = scene.rect(badgeX, badgeY, badgeW, badgeH, {
    color: pTone.stroke,
    backgroundColor: pTone.badgeFill,
    fillStyle: "solid",
    strokeWidth: 1.25,
    roughness: 0,
    cornerRadius: 5,
  });
  const badgeText = scene.text(badgeX, badgeY + 3.5, priority, {
    size: 11.5,
    color: pTone.stroke,
    family: MONOSPACE,
    width: badgeW,
    align: "center",
    lineHeight: 1.15,
    textRole: "code",
  });

  const summaryW = summary
    ? Math.min(260, Math.ceil(measureLabelWidth(summary, theme.metaFontSize, scene.textMetrics)) + 16)
    : 0;
  const titleX = badgeX + badgeW + 10;
  const titleAvailW = Math.max(80, width - (titleX - x) - summaryW - 24);
  const fittedTitle = fitText(title, {
    width: titleAvailW,
    size: theme.laneTitleSize,
    minSize: 12,
    maxLines: 1,
    overflow: "ellipsis",
    lineHeight: 1.2,
    metrics: scene.textMetrics,
  });
  const titleH = fittedTitle.size * fittedTitle.lineHeight;
  const titleEl = scene.text(titleX, y + (headerH - titleH) / 2, fittedTitle.text, {
    size: fittedTitle.size,
    color: theme.ink,
    width: titleAvailW,
    lineHeight: fittedTitle.lineHeight,
    textRole: "title",
  });

  const headerEls = [headerRect, accentStripe, badgeRect, badgeText, titleEl];
  if (summary) {
    const sumH = theme.metaFontSize * 1.2;
    const sumEl = scene.text(x + width - summaryW - 14, y + (headerH - sumH) / 2, summary, {
      size: theme.metaFontSize,
      color: theme.muted,
      width: summaryW,
      align: "right",
      lineHeight: 1.2,
      textRole: "note",
    });
    headerEls.push(sumEl);
  }

  const header = scene.group(headerEls).withBindingTarget(headerRect);
  header.bounds = boundsFor([headerRect]);
  header.withSemanticId({
    kind: "node",
    id,
    title: `${priority} · ${title}`,
    role: effectiveRole,
    breadcrumb: breadcrumb ?? [priority, title],
    kindLabel: "Swimlane",
    statusLabel: statusLabel ?? `${priority} Priority`,
  });

  const bodyTop = y + headerH;
  const bodyBottom = bodyTop + bodyHeight;
  const bodyRect = scene.rect(x, bodyTop, width, bodyHeight, {
    color: theme.border,
    backgroundColor: theme.laneBodyFill,
    fillStyle: "solid",
    strokeWidth: 1,
    roughness: 0.2,
    cornerRadius: theme.radius,
  });

  const bodyEls = [bodyRect];
  for (let i = 0; i < trackLabels.length; i += 1) {
    const trackTop = bodyTop + bodyPaddingY + i * trackHeight;
    if (i > 0) {
      bodyEls.push(
        scene.line([[x + 8, trackTop], [x + width - 8, trackTop]], {
          color: theme.gridLine,
          strokeWidth: 0.75,
          dashed: true,
          roughness: 0,
          roundness: null,
          opacity: 55,
        }),
      );
    }
    const label = trackLabels[i];
    if (label) {
      const fitted = fitText(label, {
        width: Math.max(48, gutterWidth - 28),
        size: theme.metaFontSize + 0.5,
        minSize: 10,
        maxLines: 1,
        overflow: "ellipsis",
        lineHeight: 1.2,
        metrics: scene.textMetrics,
      });
      const lh = fitted.size * fitted.lineHeight;
      bodyEls.push(
        scene.text(x + 14, trackTop + (trackHeight - lh) / 2, fitted.text, {
          size: fitted.size,
          color: theme.muted,
          width: Math.max(48, gutterWidth - 28),
          lineHeight: fitted.lineHeight,
          textRole: "note",
        }),
      );
    }
  }

  const body = scene.group(bodyEls).withBindingTarget(bodyRect);
  body.bounds = boundsFor([bodyRect]);
  body.withSemanticId({
    kind: "area",
    id: `${id}-body`,
    title: `${priority} · ${title} tracks`,
    parentId: id,
    kindLabel: "Lane Body",
  });

  const trackY = (trackIndex) => bodyTop + bodyPaddingY + trackIndex * trackHeight;
  // Composite layout footprint; connect arrows to `header` or `body` directly.
  const block = new PlacedBlock([...headerEls, ...bodyEls], boundsFor([headerRect, bodyRect]));

  return { header, body, block, bodyTop, bodyBottom, trackY };
}

function taskPixelSpan(task, colToX) {
  const rawLeft = Math.round(colToX(task.start));
  const rawRight = Math.round(colToX(task.end));
  const rawW = Math.max(0, rawRight - rawLeft);
  const inset = rawW >= 24 ? 4 : Math.min(2, Math.floor(rawW / 6));
  const barX = rawLeft + inset;
  const barW = Math.max(12, rawRight - inset - barX);
  return { barX, barW, left: barX, right: barX + barW };
}

function milestonePixelSpan(scene, ms, colToX, chartRight, theme) {
  const mx = Math.round(colToX(ms.at));
  const size = typeof ms.size === "number" && Number.isFinite(ms.size) && ms.size > 0
    ? ms.size
    : theme.milestoneSize;
  const half = size / 2;
  const nearRight = mx > chartRight - 140;
  const labelSide = ms.labelSide ?? (nearRight ? "left" : "right");
  const caption = measureMilestoneCaption(scene, ms.title, 148, theme);
  let left = mx - half;
  let right = mx + half;
  if (caption) {
    if (labelSide === "left") left = Math.min(left, mx - half - 8 - caption.labelW);
    else right = Math.max(right, mx + half + 8 + caption.labelW);
  }
  return { mx, size, labelSide, left, right };
}

function intervalsOverlap(a, b, gap = 4) {
  return a.left < b.right + gap && b.left < a.right + gap;
}

function packLaneTracks(scene, lane, colToX, chartRight, theme) {
  const tasks = lane.tasks ?? [];
  const milestones = lane.milestones ?? [];
  const trackOccupancy = [];
  const ensureTrack = (idx) => {
    while (trackOccupancy.length <= idx) trackOccupancy.push([]);
  };

  if (Array.isArray(lane.trackLabels) && lane.trackLabels.length > 0) {
    ensureTrack(lane.trackLabels.length - 1);
  }

  // Reserve ALL pinned tasks AND pinned milestones before placing any automatic item.
  const taskSpans = new Map();
  const taskTrack = new Map();
  for (const task of tasks) {
    const span = taskPixelSpan(task, colToX);
    taskSpans.set(task.id, span);
    if (typeof task.track === "number" && Number.isInteger(task.track) && task.track >= 0) {
      ensureTrack(task.track);
      trackOccupancy[task.track].push(span);
      taskTrack.set(task.id, task.track);
    }
  }

  const milestoneSpans = new Map();
  const milestoneTrack = new Map();
  for (const ms of milestones) {
    const span = milestonePixelSpan(scene, ms, colToX, chartRight, theme);
    milestoneSpans.set(ms.id, span);
    if (typeof ms.track === "number" && Number.isInteger(ms.track) && ms.track >= 0) {
      ensureTrack(ms.track);
      trackOccupancy[ms.track].push(span);
      milestoneTrack.set(ms.id, ms.track);
    }
  }

  const autoTasks = tasks
    .filter((t) => !taskTrack.has(t.id))
    .sort((a, b) => a.start - b.start || a.end - b.end);
  for (const task of autoTasks) {
    const span = taskSpans.get(task.id);
    let placed = -1;
    for (let i = 0; i < trackOccupancy.length; i += 1) {
      if (!trackOccupancy[i].some((occ) => intervalsOverlap(occ, span))) {
        placed = i;
        break;
      }
    }
    if (placed < 0) {
      placed = trackOccupancy.length;
      trackOccupancy.push([]);
    }
    trackOccupancy[placed].push(span);
    taskTrack.set(task.id, placed);
  }

  for (const ms of milestones) {
    if (milestoneTrack.has(ms.id)) continue;
    const span = milestoneSpans.get(ms.id);
    let placed = -1;
    for (let i = 0; i < trackOccupancy.length; i += 1) {
      if (!trackOccupancy[i].some((occ) => intervalsOverlap(occ, span))) {
        placed = i;
        break;
      }
    }
    if (placed < 0) {
      placed = trackOccupancy.length;
      trackOccupancy.push([]);
    }
    trackOccupancy[placed].push(span);
    milestoneTrack.set(ms.id, placed);
  }

  const trackCount = Math.max(1, trackOccupancy.length);
  return { trackCount, taskTrack, taskSpans, milestoneTrack, milestoneSpans };
}

function validateGanttSpec(spec) {
  const nodeIds = new Set();
  const endpointIds = new Set();
  const depIds = new Set();

  for (const lane of spec.lanes ?? []) {
    if (!lane || typeof lane.id !== "string" || !lane.id.trim()) {
      throw new Error("Each Gantt lane must define a non-empty string id.");
    }
    if (nodeIds.has(lane.id)) {
      throw new Error(`Duplicate Gantt node id "${lane.id}".`);
    }
    nodeIds.add(lane.id);

    for (const task of lane.tasks ?? []) {
      if (!task || typeof task.id !== "string" || !task.id.trim()) {
        throw new Error(`Gantt task in lane "${lane.id}" must define a non-empty string id.`);
      }
      if (nodeIds.has(task.id)) {
        throw new Error(`Duplicate Gantt node id "${task.id}".`);
      }
      nodeIds.add(task.id);
      endpointIds.add(task.id);
    }

    for (const ms of lane.milestones ?? []) {
      if (!ms || typeof ms.id !== "string" || !ms.id.trim()) {
        throw new Error(`Gantt milestone in lane "${lane.id}" must define a non-empty string id.`);
      }
      if (nodeIds.has(ms.id)) {
        throw new Error(`Duplicate Gantt node id "${ms.id}".`);
      }
      nodeIds.add(ms.id);
      endpointIds.add(ms.id);
    }
  }

  for (const dep of spec.dependencies ?? []) {
    if (!dep || typeof dep.id !== "string" || !dep.id.trim()) {
      throw new Error("Each Gantt dependency must define a non-empty string id.");
    }
    if (depIds.has(dep.id)) {
      throw new Error(`Duplicate Gantt dependency id "${dep.id}".`);
    }
    depIds.add(dep.id);
    if (!endpointIds.has(dep.from) || !endpointIds.has(dep.to)) {
      throw new Error(`Gantt dependency "${dep.id}" references unknown endpoint "${dep.from}" -> "${dep.to}".`);
    }
  }
}

/**
 * Compose a complete Prioritized Gantt roadmap with collapsible priority swimlanes
 * (`P0`, `P1`, `P2`), proportional progress bars, decision milestones (`◆`), native-bound
 * dependency arrows, and structured `details` ready for `split-right` HTML export.
 */
export function prioritizedGantt(scene, spec, options = {}) {
  // Validate all identifiers and dependency endpoints before mutating `scene`.
  validateGanttSpec(spec);

  const theme = options.theme ?? GANTT_THEME;
  const x = options.x ?? 24;
  const y = options.y ?? 24;
  const gutterWidth = options.gutterWidth ?? theme.gutterWidth;
  const columnWidth = options.columnWidth ?? theme.columnWidth;
  const trackHeight = options.trackHeight ?? theme.trackHeight;
  const barHeight = options.barHeight ?? theme.barHeight;
  const laneBodyPaddingY = options.laneBodyPaddingY ?? theme.laneBodyPaddingY;
  const laneGap = options.laneGap ?? theme.laneGap;

  const columns = spec.columns ?? ["W1", "W2", "W3", "W4", "W5", "W6"];
  const totalWidth = gutterWidth + columns.length * columnWidth;
  const chartRight = x + totalWidth;
  const timelineX = x + gutterWidth;
  const colToX = (colIndex) => timelineX + colIndex * columnWidth;

  const allElements = [];
  let cursorY = y;

  if (spec.title) {
    allElements.push(
      scene.text(x, cursorY, spec.title, {
        size: theme.titleSize,
        color: theme.ink,
        textRole: "title",
      }),
    );
    cursorY += Math.ceil(theme.titleSize * 1.35);
    if (spec.subtitle) {
      allElements.push(
        scene.text(x, cursorY, spec.subtitle, {
          size: theme.subtitleSize,
          color: theme.muted,
          textRole: "note",
        }),
      );
      cursorY += Math.ceil(theme.subtitleSize * 1.45);
    }
    cursorY += 8;
  }

  const headerTop = cursorY;
  const headerH = theme.headerHeight;
  const headerBar = scene.rect(x, headerTop, totalWidth, headerH, {
    color: theme.border,
    backgroundColor: theme.headerFill,
    fillStyle: "solid",
    strokeWidth: 1.25,
    roughness: 0.2,
    cornerRadius: theme.radius,
  });
  allElements.push(headerBar);

  allElements.push(
    scene.text(x + 14, headerTop + (headerH - theme.metaFontSize * 1.2) / 2, spec.gutterTitle ?? "Priority / Track", {
      size: theme.metaFontSize + 0.5,
      color: theme.muted,
      width: gutterWidth - 24,
      textRole: "title",
    }),
  );

  for (let c = 0; c < columns.length; c += 1) {
    const cx = colToX(c);
    allElements.push(
      scene.text(cx, headerTop + (headerH - theme.metaFontSize * 1.2) / 2, columns[c], {
        size: theme.metaFontSize + 0.5,
        color: theme.ink,
        family: MONOSPACE,
        width: columnWidth,
        align: "center",
        textRole: "code",
      }),
    );
  }

  const lanePlans = (spec.lanes ?? []).map((lane) => {
    const priority = lane.priority ?? "P1";
    const packed = packLaneTracks(scene, lane, colToX, chartRight, theme);
    const bodyHeight = laneBodyPaddingY * 2 + packed.trackCount * trackHeight;
    return { lane, priority, ...packed, bodyHeight };
  });

  const lanesTop = headerTop + headerH + 10;
  let totalLanesHeight = 0;
  for (let i = 0; i < lanePlans.length; i += 1) {
    totalLanesHeight += theme.laneHeaderHeight + lanePlans[i].bodyHeight;
    if (i < lanePlans.length - 1) totalLanesHeight += laneGap;
  }
  const chartBottom = lanesTop + totalLanesHeight;

  // Pass 1: Paint swimlane headers and body panels first so timeline guides sit
  // visibly above opaque lane backgrounds while staying behind bars and arrows.
  const lanes = {};
  const details = [];
  let laneY = lanesTop;
  for (const plan of lanePlans) {
    const { lane, priority, trackCount, taskTrack, bodyHeight } = plan;
    const laneTasks = lane.tasks ?? [];
    const doneSum = laneTasks.reduce((acc, t) => acc + (typeof t.done === "number" ? t.done : 0), 0);
    const totalSum = laneTasks.reduce((acc, t) => acc + (typeof t.total === "number" ? t.total : 0), 0);
    const trackWord = trackCount === 1 ? "track" : "tracks";
    const autoSummary = lane.summary
      ?? `${trackCount} parallel ${trackWord}${totalSum > 0 ? ` · ${doneSum}/${totalSum} done` : ""}`;

    const defaultTrackLabels = Array.from({ length: trackCount }, (_, idx) => {
      if (Array.isArray(lane.trackLabels) && lane.trackLabels[idx]) return lane.trackLabels[idx];
      const firstOnTrack = laneTasks.find((t) => taskTrack.get(t.id) === idx && t.stream);
      return firstOnTrack?.stream ?? `Track ${idx + 1}`;
    });

    const swimlane = ganttSwimlane(scene, x, laneY, {
      id: lane.id,
      priority,
      title: lane.title,
      summary: autoSummary,
      width: totalWidth,
      bodyHeight,
      trackHeight,
      bodyPaddingY: laneBodyPaddingY,
      trackLabels: defaultTrackLabels,
      gutterWidth,
      role: lane.role,
      breadcrumb: [spec.title ?? "Roadmap", priority, lane.title],
      statusLabel: lane.statusLabel ?? (totalSum > 0 ? `${doneSum}/${totalSum} steps` : `${priority} Lane`),
      theme,
    });
    lanes[lane.id] = swimlane;
    allElements.push(...swimlane.block.elements);

    details.push({
      target: { kind: "node", id: lane.id },
      summary: autoSummary,
      details: lane.details
        ?? `**${priority} · ${lane.title}** runs **${trackCount}** parallel ${trackWord}. Double-click the lane header or use **Collapse branch** to fold this swimlane.`,
      detailsFormat: "commonmark-v1",
      ...(lane.sources?.length ? { sources: lane.sources } : {}),
    });

    laneY = swimlane.bodyBottom + laneGap;
  }

  // Pass 2: Vertical timeline column gridlines and optional "Today" marker
  // (above lane body panels, behind task bars/milestones; shortened on fold).
  for (let c = 0; c <= columns.length; c += 1) {
    const gx = colToX(c);
    allElements.push(
      scene.line([[gx, headerTop + headerH], [gx, chartBottom]], {
        color: theme.gridLine,
        strokeWidth: c === 0 ? 1.25 : 1,
        dashed: c > 0 && c < columns.length,
        roughness: 0,
        roundness: null,
        opacity: c === 0 || c === columns.length ? 85 : 55,
      }),
    );
  }

  if (typeof spec.todayAt === "number" && Number.isFinite(spec.todayAt)) {
    const tx = Math.round(colToX(spec.todayAt));
    const todayLine = scene.line([[tx, headerTop + headerH], [tx, chartBottom]], {
      color: theme.todayStroke,
      strokeWidth: 1.5,
      dashed: true,
      roughness: 0,
      roundness: null,
      opacity: 75,
    });
    const tagLabel = spec.todayLabel ?? "Today";
    const tagW = Math.max(46, Math.ceil(measureLabelWidth(tagLabel, 10.5, scene.textMetrics)) + 12);
    const tagRect = scene.rect(tx - tagW / 2, headerTop - 11, tagW, 18, {
      color: theme.todayStroke,
      backgroundColor: theme.todayFill,
      fillStyle: "solid",
      strokeWidth: 1,
      roughness: 0,
      cornerRadius: 4,
    });
    const tagText = scene.text(tx - tagW / 2, headerTop - 9, tagLabel, {
      size: 10.5,
      color: theme.todayStroke,
      width: tagW,
      align: "center",
      lineHeight: 1.15,
      textRole: "title",
    });
    allElements.push(todayLine, tagRect, tagText);
  }

  // Pass 3: Task bars and milestones above the gridlines.
  const tasks = {};
  const milestones = {};
  const itemLane = new Map();

  for (const plan of lanePlans) {
    const { lane, priority, taskTrack, taskSpans, milestoneTrack, milestoneSpans } = plan;
    const swimlane = lanes[lane.id];

    for (const task of lane.tasks ?? []) {
      const tIdx = taskTrack.get(task.id) ?? 0;
      const { barX, barW } = taskSpans.get(task.id);
      const barY = Math.round(swimlane.trackY(tIdx) + (trackHeight - barHeight) / 2);

      const bar = ganttTaskBar(scene, barX, barY, {
        id: task.id,
        title: task.title,
        width: barW,
        height: barHeight,
        done: task.done,
        total: task.total,
        progress: task.progress,
        progressLabel: task.progressLabel,
        priority,
        status: task.status,
        role: task.role,
        parentId: lane.id,
        breadcrumb: [spec.title ?? "Roadmap", priority, task.title],
        kindLabel: task.kindLabel ?? "Task",
        statusLabel: task.statusLabel,
        theme,
      });
      tasks[task.id] = bar;
      itemLane.set(task.id, lane.id);
      allElements.push(...bar.elements);

      const { label: frac } = resolveProgress(task.done, task.total, task.progress, task.progressLabel);
      details.push({
        target: { kind: "node", id: task.id },
        summary: task.summary ?? `${priority} · ${columns[Math.floor(task.start)] ?? `Col ${task.start}`}–${columns[Math.max(0, Math.ceil(task.end) - 1)] ?? `Col ${task.end}`}${frac ? ` (${frac})` : ""}`,
        details: task.details ?? `Scheduled in **${priority} · ${lane.title}**${frac ? ` with progress **${frac}**` : ""}.`,
        detailsFormat: "commonmark-v1",
        ...(task.sources?.length ? { sources: task.sources } : {}),
      });
    }

    for (const ms of lane.milestones ?? []) {
      const tIdx = milestoneTrack.get(ms.id) ?? 0;
      const { mx, size, labelSide } = milestoneSpans.get(ms.id);
      const my = Math.round(swimlane.trackY(tIdx) + trackHeight / 2);
      const beforeCount = scene.elements.length;
      const msBlock = ganttMilestone(scene, mx, my, {
        id: ms.id,
        title: ms.title,
        size,
        labelSide,
        role: ms.role ?? "risk",
        parentId: lane.id,
        breadcrumb: [spec.title ?? "Roadmap", priority, ms.title],
        kindLabel: ms.kindLabel ?? "Milestone",
        statusLabel: ms.statusLabel ?? "Decision gate",
        theme,
      });
      milestones[ms.id] = msBlock;
      itemLane.set(ms.id, lane.id);
      // Include both the bindable diamond and its companion caption in chart.block.
      allElements.push(...scene.elements.slice(beforeCount));

      details.push({
        target: { kind: "node", id: ms.id },
        summary: ms.summary ?? `Decision gate in ${priority}`,
        details: ms.details ?? `Milestone **◆ ${ms.title}** inside **${priority} · ${lane.title}**.`,
        detailsFormat: "commonmark-v1",
        ...(ms.sources?.length ? { sources: ms.sources } : {}),
      });
    }
  }

  // Dependency arrows between tasks and milestones (both intra-lane and cross-lane).
  const dependencies = {};
  const byId = { ...tasks, ...milestones };
  const obstacleBlocks = Object.values(byId);
  for (const dep of spec.dependencies ?? []) {
    const sourceBlock = byId[dep.from];
    const targetBlock = byId[dep.to];
    const sameLane = itemLane.get(dep.from) && itemLane.get(dep.from) === itemLane.get(dep.to);
    const sameRow = Math.abs(sourceBlock.bounds.centerY - targetBlock.bounds.centerY) < 4;
    const defaultFrom = dep.fromSide ?? (sameRow ? "right" : sourceBlock.bounds.right <= targetBlock.bounds.left + 8 ? "right" : "bottom");
    const defaultTo = dep.toSide ?? (sameRow ? "left" : targetBlock.bounds.top > sourceBlock.bounds.bottom ? "top" : "left");

    const routed = ganttDependency(scene, sourceBlock, targetBlock, {
      id: dep.id,
      fromId: dep.from,
      toId: dep.to,
      kind: dep.kind ?? "blocking",
      label: dep.label ?? "",
      from: defaultFrom,
      to: defaultTo,
      path: dep.path ?? "orthogonal",
      obstacles: obstacleBlocks,
      parentId: sameLane ? itemLane.get(dep.from) : undefined,
      statusLabel: dep.statusLabel,
      theme,
    });
    dependencies[dep.id] = routed;
    allElements.push(routed.arrow);
    if (routed.label) allElements.push(routed.label);

    details.push({
      target: { kind: "edge", id: dep.id },
      summary: dep.summary ?? `${dep.from} -> ${dep.to}`,
      details: dep.details ?? `Dependency from **${dep.from}** to **${dep.to}** (${dep.kind ?? "blocking"}).`,
      detailsFormat: "commonmark-v1",
      ...(dep.sources?.length ? { sources: dep.sources } : {}),
    });
  }

  if (options.validateBindings !== false) {
    assertNativeBindings(scene.elements);
  }

  const block = new PlacedBlock(allElements, boundsFor(allElements));
  return {
    block,
    lanes,
    tasks,
    milestones,
    dependencies,
    details,
    renderHtml: (renderOptions = {}) =>
      scene.renderHtml({
        title: spec.title ?? "Prioritized Gantt",
        ...renderOptions,
        details: [...details, ...(renderOptions.details ?? [])],
      }),
    toHtml: (htmlOptions = {}) =>
      scene.toHtml({
        title: spec.title ?? "Prioritized Gantt",
        layout: "split-right",
        ...htmlOptions,
        details: [...details, ...(htmlOptions.details ?? [])],
      }),
  };
}
