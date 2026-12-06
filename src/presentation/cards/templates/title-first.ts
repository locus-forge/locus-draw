import { C4_MODERN } from './c4-modern.js';
import { EDITORIAL_V3 } from './editorial-v3.js';

const modernCard = Object.freeze({ ...C4_MODERN.card, badgeSize: 21 });
export const C4_MODERN_V2 = Object.freeze({
  ...C4_MODERN, id: 'c4-modern-v2', card: modernCard,
  person: Object.freeze({ ...modernCard, radius: C4_MODERN.person.radius }),
  palette: Object.freeze({ ...C4_MODERN.palette,
    system: Object.freeze({ ...C4_MODERN.palette.system, fill: '#DBEFE2', stroke: '#487868' }),
    container: Object.freeze({ ...C4_MODERN.palette.container, fill: '#EAF6EE', stroke: '#517E70' }),
  }),
});

const editorialCard = Object.freeze({ ...EDITORIAL_V3.card, glyphSize: 20, badgeSize: 20, typeSize: 13 });
export const EDITORIAL_V4 = Object.freeze({
  ...EDITORIAL_V3, id: 'editorial-v4', card: editorialCard, person: editorialCard,
});

const editorialV5Card = Object.freeze({
  ...EDITORIAL_V4.card,
  width: 320, wideWidth: 420, minHeight: 96, maxHeight: 1200, padding: 18,
  nameSize: 20, responsibilitySize: 16, typeSize: 14, technologySize: 14, tagSize: 13,
  glyphSize: 20, badgeSize: 20, glyphGap: 8, capHeight: 24, strokeWidth: 1.5, radius: 6,
});
export const EDITORIAL_V5 = Object.freeze({
  ...EDITORIAL_V4, id: 'editorial-v5', card: editorialV5Card, person: editorialV5Card,
  extraWide: Object.freeze({ width: 520, maxHeight: 1200 }),
});
