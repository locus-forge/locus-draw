import { C4_MODERN_V2, EDITORIAL_V4, EDITORIAL_V5 } from './templates/title-first.js';
import { C4_MODERN } from './templates/c4-modern.js';
import type { CardWidthPolicy, NodeSize } from '../../source/types.js';
import type { DrawingModel, DrawProfile } from '../../scene/types.js';
import { isDiagramPresentationProfile, isEditorialTitleFirstProfile, isRoleCardProfile, isTitleFirstProfile } from '../profiles.js';
import { SCENARIO_PROFILE } from '../../presentation/profiles.js';
import { ARCHIMATE } from './templates/archimate.js';
import { COMPACT_B } from './templates/compact-b.js';
import { C4_2B } from './templates/c4-2b.js';
import { E2 } from './templates/e2.js';
import { LEGACY } from './templates/legacy.js';
import { C4_REFERENCE } from './templates/c4-reference.js';
import { EDITORIAL } from './templates/editorial.js';
import { EDITORIAL_V2, SAVED_NARROW_EDITORIAL_CARD } from './templates/editorial-v2.js';
import { EDITORIAL_V3 } from './templates/editorial-v3.js';
import { TASK_CARD } from './templates/task-card.js';

type Context = {
  handwritten?: boolean;
  savedLegacyBullets?: boolean;
  accentId?: string;
  nodeAppearance?: NonNullable<DrawingModel['layout']['presentation']>['nodeAppearance'];
  nodeTones?: Record<string, import('../../source/profiles.js').EditorialTone>;
  nodeSizes?: Record<string, NodeSize>;
  nodeWidths?: Record<string, number>;
  cardWidthPolicy?: CardWidthPolicy;
  hideComponentType?: boolean;
};
type ScenarioCard = Omit<typeof COMPACT_B, 'id'> & { id: typeof SCENARIO_PROFILE };
export type CardTemplate = (typeof ARCHIMATE | typeof LEGACY | typeof E2 | typeof C4_2B
  | typeof COMPACT_B | typeof C4_REFERENCE | typeof EDITORIAL | typeof EDITORIAL_V2 | typeof EDITORIAL_V3 | typeof C4_MODERN | typeof C4_MODERN_V2 | typeof EDITORIAL_V4 | typeof EDITORIAL_V5
  | typeof TASK_CARD | ScenarioCard) & Context;
export type DiagramTemplate = Extract<CardTemplate, { id: typeof C4_REFERENCE.id | typeof EDITORIAL.id | typeof EDITORIAL_V2.id | typeof EDITORIAL_V3.id | typeof C4_MODERN_V2.id | typeof EDITORIAL_V4.id | typeof EDITORIAL_V5.id | typeof C4_MODERN.id | typeof TASK_CARD.id }>;
export type RoleCardTemplate = Extract<CardTemplate, { id: typeof EDITORIAL_V3.id | typeof C4_MODERN_V2.id | typeof EDITORIAL_V4.id | typeof EDITORIAL_V5.id | typeof C4_MODERN.id }>;
export type TitleFirstTemplate = Extract<RoleCardTemplate, { id: typeof C4_MODERN_V2.id | typeof EDITORIAL_V4.id | typeof EDITORIAL_V5.id }>;
export const isEditorialTitleFirstTemplate = (template: CardTemplate): template is Extract<TitleFirstTemplate,
  { id: typeof EDITORIAL_V4.id | typeof EDITORIAL_V5.id }> => isEditorialTitleFirstProfile(template.id);
export const isTitleFirstTemplate = (template: CardTemplate): template is TitleFirstTemplate => isTitleFirstProfile(template.id);
export const isRoleCardTemplate = (template: CardTemplate): template is RoleCardTemplate => isRoleCardProfile(template.id);
export const isDiagramCardTemplate = (template: CardTemplate): template is DiagramTemplate => isDiagramPresentationProfile(template.id);
export type CardOptions = { template?: CardTemplate; legacy?: boolean; guideLanguage?: string };

export const currentCardTemplate = () => C4_2B;
export const supportedCardPresentation = (marker: unknown) => marker === undefined || marker === 'e2' || marker === C4_2B.id || marker === COMPACT_B.id || marker === SCENARIO_PROFILE || marker === ARCHIMATE.id || marker === C4_REFERENCE.id || marker === EDITORIAL.id || marker === EDITORIAL_V2.id || marker === EDITORIAL_V3.id || marker === C4_MODERN_V2.id || marker === EDITORIAL_V4.id || marker === EDITORIAL_V5.id || marker === C4_MODERN.id || marker === TASK_CARD.id;
export function savedCardTemplate(marker: unknown): CardTemplate {
  if (marker === ARCHIMATE.id) return ARCHIMATE;
  if (marker === undefined) return LEGACY;
  if (marker === 'e2') return E2;
  if (marker === C4_2B.id) return C4_2B;
  if (marker === COMPACT_B.id) return COMPACT_B;
  if (marker === C4_REFERENCE.id) return C4_REFERENCE;
  if (marker === EDITORIAL.id) return EDITORIAL;
  if (marker === C4_MODERN_V2.id) return C4_MODERN_V2;
  if (marker === EDITORIAL_V4.id) return EDITORIAL_V4;
  if (marker === EDITORIAL_V5.id) return EDITORIAL_V5;
  if (marker === C4_MODERN.id) return C4_MODERN;
  if (marker === EDITORIAL_V3.id) return EDITORIAL_V3;
  if (marker === EDITORIAL_V2.id) return EDITORIAL_V2;
  if (marker === TASK_CARD.id) return TASK_CARD;
  if (marker === SCENARIO_PROFILE) return { ...COMPACT_B, id: SCENARIO_PROFILE };
  throw new Error(`Unsupported native card presentation: ${String(marker)}`);
}
export function cardTemplate<T extends object>(options: { template: T; legacy?: boolean }): T;
export function cardTemplate(options?: CardOptions): CardTemplate;
export function cardTemplate(options?: { template?: object; legacy?: boolean }): object;
export function cardTemplate({ template, legacy = false }: { template?: object; legacy?: boolean } = {}) {
  return template ?? (legacy ? LEGACY : currentCardTemplate());
}

type TemplateContext = Pick<DrawingModel, 'nodes' | 'handwritten' | 'layout' | 'savedNarrowEditorial' | 'savedLegacyBullets'>;
/** A projection can filter out the last styled node. Its empty catalog inherits the profile. */
export function activeNodeAppearance(catalog: Context['nodeAppearance']) {
  for (const id in catalog) if (Object.hasOwn(catalog, id)) return catalog;
  return undefined;
}
/** One visibility policy for generation, saved admission and the visible key. */
export function contextualCardTemplate(model: TemplateContext, template: CardTemplate): CardTemplate {
  if (!model) return template;
  if (template.id === EDITORIAL_V2.id && model.savedNarrowEditorial) {
    template = { ...template, card: SAVED_NARROW_EDITORIAL_CARD, person: SAVED_NARROW_EDITORIAL_CARD };
  }
  if (model.handwritten) template = {...template, handwritten: true};
  if (model.savedLegacyBullets) template = {...template, savedLegacyBullets: true};
  if (isDiagramPresentationProfile(template.id)) return {
    ...template,
    nodeTones: model.layout?.presentation?.nodeTones,
    nodeAppearance: activeNodeAppearance(model.layout?.presentation?.nodeAppearance),
    accentId: model.layout?.presentation?.accent,
    nodeSizes: model.layout?.presentation?.nodeSizes,
    nodeWidths: model.layout?.presentation?.nodeWidths,
    cardWidthPolicy: model.layout?.presentation?.cardWidthPolicy,
  };
  if (template.id !== COMPACT_B.id) return template;
  return { ...template, hideComponentType: model.nodes.length > 0
    && model.nodes.every(node => node.technical?.type === 'Component') };
}
export function modelCardTemplate(input: TemplateContext & Pick<DrawingModel, 'presentationProfile'> & { template?: DrawProfile }) {
  return contextualCardTemplate(input, savedCardTemplate(input.template === 'legacy' ? undefined : input.template ?? input.presentationProfile));
}
