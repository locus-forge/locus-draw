export const NATIVE_PALETTE = Object.freeze({
  system: Object.freeze({ fill: '#FFFFFF', stroke: '#CBD2D9', text: '#172D45', secondary: '#53627A', ink: '#08427B', panel: '#FFFFFF' }),
  container: Object.freeze({ fill: '#FFFFFF', stroke: '#CBD2D9', text: '#172D45', secondary: '#53627A', ink: '#1168BD', panel: '#FFFFFF' }),
  component: Object.freeze({ fill: '#FFFFFF', stroke: '#CBD2D9', text: '#172D45', secondary: '#53627A', ink: '#0F646B', panel: '#FFFFFF' }),
  store: Object.freeze({ fill: '#FFFFFF', stroke: '#CBD2D9', text: '#172D45', secondary: '#53627A', ink: '#80631C', panel: '#FFFFFF' }),
  external: Object.freeze({ fill: '#F1F3F5', stroke: '#8D99A7', text: '#172D45', secondary: '#53627A', ink: '#596574', panel: '#F1F3F5' }),
  decision: Object.freeze({ fill: '#F3F4F6', stroke: '#64748B', text: '#173044', secondary: '#475569', ink: '#173044', panel: '#F3F4F6' }),
});

export const NATIVE_CARD = Object.freeze({ width: 430, minHeight: 190, padding: 20,
  glyphSize: 36, glyphGap: 14, nameSize: 36, minimumNameSize: 30, typeSize: 20, responsibilitySize: 22, minimumResponsibilitySize: 20 });
export const PERSON_CARD = Object.freeze({ ...NATIVE_CARD, glyphSize: 44 });
// Read-only geometry for scenes written before E2. Never select it for fresh cards.
export const LEGACY_CARD = Object.freeze({ width: 430, minHeight: 190, padding: 18,
  glyphSize: 28, glyphGap: 18, nameSize: 32, minimumNameSize: 26, typeSize: 23, responsibilitySize: 24, minimumResponsibilitySize: 20 });
export const LEGACY_PERSON_CARD = Object.freeze({ ...LEGACY_CARD, glyphSize: 72, nameSize: 27 });

export const E2 = Object.freeze({ id: 'e2', card: NATIVE_CARD, person: PERSON_CARD, palette: NATIVE_PALETTE });
