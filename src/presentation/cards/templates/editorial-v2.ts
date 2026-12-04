const palette = (fill: string, stroke: string, text = '#2D3142') => Object.freeze({ fill, stroke, ink: text, text, secondary: '#596579', panel: fill, badge: fill });
const editorialCard = (width: number) => Object.freeze({ width, wideWidth: width, minHeight: 96, maxHeight: 208, padding: 18,
  nameSize: 20, technologySize: 13, responsibilitySize: 14, tagSize: 12, typeSize: 12,
  radius: 4, glyphSize: 24, glyphGap: 8, strokeWidth: 1 });

const card = editorialCard(320);
export const SAVED_NARROW_EDITORIAL_CARD = editorialCard(232);

export const EDITORIAL_V2 = Object.freeze({
  id: 'editorial-v2',
  card,
  person: card,
  extraWide: Object.freeze({ width: 420, maxHeight: 1200 }),
  paper: '#F5F5F5',
  palette: Object.freeze({
    system: palette('#FFFFFF', '#A9AAAE'),
    container: palette('#FFFFFF', '#A9AAAE'),
    component: palette('#FFFFFF', '#A9AAAE'),
    store: palette('#ECEDEF', '#A9AAAE'),
    external: palette('#F1F1F2', '#B7BBC3'),
    negative: palette('#F9DEDD', '#A64B49'),
    caution: palette('#FAEAC4', '#956D26'),
    positive: palette('#DFEFDF', '#47794E'),
    accent: palette('#F8ECE8', '#BF4520'),
    decision: palette('#FFFFFF', '#A9AAAE'),
  }),
});
