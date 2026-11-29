const palette = Object.freeze({ fill: '#F7F8FA', stroke: '#CBD1D9', ink: '#243344', text: '#243344', secondary: '#526172', panel: '#F7F8FA', badge: '#E6EAF0' });
const card = Object.freeze({ width: 800, wideWidth: 800, minHeight: 120, maxHeight: 1200, padding: 16,
  nameSize: 20, technologySize: 14, responsibilitySize: 14, tagSize: 13, typeSize: 13,
  radius: 7, glyphSize: 0, glyphGap: 0, strokeWidth: 1 });

export const TASK_CARD = Object.freeze({
  id: 'task-card-v1', card, person: card,
  palette: Object.freeze(Object.fromEntries(['system', 'container', 'component', 'store', 'external', 'decision'].map(key => [key, palette]))),
});
