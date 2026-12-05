import { EXCALIFONT, PlacedBlock, boundsFor, layout } from "@locus-forge/locus-draw";

export const PITCH_THEME = Object.freeze({
  grassFill: "#ecfdf5",
  grassLine: "#15803d",
  pressZoneFill: "#fef3c7",
  pressZoneStroke: "#d97706",
  homeStroke: "#1d4ed8",
  homeFill: "#eff6ff",
  awayStroke: "#dc2626",
  awayFill: "#fef2f2",
  ink: "#0f172a",
  muted: "#475569",
  cardFill: "#ffffff",
  cardStroke: "#334155",
  passColor: "#1d4ed8",
  pressColor: "#d97706",
  runColor: "#15803d",
  switchColor: "#7c3aed",
});

/**
 * Draw an editable football pitch with standard markings, optional goal icons,
 * and an optional PNG club crest embedded via AssetRegistry.
 */
export function drawPitch(scene, x, y, w, h, options = {}) {
  const {
    title = "",
    subtitle = "",
    registry = null,
    showCrest = true,
    showGoals = true,
    showCorners = true,
    pressZone = null,
  } = options;

  const elements = [];
  const lineOpts = { color: PITCH_THEME.grassLine, strokeWidth: 2 };

  const field = scene.rect(x, y, w, h, { color: PITCH_THEME.grassLine, strokeWidth: 2.5 });
  field.backgroundColor = PITCH_THEME.grassFill;
  field.roundness = { type: 3, value: 12 };
  elements.push(field);

  // Halfway line and center circle.
  const midX = x + w / 2;
  const midY = y + h / 2;
  elements.push(scene.line([[midX, y], [midX, y + h]], lineOpts));
  const circleDiameter = Math.round(Math.min(w, h) * 0.24);
  elements.push(
    scene.ellipse(
      midX - circleDiameter / 2,
      midY - circleDiameter / 2,
      circleDiameter,
      circleDiameter,
      lineOpts,
    ),
  );

  // Left & right penalty areas.
  const boxW = Math.round(w * 0.14);
  const boxH = Math.round(h * 0.46);
  const boxY = Math.round(midY - boxH / 2);
  const leftBox = scene.rect(x, boxY, boxW, boxH, lineOpts);
  leftBox.roundness = null;
  const rightBox = scene.rect(x + w - boxW, boxY, boxW, boxH, lineOpts);
  rightBox.roundness = null;
  elements.push(leftBox, rightBox);

  // Optional pressing trap zone highlight inside the pitch.
  if (pressZone) {
    const zone = scene.rect(
      x + pressZone.dx,
      y + pressZone.dy,
      pressZone.w,
      pressZone.h,
      { color: PITCH_THEME.pressZoneStroke, strokeWidth: 1.5, dashed: true },
    );
    zone.backgroundColor = PITCH_THEME.pressZoneFill;
    zone.opacity = 65;
    elements.push(zone);
    if (pressZone.label) {
      elements.push(
        scene.text(x + pressZone.dx + 12, y + pressZone.dy + 8, pressZone.label, {
          size: 13,
          color: "#92400e",
          w: pressZone.w - 24,
        }),
      );
    }
  }

  // Optional goal_net SVG markers at both ends.
  if (showGoals && registry) {
    elements.push(scene.placeAsset("goal_net", x - 14, midY - 14, 28, { registry, tint: PITCH_THEME.grassLine }));
    elements.push(scene.placeAsset("goal_net", x + w - 14, midY - 14, 28, { registry, tint: PITCH_THEME.grassLine }));
  }

  // Optional corner_flag SVG markers at pitch corners.
  if (showCorners && registry) {
    elements.push(scene.placeAsset("corner_flag", x + 6, y + 6, 18, { registry, tint: PITCH_THEME.grassLine }));
    elements.push(scene.placeAsset("corner_flag", x + w - 24, y + 6, 18, { registry, tint: PITCH_THEME.grassLine }));
    elements.push(scene.placeAsset("corner_flag", x + 6, y + h - 24, 18, { registry, tint: PITCH_THEME.grassLine }));
    elements.push(scene.placeAsset("corner_flag", x + w - 24, y + h - 24, 18, { registry, tint: PITCH_THEME.grassLine }));
  }

  // Optional header with embedded PNG club crest.
  if (title) {
    let textX = x;
    if (showCrest && registry) {
      elements.push(scene.placeAsset("team_crest", x, y - 66, 48, { registry }));
      textX = x + 60;
    }
    elements.push(
      scene.text(textX, y - 66, title, {
        size: 26,
        color: PITCH_THEME.ink,
        family: EXCALIFONT,
      }),
    );
    if (subtitle) {
      elements.push(
        scene.text(textX, y - 32, subtitle, {
          size: 14,
          color: PITCH_THEME.muted,
          family: EXCALIFONT,
        }),
      );
    }
  }

  return new PlacedBlock(elements, boundsFor(elements)).withBindingTarget(field);
}

/**
 * Place a tactical player card with a monochrome tinted SVG jersey or goalkeeper
 * gloves icon, shirt number, player name, and role. Returns a grouped PlacedBlock
 * with `.withBindingTarget(frame)` for native arrow bindings.
 */
export function playerCard(scene, x, y, options) {
  const {
    number,
    name,
    role,
    team = "home",
    icon = "player_jersey",
    hasBall = false,
    isCaptain = false,
    width = hasBall || isCaptain ? 148 : 134,
    height = 54,
    registry = null,
    tint,
  } = options;

  const isAway = team === "away";
  const stroke = tint ?? (isAway ? PITCH_THEME.awayStroke : PITCH_THEME.homeStroke);
  const fill = isAway ? PITCH_THEME.awayFill : PITCH_THEME.homeFill;

  const frame = scene.rect(x, y, width, height, { color: stroke, strokeWidth: 2 });
  frame.backgroundColor = fill;
  frame.roundness = { type: 3, value: 10 };

  const badgeSlot = hasBall || isCaptain ? 20 : 0;
  const textWidth = width - 44 - badgeSlot;
  const iconEl = scene.placeAsset(icon, x + 8, y + 13, 26, { registry, tint: stroke });
  const titleEl = scene.text(x + 38, y + 8, `#${number} ${name}`, {
    size: 14,
    color: PITCH_THEME.ink,
    w: textWidth,
  });
  const roleEl = scene.text(x + 38, y + 29, role, {
    size: 12,
    color: stroke,
    w: textWidth,
  });

  const elements = [frame, iconEl, titleEl, roleEl];
  if (hasBall) {
    elements.push(
      scene.placeAsset("football_ball", x + width - 24, y + 18, 18, {
        registry,
        tint: PITCH_THEME.ink,
      }),
    );
  } else if (isCaptain) {
    elements.push(
      scene.placeAsset("captain_armband", x + width - 24, y + 18, 18, {
        registry,
        tint: stroke,
      }),
    );
  }

  return scene.group(elements).withBindingTarget(frame);
}

/**
 * Place a sidebar coaching note card with an icon header and bullet list.
 */
export function tacticNoteCard(scene, x, y, options) {
  const {
    title,
    bullets = [],
    icon = "tactics_board",
    width = 320,
    accentColor = PITCH_THEME.cardStroke,
    fillColor = PITCH_THEME.cardFill,
    registry = null,
  } = options;

  const padding = 16;
  const headerHeight = 36;
  const lineGap = 28;
  const height = padding * 2 + headerHeight + bullets.length * lineGap;

  const card = scene.rect(x, y, width, height, { color: accentColor, strokeWidth: 2 });
  card.backgroundColor = fillColor;
  card.roundness = { type: 3, value: 10 };

  const elements = [card];
  let titleX = x + padding;
  if (icon && registry) {
    elements.push(scene.placeAsset(icon, x + padding, y + padding - 2, 24, { registry, tint: accentColor }));
    titleX = x + padding + 32;
  }

  elements.push(
    scene.text(titleX, y + padding, title, {
      size: 17,
      color: PITCH_THEME.ink,
      w: width - (titleX - x) - padding,
    }),
  );

  bullets.forEach((bullet, index) => {
    elements.push(
      scene.text(x + padding, y + padding + headerHeight + index * lineGap, `- ${bullet}`, {
        size: 13,
        color: PITCH_THEME.muted,
        w: width - padding * 2,
      }),
    );
  });

  return scene.group(elements).withBindingTarget(card);
}

/**
 * Connect two tactical PlacedBlocks using Draw's native bound routing.
 * Supported kinds: "pass" (solid blue), "press" (dashed amber), "run" (dashed green), "switch" (solid purple).
 */
export function passLink(scene, source, target, options = {}) {
  const {
    label = "",
    kind = "pass",
    from,
    to,
    color,
    dashed,
    strokeWidth = 2,
    labelOffset,
  } = options;

  const palette = {
    pass: { color: PITCH_THEME.passColor, dashed: false },
    press: { color: PITCH_THEME.pressColor, dashed: true },
    run: { color: PITCH_THEME.runColor, dashed: true },
    switch: { color: PITCH_THEME.switchColor, dashed: false },
  };
  const preset = palette[kind] ?? palette.pass;

  return layout.connectRouted(scene, source, target, {
    from,
    to,
    label,
    color: color ?? preset.color,
    dashed: dashed ?? preset.dashed,
    strokeWidth,
    bindings: true,
    labelOnLine: Boolean(label),
    ...(labelOffset ? { labelOffset } : {}),
  });
}
