import { EXCALIFONT, PlacedBlock, boundsFor, fitCard } from "@locus-forge/locus-draw";
import { PITCH_THEME } from "../themes/pitch.mjs";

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
    theme = PITCH_THEME,
  } = options;

  const activeRegistry = registry ?? scene.assetRegistry;
  const fieldElements = [];
  const lineOpts = { color: theme.grassLine, strokeWidth: 2 };

  const field = scene.rect(x, y, w, h, { color: theme.grassLine, strokeWidth: 2.5 });
  field.backgroundColor = theme.grassFill;
  field.roundness = { type: 3, value: 12 };
  fieldElements.push(field);

  // Halfway line and center circle.
  const midX = x + w / 2;
  const midY = y + h / 2;
  fieldElements.push(scene.line([[midX, y], [midX, y + h]], lineOpts));
  const circleDiameter = Math.round(Math.min(w, h) * 0.24);
  fieldElements.push(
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
  fieldElements.push(leftBox, rightBox);

  // Optional pressing trap zone highlight inside the pitch.
  if (pressZone) {
    const zone = scene.rect(
      x + pressZone.dx,
      y + pressZone.dy,
      pressZone.w,
      pressZone.h,
      { color: theme.pressZoneStroke, strokeWidth: 1.5, dashed: true },
    );
    zone.backgroundColor = theme.pressZoneFill;
    zone.opacity = 65;
    fieldElements.push(zone);
    if (pressZone.label) {
      fieldElements.push(
        scene.text(x + pressZone.dx + 12, y + pressZone.dy + 8, pressZone.label, {
          size: 13,
          color: "#92400e",
          w: pressZone.w - 24,
        }),
      );
    }
  }

  // Optional goal_net SVG markers kept inside field bounds so the returned
  // PlacedBlock bounds match the bindable field rectangle exactly.
  if (showGoals && activeRegistry) {
    fieldElements.push(scene.placeAsset("goal_net", x + 4, midY - 14, 28, { registry: activeRegistry, tint: theme.grassLine }));
    fieldElements.push(scene.placeAsset("goal_net", x + w - 32, midY - 14, 28, { registry: activeRegistry, tint: theme.grassLine }));
  }

  // Optional corner_flag SVG markers at pitch corners.
  if (showCorners && activeRegistry) {
    fieldElements.push(scene.placeAsset("corner_flag", x + 6, y + 6, 18, { registry: activeRegistry, tint: theme.grassLine }));
    fieldElements.push(scene.placeAsset("corner_flag", x + w - 24, y + 6, 18, { registry: activeRegistry, tint: theme.grassLine }));
    fieldElements.push(scene.placeAsset("corner_flag", x + 6, y + h - 24, 18, { registry: activeRegistry, tint: theme.grassLine }));
    fieldElements.push(scene.placeAsset("corner_flag", x + w - 24, y + h - 24, 18, { registry: activeRegistry, tint: theme.grassLine }));
  }

  // Optional header with embedded PNG club crest placed above the pitch
  // (outside the bindable field block so connectors bind cleanly to the pitch).
  if (title) {
    let textX = x;
    if (showCrest && activeRegistry) {
      scene.placeAsset("team_crest", x, y - 66, 48, { registry: activeRegistry });
      textX = x + 60;
    }
    scene.text(textX, y - 66, title, {
      size: 26,
      color: theme.ink,
      family: EXCALIFONT,
    });
    if (subtitle) {
      scene.text(textX, y - 32, subtitle, {
        size: 14,
        color: theme.muted,
        family: EXCALIFONT,
      });
    }
  }

  return new PlacedBlock(fieldElements, boundsFor(fieldElements)).withBindingTarget(field);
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
    theme = PITCH_THEME,
  } = options;

  const isAway = team === "away";
  const stroke = tint ?? (isAway ? theme.awayStroke : theme.homeStroke);
  const fill = isAway ? theme.awayFill : theme.homeFill;

  const frame = scene.rect(x, y, width, height, { color: stroke, strokeWidth: 2 });
  frame.backgroundColor = fill;
  frame.roundness = { type: 3, value: theme.radius };

  const activeRegistry = registry ?? scene.assetRegistry;
  const badgeSlot = hasBall || isCaptain ? 20 : 0;
  const textWidth = width - 44 - badgeSlot;
  const iconEl = scene.placeAsset(icon, x + 8, y + 13, 26, { registry: activeRegistry, tint: stroke });
  const titleEl = scene.text(x + 38, y + 8, `#${number} ${name}`, {
    size: 14,
    color: theme.ink,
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
        registry: activeRegistry,
        tint: theme.ink,
      }),
    );
  } else if (isCaptain) {
    elements.push(
      scene.placeAsset("captain_armband", x + width - 24, y + 18, 18, {
        registry: activeRegistry,
        tint: stroke,
      }),
    );
  }

  return scene.group(elements).withBindingTarget(frame);
}

/**
 * Place a measured sidebar coaching note card with an icon header and wrapped
 * bullet list. Height grows dynamically from `fitCard` so multi-line bullets
 * never overlap each other or escape the frame.
 */
export function tacticNoteCard(scene, x, y, options) {
  const {
    id = "tactic_note",
    title,
    bullets = [],
    icon = "tactics_board",
    width = 320,
    accentColor,
    fillColor,
    registry = null,
    theme = PITCH_THEME,
  } = options;

  const stroke = accentColor ?? theme.cardStroke;
  const fill = fillColor ?? theme.cardFill;
  const padding = theme.padding;
  const iconSize = 24;
  const activeRegistry = registry ?? scene.assetRegistry;
  const hasIcon = Boolean(icon && activeRegistry);
  // Scene.text() emits EXCALIFONT by default in both "default" and "handwritten"
  // styles, so measure against Excalifont metrics to avoid horizontal overflow.
  const metrics = "handwritten";

  const fitted = fitCard({
    id,
    title,
    rows: bullets.map((bullet, index) => ({
      id: `${id}.bullet[${index}]`,
      text: `- ${bullet}`,
      size: theme.bodySize,
      minSize: 11,
      maxLines: 6,
    })),
    width,
    padding,
    titleSize: theme.titleSize,
    titleMinSize: 13,
    titleMaxLines: 2,
    rowSize: theme.bodySize,
    rowMinSize: 11,
    rowMaxLines: 6,
    titleGap: 10,
    rowGap: 8,
    iconId: hasIcon ? icon : null,
    iconSize,
    iconGap: 8,
    metrics,
  });

  const card = scene.rect(x, y, fitted.width, fitted.height, { color: stroke, strokeWidth: 2 });
  card.backgroundColor = fill;
  card.roundness = { type: 3, value: theme.radius };

  const elements = [card];
  if (hasIcon) {
    elements.push(scene.placeAsset(icon, x + padding, y + padding, iconSize, { registry: activeRegistry, tint: stroke }));
  }

  if (fitted.title) {
    elements.push(
      scene.text(x + fitted.title.x, y + fitted.title.y, fitted.title.fitted.text, {
        size: fitted.title.fitted.size,
        color: theme.ink,
        width: fitted.title.availableWidth,
        lineHeight: fitted.title.fitted.lineHeight,
      }),
    );
  }

  for (const row of fitted.rows) {
    elements.push(
      scene.text(x + row.x, y + row.y, row.fitted.text, {
        size: row.fitted.size,
        color: theme.muted,
        width: row.availableWidth,
        lineHeight: row.fitted.lineHeight,
      }),
    );
  }

  return scene.group(elements).withBindingTarget(card);
}
