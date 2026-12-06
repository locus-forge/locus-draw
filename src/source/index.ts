export { supportsNodeAppearance, type NodeAppearance, type NodeShape } from './nodeAppearance.js';
export type * from './types.js';
export {
  EDITORIAL_V5_PROFILE, isEditorialTitleFirstProfile, supportsCardWidthControl,
  NODE_WIDTH_MIN, NODE_WIDTH_MAX, FIT_TITLE_MIN_CAP, FIT_TITLE_MAX_CAP,
  FIT_TITLE_WIDTH_STEPS, DEFAULT_FIT_TITLE_MAX_WIDTH, DEFAULT_HEXAGON_FIT_TITLE_MAX_WIDTH,
} from './profiles.js';

export { readingTreeProblem, type ReadingTree } from './readingTree.js';
export { DrawSourceError } from './errors.js';
export { EDITORIAL_TONES, type EditorialTone, C4_REFERENCE_PROFILE, EDITORIAL_PROFILE, EDITORIAL_V2_PROFILE, EDITORIAL_V3_PROFILE, C4_MODERN_PROFILE, C4_MODERN_V2_PROFILE, EDITORIAL_V4_PROFILE, isModernProfile, isTitleFirstProfile, isRoleCardProfile, hasEditorialCardOptions, supportsCardTone, supportsDecision, TASK_CARD_PROFILE, cardSizesForProfile, isEditorialPresentationProfile } from './profiles.js';
export { parseDiagramSourceText, validateDiagramSource, REGISTERED_SOURCE_PRESENTATION_PROFILES } from './diagramSource.js';
export { parsePlantumlSource } from './plantumlSource.js';
export { printPlantumlSource, printPlantumlPreview } from './printPlantumlSource.js';
export { locatePlantumlDiagnostics } from './plantumlSyntax.js';
export { citationDiagnostics } from './citations.js';
export { parseRelationshipBody } from './relationshipBody.js';
export { SOURCE_JSON_LIMITS, copyJson, duplicateJsonKeys, isPlainText, isMarkdownText, isPortablePath, isReservedKey, pointer } from './safety.js';
export { toDrawing } from './toDrawing.js';
export { RELATION_SHAPES, effectiveRelationShape } from './relationShapes.js';
export { buildWithDefaultRouting, canRetryDefaultRouting } from './defaultRouting.js';
