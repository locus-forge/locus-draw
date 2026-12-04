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
