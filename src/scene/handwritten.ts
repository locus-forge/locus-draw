import { isRoleCardProfile } from '../source/profiles.js';
import { EDITORIAL_V2 } from '../presentation/cards/templates/editorial-v2.js';

export type CardHatch = 'legacy' | 'editorial-light' | 'role-light';
const lightHatchFill = '#E1E3E6';
const ordinaryEditorial = EDITORIAL_V2.palette.component;
type CardPart = { kind: string; role: string; subjectId: string };
type SavedPaint = { isDeleted?: boolean; fillStyle?: string; backgroundColor?: string };

export function isCardFace(part: CardPart | undefined): part is CardPart {
  return part?.kind === 'node' && ['shape', 'card-outline', 'card-cap'].includes(part.role);
}

/** Use Excalifont for text. The boolean card argument retains the original hachure palette. */
export function handwrittenElement<T extends { type: string; label?: {text?: string}; backgroundColor?: string; strokeColor?: string; strokeWidth?: number }>(element: T, card: boolean | CardHatch = false): T {
  if (element.type === 'text') return { ...element, fontFamily: 5 };
  if (element.label?.text) return { ...element, label: { ...element.label, fontFamily: 5 } };
  if (card && element.backgroundColor && element.backgroundColor !== 'transparent') {
    // Integer stroke widths keep RoughJS diagonal fills visible across seeds.
    const white = /^#(?:fff|ffffff)$/i.test(element.backgroundColor);
    let backgroundColor = element.backgroundColor;
    if (white && element.strokeColor && element.strokeColor !== 'transparent') {
      backgroundColor = card === 'role-light' || card === 'editorial-light' && element.type === 'rectangle' && element.strokeColor === ordinaryEditorial.stroke
        ? lightHatchFill : element.strokeColor;
    }
    return { ...element, backgroundColor, roughness: 1, fillStyle: 'hachure', strokeWidth: Math.max(2, Math.ceil(element.strokeWidth ?? 1)) };
  }
  return element;
}

/** Native font selections persist across file save and restore; deleted text is irrelevant. */
export function hasHandwrittenText(elements: readonly {type: string; isDeleted?: boolean; fontFamily?: number}[]) {
  const text = elements.filter(element => element.type === 'text' && !element.isDeleted);
  return text.length > 0 && text.every(element => element.fontFamily === 5);
}

/** The handwriting changes the face; the role still owns its size, line height and reserved box. */
export function matchesPresentationFont(actual: number | undefined, original: number | undefined) {
  return actual === original || actual === 5;
}

/** Select a canonical paint recipe from node faces, never from a legend swatch.
 * Callers still compare the entire protected paint against the selected recipe. */
export function cardHatchStyles<T extends SavedPaint>(elements: readonly T[], partOf: (element: T) => CardPart | undefined, templateId?: string) {
  const styles = new Map<string, CardHatch>();
  for (const element of elements) {
    if (element.isDeleted || element.fillStyle !== 'hachure') continue;
    const part = partOf(element);
    if (!isCardFace(part)) continue;
    const light = templateId === EDITORIAL_V2.id && part.role === 'shape' && element.backgroundColor === lightHatchFill;
    styles.set(part.subjectId, isRoleCardProfile(templateId) ? 'role-light' : light ? 'editorial-light' : 'legacy');
  }
  return styles;
}

/** Recover card appearance from its editable painted parts, including a composite cylinder. */
export function hatchedNodeIds<T extends SavedPaint>(elements: readonly T[], partOf: (element: T) => CardPart | undefined) {
  return new Set(cardHatchStyles(elements, partOf).keys());
}
