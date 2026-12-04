const paint = (fill: string, stroke: string, ink: string, panel: string) => Object.freeze({
  fill, stroke, ink, panel, badge: panel, text: '#172C32', secondary: '#43565C',
});
const component = paint('#F8FFFB', '#568678', '#1A594E', '#DAEFE5');
const card = Object.freeze({ width: 280, wideWidth: 360, minHeight: 132, maxHeight: 1200, padding: 16,
  nameSize: 24, technologySize: 14, responsibilitySize: 16, tagSize: 13, typeSize: 14,
  radius: 13, glyphSize: 21, glyphGap: 10, badgeSize: 34, capHeight: 24, strokeWidth: 1.65 });

export const C4_MODERN = Object.freeze({
  id: 'c4-modern-v1', paper: '#FBF8F2', card, person: Object.freeze({ ...card, radius: 25 }),
  palette: Object.freeze({
    system: component, component, container: component,
    person: paint('#F3ECFA', '#8A6C9D', '#5C3B73', '#E3D4F2'),
    external: paint('#F3EFE8', '#817668', '#534A3D', '#E7DED1'),
    store: paint('#E5F0FA', '#577A9F', '#284B70', '#D0E5F6'),
    artifact: paint('#FBEDE5', '#AB6B54', '#793F30', '#F5D7C9'),
    decision: paint('#FFF0D2', '#A56A20', '#734512', '#F6D593'),
  }),
});
