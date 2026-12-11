import {
  buildC4DiagramSpec,
  validateC4DiagramSpec,
} from "./c4.js";
import type {
  DiagramBuildMetadata,
  DiagramContainerSpec,
  DiagramRelationshipSpec,
  DiagramSpec,
  DiagramSpecBuildResult,
  DiagramSpecValidationResult,
  DiagramSystemSpec,
  NormalizedDiagramSpec,
} from "./c4.js";
import {
  buildSequenceDiagramSpec,
  validateSequenceDiagramSpec,
} from "./sequence.js";
import {
  buildSwimlaneDiagramSpec,
  validateSwimlaneDiagramSpec,
} from "./swimlane.js";
import type {
  NormalizedSwimlaneActivitySpec,
  NormalizedSwimlaneFlowSpec,
  SwimlaneActivitySpec,
  SwimlaneActivityType,
  SwimlaneDiagramBuildMetadata,
  SwimlaneDiagramBuildResult,
  SwimlaneDiagramValidationResult,
  SwimlaneFlowSpec,
  SwimlaneLaneSpec,
  SwimlaneTransitionSpec,
} from "./swimlane.js";
import type {
  NormalizedSequenceInteractionSpec,
  SequenceDiagramBuildMetadata,
  SequenceDiagramBuildResult,
  SequenceDiagramValidationResult,
  SequenceInteractionSpec,
  SequenceMessageKind,
  SequenceMessageSpec,
  SequenceNoteSpec,
  SequenceParticipantSpec,
  SequencePhaseSpec,
} from "./sequence.js";
import { buildHeatmap, validateHeatmap, type HeatmapSpec, type NormalizedHeatmapSpec } from "./heatmap.js";
import { isPlainObject } from "../schema.js";
import { buildBandFlowSpec, validateBandFlowSpec } from "./band/index.js";
import type {
  BandDiagramBuildResult,
  BandDiagramValidationResult,
  BandFlowSpec,
} from "./band/index.js";
import type {
  DiagramDiagnostic,
  DiagramDiagnosticCode,
  DiagramSpecOptions,
} from "../schema.js";

export type {
  SemanticPaletteName,
  SemanticStatus,
} from "../palette.js";
export type {
  DiagramBuildMetadata,
  DiagramContainerSpec,
  DiagramDiagnostic,
  DiagramDiagnosticCode,
  DiagramRelationshipSpec,
  DiagramSpec,
  DiagramSpecBuildResult,
  DiagramSpecOptions,
  DiagramSpecValidationResult,
  DiagramSystemSpec,
  NormalizedDiagramSpec,
  NormalizedSequenceInteractionSpec,
  SequenceDiagramBuildMetadata,
  SequenceDiagramBuildResult,
  SequenceDiagramValidationResult,
  SequenceInteractionSpec,
  SequenceMessageKind,
  SequenceMessageSpec,
  SequenceNoteSpec,
  SequenceParticipantSpec,
  SequencePhaseSpec,
  NormalizedSwimlaneActivitySpec,
  NormalizedSwimlaneFlowSpec,
  SwimlaneActivitySpec,
  SwimlaneActivityType,
  SwimlaneDiagramBuildMetadata,
  SwimlaneDiagramBuildResult,
  SwimlaneDiagramValidationResult,
  SwimlaneFlowSpec,
  SwimlaneLaneSpec,
  SwimlaneTransitionSpec,
};

export type SemanticDiagramSpec =
  | DiagramSpec
  | SequenceInteractionSpec
  | SwimlaneFlowSpec
  | BandFlowSpec
  | HeatmapSpec;

export type NormalizedSemanticDiagramSpec =
  | NormalizedDiagramSpec
  | NormalizedSequenceInteractionSpec
  | NormalizedSwimlaneFlowSpec
  | NormalizedHeatmapSpec;

export type SemanticDiagramValidationResult =
  | DiagramSpecValidationResult
  | SequenceDiagramValidationResult
  | SwimlaneDiagramValidationResult
  | BandDiagramValidationResult
  | ReturnType<typeof validateHeatmap>;

export type SemanticDiagramBuildResult =
  | DiagramSpecBuildResult
  | SequenceDiagramBuildResult
  | SwimlaneDiagramBuildResult
  | BandDiagramBuildResult
  | ReturnType<typeof buildHeatmap>;

export function validateDiagramSpec(
  value: DiagramSpec,
  options?: DiagramSpecOptions,
): DiagramSpecValidationResult;
export function validateDiagramSpec(
  value: SequenceInteractionSpec,
  options?: DiagramSpecOptions,
): SequenceDiagramValidationResult;
export function validateDiagramSpec(
  value: SwimlaneFlowSpec,
  options?: DiagramSpecOptions,
): SwimlaneDiagramValidationResult;
export function validateDiagramSpec(
  value: BandFlowSpec,
  options?: DiagramSpecOptions,
): BandDiagramValidationResult;
export function validateDiagramSpec<T extends HeatmapSpec>(
  value: T,
  options?: DiagramSpecOptions,
): ReturnType<typeof validateHeatmap>;
export function validateDiagramSpec(
  value: unknown,
  options?: DiagramSpecOptions,
): SemanticDiagramValidationResult;
export function validateDiagramSpec(
  value: unknown,
  options: DiagramSpecOptions = {},
): SemanticDiagramValidationResult {
  if (isPlainObject(value) && value.template === "chart.heatmap") return validateHeatmap(value, options);
  if (isSequenceInteraction(value)) {
    return validateSequenceDiagramSpec(value, options);
  }
  if (isBandFlow(value)) {
    return validateBandFlowSpec(value, options);
  }
  return isSwimlaneFlow(value)
    ? validateSwimlaneDiagramSpec(value, options)
    : validateC4DiagramSpec(value, options);
}

export function buildDiagramSpec(
  value: DiagramSpec,
  options?: DiagramSpecOptions,
): DiagramSpecBuildResult;
export function buildDiagramSpec(
  value: SequenceInteractionSpec,
  options?: DiagramSpecOptions,
): SequenceDiagramBuildResult;
export function buildDiagramSpec(
  value: SwimlaneFlowSpec,
  options?: DiagramSpecOptions,
): SwimlaneDiagramBuildResult;
export function buildDiagramSpec(
  value: BandFlowSpec,
  options?: DiagramSpecOptions,
): BandDiagramBuildResult;
export function buildDiagramSpec<T extends HeatmapSpec>(
  value: T,
  options?: DiagramSpecOptions,
): ReturnType<typeof buildHeatmap>;
export function buildDiagramSpec(
  value: unknown,
  options?: DiagramSpecOptions,
): SemanticDiagramBuildResult;
export function buildDiagramSpec(
  value: unknown,
  options: DiagramSpecOptions = {},
): SemanticDiagramBuildResult {
  if (isPlainObject(value) && value.template === "chart.heatmap") return buildHeatmap(value, options);
  if (isSequenceInteraction(value)) {
    return buildSequenceDiagramSpec(value, options);
  }
  if (isBandFlow(value)) {
    return buildBandFlowSpec(value, options);
  }
  return isSwimlaneFlow(value)
    ? buildSwimlaneDiagramSpec(value, options)
    : buildC4DiagramSpec(value, options);
}

function isSequenceInteraction(value: unknown): value is Record<string, unknown> {
  return isPlainObject(value) && value.template === "sequence.interaction";
}

function isSwimlaneFlow(value: unknown): value is Record<string, unknown> {
  return isPlainObject(value) && value.template === "flow.swimlane";
}

function isBandFlow(value: unknown): value is Record<string, unknown> {
  return isPlainObject(value) && value.template === "flow.band";
}
