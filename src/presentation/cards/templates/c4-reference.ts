const palette = (fill: string, stroke: string, text: string) => Object.freeze({ fill, stroke, ink: text, text, secondary: text, panel: fill, badge: fill });

export const C4_REFERENCE = Object.freeze({
  id: 'c4-reference-v1',
  card: Object.freeze({ width: 264, wideWidth: 320, minHeight: 112, maxHeight: 248, padding: 12,
    nameSize: 20, technologySize: 14, responsibilitySize: 15, tagSize: 12, typeSize: 12,
    radius: 8, glyphSize: 28, glyphGap: 8, capHeight: 20, strokeWidth: 1.4 }),
  person: Object.freeze({ width: 264, wideWidth: 320, minHeight: 112, maxHeight: 288, padding: 12,
    nameSize: 20, technologySize: 14, responsibilitySize: 15, tagSize: 12, typeSize: 12,
    radius: 8, glyphSize: 36, glyphGap: 8, capHeight: 20, strokeWidth: 1.4 }),
  palette: Object.freeze({
    system: palette('#D9E8FA', '#4B6F99', '#17375B'),
    container: palette('#DBEAFE', '#5B8DB8', '#17375B'),
    component: palette('#E9F1FC', '#6C8EB6', '#17375B'),
    store: palette('#FFF7E6', '#C4A45F', '#5E491C'),
    external: palette('#EFF1F4', '#97A4B2', '#35455B'),
    decision: palette('#E9F1FC', '#6C8EB6', '#17375B'),
  }),
});
