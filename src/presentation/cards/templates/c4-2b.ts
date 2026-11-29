// Selected 2B: centered glyph → name → bracketed type → complete description.
// Scene-space units; the readable camera scales the whole card, never its content.
const palette = (fill: string, stroke: string, ink: string) => Object.freeze({ fill, stroke, ink, text: '#1D1F20', secondary: '#5D5D60', panel: fill, badge: fill === '#E7E7EA' ? '#D4D4D7' : '#F7F7F8' });
export const NATIVE_PALETTE = Object.freeze({
  system: palette('#EEF6FF', '#B5D9FD', '#2C455D'),
  container: palette('#EEF6FF', '#B5D9FD', '#416180'),
  component: palette('#FFFFFF', '#B5D9FD', '#416180'),
  store: palette('#EEF6FF', '#B5D9FD', '#416180'),
  external: palette('#E7E7EA', '#B7B7BA', '#424244'),
  decision: palette('#EEF6FF', '#B5D9FD', '#2C455D'),
});
export const NATIVE_CARD = Object.freeze({ width: 430, minHeight: 270, padding: 28,
  glyphSize: 34, glyphGap: 16, nameSize: 28, minimumNameSize: 26,
  typeSize: 20, responsibilitySize: 24, minimumResponsibilitySize: 22,
  radius: 16, personRadius: 42, capHeight: 38, badgeSize: 48 });
export const C4_2B = Object.freeze({ id: 'c4-2b', card: NATIVE_CARD, person: NATIVE_CARD, palette: NATIVE_PALETTE });
