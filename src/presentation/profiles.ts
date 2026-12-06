import type { DrawLayoutInput } from '../scene/types.js';

type DiagramPresentationProfile = 'c4-reference-v1' | 'editorial-v1' | 'editorial-v2' | 'editorial-v3' | 'editorial-v4' | 'editorial-v5' | 'c4-modern-v2' | 'c4-modern-v1' | 'task-card-v1';
type PresentationRoutingModel = { layout?: Pick<DrawLayoutInput, 'presentation'> };
export type RelationPresentation = NonNullable<DrawLayoutInput['presentation']>['relations'][string];

import { C4_REFERENCE_PROFILE, EDITORIAL_PROFILE, EDITORIAL_V2_PROFILE, EDITORIAL_V3_PROFILE, C4_MODERN_PROFILE, C4_MODERN_V2_PROFILE, EDITORIAL_V4_PROFILE, isModernProfile, isTitleFirstProfile, isRoleCardProfile, hasEditorialCardOptions, supportsCardTone, supportsDecision, TASK_CARD_PROFILE, isEditorialPresentationProfile } from '../source/profiles.js';
export { C4_REFERENCE_PROFILE, EDITORIAL_PROFILE, EDITORIAL_V2_PROFILE, EDITORIAL_V3_PROFILE, C4_MODERN_PROFILE, C4_MODERN_V2_PROFILE, EDITORIAL_V4_PROFILE, isModernProfile, isTitleFirstProfile, isRoleCardProfile, hasEditorialCardOptions, supportsCardTone, supportsDecision, TASK_CARD_PROFILE, isEditorialPresentationProfile };
export {
  EDITORIAL_V5_PROFILE, isEditorialTitleFirstProfile, supportsCardWidthControl,
  NODE_WIDTH_MIN, NODE_WIDTH_MAX, FIT_TITLE_MIN_CAP, FIT_TITLE_MAX_CAP,
  FIT_TITLE_WIDTH_STEPS, DEFAULT_FIT_TITLE_MAX_WIDTH, DEFAULT_HEXAGON_FIT_TITLE_MAX_WIDTH,
} from '../source/profiles.js';
export type { CardWidthPolicy } from '../source/types.js';
export const ARCHIMATE_PROFILE = 'archimate-application-v1';
export const STRUCTURE_PROFILE = 'compact-b-structure-v1';
export const SCENARIO_PROFILE = 'compact-b-scenario-candidate-v1';
export const DIAGRAM_CARD_PRESENTATION = 'diagram-card-v1';
export const isDecisionNode = (node: { kind?: string } | null | undefined) => node?.kind === 'decision';
export const isDiagramPresentationProfile = (value: unknown): value is DiagramPresentationProfile => isModernProfile(value) || value === C4_REFERENCE_PROFILE || value === TASK_CARD_PROFILE || isEditorialPresentationProfile(value);
export const relationPresentation = (input: PresentationRoutingModel, id: string): RelationPresentation => input.layout?.presentation?.relations?.[id] ?? {display:true,line:'solid',colour:'default'};
export const diagramRouting = (input: PresentationRoutingModel) => input.layout?.presentation?.routing ?? 'curved';
export function pageBackground(profile: unknown) {
  return isModernProfile(profile) ? '#FBF8F2' : isEditorialPresentationProfile(profile) ? '#F5F5F5' : '#ffffff';
}

/** Authored choices resolve identically in the router, the scene, and both keys. */
export function diagramEdgeStyle(model: PresentationRoutingModel & { presentationProfile?: string }, id: string) {
  const { colour, line } = relationPresentation(model, id);
  const modern = isModernProfile(model.presentationProfile);
  const reference = model.presentationProfile === C4_REFERENCE_PROFILE;
  const primary = modern && colour === 'accent' && line === 'solid';
  const support = modern && colour === 'muted' && line === 'dashed';
  const palette = reference
    ? { default: '#52647A', api: '#2E5AA8', accent: '#BF4520', muted: '#97A4B2' }
    : { default: '#4F5D75', api: '#2E5AA8', accent: '#BF4520', muted: '#A9AAAE' };
  return { strokeColor: primary ? '#005E55' : support ? '#52616F' : palette[colour],
    strokeWidth: primary ? 3.6 : support ? 1.7 : reference ? 1.4 : 1.2, strokeStyle: line,
    startArrowhead: null, endArrowhead: support ? 'arrow' as const : 'triangle' as const };
}
// Earlier profiles retain their historical centerline clearance policy.
export function routePaint(model: PresentationRoutingModel & { presentationProfile?: string }, id: string) {
  return isModernProfile(model.presentationProfile) ? diagramEdgeStyle(model, id) : undefined;
}
export const BUILD_FIT = Object.freeze({viewport:Object.freeze({width:1898,height:909}),minZoom:0.1,maxZoom:30,paddingFraction:0.94,maxSideDrop:0.2});
