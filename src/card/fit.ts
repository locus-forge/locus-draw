import type { ColorRole } from "../authoring/colors.js";
import { fitText, textWidth } from "./text-fit.js";
import type { FittedText, TextOverflow, TextMetrics } from "./text-fit.js";

export type CardIconLayout = "header" | "left-column";

export interface FittedCardIcon {
  x: number;
  y: number;
  size: number;
}

export interface ContentCardRow {
  text: string;
  id?: string;
  role?: ColorRole;
  color?: ColorRole | string;
  /** Excalidraw font family ID for this row (e.g., `3` for monospace). */
  family?: number;
  size?: number;
  minSize?: number;
  maxLines?: number;
  overflow?: TextOverflow;
}

export interface FitCardOptions {
  /** Pure text metrics; no DOM or Node runtime is needed. */
  metrics?: TextMetrics;
  lineHeight?: number;
  id: string;
  title?: string;
  badge?: string;
  rows?: ContentCardRow[];
  width?: number;
  preferredWidth?: number;
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
  padding?: number;
  titleSize?: number;
  titleMinSize?: number;
  titleMaxLines?: number;
  rowSize?: number;
  rowMinSize?: number;
  rowMaxLines?: number;
  titleGap?: number;
  rowGap?: number;
  strict?: boolean;
  iconId?: string | null;
  iconSize?: number;
  iconGap?: number;
  /** Icon placement mode: beside the title ("header", default) or in a dedicated left column ("left-column"). */
  iconLayout?: CardIconLayout;
  overflow?: TextOverflow;
}

export interface FittedCardLine {
  kind: "title" | "row";
  source: ContentCardRow;
  fitted: FittedText;
  x: number;
  y: number;
  availableWidth: number;
}

export interface FittedCardBadge {
  text: string;
  fitted: FittedText;
  x: number;
  y: number;
  width: number;
  height: number;
  textX: number;
  textY: number;
  availableWidth: number;
}

export interface FittedCard {
  id: string;
  width: number;
  height: number;
  padding: number;
  innerWidth: number;
  icon?: FittedCardIcon | null;
  title: FittedCardLine | null;
  badge?: FittedCardBadge | null;
  rows: FittedCardLine[];
  overflowed: boolean;
  warnings: string[];
}

const DEFAULT_MIN_WIDTH = 120;
const DEFAULT_MAX_WIDTH = 420;
const BADGE_FONT_SIZE = 11;
const BADGE_MIN_FONT_SIZE = 9;
const BADGE_PADDING_X = 8;
const BADGE_PADDING_Y = 4;
const BADGE_GAP = 10;
const EPS = 0.5;

export function fitCard(options: FitCardOptions): FittedCard {
  const padding = options.padding ?? 16;
  const rows = options.rows ?? [];
  const titleText = options.title?.trim().length ? options.title : null;
  const badgeText = options.badge?.trim().length ? options.badge.trim() : null;
  const titleSize = options.titleSize ?? 17;
  const rowSize = options.rowSize ?? 13;
  const iconLayout: CardIconLayout = options.iconLayout ?? "header";
  const isLeftColumn = iconLayout === "left-column";
  const iconId = options.iconId ?? null;
  const iconSize = iconId ? (options.iconSize ?? 0) : 0;
  const iconGap = iconId ? (options.iconGap ?? 12) : 0;
  const iconSpace = iconId ? iconSize + iconGap : 0;
  const titleNaturalWidth = titleText ? textWidth(titleText, titleSize, options.metrics) : 0;
  const badgeNaturalWidth = badgeText ? textWidth(badgeText, BADGE_FONT_SIZE, options.metrics) + BADGE_PADDING_X * 2 : 0;
  const rowNaturalWidths = rows.map((row) => textWidth(row.text, row.size ?? rowSize, options.metrics, row.family));
  const hasTextContent = Boolean(titleText || badgeText || rows.length > 0);
  const naturalContentWidth = isLeftColumn
    ? Math.max(
        hasTextContent ? iconSpace + Math.max(titleNaturalWidth, badgeNaturalWidth, ...rowNaturalWidths, 0) : iconSize,
        1,
      )
    : Math.max(
        titleText ? titleNaturalWidth + iconSpace : 0,
        badgeNaturalWidth,
        ...rowNaturalWidths,
        1,
      );
  const width = chooseCardWidth(naturalContentWidth + padding * 2, options);
  const innerWidth = Math.max(1, width - padding * 2);
  const titleX = padding + iconSpace;
  const titleWidth = Math.max(1, innerWidth - iconSpace);
  const contentX = isLeftColumn ? padding + iconSpace : padding;
  const contentWidth = isLeftColumn ? Math.max(1, innerWidth - iconSpace) : innerWidth;
  const warnings: string[] = [];
  let overflowed = false;
  if (iconId && iconSize > innerWidth + EPS) {
    overflowed = true;
    warnings.push(`card [${options.id}] icon needs ${Math.ceil(iconSize)}px width but innerWidth is ${Math.floor(innerWidth)}px`);
  }
  let cursorY = padding;

  let title: FittedCardLine | null = null;
  if (titleText) {
    const fitted = fitText(titleText, {
      id: `${options.id}.title`,
      width: titleWidth,
      metrics: options.metrics, lineHeight: options.lineHeight,
      size: titleSize,
      minSize: options.titleMinSize ?? Math.min(titleSize, 13),
      maxLines: options.titleMaxLines ?? 2,
      overflow: options.overflow ?? "shrink",
    });
    overflowed = overflowed || fitted.overflowed || fitted.width > titleWidth + EPS;
    warnings.push(...fitted.warnings);
    title = {
      kind: "title",
      source: { text: titleText },
      fitted,
      x: titleX,
      y: cursorY,
      availableWidth: titleWidth,
    };
    cursorY += isLeftColumn ? fitted.height : Math.max(iconSize, fitted.height);
    if (rows.length > 0 || badgeText) {
      cursorY += options.titleGap ?? options.rowGap ?? 8;
    }
  }

  const fittedRows: FittedCardLine[] = [];
  for (const [index, row] of rows.entries()) {
    const size = row.size ?? rowSize;
    const fitted = fitText(row.text, {
      id: row.id ?? `${options.id}.row[${index}]`,
      width: contentWidth,
      metrics: options.metrics,
      family: row.family,
      lineHeight: options.lineHeight,
      size,
      minSize: row.minSize ?? options.rowMinSize ?? Math.min(size, 11),
      maxLines: row.maxLines ?? options.rowMaxLines,
      overflow: row.overflow ?? options.overflow ?? "shrink",
    });
    overflowed = overflowed || fitted.overflowed || fitted.width > contentWidth + EPS;
    warnings.push(...fitted.warnings);
    fittedRows.push({
      kind: "row",
      source: row,
      fitted,
      x: contentX,
      y: cursorY,
      availableWidth: contentWidth,
    });
    cursorY += fitted.height;
    if (index < rows.length - 1) {
      cursorY += options.rowGap ?? 8;
    }
  }

  let badge: FittedCardBadge | null = null;
  if (badgeText) {
    if (rows.length > 0) {
      cursorY += BADGE_GAP;
    }
    const availableWidth = Math.max(1, contentWidth - BADGE_PADDING_X * 2);
    const fitted = fitText(badgeText, {
      id: `${options.id}.badge`,
      width: availableWidth,
      metrics: options.metrics, lineHeight: options.lineHeight,
      size: BADGE_FONT_SIZE,
      minSize: BADGE_MIN_FONT_SIZE,
      maxLines: 2,
      overflow: options.overflow ?? "shrink",
    });
    overflowed = overflowed || fitted.overflowed || fitted.width > availableWidth + EPS;
    warnings.push(...fitted.warnings);
    const badgeWidth = Math.min(contentWidth, Math.ceil(fitted.width + BADGE_PADDING_X * 2));
    const badgeHeight = Math.ceil(fitted.height + BADGE_PADDING_Y * 2);
    badge = {
      text: badgeText,
      fitted,
      x: contentX,
      y: cursorY,
      width: badgeWidth,
      height: badgeHeight,
      textX: contentX + BADGE_PADDING_X,
      textY: cursorY + BADGE_PADDING_Y,
      availableWidth: Math.max(1, badgeWidth - BADGE_PADDING_X * 2),
    };
    cursorY += badgeHeight;
  }

  const textStackHeight = Math.max(0, cursorY - padding);
  let height = cursorY + padding;
  if (isLeftColumn) {
    height = Math.max(height, padding * 2 + iconSize);
  } else if (title && rows.length === 0 && !badge) {
    height = Math.max(height, padding * 2 + Math.max(iconSize, title.fitted.height));
  }
  const minHeight = options.minHeight !== undefined && Number.isFinite(options.minHeight)
    ? Math.max(1, options.minHeight)
    : 1;
  height = Math.max(height, minHeight);

  if (isLeftColumn && textStackHeight > 0) {
    const verticalOffset = (height - textStackHeight) / 2 - padding;
    if (verticalOffset > 0) {
      if (title) {
        title = { ...title, y: title.y + verticalOffset };
      }
      for (let i = 0; i < fittedRows.length; i += 1) {
        fittedRows[i] = { ...fittedRows[i], y: fittedRows[i].y + verticalOffset };
      }
      if (badge) {
        badge = { ...badge, y: badge.y + verticalOffset, textY: badge.textY + verticalOffset };
      }
    }
  }

  const icon: FittedCardIcon | null = iconId
    ? {
        x: padding,
        y: isLeftColumn ? (height - iconSize) / 2 : padding,
        size: iconSize,
      }
    : null;

  if (options.maxHeight !== undefined && height > options.maxHeight + EPS) {
    overflowed = true;
    warnings.push(
      `card [${options.id}] content needs ${Math.ceil(height)}px height but maxHeight is ${options.maxHeight}px`,
    );
  }
  if (options.strict && overflowed) {
    throw new Error(
      `fitCard [${options.id}] strict: content does not fit inside ${width}px card`
      + (options.maxHeight ? ` / ${options.maxHeight}px max height` : "")
      + ` (${warnings.join("; ") || "see fitted rows"})`,
    );
  }

  return {
    id: options.id,
    width,
    height,
    padding,
    innerWidth,
    icon,
    title,
    badge,
    rows: fittedRows,
    overflowed,
    warnings,
  };
}

export const fit_card = fitCard;

function chooseCardWidth(naturalWidth: number, options: FitCardOptions): number {
  const fixedWidth = options.width;
  if (fixedWidth !== undefined) {
    return positiveWidth(fixedWidth, options.id);
  }
  const maxWidth = positiveWidth(options.maxWidth ?? DEFAULT_MAX_WIDTH, options.id);
  const minWidth = Math.min(maxWidth, positiveWidth(options.minWidth ?? DEFAULT_MIN_WIDTH, options.id));
  const target = options.preferredWidth !== undefined
    ? Math.min(positiveWidth(options.preferredWidth, options.id), naturalWidth)
    : naturalWidth;
  return Math.ceil(Math.max(minWidth, Math.min(maxWidth, target)));
}

function positiveWidth(value: number, id: string): number {
  if (!(value > 0)) {
    throw new Error(`fitCard [${id}] requires positive widths (got ${String(value)})`);
  }
  return value;
}

export { fitText, fit_text, isMonospaceFamily, monospaceTextWidth } from "./text-fit.js";
export type { FitTextOptions, FittedText, TextMetrics, TextOverflow } from "./text-fit.js";
