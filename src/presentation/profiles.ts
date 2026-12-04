import type { DrawLayoutInput } from '../scene/types.js';

type DiagramPresentationProfile = 'c4-reference-v1' | 'editorial-v1' | 'editorial-v2' | 'editorial-v3' | 'task-card-v1';
type PresentationRoutingModel = { layout?: Pick<DrawLayoutInput, 'presentation'> };
export type RelationPresentation = NonNullable<DrawLayoutInput['presentation']>['relations'][string];

import { C4_REFERENCE_PROFILE, EDITORIAL_PROFILE, EDITORIAL_V2_PROFILE, EDITORIAL_V3_PROFILE, hasEditorialCardOptions, supportsDecision, TASK_CARD_PROFILE, isEditorialPresentationProfile } from '../source/profiles.js';
export { C4_REFERENCE_PROFILE, EDITORIAL_PROFILE, EDITORIAL_V2_PROFILE, EDITORIAL_V3_PROFILE, hasEditorialCardOptions, supportsDecision, TASK_CARD_PROFILE, isEditorialPresentationProfile };
export const ARCHIMATE_PROFILE = 'archimate-application-v1';
export const STRUCTURE_PROFILE = 'compact-b-structure-v1';
export const SCENARIO_PROFILE = 'compact-b-scenario-candidate-v1';
export const DIAGRAM_CARD_PRESENTATION = 'diagram-card-v1';
export const isDecisionNode = (node: { kind?: string } | null | undefined) => node?.kind === 'decision';
export const isDiagramPresentationProfile = (value: unknown): value is DiagramPresentationProfile => value === C4_REFERENCE_PROFILE || value === TASK_CARD_PROFILE || isEditorialPresentationProfile(value);
export const relationPresentation = (input: PresentationRoutingModel, id: string): RelationPresentation => input.layout?.presentation?.relations?.[id] ?? {display:true,line:'solid',colour:'default'};
export const diagramRouting = (input: PresentationRoutingModel) => input.layout?.presentation?.routing ?? 'orthogonal';
export const BUILD_FIT = Object.freeze({viewport:Object.freeze({width:1898,height:909}),minZoom:0.1,maxZoom:30,paddingFraction:0.94,maxSideDrop:0.2});
