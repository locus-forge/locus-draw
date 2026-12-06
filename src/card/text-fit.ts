import { handwrittenTextWidth } from "../presentation/cards/handwrittenMetrics.js";
import { balanceSingleParagraph, cascadiaTextWidth, wrapNativeText } from "../presentation/cards/text.js";
import { measureText as nativeWidth, tokenizeParagraph, wrapText as nativeWrap } from "../graph-layout/text.js";

/**
 * Measured-text primitive. Unlike `Scene.text` / `measureText` (which only
 * break on explicit `\n`), `fitText` performs real word/token wrapping for a
 * given width, then applies the sizing policy from the MVP contract:
 *
 *   1. grow height by wrapping up to `maxLines`,
 *   2. shrink the font toward `minSize`,
 *   3. then `ellipsis` / `shrink` / `error` according to `overflow`.
 *
 * It is intentionally additive: `Scene.text` and `bulletList` semantics are
 * unchanged.
 */

export type TextMetrics = "approximate" | "helvetica" | "handwritten" | "monospace";

export type TextOverflow = "ellipsis" | "shrink" | "error";

/** Matches the per-character width approximation used by `measureText`. */
export const CHAR_WIDTH_RATIO = 0.62;
const DEFAULT_LINE_HEIGHT = 1.22;
const DEFAULT_SIZE = 18;
const ELLIPSIS = "…";
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** Excalidraw font family IDs rendered in a fixed-width monospace typeface (Cascadia = 3, Comic Shanns = 8). */
export function isMonospaceFamily(family?: number): boolean {
  return family === 3 || family === 8;
}

/**
 * Conservative monospace width estimate covering both Excalidraw's Cascadia Code
 * (600/1024 em) and system UI monospace stacks (Menlo / SFMono ~0.602 em) with a
 * small safety pad so monospace rows never clip or wrap unexpectedly.
 */
export function monospaceTextWidth(text: string, size: number): number {
  return text.length === 0 ? 0 : cascadiaTextWidth(text, size) * 1.04 + 2;
}

/** Delimiters used to break long code identifiers before falling back to a
 * hard character break. The delimiter stays attached to the preceding chunk so
 * wraps read naturally (`publish_batch_…` → `publish_`, `batch_`, …). */
const SINGLE_CHAR_DELIMITERS = new Set(["_", ".", "/", "-", "→"]);

export interface FitTextOptions {
  /** Available width in px (hard max line width). Required. */
  width: number;
  /** Grow height up to this many lines before shrinking the font. */
  maxLines?: number;
  /** Preferred font size. */
  size?: number;
  /** Smallest font size the text may shrink to before overflow handling. */
  minSize?: number;
  lineHeight?: number;
  /** Behaviour when the text still does not fit at `minSize`/`maxLines`. */
  overflow?: TextOverflow;
  /** Domain id (node/text id) surfaced in warnings and thrown errors. */
  id?: string;
  family?: number;
  /** Explicit opt-in; the historical approximation remains the default. */
  metrics?: TextMetrics;
  /** Rebalance multi-line paragraphs to avoid short trailing orphan words without adding lines. */
  balanceLines?: boolean;
}

export interface FittedText {
  /** Wrapped text with `\n` line breaks. */
  text: string;
  lines: string[];
  /** Final font size after any shrink. */
  size: number;
  /** Measured width of the longest line (≤ `options.width`). */
  width: number;
  height: number;
  lineHeight: number;
  /** True when the content could not fit within `maxLines` at `minSize`. */
  overflowed: boolean;
  warnings: string[];
}

export function fitText(content: string, options: FitTextOptions): FittedText {
  const width = options.width;
  if (!(width > 0)) {
    throw new Error(`fitText requires a positive width${idSuffix(options.id)} (got ${String(width)})`);
  }
  const lineHeight = options.lineHeight ?? DEFAULT_LINE_HEIGHT;
  const maxLines = options.maxLines !== undefined ? Math.max(1, Math.trunc(options.maxLines)) : Number.POSITIVE_INFINITY;
  const preferredSize = options.size ?? DEFAULT_SIZE;
  const minSize = Math.max(1, Math.min(options.minSize ?? preferredSize, preferredSize));
  const overflow = options.overflow ?? "shrink";

  const { wrap, measure } = resolveTextMeasurer(options.metrics, options.family);
  const lineWidth = (line: string, fontSize: number) => (line.length > 0 ? measure(line, fontSize) : 0);
  const maxLineWidth = (candidate: string[], fontSize: number) =>
    candidate.reduce((max, line) => Math.max(max, lineWidth(line, fontSize)), 0);
  let size = preferredSize;
  let lines = wrap(content, width, size);
  while ((lines.length > maxLines || maxLineWidth(lines, size) > width) && size > minSize) {
    size -= 1;
    lines = wrap(content, width, size);
  }

  const warnings: string[] = [];
  let overflowed = false;

  if (lines.length > maxLines) {
    overflowed = true;
    if (overflow === "error") {
      throw new Error(
        `fitText overflow${idSuffix(options.id)}: needs ${lines.length} line(s) at minSize ${minSize}px `
        + `but maxLines is ${maxLines} for width ${width}px`,
      );
    }
    if (overflow === "ellipsis") {
      lines = ellipsize(lines, maxLines, width, size, measure);
      warnings.push(`text${idSuffix(options.id)} truncated to ${maxLines} line(s) with ellipsis`);
    } else {
      warnings.push(
        `text${idSuffix(options.id)} overflows maxLines ${maxLines} (needs ${lines.length}) at minSize ${minSize}px`,
      );
    }
  }

  const widestLine = maxLineWidth(lines, size);
  if (widestLine > width) {
    if (!overflowed) {
      overflowed = true;
      if (overflow === "error") {
        throw new Error(
          `fitText overflow${idSuffix(options.id)}: widest line needs ${Math.ceil(widestLine)}px at minSize ${minSize}px `
          + `but width is ${width}px`,
        );
      }
    }
    if (overflow === "ellipsis") {
      lines = lines.map((line) => (lineWidth(line, size) > width ? ellipsizeLine(line, width, size, measure) : line));
      warnings.push(`text${idSuffix(options.id)} truncated to fit width ${width}px with ellipsis`);
    } else if (warnings.length === 0) {
      warnings.push(
        `text${idSuffix(options.id)} exceeds width ${width}px (needs ${Math.ceil(widestLine)}px) at minSize ${minSize}px`,
      );
    }
  }

  if (options.balanceLines && !overflowed && lines.length >= 2) {
    lines = balanceWrappedLines(content, lines, width, size, wrap, measure);
  }

  const measuredWidth = maxLineWidth(lines, size);
  const height = lines.length * size * lineHeight;
  return {
    text: lines.join("\n"),
    lines,
    size,
    width: measuredWidth,
    height,
    lineHeight,
    overflowed,
    warnings,
  };
}

export const fit_text = fitText;

function approxWidth(text: string, size: number): number {
  return text.length * size * CHAR_WIDTH_RATIO;
}

function maxCharsForWidth(width: number, size: number): number {
  return Math.max(1, Math.floor(width / (size * CHAR_WIDTH_RATIO)));
}

function wrapText(content: string, width: number, size: number): string[] {
  const paragraphs = content.split("\n");
  const lines: string[] = [];
  for (const paragraph of paragraphs) {
    if (paragraph.trim().length === 0) {
      lines.push("");
      continue;
    }
    lines.push(...wrapParagraph(paragraph, width, size));
  }
  return lines.length > 0 ? lines : [""];
}

function wrapParagraph(paragraph: string, width: number, size: number): string[] {
  const maxChars = maxCharsForWidth(width, size);
  const words = tokenizeParagraph(paragraph).filter((word) => word.length > 0 && !/^\s+$/u.test(word));
  if (words.length === 0) {
    return [""];
  }
  const lines: string[] = [];
  let current = "";
  const pushWord = (word: string, allowInnerSpaceBreak: boolean): void => {
    const firstGrapheme = graphemes.segment(word)[Symbol.iterator]().next().value?.segment ?? word;
    if (
      lines.length === 0
      && (current === "•" || current === "-")
      && !/\s/u.test(word)
      && current.length + 1 + firstGrapheme.length <= maxChars
      && current.length + 1 + word.length > maxChars
    ) {
      const pieces = splitToken(word);
      current = `${current} `;
      let hasWordContent = false;
      for (const piece of pieces) {
        if (hasWordContent && current.length + piece.length > maxChars) {
          lines.push(current);
          current = "";
          hasWordContent = false;
        }
        if (current.length + piece.length <= maxChars) {
          current += piece;
          hasWordContent = true;
          continue;
        }
        for (const { segment } of graphemes.segment(piece)) {
          if (hasWordContent && current.length + segment.length > maxChars) {
            lines.push(current);
            current = "";
            hasWordContent = false;
          }
          current += segment;
          hasWordContent = true;
        }
      }
      return;
    }
    if (word.length > maxChars) {
      if (current.length > 0) {
        lines.push(current);
        current = "";
      }
      if (allowInnerSpaceBreak && /\s/u.test(word)) {
        for (const inner of word.split(/\s+/).filter((part) => part.length > 0)) {
          pushWord(inner, false);
        }
        return;
      }
      const tokenLines = wrapLongToken(word, maxChars);
      lines.push(...tokenLines.slice(0, -1));
      current = tokenLines[tokenLines.length - 1] ?? "";
      return;
    }
    if (current.length === 0) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  };

  for (const word of words) {
    pushWord(word, true);
  }
  if (current.length > 0) {
    lines.push(current);
  }
  return lines.length > 0 ? lines : [""];
}

function wrapLongToken(token: string, maxChars: number): string[] {
  const pieces = splitToken(token).flatMap((piece) => (piece.length <= maxChars ? [piece] : hardBreak(piece, maxChars)));
  const lines: string[] = [];
  let current = "";
  for (const piece of pieces) {
    if (current.length === 0) {
      current = piece;
    } else if (current.length + piece.length <= maxChars) {
      current += piece;
    } else {
      lines.push(current);
      current = piece;
    }
  }
  if (current.length > 0) {
    lines.push(current);
  }
  return lines.length > 0 ? lines : [token];
}

function splitToken(token: string): string[] {
  const clusters = [...graphemes.segment(token)].map(({ segment }) => segment);
  const pieces: string[] = [];
  let buffer = "";
  let index = 0;
  while (index < clusters.length) {
    if (clusters[index] === ":" && clusters[index + 1] === ":") {
      buffer += "::";
      pieces.push(buffer);
      buffer = "";
      index += 2;
      continue;
    }
    const cluster = clusters[index];
    buffer += cluster;
    if (SINGLE_CHAR_DELIMITERS.has(cluster)) {
      pieces.push(buffer);
      buffer = "";
    }
    index += 1;
  }
  if (buffer.length > 0) {
    pieces.push(buffer);
  }
  return pieces.filter((piece) => piece.length > 0);
}

function hardBreak(value: string, maxChars: number): string[] {
  const out: string[] = [];
  let current = "";
  for (const { segment } of graphemes.segment(value)) {
    if (current.length > 0 && current.length + segment.length > maxChars) {
      out.push(current);
      current = "";
    }
    current += segment;
  }
  if (current.length > 0) {
    out.push(current);
  }
  return out.length > 0 ? out : [value];
}

function ellipsizeLine(line: string, width: number, size: number, measure = approxWidth): string {
  if (measure(ELLIPSIS, size) > width) return "";
  let clusters = [...graphemes.segment(line)].map((item) => item.segment);
  while (clusters.length > 0 && measure(clusters.join("") + ELLIPSIS, size) > width) {
    clusters = clusters.slice(0, -1);
  }
  return `${clusters.join("").replace(/\s+$/, "")}${ELLIPSIS}`;
}

function ellipsize(lines: string[], maxLines: number, width: number, size: number, measure = approxWidth): string[] {
  const kept = lines.slice(0, maxLines);
  const last = kept[kept.length - 1] ?? "";
  kept[kept.length - 1] = ellipsizeLine(last, width, size, measure);
  return kept;
}

export function wrapMonospaceText(content: string, width: number, fontSize: number): string[] {
  return content.replace(/\r\n?/gu, "\n").split("\n").flatMap((paragraph) => {
    const lines: string[] = [];
    const tokens = tokenizeParagraph(paragraph);
    let line = "";
    let pendingSpace = "";
    const nextLine = () => {
      lines.push(line);
      line = "";
      pendingSpace = "";
    };
    const pushToken = (token: string, allowInnerSpaceBreak: boolean) => {
      const leadingBullet = lines.length === 0 && /^\s*[•-]$/u.test(line);
      if (line && monospaceTextWidth(line + pendingSpace + token, fontSize) > width) {
        const firstGrapheme = graphemes.segment(token)[Symbol.iterator]().next().value?.segment ?? token;
        if (leadingBullet && pendingSpace && !/\s/u.test(token) && monospaceTextWidth(line + pendingSpace + firstGrapheme, fontSize) <= width) {
          line += pendingSpace;
          pendingSpace = "";
          const pieces = splitToken(token);
          let hasWordContent = false;
          for (const piece of pieces) {
            if (hasWordContent && monospaceTextWidth(line + piece, fontSize) > width) {
              nextLine();
              hasWordContent = false;
            }
            if (monospaceTextWidth(line + piece, fontSize) <= width) {
              line += piece;
              hasWordContent = true;
              continue;
            }
            for (const { segment } of graphemes.segment(piece)) {
              if (hasWordContent && monospaceTextWidth(line + segment, fontSize) > width) {
                nextLine();
                hasWordContent = false;
              }
              line += segment;
              hasWordContent = true;
            }
          }
          return;
        }
        nextLine();
      }
      const leadingSpace = pendingSpace;
      const prefix = leadingSpace && monospaceTextWidth(line + leadingSpace + token, fontSize) <= width ? leadingSpace : "";
      pendingSpace = "";
      if (monospaceTextWidth(line + prefix + token, fontSize) <= width) {
        line += prefix + token;
        return;
      }
      if (line) nextLine();
      if (allowInnerSpaceBreak && /\s/u.test(token)) {
        for (const inner of token.match(/\s+|\S+/gu) ?? [token]) {
          if (/^\s+$/u.test(inner)) {
            pendingSpace += inner;
            continue;
          }
          pushToken(inner, false);
        }
        return;
      }
      const pieces = splitToken(token);
      if (!line && leadingSpace && pieces.length > 0 && monospaceTextWidth(leadingSpace + pieces[0], fontSize) <= width) {
        line = leadingSpace;
      }
      for (const piece of pieces) {
        if (line && monospaceTextWidth(line + piece, fontSize) > width) nextLine();
        if (monospaceTextWidth(piece, fontSize) <= width) {
          line += piece;
          continue;
        }
        for (const { segment } of graphemes.segment(piece)) {
          if (line && monospaceTextWidth(line + segment, fontSize) > width) nextLine();
          line += segment;
        }
      }
    };
    for (const token of tokens) {
      if (/^\s+$/u.test(token)) {
        pendingSpace += token;
        continue;
      }
      pushToken(token, true);
    }
    lines.push(pendingSpace && monospaceTextWidth(line + pendingSpace, fontSize) <= width ? line + pendingSpace : line);
    return lines;
  });
}

function resolveTextMeasurer(metrics?: TextMetrics, family?: number): {
  wrap: (text: string, width: number, size: number) => string[];
  measure: (text: string, size: number) => number;
} {
  if (metrics === "monospace" || isMonospaceFamily(family)) {
    return { wrap: wrapMonospaceText, measure: monospaceTextWidth };
  }
  if (metrics === "handwritten") {
    return {
      wrap: (text: string, w: number, s: number) => wrapNativeText(text, w, s, handwrittenTextWidth).split("\n"),
      measure: handwrittenTextWidth,
    };
  }
  if (metrics === "helvetica") {
    return {
      wrap: (text: string, w: number, s: number) => nativeWrap(text, w, s).split("\n"),
      measure: nativeWidth,
    };
  }
  return { wrap: wrapText, measure: approxWidth };
}

function idSuffix(id?: string): string {
  return id ? ` [${id}]` : "";
}

function balanceWrappedLines(
  content: string,
  initialLines: string[],
  maxWidth: number,
  size: number,
  wrap: (text: string, width: number, size: number) => string[],
  measure: (text: string, size: number) => number,
): string[] {
  const paragraphs = content.split("\n");
  if (paragraphs.length > 1) {
    return paragraphs.flatMap((paragraph) => {
      if (paragraph.trim().length === 0) return [""];
      const paraLines = wrap(paragraph, maxWidth, size);
      if (paraLines.length < 2) return paraLines;
      return balanceSingleParagraph(paragraph, paraLines, maxWidth, size, wrap, measure);
    });
  }
  return balanceSingleParagraph(content, initialLines, maxWidth, size, wrap, measure);
}

/** Width without wrapping; shared by card sizing and fitting. */
export function textWidth(text: string, size: number, metrics: TextMetrics = "approximate", family?: number): number {
  const { measure } = resolveTextMeasurer(metrics, family);
  return Math.max(...text.split("\n").map((line) => measure(line, size)));
}
