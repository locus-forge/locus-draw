import { EDITORIAL_V2 } from './editorial-v2.js';

const paint = (fill: string, stroke: string, ink: string, panel: string) => Object.freeze({
  fill, stroke, ink, panel, badge: panel, text: '#222B38', secondary: '#4E5C6B',
});
const card = Object.freeze({ ...EDITORIAL_V2.card, maxHeight: 304, badgeSize: 32,
  capHeight: 24, strokeWidth: 1.5, radius: 6 });
const component = paint('#FFFFFF', '#A5B2C0', '#385573', '#EAF0F6');

export const EDITORIAL_V3 = Object.freeze({
  ...EDITORIAL_V2, id: 'editorial-v3', card, person: card,
  palette: Object.freeze({
    ...EDITORIAL_V2.palette, system: component, container: component, component,
    person: paint('#FFFFFF', '#9DAABE', '#384B6B', '#E8EEF6'),
    external: paint('#EFF1F3', '#7E8A99', '#465465', '#E3E8ED'),
    store: paint('#EDF5F2', '#679586', '#285749', '#D9ECE5'),
    artifact: paint('#FFFFFF', '#A1A8B9', '#545677', '#EEEDF6'),
    decision: paint('#FFF6E6', '#A57A37', '#77521E', '#F7E4BD'),
    accent: paint('#FAEFE9', '#B66547', '#893D24', '#F3DDD0'),
  }),
});
