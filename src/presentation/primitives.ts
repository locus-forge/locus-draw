export { C4_MODERN_V2, EDITORIAL_V4, EDITORIAL_V5 } from './cards/templates/title-first.js';
export { C4_MODERN } from './cards/templates/c4-modern.js';
import type { LayoutRuntime } from '../graph-layout/runtime-types.js';
import {
  autoLayout as runAutoLayout, toLayoutRequest as createLayoutRequest,
} from './autoLayout/shared.js';
import { resolveGridLayout as resolveGrid } from './gridLayout.js';
import { layoutModel as layoutDrawing } from './layout.js';
import { compileLayoutHints as compileHints, validateLayoutHints as validateHints } from './layoutHints.js';

// Pure presentation primitives used by existing document inspectors and export tools.
export * from './nativePresentation.js';
export * from './presentation.js';
export {
  cardTemplate,
  contextualCardTemplate,
  currentCardTemplate,
  modelCardTemplate,
  savedCardTemplate,
  supportedCardPresentation,
} from './cards/template.js';
export * from './cards/geometry.js';
export { requiredTitleCardWidth, resolveTitleFirstWidth } from './cards/titleFirstWidth.js';
export * from './cards/labels.js';
export * from './cards/text.js';
export * from './cards/glyphs.js';
export * from './archimatePresentation.js';
export * from './gridLayout.js';
export * from './layoutHints.js';
export * from './profiles.js';
export * from './layout.js';
export { defaultInitiators, EDGE_LABEL_TYPOGRAPHY } from './autoLayout/shared.js';
export { E2 } from './cards/templates/e2.js';
export { C4_2B } from './cards/templates/c4-2b.js';
export { COMPACT_B } from './cards/templates/compact-b.js';
export { C4_REFERENCE } from './cards/templates/c4-reference.js';
export { EDITORIAL } from './cards/templates/editorial.js';
export { EDITORIAL_V3 } from './cards/templates/editorial-v3.js';
export { EDITORIAL_V2 } from './cards/templates/editorial-v2.js';
export { ARCHIMATE } from './cards/templates/archimate.js';
export { LEGACY } from './cards/templates/legacy.js';

// Public callers own a fresh budget. These are the same implementations
// used by the scene builder, with its internal budget arguments omitted.
// The migration namespace accepts structural visual records (scene contract).
// Document consumers provide only the fields needed by the active layout.
export const resolveGridLayout = resolveGrid as (
  model: object, sizes: Parameters<typeof resolveGrid>[1], _internalOptions?: never
) => ReturnType<typeof resolveGrid>;

export const layoutModel = layoutDrawing as (
  model: object, engines?: LayoutRuntime, options?: { legacy?: boolean; template?: object }
) => ReturnType<typeof layoutDrawing>;

export const toLayoutRequest: (
  model: Parameters<typeof createLayoutRequest>[0], sizes: Parameters<typeof createLayoutRequest>[1], _internalBudget?: never
) => ReturnType<typeof createLayoutRequest> = createLayoutRequest;

export const autoLayout: (
  model: Parameters<typeof runAutoLayout>[0], sizes: Parameters<typeof runAutoLayout>[1], runtime: LayoutRuntime | undefined, _internalBudget?: never
) => ReturnType<typeof runAutoLayout> = runAutoLayout;

export const compileLayoutHints: (
  model: Parameters<typeof compileHints>[0], _internalBudget?: never
) => ReturnType<typeof compileHints> = compileHints;

export const validateLayoutHints: (
  options: Omit<Parameters<typeof validateHints>[0], 'budget'>
) => ReturnType<typeof validateHints> = validateHints;
