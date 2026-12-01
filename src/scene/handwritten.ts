/** Use Excalifont for text. Explicit card hatching also reconstructs the paint of older saved scenes. */
export function handwrittenElement<T extends { type: string; label?: {text?: string}; backgroundColor?: string; strokeColor?: string; strokeWidth?: number }>(element: T, card = false): T {
  if (element.type === 'text') return { ...element, fontFamily: 5 };
  if (element.label?.text) return { ...element, label: { ...element.label, fontFamily: 5 } };
  if (card && element.backgroundColor && element.backgroundColor !== 'transparent') {
    // Integer stroke widths keep RoughJS diagonal fills visible across seeds.
    const white = /^#(?:fff|ffffff)$/i.test(element.backgroundColor);
    // White hatching disappears on white paper. Use the existing outline hue for that face.
    const backgroundColor = white && element.strokeColor && element.strokeColor !== 'transparent'
      ? element.strokeColor : element.backgroundColor;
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

/** Recover card appearance from its editable painted parts, including a composite cylinder. */
export function hatchedNodeIds<T extends { isDeleted?: boolean; fillStyle?: string }>(elements: readonly T[], partOf: (element: T) => {kind: string; role: string; subjectId: string} | undefined) {
  const owners = new Set<string>();
  for (const element of elements) {
    if (element.isDeleted || element.fillStyle !== 'hachure') continue;
    const part = partOf(element);
    if (part?.kind === 'node' && ['shape', 'card-outline', 'card-cap'].includes(part.role)) owners.add(part.subjectId);
  }
  return owners;
}
