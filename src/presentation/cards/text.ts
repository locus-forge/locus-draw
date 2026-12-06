import { EDITORIAL_V5_PROFILE } from '../../source/profiles.js';
import { tokenizeParagraph } from '../../graph-layout/text.js';
import { handwrittenTextWidth } from './handwrittenMetrics.js';
const nativeAdvances: Record<string, number | undefined> = {
  ' ': 278, '!': 278, '"': 355, '#': 556, '$': 556, '%': 889, '&': 667,
  "'": 191, '(': 333, ')': 333, '*': 389, '+': 584, ',': 278, '-': 333,
  '.': 278, '/': 278, ':': 278, ';': 278, '<': 584, '=': 584, '>': 584,
  '?': 556, '@': 1015, A: 667, B: 667, C: 722, D: 722, E: 667,
  F: 611, G: 778, H: 722, I: 278, J: 500, K: 667, L: 556, M: 833,
  N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611, U: 722,
  V: 667, W: 944, X: 667, Y: 667, Z: 611, '[': 278, '\\': 278,
  ']': 278, '^': 469, _: 556, '`': 333, a: 556, b: 556, c: 500,
  d: 556, e: 556, f: 278, g: 556, h: 556, i: 222, j: 222, k: 500,
  l: 222, m: 833, n: 556, o: 556, p: 556, q: 556, r: 333, s: 500,
  t: 278, u: 556, v: 500, w: 722, x: 500, y: 500, z: 500, '{': 334,
  '|': 260, '}': 334, '~': 584, '·': 278,
};
// Helvetica advances in 1/1000 em, rounded up from the official browser font.
// An em-wide fallback needlessly split ordinary Russian words in E2 headings.
const cyrillicAdvances: Record<string, number | undefined> = {
  А: 679, Б: 663, В: 667, Г: 520, Д: 702, Е: 667, Ё: 667, Ж: 993,
  З: 667, И: 723, Й: 723, К: 667, Л: 687, М: 834, Н: 723, О: 778,
  П: 723, Р: 667, С: 723, Т: 611, У: 667, Ф: 856, Х: 667, Ц: 732,
  Ч: 652, Ш: 944, Щ: 954, Ъ: 834, Ы: 880, Ь: 652, Э: 723, Ю: 1000, Я: 715,
  а: 557, б: 557, в: 548, г: 403, д: 606, е: 557, ё: 557, ж: 780,
  з: 500, и: 584, й: 584, к: 548, л: 575, м: 667, н: 557, о: 557,
  п: 557, р: 557, с: 500, т: 500, у: 500, ф: 833, х: 500, ц: 571,
  ч: 539, ш: 778, щ: 793, ъ: 611, ы: 723, ь: 500, э: 510, ю: 778, я: 559,
};
const extendedTypographyAdvances: Record<string, number | undefined> = {
  '₽': 667, '—': 1000, '–': 557, '«': 557, '»': 557, '№': 901,
  '…': 1000, '→': 1000, '\u00A0': 278, '−': 584, '×': 584, '≠': 549,
  '•': 351,
};
export function nativeTextWidth(text: string, size: number,
  legacyOrOptions: boolean | { legacy?: boolean; typography?: boolean; legacyBullets?: boolean } = false) {
  const legacy = typeof legacyOrOptions === 'boolean' ? legacyOrOptions : legacyOrOptions.legacy;
  const typography = !legacy && typeof legacyOrOptions === 'object' && legacyOrOptions.typography;
  const legacyBullets = typeof legacyOrOptions === 'object' && Boolean(legacyOrOptions.legacyBullets);
  return [...text].reduce((sum, char) => sum
    + (nativeAdvances[char] ?? (!legacy ? cyrillicAdvances[char] : undefined)
      ?? (typography && !(legacyBullets && char === '•') ? extendedTypographyAdvances[char] : undefined)
      ?? (/\d/u.test(char) ? 556 : 1000)), 0) / 1000 * size * 1.02 + 2;
}
export const nativeTypographyTextWidth = (text: string, size: number) => nativeTextWidth(text, size, { typography: true });

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
// Cascadia Code's rendered advance is 600/1024 em for every supported cell.
export const cascadiaTextWidth = (text: string, size: number) => [...graphemes.segment(text)].length * size * 600 / 1024;
export const renderedTextWidth = (text: string, size: number, fontFamily = 2, options?: { typography?: boolean; legacyBullets?: boolean }) => fontFamily === 3
  ? cascadiaTextWidth(text, size) : fontFamily === 5 ? handwrittenTextWidth(text, size)
    : nativeTextWidth(text, size, { typography: fontFamily === 2 && Boolean(options?.typography), legacyBullets: Boolean(options?.legacyBullets) });

/** Split only at standalone hyphen graphemes so combining marks stay attached to their base. */
function splitHyphenPieces(token: string): string[] {
  const clusters = [...graphemes.segment(token)].map(({ segment }) => segment);
  const pieces: string[] = [];
  let buffer = '';
  for (let i = 0; i < clusters.length; i += 1) {
    buffer += clusters[i];
    if (clusters[i] === '-' && i + 1 < clusters.length) {
      pieces.push(buffer);
      buffer = '';
    }
  }
  if (buffer) pieces.push(buffer);
  return pieces.length ? pieces : [token];
}

/** Native display wrapping changes only line breaks, never the source or word
 * spelling. Browser allocation supplies actual Helvetica measurements. */
export function wrapNativeText(
  content: string,
  width: number,
  fontSize: number,
  measure = nativeTextWidth,
  options?: { legacyBullets?: boolean },
) {
  const legacyBullets = Boolean(options?.legacyBullets);
  return content.replace(/\r\n?/gu, '\n').split('\n').map(paragraph => {
    const lines: string[] = [], tokens = tokenizeParagraph(paragraph);
    let line = '', pendingSpace = '';
    const nextLine = () => { lines.push(line); line = ''; pendingSpace = ''; };
    const pushOverwideWord = (word: string) => {
      // Prefer authored hyphens as word boundaries. Only a still-overwide
      // segment may fall back to grapheme wrapping.
      const pieces = word.match(/.*?-(?=.)|.+/gu) || [word];
      for (const piece of pieces) {
        if (line && measure(line + piece, fontSize) > width) nextLine();
        if (measure(piece, fontSize) <= width) { line += piece; continue; }
        for (const { segment } of graphemes.segment(piece)) {
          if (line && measure(line + segment, fontSize) > width) nextLine();
          line += segment;
        }
      }
    };
    const pushToken = (token: string, allowInnerSpaceBreak: boolean) => {
      const leadingBullet = !legacyBullets && lines.length === 0 && /^\s*[•-]$/u.test(line);
      if (line && measure(line + pendingSpace + token, fontSize) > width) {
        const firstGrapheme = graphemes.segment(token)[Symbol.iterator]().next().value?.segment ?? token;
        if (leadingBullet && pendingSpace && !/\s/u.test(token) && measure(line + pendingSpace + firstGrapheme, fontSize) <= width) {
          line += pendingSpace;
          pendingSpace = '';
          const pieces = splitHyphenPieces(token);
          let hasWordContent = false;
          for (const piece of pieces) {
            if (hasWordContent && measure(line + piece, fontSize) > width) { nextLine(); hasWordContent = false; }
            if (measure(line + piece, fontSize) <= width) { line += piece; hasWordContent = true; continue; }
            for (const { segment } of graphemes.segment(piece)) {
              if (hasWordContent && measure(line + segment, fontSize) > width) { nextLine(); hasWordContent = false; }
              line += segment;
              hasWordContent = true;
            }
          }
          return;
        }
        nextLine();
      }
      const prefix = pendingSpace && measure(line + pendingSpace + token, fontSize) <= width ? pendingSpace : '';
      pendingSpace = '';
      if (measure(line + prefix + token, fontSize) <= width) { line += prefix + token; return; }
      if (line) nextLine();
      if (allowInnerSpaceBreak && /\s/u.test(token)) {
        for (const inner of token.match(/\s+|\S+/gu) || [token]) {
          if (/^\s+$/u.test(inner)) { pendingSpace += inner; continue; }
          pushToken(inner, false);
        }
        return;
      }
      pushOverwideWord(token);
    };
    for (const token of tokens) {
      if (/^\s+$/u.test(token)) { pendingSpace += token; continue; }
      pushToken(token, true);
    }
    lines.push(pendingSpace && measure(line + pendingSpace, fontSize) <= width ? line + pendingSpace : line);
    return lines.join('\n');
  }).join('\n');
}

export function matchesNativeText(visible: unknown, source: unknown) {
  if (typeof visible !== 'string' || typeof source !== 'string') return false;
  const expected = [...source.replace(/\r\n?/gu, '\n')], actual = [...visible.replace(/\r\n?/gu, '\n')];
  const isHorizSpace = (ch: string | undefined) => ch !== undefined && ch !== '\n' && /\s/u.test(ch);
  const isVisible = (ch: string | undefined) => ch !== undefined && ch !== '\n' && !isHorizSpace(ch);
  const boundaries = new Set([0]); let count = 0;
  for (const { segment } of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(expected.join(''))) {
    count += [...segment].length; boundaries.add(count);
  }
  let i = 0, j = 0;
  while (i < expected.length && j < actual.length) {
    if (expected[i] === actual[j]) { i++; j++; continue; }
    if (actual[j] === '\n' && isHorizSpace(expected[i]) && !isHorizSpace(expected[i - 1])) {
      let k = i;
      while (isHorizSpace(expected[k])) k++;
      if (expected[k] === '\n') {
        i = k + 1;
        j++;
        continue;
      }
      if (isVisible(expected[i - 1]) && isVisible(expected[k]) && isVisible(actual[j - 1])) {
        i = k;
        j++;
        continue;
      }
    }
    if (isHorizSpace(expected[i]) && (i === 0 || expected[i - 1] === '\n')) {
      let k = i;
      while (isHorizSpace(expected[k])) k++;
      if (isVisible(expected[k]) && expected[k] === actual[j]) {
        i = k;
        continue;
      }
    }
    if (actual[j] === '\n' && boundaries.has(i)
      && isVisible(expected[i - 1]) && isVisible(expected[i]) && isVisible(actual[j - 1])) { j++; continue; }
    return false;
  }
  if (j === actual.length && (j === 0 || !isHorizSpace(actual[j - 1]))) {
    while (isHorizSpace(expected[i])) i++;
  }
  return i === expected.length && j === actual.length;
}

/** Reserve the same lines during construction and persisted page-geometry checks. */
export function wrapPresentationText(model: { handwritten?: boolean; presentationProfile?: string; savedLegacyBullets?: boolean }, content: string, width: number, size: number) {
  const measure = model.handwritten ? handwrittenTextWidth
    : model.presentationProfile === EDITORIAL_V5_PROFILE
      ? (text: string, fontSize: number) => nativeTextWidth(text, fontSize, { typography: true, legacyBullets: Boolean(model.savedLegacyBullets) })
      : nativeTextWidth;
  return wrapNativeText(content, width, size, measure, { legacyBullets: Boolean(model.savedLegacyBullets) });
}

export function balanceSingleParagraph(
  paragraph: string,
  initialLines: string[],
  maxWidth: number,
  size: number,
  wrap: (text: string, width: number, size: number) => string[],
  measure: (text: string, size: number) => number,
  { preserveWholeWords = false }: { preserveWholeWords?: boolean } = {},
): string[] {
  const targetCount = initialLines.length;
  let lo = Math.max(1, Math.floor(maxWidth * 0.48));
  let hi = Math.ceil(maxWidth);
  const words = tokenizeParagraph(paragraph).filter((token) => !/^\s+$/u.test(token));
  for (const word of words) {
    if (preserveWholeWords || /\[[^\[\]\r\n]+\]/u.test(word)) {
      const width = measure(word, size);
      if (width <= maxWidth) {
        lo = Math.max(lo, Math.ceil(width));
      } else if (preserveWholeWords && !/\s/u.test(word) && word.includes('-')) {
        for (const piece of word.match(/.*?-(?=.)|.+/gu) ?? []) {
          const pieceWidth = measure(piece, size);
          if (pieceWidth <= maxWidth) lo = Math.max(lo, Math.ceil(pieceWidth));
        }
      }
    }
  }
  lo = Math.min(lo, hi);
  const hadAttachedBullet = /^\s*[•-]\s+\S/u.test(initialLines[0] ?? '');
  let best = initialLines;
  for (let step = 0; step < 12 && lo <= hi; step += 1) {
    const mid = Math.floor((lo + hi) / 2);
    const candidate = wrap(paragraph, mid, size);
    const fitsWidth = candidate.every((line) => measure(line, size) <= maxWidth);
    const strandsBullet = hadAttachedBullet && /^\s*[•-]\s*$/u.test(candidate[0] ?? '');
    if (candidate.length <= targetCount && fitsWidth && !strandsBullet) {
      best = candidate;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  return best;
}
