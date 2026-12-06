const paint = (fill: string, stroke: string, ink: string, secondary: string, panel: string) =>
  Object.freeze({ fill, stroke, ink, text: '#243344', secondary, panel, badge: panel });
const palette = paint('#F7F8FA', '#CBD1D9', '#243344', '#526172', '#E6EAF0');
const neutral = Object.freeze({ ...palette, panel: '#F7F8FA' });
const card = Object.freeze({ width: 800, wideWidth: 800, compactWidth: 420, minHeight: 120, maxHeight: 1200, padding: 16,
  nameSize: 20, technologySize: 14, responsibilitySize: 14, tagSize: 13, typeSize: 13,
  radius: 7, glyphSize: 0, glyphGap: 0, strokeWidth: 1 });

export const TASK_CARD = Object.freeze({
  id: 'task-card-v1', card, person: card,
  palette: Object.freeze({
    system: neutral,
    container: neutral,
    component: neutral,
    store: neutral,
    external: neutral,
    decision: neutral,
    negative: paint('#F9DEDD', '#A64B49', '#7D2E2C', '#614141', '#F3C8C6'),
    caution: paint('#FAEAC4', '#956D26', '#7A5214', '#5C4D33', '#F3DC9F'),
    positive: paint('#DFEFDF', '#47794E', '#2B5B33', '#3D5642', '#CFE6D0'),
  }),
});
