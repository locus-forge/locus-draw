const palette = (fill: string, stroke: string, text = '#2D3142') => Object.freeze({ fill, stroke, ink: text, text, secondary: '#4F5D75', panel: fill, badge: fill });

export const EDITORIAL = Object.freeze({
  id: 'editorial-v1',
  card: Object.freeze({ width: 232, wideWidth: 232, minHeight: 96, maxHeight: 208, padding: 16,
    nameSize: 19, technologySize: 15, responsibilitySize: 15, tagSize: 13, typeSize: 13,
    radius: 6, glyphSize: 24, glyphGap: 8, strokeWidth: 1.2 }),
  person: Object.freeze({ width: 232, wideWidth: 232, minHeight: 96, maxHeight: 208, padding: 16,
    nameSize: 19, technologySize: 15, responsibilitySize: 15, tagSize: 13, typeSize: 13,
    radius: 6, glyphSize: 24, glyphGap: 8, strokeWidth: 1.2 }),
  paper: '#F5F5F5',
  palette: Object.freeze({
    system: palette('#FFFFFF', '#2D3142'),
    container: palette('#FFFFFF', '#2D3142'),
    component: palette('#FFFFFF', '#2D3142'),
    store: palette('#ECEDEF', '#4F5D75'),
    external: palette('#F1F1F2', '#A9AAAE'),
    accent: palette('#F8ECE8', '#BF4520'),
    decision: palette('#FFFFFF', '#2D3142'),
  }),
});
