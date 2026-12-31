import type { ColorRole } from "../colors.js";
import { applyCardRoleMeta, mergeElementMeta } from "../htmlMeta.js";
import { EXCALIFONT, Scene } from "../scene.js";
import { FittedText, fitText, measureText, textWidth } from "../text.js";
import { renderedTextWidth } from "../../presentation/cards/text.js";
import {
  Bounds,
  ElementLike,
  PointTuple,
  elementBounds,
} from "../bounds.js";
import { estimateFittedSvgFrame } from "../quality.js";
import { PlacedNodeCard, nodeCard } from "../node.js";
import {
  readSemanticPaletteName,
  readSemanticStatus,
  resolveSemanticPalette,
  semanticStatusColor,
  withSemanticStatus,
} from "../palette.js";
import type {
  SemanticPaletteName,
  SemanticStatus,
} from "../palette.js";
import {
  DiagramDiagnostic,
  DiagramSpecOptions,
  error,
  hasOwn,
  isPlainObject,
  registerId,
  rejectUnknownFields,
  requiredId,
  requiredString,
  validateSeed,
} from "../schema.js";
import {
  DiagramBlock,
  DiagramEdge,
  ValidationIssue,
  ValidationResult,
  validateDiagram,
} from "../validate.js";
import { activitySpans, compactArrowPoints } from "./sequenceMarkers.js";

export type SequenceMessageKind = "call" | "return" | "async";

// Unspecified metrics keep the original layout for saved specifications.
type ClassicMetrics = "helvetica" | "handwritten";

interface SequenceLegendEntry {
  readonly label: "Call" | "Return";
  readonly dashed: boolean;
  readonly color: "primary" | "neutral";
}

export interface SequenceParticipantSpec {
  id: string;
  name: string;
  status?: SemanticStatus;
}

export interface SequenceMessageSpec {
  id: string;
  from: string;
  to: string;
  label: string;
  /** Defaults to a call. An asynchronous send requires classic presentation. */
  kind?: SequenceMessageKind;
  status?: SemanticStatus;
}

export interface SequenceNoteSpec {
  id: string;
  message: string;
  text: string;
}

export interface SequencePhaseSpec {
  id: string;
  beforeMessage: string;
  label: string;
}

export interface SequenceInteractionSpec {
  template: "sequence.interaction";
  /** Compact lifelines and distinct tips. Omit to rebuild the original presentation. */
  presentation?: "classic";
  title: string;
  palette?: SemanticPaletteName;
  participants: SequenceParticipantSpec[];
  messages: SequenceMessageSpec[];
  notes?: SequenceNoteSpec[];
  phases?: SequencePhaseSpec[];
}

export interface NormalizedSequenceMessageSpec {
  id: string;
  from: string;
  to: string;
  label: string;
  kind: SequenceMessageKind;
  status?: SemanticStatus;
}

export interface NormalizedSequenceInteractionSpec {
  template: "sequence.interaction";
  presentation?: "classic";
  title: string;
  palette?: SemanticPaletteName;
  participants: SequenceParticipantSpec[];
  messages: NormalizedSequenceMessageSpec[];
  notes: SequenceNoteSpec[];
  phases?: SequencePhaseSpec[];
}

export type SequenceDiagramValidationResult =
  | {
      ok: true;
      value: NormalizedSequenceInteractionSpec;
      diagnostics: DiagramDiagnostic[];
    }
  | { ok: false; diagnostics: DiagramDiagnostic[] };

export interface SequenceDiagramBuildMetadata {
  template: "sequence.interaction";
  presentation?: "classic";
  palette?: SemanticPaletteName;
  participants: Array<{
    id: string;
    name: string;
    status?: SemanticStatus;
    path: string;
    elementIds: string[];
    bounds: Bounds;
    lifeline: {
      elementId: string;
      points: PointTuple[];
    };
  }>;
  messages: Array<{
    id: string;
    from: string;
    to: string;
    label: string;
    kind: SequenceMessageKind;
    status?: SemanticStatus;
    path: string;
    elementIds: string[];
    points: PointTuple[];
    labelBounds: Bounds;
  }>;
  notes: Array<{
    id: string;
    message: string;
    text: string;
    path: string;
    elementIds: string[];
    bounds: Bounds;
    leaderPoints: PointTuple[];
  }>;
  phases?: Array<{
    id: string;
    beforeMessage: string;
    label: string;
    path: string;
    elementIds: string[];
    bounds: Bounds;
    dividerPoints: PointTuple[];
  }>;
}

export type SequenceDiagramBuildResult =
  | {
      ok: true;
      scene: Scene;
      metadata: SequenceDiagramBuildMetadata;
      geometry: ValidationResult;
      diagnostics: DiagramDiagnostic[];
    }
  | {
      ok: false;
      diagnostics: DiagramDiagnostic[];
      geometry?: ValidationResult;
    };

interface PhasePlan {
  fitted: FittedText;
  x: number;
  y: number;
  width: number;
  height: number;
  textWidth: number;
  dividerPoints: PointTuple[];
}

interface MessagePlan {
  label: FittedText;
  labelX: number;
  labelY: number;
  labelWidth: number;
  labelAlign: "center" | "left";
  arrowY: number;
  points: PointTuple[];
  phase?: PhasePlan;
  note?: NotePlan;
  rowBottom: number;
}

interface NotePlan {
  fitted: FittedText;
  x: number;
  y: number;
  width: number;
  height: number;
  leaderPoints: PointTuple[];
}

interface TitlePlan {
  fitted: FittedText;
  width: number;
}

interface RenderedSequence {
  participantBlocks: DiagramBlock[];
  noteBlocks: DiagramBlock[];
  phaseBlocks: DiagramBlock[];
  edges: DiagramEdge[];
  messageLabelElements: ElementLike[];
  noteTextElements: ElementLike[];
  metadata: SequenceDiagramBuildMetadata;
}

type SemanticPalette = ReturnType<typeof resolveSemanticPalette>;

const ROOT_FIELDS = ["template", "title", "presentation", "palette", "participants", "messages", "notes", "phases"] as const;
const PARTICIPANT_FIELDS = ["id", "name", "status"] as const;
const MESSAGE_FIELDS = ["id", "from", "to", "label", "kind", "status"] as const;
const NOTE_FIELDS = ["id", "message", "text"] as const;
const PHASE_FIELDS = ["id", "beforeMessage", "label"] as const;

const MAX_MESSAGES = 18;
const MAX_NOTES = 12;
const MAX_PHASES = 8;
/** Standard desktop display width for evaluating sequence message/note readability. */
const READABILITY_TARGET_DISPLAY_WIDTH = 1280;
/** Minimum effective px size for message/note text before warning on readability scale. */
const READABILITY_FLOOR_PX = 9.5;

const STRING_LIMITS = {
  title: 80,
  participantName: 60,
  messageLabel: 100,
  noteText: 160,
  phaseLabel: 60,
} as const;

const TITLE_X = 64;
const TITLE_Y = 40;
const TITLE_SIZE = 26;
const TITLE_MIN_SIZE = 18;
const TITLE_WIDTH_STEP = 20;
const HEADER_TOP = 112;
const MIN_HEADER_WIDTH = 280;
const HEADER_WIDTH_STEP = 20;
const HEADER_PADDING = 16;
const HEADER_TITLE_SIZE = 17;
const HEADER_TITLE_MIN_SIZE = 13;
const HEADER_GAP = 80;
const LIFELINE_START_GAP = 24;
const LIFELINE_INTERVAL_STEP = 20;
const LABEL_SIDE_INSET = 24;
const CLASSIC_LABEL_INSET = 16;
const LABEL_SIZE = 13;
const CLASSIC_LABEL_SIZE = 15;
const LABEL_MIN_SIZE = 11;
const LABEL_ARROW_GAP = 10;
const EVENT_GAP = 44;
const SELF_LOOP_WIDTH = 56;
const SELF_LOOP_HEIGHT = 28;
const SELF_LABEL_LEFT_INSET = 12;
const SELF_NOTE_RAIL_GAP = 40;
const PHASE_LABEL_SIZE = 12;
const PHASE_LABEL_MIN_SIZE = 10;
const PHASE_PILL_PADDING_X = 12;
const PHASE_PILL_PADDING_Y = 5;
const PHASE_DIVIDER_GAP = 22;
const NOTE_WIDTH = 320;
const NOTE_PADDING = 14;
const NOTE_RAIL_GAP = 96;
const NOTE_ALIGN_OFFSET = 18;
const LIFELINE_END_GAP = 32;
const LEGEND_LINE_WIDTH = 28;
const LEGEND_LABEL_GAP = 8;
const LEGEND_ITEM_GAP = 28;
const LEGEND_PADDING_Y = 8;
const LEGEND_TEXT_SIZE = 12;
const SEQUENCE_LEGEND_ENTRIES: readonly SequenceLegendEntry[] = Object.freeze([
  Object.freeze({ label: "Call", dashed: false, color: "primary" }),
  Object.freeze({ label: "Return", dashed: true, color: "neutral" }),
]);

export function validateSequenceDiagramSpec(
  value: unknown,
  options: DiagramSpecOptions = {},
): SequenceDiagramValidationResult {
  const diagnostics: DiagramDiagnostic[] = [];
  if (!isPlainObject(value)) {
    diagnostics.push(error("INVALID_DOCUMENT", "$", "diagram spec must be a plain object"));
    validateSeed(options.seed, diagnostics);
    return { ok: false, diagnostics };
  }

  const title = requiredSingleLineString(
    value,
    "title",
    "$.title",
    STRING_LIMITS.title,
    diagnostics,
  );
  const palette = readSemanticPaletteName(value, "$.palette", diagnostics);
  if (hasOwn(value, "presentation") && value.presentation !== "classic") {
    diagnostics.push(error("INVALID_STRING", "$.presentation", "presentation must be 'classic' when provided"));
  }
  const ids = new Map<string, string>();
  const participants = validateParticipants(value, ids, diagnostics);
  const messages = validateMessages(value, participants ?? [], ids, diagnostics);
  const notes = validateNotes(value, messages ?? [], ids, diagnostics);
  const phases = validatePhases(value, messages ?? [], ids, diagnostics);
  rejectUnknownFields(value, ROOT_FIELDS, "$", diagnostics);
  validateSeed(options.seed, diagnostics);

  if (
    diagnostics.some((diagnostic) => diagnostic.severity === "error")
    || !title
    || !participants
    || !messages
    || !notes
    || phases === null
  ) {
    return { ok: false, diagnostics };
  }

  return {
    ok: true,
    value: {
      template: "sequence.interaction",
      title,
      ...(value.presentation === "classic" ? { presentation: value.presentation } : {}),
      ...(palette ? { palette } : {}),
      participants,
      messages,
      notes,
      ...(phases !== undefined ? { phases } : {}),
    },
    diagnostics,
  };
}

export function buildSequenceDiagramSpec(
  value: unknown,
  options: DiagramSpecOptions = {},
): SequenceDiagramBuildResult {
  const validation = validateSequenceDiagramSpec(value, options);
  if (!validation.ok) {
    return validation;
  }

  const scene = new Scene({
    style: options.style,
    seed: options.seed ?? 42,
    assetRegistry: null,
  });
  const palette = resolveSemanticPalette(validation.value.palette);
  const rendered = renderSequence(scene, validation.value, palette);
  const geometry = validateDiagram({
    blocks: [
      ...rendered.participantBlocks,
      ...rendered.noteBlocks,
      ...rendered.phaseBlocks,
    ],
    edges: rendered.edges,
    gap: 20,
    tolerateEdgeLabelOverlap: true,
  });
  const geometryDiagnostics = geometry.issues.map((issue) =>
    geometryDiagnostic(issue, validation.value)
  );
  const diagnostics = [...validation.diagnostics, ...geometryDiagnostics];
  if (!geometry.ok) {
    return { ok: false, diagnostics, geometry };
  }
  diagnostics.push(
    ...sequenceReadabilityDiagnostics(
      scene,
      rendered.messageLabelElements,
      rendered.noteTextElements,
    ),
  );

  return {
    ok: true,
    scene,
    metadata: rendered.metadata,
    geometry,
    diagnostics,
  };
}

function validateParticipants(
  root: Record<string, unknown>,
  ids: Map<string, string>,
  diagnostics: DiagramDiagnostic[],
): SequenceParticipantSpec[] | null {
  const path = "$.participants";
  if (!hasOwn(root, "participants")) {
    diagnostics.push(error("MISSING_FIELD", path, "required field 'participants' is missing"));
    return null;
  }
  if (!Array.isArray(root.participants)) {
    diagnostics.push(error("INVALID_DOCUMENT", path, "participants must be an array"));
    return null;
  }
  if (root.participants.length < 2 || root.participants.length > 6) {
    diagnostics.push(error(
      "INVALID_PARTICIPANT_COUNT",
      path,
      "participants must contain between 2 and 6 entries",
    ));
  }

  const participants: SequenceParticipantSpec[] = [];
  let complete = true;
  for (const [index, rawParticipant] of root.participants.entries()) {
    const participantPath = `${path}[${index}]`;
    if (!isPlainObject(rawParticipant)) {
      diagnostics.push(error(
        "INVALID_DOCUMENT",
        participantPath,
        "participant must be a plain object",
      ));
      complete = false;
      continue;
    }
    const id = requiredId(
      rawParticipant,
      "id",
      `${participantPath}.id`,
      diagnostics,
    );
    if (id) {
      registerId(id, `${participantPath}.id`, ids, diagnostics);
    }
    const name = requiredSingleLineString(
      rawParticipant,
      "name",
      `${participantPath}.name`,
      STRING_LIMITS.participantName,
      diagnostics,
    );
    const status = readSemanticStatus(
      rawParticipant,
      `${participantPath}.status`,
      diagnostics,
    );
    rejectUnknownFields(rawParticipant, PARTICIPANT_FIELDS, participantPath, diagnostics);
    if (!id || !name || (hasOwn(rawParticipant, "status") && !status)) {
      complete = false;
      continue;
    }
    participants.push({ id, name, ...(status ? { status } : {}) });
  }
  return complete ? participants : null;
}

function validateMessages(
  root: Record<string, unknown>,
  participants: SequenceParticipantSpec[],
  ids: Map<string, string>,
  diagnostics: DiagramDiagnostic[],
): NormalizedSequenceMessageSpec[] | null {
  const path = "$.messages";
  if (!hasOwn(root, "messages")) {
    diagnostics.push(error("MISSING_FIELD", path, "required field 'messages' is missing"));
    return null;
  }
  if (!Array.isArray(root.messages)) {
    diagnostics.push(error("INVALID_DOCUMENT", path, "messages must be an array"));
    return null;
  }
  if (root.messages.length < 1 || root.messages.length > MAX_MESSAGES) {
    diagnostics.push(error(
      "INVALID_MESSAGE_COUNT",
      path,
      `messages must contain between 1 and ${MAX_MESSAGES} entries`,
    ));
  }

  const participantIds = new Set(participants.map((participant) => participant.id));
  const messages: NormalizedSequenceMessageSpec[] = [];
  let complete = true;
  for (const [index, rawMessage] of root.messages.entries()) {
    const messagePath = `${path}[${index}]`;
    if (!isPlainObject(rawMessage)) {
      diagnostics.push(error("INVALID_DOCUMENT", messagePath, "message must be a plain object"));
      complete = false;
      continue;
    }
    const id = requiredId(rawMessage, "id", `${messagePath}.id`, diagnostics);
    if (id) {
      registerId(id, `${messagePath}.id`, ids, diagnostics);
    }
    const from = requiredId(rawMessage, "from", `${messagePath}.from`, diagnostics);
    const to = requiredId(rawMessage, "to", `${messagePath}.to`, diagnostics);
    const label = requiredSingleLineString(
      rawMessage,
      "label",
      `${messagePath}.label`,
      STRING_LIMITS.messageLabel,
      diagnostics,
    );
    const kind = validateMessageKind(rawMessage, messagePath, diagnostics, root.presentation === "classic");
    const status = readSemanticStatus(
      rawMessage,
      `${messagePath}.status`,
      diagnostics,
    );

    if (from && !participantIds.has(from)) {
      diagnostics.push(error(
        "UNKNOWN_PARTICIPANT_ENDPOINT",
        `${messagePath}.from`,
        `message endpoint '${from}' is not a participant id`,
      ));
    }
    if (to && !participantIds.has(to)) {
      diagnostics.push(error(
        "UNKNOWN_PARTICIPANT_ENDPOINT",
        `${messagePath}.to`,
        `message endpoint '${to}' is not a participant id`,
      ));
    }
    rejectUnknownFields(rawMessage, MESSAGE_FIELDS, messagePath, diagnostics);

    if (
      !id
      || !from
      || !to
      || !label
      || !kind
      || (hasOwn(rawMessage, "status") && !status)
    ) {
      complete = false;
      continue;
    }
    messages.push({ id, from, to, label, kind, ...(status ? { status } : {}) });
  }
  return complete ? messages : null;
}

function validateMessageKind(
  value: Record<string, unknown>,
  path: string,
  diagnostics: DiagramDiagnostic[],
  classic: boolean,
): SequenceMessageKind | null {
  if (!hasOwn(value, "kind")) {
    return "call";
  }
  if (value.kind === "async" && classic) return "async";
  if (value.kind !== "call" && value.kind !== "return") {
    diagnostics.push(error(
      "INVALID_MESSAGE_KIND",
      `${path}.kind`,
      classic ? "message kind must be 'call', 'return' or 'async'"
        : "message kind must be 'call' or 'return'. Use presentation 'classic' for 'async'.",
    ));
    return null;
  }
  return value.kind;
}

function requiredSingleLineString(
  value: Record<string, unknown>,
  field: string,
  path: string,
  maxLength: number,
  diagnostics: DiagramDiagnostic[],
): string | null {
  const normalized = requiredString(
    value,
    field,
    path,
    maxLength,
    diagnostics,
  );
  if (normalized && /[\r\n\u2028\u2029]/u.test(normalized)) {
    diagnostics.push(error(
      "INVALID_STRING",
      path,
      `'${field}' must not contain line breaks`,
    ));
    return null;
  }
  return normalized;
}

function validateNotes(
  root: Record<string, unknown>,
  messages: NormalizedSequenceMessageSpec[],
  ids: Map<string, string>,
  diagnostics: DiagramDiagnostic[],
): SequenceNoteSpec[] | null {
  if (!hasOwn(root, "notes")) {
    return [];
  }
  const path = "$.notes";
  if (!Array.isArray(root.notes)) {
    diagnostics.push(error("INVALID_DOCUMENT", path, "notes must be an array"));
    return null;
  }
  if (root.notes.length > MAX_NOTES) {
    diagnostics.push(error(
      "INVALID_NOTE_COUNT",
      path,
      `notes must contain at most ${MAX_NOTES} entries`,
    ));
  }

  const messageIds = new Set(messages.map((message) => message.id));
  const targetedMessages = new Set<string>();
  const notes: SequenceNoteSpec[] = [];
  let complete = true;
  for (const [index, rawNote] of root.notes.entries()) {
    const notePath = `${path}[${index}]`;
    if (!isPlainObject(rawNote)) {
      diagnostics.push(error("INVALID_DOCUMENT", notePath, "note must be a plain object"));
      complete = false;
      continue;
    }
    const id = requiredId(rawNote, "id", `${notePath}.id`, diagnostics);
    if (id) {
      registerId(id, `${notePath}.id`, ids, diagnostics);
    }
    const message = requiredId(rawNote, "message", `${notePath}.message`, diagnostics);
    const text = requiredSingleLineString(
      rawNote,
      "text",
      `${notePath}.text`,
      STRING_LIMITS.noteText,
      diagnostics,
    );
    if (message && !messageIds.has(message)) {
      diagnostics.push(error(
        "UNKNOWN_NOTE_MESSAGE",
        `${notePath}.message`,
        `note message '${message}' is not a message id`,
      ));
    }
    if (message) {
      if (targetedMessages.has(message)) {
        diagnostics.push(error(
          "DUPLICATE_NOTE_MESSAGE",
          `${notePath}.message`,
          `message '${message}' already has a note`,
        ));
      } else {
        targetedMessages.add(message);
      }
    }
    rejectUnknownFields(rawNote, NOTE_FIELDS, notePath, diagnostics);
    if (!id || !message || !text) {
      complete = false;
      continue;
    }
    notes.push({ id, message, text });
  }
  return complete ? notes : null;
}

function validatePhases(
  root: Record<string, unknown>,
  messages: NormalizedSequenceMessageSpec[],
  ids: Map<string, string>,
  diagnostics: DiagramDiagnostic[],
): SequencePhaseSpec[] | undefined | null {
  if (!hasOwn(root, "phases")) {
    return undefined;
  }
  const path = "$.phases";
  if (!Array.isArray(root.phases)) {
    diagnostics.push(error("INVALID_DOCUMENT", path, "phases must be an array"));
    return null;
  }
  if (root.phases.length > MAX_PHASES) {
    diagnostics.push(error(
      "INVALID_PHASE_COUNT",
      path,
      `phases must contain at most ${MAX_PHASES} entries`,
    ));
  }

  const messageIds = new Set(messages.map((message) => message.id));
  const targetedMessages = new Set<string>();
  const phases: SequencePhaseSpec[] = [];
  let complete = true;
  for (const [index, rawPhase] of root.phases.entries()) {
    const phasePath = `${path}[${index}]`;
    if (!isPlainObject(rawPhase)) {
      diagnostics.push(error("INVALID_DOCUMENT", phasePath, "phase must be a plain object"));
      complete = false;
      continue;
    }
    const id = requiredId(rawPhase, "id", `${phasePath}.id`, diagnostics);
    if (id) {
      registerId(id, `${phasePath}.id`, ids, diagnostics);
    }
    const beforeMessage = requiredId(
      rawPhase,
      "beforeMessage",
      `${phasePath}.beforeMessage`,
      diagnostics,
    );
    const label = requiredSingleLineString(
      rawPhase,
      "label",
      `${phasePath}.label`,
      STRING_LIMITS.phaseLabel,
      diagnostics,
    );
    if (beforeMessage && !messageIds.has(beforeMessage)) {
      diagnostics.push(error(
        "UNKNOWN_PHASE_MESSAGE",
        `${phasePath}.beforeMessage`,
        `phase beforeMessage '${beforeMessage}' is not a message id`,
      ));
    }
    if (beforeMessage) {
      if (targetedMessages.has(beforeMessage)) {
        diagnostics.push(error(
          "DUPLICATE_PHASE_MESSAGE",
          `${phasePath}.beforeMessage`,
          `message '${beforeMessage}' already has a phase divider`,
        ));
      } else {
        targetedMessages.add(beforeMessage);
      }
    }
    rejectUnknownFields(rawPhase, PHASE_FIELDS, phasePath, diagnostics);
    if (!id || !beforeMessage || !label) {
      complete = false;
      continue;
    }
    phases.push({ id, beforeMessage, label });
  }
  return complete ? phases : null;
}

function renderSequence(
  scene: Scene,
  spec: NormalizedSequenceInteractionSpec,
  palette: SemanticPalette,
): RenderedSequence {
  const classic = spec.presentation === "classic";
  const metrics = classic ? (scene.style === "handwritten" ? "handwritten" : "helvetica") : undefined;
  const headerWidths = measureParticipantHeaderWidths(spec, metrics);
  const interval = measureLifelineInterval(spec, Math.max(...headerWidths), metrics);
  const participantCenters = spec.participants.map(
    (_participant, index) => TITLE_X + headerWidths[0] / 2 + index * interval,
  );
  const lifelineBandLeft = TITLE_X;
  const defaultBandRight = participantCenters.at(-1)! + headerWidths.at(-1)! / 2;
  const maxLastSelfRight = measureLastParticipantSelfMessageRight(
    spec,
    participantCenters[participantCenters.length - 1],
    interval,
    metrics,
  );
  const lifelineBandRight = maxLastSelfRight !== undefined
    ? Math.max(defaultBandRight, maxLastSelfRight)
    : defaultBandRight;
  const defaultNoteRailX = defaultBandRight + NOTE_RAIL_GAP;
  const noteRailX = maxLastSelfRight !== undefined
    ? Math.max(defaultNoteRailX, maxLastSelfRight + SELF_NOTE_RAIL_GAP)
    : defaultNoteRailX;
  const sceneRight = spec.notes.length > 0
    ? noteRailX + NOTE_WIDTH
    : lifelineBandRight;
  const title = planTitle(spec.title, sceneRight - TITLE_X, metrics);
  const titleElement = scene.text(TITLE_X, TITLE_Y, title.fitted.text, {
    size: title.fitted.size,
    color: palette.sequence.primary,
    width: title.width,
    align: classic ? "center" : "left",
    lineHeight: title.fitted.lineHeight,
    textRole: "title",
  });
  mergeElementMeta(titleElement, { role: "default" });

  const kinds = spec.messages.map((message) => message.kind);
  const headerTop = classic
    ? TITLE_Y + title.fitted.height + 20
    : HEADER_TOP + renderSequenceLegend(scene, sequenceLegendEntries(spec.palette, kinds), palette);
  const participantCards = spec.participants.map((participant, index) => {
    const headerWidth = headerWidths[index];
    const card = nodeCard(scene, {
      id: participant.id,
      title: participant.name,
      badge: withSemanticStatus(undefined, participant.status),
      x: participantCenters[index] - headerWidth / 2,
      y: headerTop,
      width: headerWidth,
      ...(classic ? { padding: 10, align: "center", backgroundColor: palette.surface.default } as const : {}),
      titleSize: HEADER_TITLE_SIZE,
      titleMinSize: HEADER_TITLE_MIN_SIZE,
      titleMaxLines: 2,
      strict: true,
      color: semanticStatusColor(
        palette,
        participant.status,
        palette.sequence.primary,
      ),
    });
    const role: ColorRole = participant.status ?? "default";
    applyCardRoleMeta(card, role);
    if (participant.status) {
      card.block.withSemanticId({
        kind: "node",
        id: participant.id,
        role: participant.status,
      });
    }
    return card;
  });
  const headerBottom = Math.max(...participantCards.map((card) => card.bounds.bottom));
  bottomAlignCards(participantCards, headerBottom);

  const lifelineStart = headerBottom + (classic ? 0 : LIFELINE_START_GAP);
  const messagePlans = planMessages(
    spec,
    participantCenters,
    interval,
    lifelineBandLeft,
    lifelineBandRight,
    noteRailX,
    lifelineStart + (classic ? 20 : 28),
    metrics,
  );
  const lifelineEnd = messagePlans[messagePlans.length - 1].rowBottom
    + (classic ? 20 : LIFELINE_END_GAP);
  if (metrics) {
    renderClassicKey(scene, kinds, palette, metrics, sceneRight - TITLE_X, lifelineEnd + 12);
  }
  const lifelines = participantCenters.map((centerX) => {
    const lifeline = scene.line([[centerX, lifelineStart], [centerX, lifelineEnd]], {
      color: palette.sequence.neutral,
      strokeWidth: 1,
      dashed: true,
    });
    mergeElementMeta(lifeline, { role: "note" });
    return lifeline;
  });

  const participantBlocks = participantCards.map((card) => ({
    id: card.id,
    bounds: card.bounds,
    kind: "node" as const,
    overflowed: card.overflowed,
    texts: card.texts,
    padding: 0,
  }));
  const noteBlocks: DiagramBlock[] = [];
  const phaseBlocks: DiagramBlock[] = [];
  const edges: DiagramEdge[] = [];
  const messageLabelElements: ElementLike[] = [];
  const noteTextElements: ElementLike[] = [];
  const messagesMetadata: SequenceDiagramBuildMetadata["messages"] = [];
  const notesMetadata: SequenceDiagramBuildMetadata["notes"] = [];
  const phasesMetadata: NonNullable<SequenceDiagramBuildMetadata["phases"]> = [];
  const noteByMessage = new Map(spec.notes.map((note, index) => [
    note.message,
    { note, index },
  ]));
  const phaseByMessage = new Map((spec.phases ?? []).map((phase, index) => [
    phase.beforeMessage,
    { phase, index },
  ]));

  const messageStyles = spec.messages.map((message) => {
    const color = semanticStatusColor(
      palette,
      message.status,
      message.kind === "return"
        ? palette.sequence.neutral
        : palette.sequence.primary,
    );
    const role: ColorRole = message.status
      ?? (message.kind === "return" ? "note" : "default");
    return { color, role };
  });

  const spans = classic ? undefined : activitySpans(spec.messages, messagePlans);
  const participantSpanElements = spec.participants.map(({ id }, index) => {
    const x = participantCenters[index];
    return (spans?.get(id) ?? []).map(({ top, bottom, messageIndex }) => {
      const { color, role } = messageStyles[messageIndex];
      const stroke = scene.line([[x, top - 4], [x, bottom + 4]], {
        color, strokeWidth: 6, roundness: null, roughness: 0,
      });
      mergeElementMeta(stroke, { role });
      return stroke;
    });
  });

  for (const [index, message] of spec.messages.entries()) {
    const plan = messagePlans[index];
    const phaseEntry = phaseByMessage.get(message.id);
    if (phaseEntry && plan.phase) {
      const dividerLine = scene.line(plan.phase.dividerPoints, {
        color: palette.sequence.neutral,
        strokeWidth: 1,
        dashed: true,
      });
      const phaseFrame = scene.rect(
        plan.phase.x,
        plan.phase.y,
        plan.phase.width,
        plan.phase.height,
        {
          color: palette.sequence.neutral,
          backgroundColor: "#f8fafc",
          fillStyle: "solid",
          strokeWidth: 1,
        },
      );
      const phaseText = scene.text(
        plan.phase.x + PHASE_PILL_PADDING_X,
        plan.phase.y + PHASE_PILL_PADDING_Y,
        plan.phase.fitted.text,
        {
          size: plan.phase.fitted.size,
          color: palette.sequence.primary,
          width: plan.phase.textWidth,
          lineHeight: plan.phase.fitted.lineHeight,
          textRole: "title",
        },
      );
      mergeElementMeta(dividerLine, { role: "note" });
      mergeElementMeta(phaseFrame, { role: "note" });
      mergeElementMeta(phaseText, { role: "default", textRole: "title" });
      scene.group([phaseFrame, phaseText]);
      phaseBlocks.push({
        id: phaseEntry.phase.id,
        bounds: elementBounds(phaseFrame),
        kind: "note",
        overflowed: plan.phase.fitted.overflowed,
        texts: [phaseText],
        padding: PHASE_PILL_PADDING_Y,
      });
      phasesMetadata.push({
        ...phaseEntry.phase,
        path: `$.phases[${phaseEntry.index}]`,
        elementIds: elementIds([dividerLine, phaseFrame, phaseText]),
        bounds: elementBounds(phaseFrame),
        dividerPoints: copyPoints(plan.phase.dividerPoints),
      });
    }

    const { color: messageColor, role: arrowRole } = messageStyles[index];
    const contactDots: ElementLike[] = [];
    const contacts = [plan.points[0], plan.points.at(-1)!];
    for (const [side, id] of [message.from, message.to].entries()) {
      const [x, y] = contacts[side];
      if (!spans || spans.get(id)?.some(({ top, bottom }) => top <= y && y <= bottom)) continue;
      const dot = scene.ellipse(x - 4.5, y - 4.5, 9, 9, {
        color: messageColor, backgroundColor: messageColor, fillStyle: "solid", strokeWidth: 1, roughness: 0,
      });
      mergeElementMeta(dot, { role: arrowRole, sequenceContact: true });
      contactDots.push(dot);
    }
    const arrow = scene.arrow(compactArrowPoints(plan.points), {
      roundness: null,
      color: messageColor,
      strokeWidth: 2,
      dashed: message.kind === "return",
      endArrowhead: classic && message.kind !== "async" ? "triangle" : "arrow",
    });
    mergeElementMeta(arrow, { role: arrowRole });
    const label = scene.text(
      plan.labelX,
      plan.labelY,
      plan.label.text,
      {
        size: plan.label.size,
        color: message.status ? messageColor : palette.sequence.text,
        width: plan.labelWidth,
        lineHeight: plan.label.lineHeight,
        align: plan.labelAlign,
      },
    );
    mergeElementMeta(label, {
      role: message.status ?? "default",
      sequenceText: "message",
    });
    messageLabelElements.push(label);
    edges.push({
      id: message.id,
      from: message.from,
      to: message.to,
      points: plan.points,
      label: {
        id: `${message.id}.label`,
        bounds: elementBounds(label),
      },
    });
    messagesMetadata.push({
      ...message,
      path: `$.messages[${index}]`,
      elementIds: elementIds([arrow, label, ...contactDots]),
      points: copyPoints(plan.points),
      labelBounds: elementBounds(label),
    });

    const noteEntry = noteByMessage.get(message.id);
    if (noteEntry && plan.note) {
      const noteFrame = scene.rect(
        plan.note.x,
        plan.note.y,
        plan.note.width,
        plan.note.height,
        { color: palette.sequence.neutral, strokeWidth: 1 },
      );
      const noteText = scene.text(
        plan.note.x + NOTE_PADDING,
        plan.note.y + NOTE_PADDING,
        plan.note.fitted.text,
        {
          size: plan.note.fitted.size,
          color: palette.sequence.text,
          width: plan.note.width - NOTE_PADDING * 2,
          lineHeight: plan.note.fitted.lineHeight,
        },
      );
      const leader = scene.line(plan.note.leaderPoints, {
        color: palette.sequence.neutral,
        strokeWidth: 1,
        dashed: true,
      });
      mergeElementMeta(noteFrame, { role: "note" });
      mergeElementMeta(noteText, {
        role: "default",
        textRole: "note",
        sequenceText: "note",
      });
      mergeElementMeta(leader, { role: "note" });
      noteTextElements.push(noteText);
      scene.group([noteFrame, noteText]);
      noteBlocks.push({
        id: noteEntry.note.id,
        bounds: elementBounds(noteFrame),
        kind: "note",
        overflowed: plan.note.fitted.overflowed,
        texts: [noteText],
        padding: NOTE_PADDING,
      });
      notesMetadata.push({
        ...noteEntry.note,
        path: `$.notes[${noteEntry.index}]`,
        elementIds: elementIds([noteFrame, noteText, leader]),
        bounds: elementBounds(noteFrame),
        leaderPoints: copyPoints(plan.note.leaderPoints),
      });
    }
  }

  // Keep the template's print treatment local, including nodeCard titles and badges.
  if (metrics === "helvetica") {
    for (const element of scene.elements) {
      element.roughness = 0;
      element.roundness = null;
      if (element.type === "text") element.fontFamily = 2;
    }
  }

  return {
    participantBlocks,
    noteBlocks,
    phaseBlocks,
    edges,
    messageLabelElements,
    noteTextElements,
    metadata: {
      template: "sequence.interaction",
      ...(spec.presentation ? { presentation: spec.presentation } : {}),
      ...(spec.palette ? { palette: spec.palette } : {}),
      participants: spec.participants.map((participant, index) => ({
        ...participant,
        path: `$.participants[${index}]`,
        elementIds: elementIds([
          ...participantCards[index].block.elements,
          lifelines[index],
          ...participantSpanElements[index],
        ]),
        bounds: participantCards[index].bounds,
        lifeline: {
          elementId: String(lifelines[index].id),
          points: [
            [participantCenters[index], lifelineStart],
            [participantCenters[index], lifelineEnd],
          ],
        },
      })),
      messages: messagesMetadata,
      notes: spec.notes.map((note) =>
        notesMetadata.find((metadata) => metadata.id === note.id)!
      ),
      ...(spec.phases !== undefined
        ? {
          phases: spec.phases.map((phase) =>
            phasesMetadata.find((metadata) => metadata.id === phase.id)!
          ),
        }
        : {}),
    },
  };
}

function renderClassicKey(
  scene: Scene,
  kinds: readonly SequenceMessageKind[],
  palette: SemanticPalette,
  metrics: ClassicMetrics,
  width: number,
  y: number,
): void {
  const entries = [
    kinds.includes("call") && "Solid, filled tip = call",
    kinds.includes("return") && "Dashed arrow = return",
    kinds.includes("async") && "Solid, open tip = asynchronous send",
    "Vertical dashes = lifeline",
  ].filter(Boolean);
  const line = entries.join("   ·   ");
  const key = fitText(textWidth(line, 14, metrics) <= width ? line : entries.join("\n"), { width, metrics, size: 14 });
  const label = scene.text(TITLE_X, y, key.text, {
    width, size: key.size, align: "center", color: palette.sequence.text,
  });
  mergeElementMeta(label, { role: "default", sequenceText: "key" });
}

function renderSequenceLegend(
  scene: Scene,
  entries: readonly SequenceLegendEntry[],
  palette: SemanticPalette,
): number {
  if (entries.length === 0) {
    return 0;
  }

  const textHeight = measureText("Return", { size: LEGEND_TEXT_SIZE }).height;
  const bandHeight = Math.ceil(textHeight + LEGEND_PADDING_Y * 2);
  const top = HEADER_TOP + LEGEND_PADDING_Y;
  const lineY = top + textHeight / 2;
  let x = TITLE_X;
  for (const entry of entries) {
    const color = palette.sequence[entry.color];
    const legendLine = scene.line([[x, lineY], [x + LEGEND_LINE_WIDTH, lineY]], {
      color,
      strokeWidth: 2,
      dashed: entry.dashed,
    });
    mergeElementMeta(legendLine, {
      role: entry.color === "primary" ? "default" : "note",
    });
    const labelWidth = measureText(entry.label, {
      size: LEGEND_TEXT_SIZE,
    }).width;
    const legendText = scene.text(
      x + LEGEND_LINE_WIDTH + LEGEND_LABEL_GAP,
      top,
      entry.label,
      {
        size: LEGEND_TEXT_SIZE,
        color: palette.sequence.text,
        width: labelWidth,
      },
    );
    mergeElementMeta(legendText, { role: "default" });
    x += LEGEND_LINE_WIDTH
      + LEGEND_LABEL_GAP
      + labelWidth
      + LEGEND_ITEM_GAP;
  }
  return bandHeight;
}

function sequenceLegendEntries(
  palette: SemanticPaletteName | undefined,
  messageKinds: readonly SequenceMessageKind[],
): readonly SequenceLegendEntry[] {
  if (
    palette === undefined
    || !messageKinds.includes("call")
    || !messageKinds.includes("return")
  ) {
    return [];
  }
  return SEQUENCE_LEGEND_ENTRIES;
}

function measureParticipantHeaderWidths(
  spec: NormalizedSequenceInteractionSpec,
  metrics?: ClassicMetrics,
): number[] {
  if (metrics) {
    // nodeCard also budgets for approximate metrics in an editable scene.
    return spec.participants.map(({ name }) => Math.ceil(Math.max(
      96,
      textWidth(name, HEADER_TITLE_SIZE, metrics),
      textWidth(name, HEADER_TITLE_SIZE),
    )) + 28);
  }
  let width = MIN_HEADER_WIDTH;
  while (
    spec.participants.some((participant, index) =>
      fitText(participant.name, {
        id: `participants[${index}].name`,
        width: width - HEADER_PADDING * 2,
        size: HEADER_TITLE_SIZE,
        minSize: HEADER_TITLE_MIN_SIZE,
        maxLines: 2,
        overflow: "shrink",
      }).overflowed
    )
  ) {
    width += HEADER_WIDTH_STEP;
  }
  return spec.participants.map(() => width);
}

function planTitle(
  title: string,
  minimumWidth: number,
  metrics?: ClassicMetrics,
): TitlePlan {
  let width = minimumWidth;
  while (true) {
    const fitted = fitText(title, {
      id: "title",
      width,
      size: metrics ? 21 : TITLE_SIZE,
      metrics,
      minSize: TITLE_MIN_SIZE,
      maxLines: 2,
      overflow: "shrink",
    });
    if (!fitted.overflowed) {
      return { fitted, width };
    }
    width += TITLE_WIDTH_STEP;
  }
}

function renderedMaxLineWidth(text: string, size: number, weightFactor = 1): number {
  return Math.max(
    0,
    ...text.split("\n").map((line) => Math.max(
      renderedTextWidth(line, size, EXCALIFONT),
      renderedTextWidth(line, size, 2),
    ) * weightFactor),
  );
}

function selfMessageMaxLabelWidth(interval: number): number {
  return interval - SELF_LABEL_LEFT_INSET - LABEL_SIDE_INSET;
}

function measureSelfMessageLabelBoxWidth(
  fitted: FittedText,
  maxWidth: number,
): number {
  const renderedWidth = renderedMaxLineWidth(fitted.text, fitted.size, 1.04);
  return Math.min(
    maxWidth,
    Math.max(SELF_LOOP_WIDTH, Math.ceil(Math.max(fitted.width * 1.15, renderedWidth)) + 16),
  );
}

function measureLastParticipantSelfMessageRight(
  spec: NormalizedSequenceInteractionSpec,
  lastCenterX: number,
  interval: number,
  metrics?: ClassicMetrics,
): number | undefined {
  const lastParticipantId = spec.participants[spec.participants.length - 1].id;
  const maxWidth = selfMessageMaxLabelWidth(interval);
  let maxRight: number | undefined;
  for (const [index, message] of spec.messages.entries()) {
    if (message.from !== lastParticipantId || message.to !== lastParticipantId) {
      continue;
    }
    const fitted = fitMessageLabel(
      message,
      index,
      maxWidth,
      metrics,
    );
    const boxWidth = measureSelfMessageLabelBoxWidth(fitted, maxWidth);
    const right = lastCenterX + Math.max(SELF_LOOP_WIDTH, SELF_LABEL_LEFT_INSET + boxWidth);
    maxRight = maxRight === undefined ? right : Math.max(maxRight, right);
  }
  return maxRight;
}

function measureLifelineInterval(
  spec: NormalizedSequenceInteractionSpec,
  headerWidth: number,
  metrics?: ClassicMetrics,
): number {
  const participantIndex = new Map(
    spec.participants.map((participant, index) => [participant.id, index]),
  );
  const inset = metrics ? CLASSIC_LABEL_INSET : LABEL_SIDE_INSET;
  let interval = headerWidth + (metrics ? 32 : HEADER_GAP);
  if (metrics) {
    const widths = spec.messages.map((message, index) =>
      textWidth(messageCaption(message, index), CLASSIC_LABEL_SIZE, metrics)
    );
    // Keep ordinary captions on one line. Longer labels may wrap to two.
    interval = Math.max(interval, Math.ceil(Math.min(240, Math.max(...widths))) + inset * 2 + 8);
  }
  while (true) {
    const allLabelsFit = spec.messages.every((message, index) => {
      const fromIndex = participantIndex.get(message.from)!;
      const toIndex = participantIndex.get(message.to)!;
      const width = fromIndex === toIndex
        ? selfMessageMaxLabelWidth(interval)
        : (metrics ? 1 : Math.abs(toIndex - fromIndex)) * interval - inset * 2;
      const fitted = fitMessageLabel(
        message,
        index,
        width,
        metrics,
        "shrink",
      );
      if (fitted.overflowed) {
        return false;
      }
      if (fromIndex === toIndex) {
        // Ensure wide glyphs in HTML SVG (e.g. 60 'W's) never wrap past the planned box onto the self-loop.
        const requiredBoxWidth = Math.ceil(renderedMaxLineWidth(fitted.text, fitted.size, 1.04)) + 16;
        return requiredBoxWidth <= width;
      }
      return true;
    });
    if (allLabelsFit) {
      return interval;
    }
    interval += LIFELINE_INTERVAL_STEP;
  }
}

function planMessages(
  spec: NormalizedSequenceInteractionSpec,
  participantCenters: number[],
  interval: number,
  lifelineBandLeft: number,
  lifelineBandRight: number,
  noteRailX: number,
  firstRowY: number,
  metrics?: ClassicMetrics,
): MessagePlan[] {
  const participantIndex = new Map(
    spec.participants.map((participant, index) => [participant.id, index]),
  );
  const noteByMessage = new Map(spec.notes.map((note) => [note.message, note]));
  const phaseByMessage = new Map(
    (spec.phases ?? []).map((phase) => [phase.beforeMessage, phase]),
  );
  const selfMaxWidth = selfMessageMaxLabelWidth(interval);
  const plans: MessagePlan[] = [];
  const inset = metrics ? CLASSIC_LABEL_INSET : LABEL_SIDE_INSET;
  const gap = metrics ? 22 : EVENT_GAP;
  let rowY = firstRowY;

  for (const [index, message] of spec.messages.entries()) {
    const phaseSpec = phaseByMessage.get(message.id);
    const phase = phaseSpec
      ? planPhase(phaseSpec, lifelineBandLeft, lifelineBandRight, rowY, metrics)
      : undefined;
    const messageLabelY = phase
      ? phase.y + phase.height + PHASE_DIVIDER_GAP
      : rowY;

    const fromX = participantCenters[participantIndex.get(message.from)!];
    const toX = participantCenters[participantIndex.get(message.to)!];
    const isSelf = message.from === message.to;

    if (isSelf) {
      const label = fitMessageLabel(
        message,
        index,
        selfMaxWidth,
        metrics,
      );
      const labelWidth = measureSelfMessageLabelBoxWidth(label, selfMaxWidth);
      const labelX = fromX + SELF_LABEL_LEFT_INSET;
      const loopTopY = messageLabelY + label.height + LABEL_ARROW_GAP;
      const loopBottomY = loopTopY + SELF_LOOP_HEIGHT;
      const loopMidY = (loopTopY + loopBottomY) / 2;
      const noteSpec = noteByMessage.get(message.id);
      const note = noteSpec
        ? planNote(
          noteSpec,
          index,
          noteRailX,
          loopMidY,
          participantCenters,
          metrics,
          fromX + SELF_LOOP_WIDTH,
        )
        : undefined;
      const rowBottom = Math.max(
        loopBottomY + 2,
        note ? note.y + note.height : loopBottomY + 2,
      );
      plans.push({
        label,
        labelX,
        labelY: messageLabelY,
        labelWidth,
        labelAlign: "left",
        arrowY: loopMidY,
        points: [
          [fromX, loopTopY],
          [fromX + SELF_LOOP_WIDTH, loopTopY],
          [fromX + SELF_LOOP_WIDTH, loopBottomY],
          [fromX, loopBottomY],
        ],
        phase,
        note,
        rowBottom,
      });
      rowY = rowBottom + gap;
      continue;
    }

    // Place a long-range caption in the first gap after its sender so an
    // intervening lifeline never runs through the text.
    const labelEnd = metrics ? fromX + Math.sign(toX - fromX) * interval : toX;
    const labelX = Math.min(fromX, labelEnd) + inset;
    const labelWidth = Math.abs(labelEnd - fromX) - inset * 2;
    const label = fitMessageLabel(
      message,
      index,
      labelWidth,
      metrics,
    );
    const arrowY = messageLabelY + label.height + LABEL_ARROW_GAP;
    const noteSpec = noteByMessage.get(message.id);
    const note = noteSpec
      ? planNote(noteSpec, index, noteRailX, arrowY, participantCenters, metrics)
      : undefined;
    const rowBottom = Math.max(
      arrowY + 2,
      note ? note.y + note.height : arrowY + 2,
    );
    plans.push({
      label,
      labelX,
      labelY: messageLabelY,
      labelWidth,
      labelAlign: "center",
      arrowY,
      points: [[fromX, arrowY], [toX, arrowY]],
      phase,
      note,
      rowBottom,
    });
    rowY = rowBottom + gap;
  }
  return plans;
}

function planPhase(
  phase: SequencePhaseSpec,
  lifelineBandLeft: number,
  lifelineBandRight: number,
  topY: number,
  metrics?: ClassicMetrics,
): PhasePlan {
  const maxTextWidth = Math.max(
    120,
    lifelineBandRight - lifelineBandLeft - PHASE_PILL_PADDING_X * 2,
  );
  // Title weight (600) and wide glyphs in HTML SVG can exceed approximate metrics; pick the
  // largest font size for this presentation whose rendered title-weight
  // width stays on one line inside maxTextWidth, otherwise allow clean 2-line wrapping.
  const TITLE_WEIGHT_FACTOR = 1.08;
  let chosenSize = PHASE_LABEL_MIN_SIZE;
  let singleLineFits = false;
  for (let size = metrics ? 14 : PHASE_LABEL_SIZE; size >= PHASE_LABEL_MIN_SIZE; size -= 0.5) {
    const renderedWidth = Math.ceil(renderedMaxLineWidth(phase.label, size, TITLE_WEIGHT_FACTOR)) + 10;
    const probe = fitText(phase.label, {
      id: phase.id,
      metrics,
      width: maxTextWidth,
      size,
      minSize: size,
      maxLines: 1,
      overflow: "shrink",
    });
    if (!probe.overflowed && renderedWidth <= maxTextWidth) {
      chosenSize = size;
      singleLineFits = true;
      break;
    }
  }
  const fitted = fitText(phase.label, {
    id: phase.id,
    metrics,
    width: singleLineFits ? maxTextWidth : Math.floor(maxTextWidth / 1.2),
    size: chosenSize,
    minSize: PHASE_LABEL_MIN_SIZE,
    maxLines: singleLineFits ? 1 : 2,
    overflow: "shrink",
  });
  const renderedWidth = Math.ceil(renderedMaxLineWidth(fitted.text, fitted.size, TITLE_WEIGHT_FACTOR)) + 10;
  const textWidth = Math.min(maxTextWidth, Math.max(Math.ceil(fitted.width * 1.12) + 10, renderedWidth));
  const width = textWidth + PHASE_PILL_PADDING_X * 2;
  const height = Math.ceil(fitted.height) + PHASE_PILL_PADDING_Y * 2;
  const dividerY = topY + height / 2;
  return {
    fitted,
    x: lifelineBandLeft,
    y: topY,
    width,
    height,
    textWidth,
    dividerPoints: [
      [lifelineBandLeft, dividerY],
      [lifelineBandRight, dividerY],
    ],
  };
}

function messageCaption(message: NormalizedSequenceMessageSpec, index: number): string {
  return `${index + 1}. ${withSemanticStatus(message.label, message.status)}`;
}

function fitMessageLabel(
  message: NormalizedSequenceMessageSpec,
  index: number,
  width: number,
  metrics?: ClassicMetrics,
  overflow: "error" | "shrink" = "error",
): FittedText {
  return fitText(messageCaption(message, index), {
    id: `messages[${index}].label`,
    width,
    size: metrics ? CLASSIC_LABEL_SIZE : LABEL_SIZE,
    minSize: metrics ? 14 : LABEL_MIN_SIZE,
    metrics,
    maxLines: 2,
    overflow,
  });
}

function planNote(
  note: SequenceNoteSpec,
  messageIndex: number,
  noteRailX: number,
  arrowY: number,
  participantCenters: number[],
  metrics?: ClassicMetrics,
  leaderStartX?: number,
): NotePlan {
  const fitted = fitText(`${messageIndex + 1}. Note\n${note.text}`, {
    id: note.id,
    width: NOTE_WIDTH - NOTE_PADDING * 2,
    size: metrics ? 14 : 12,
    metrics,
    minSize: 11,
    maxLines: 8,
    overflow: "error",
  });
  const height = fitted.height + NOTE_PADDING * 2;
  return {
    fitted,
    x: noteRailX,
    y: arrowY - NOTE_ALIGN_OFFSET,
    width: NOTE_WIDTH,
    height,
    leaderPoints: [
      [leaderStartX ?? participantCenters[participantCenters.length - 1] + 24, arrowY],
      [noteRailX, arrowY],
    ],
  };
}

function bottomAlignCards(cards: PlacedNodeCard[], bottom: number): void {
  for (const card of cards) {
    card.block.translated(0, bottom - card.bounds.bottom);
    card.bounds = card.block.bounds;
  }
}

function geometryDiagnostic(
  issue: ValidationIssue,
  spec: NormalizedSequenceInteractionSpec,
): DiagramDiagnostic {
  return {
    severity: issue.severity === "error" ? "error" : "warning",
    code: "GEOMETRY_ERROR",
    path: geometryIssuePath(issue, spec),
    message: `[${issue.code}] ${issue.message}`,
  };
}

function geometryIssuePath(
  issue: ValidationIssue,
  spec: NormalizedSequenceInteractionSpec,
): string {
  for (const [index, message] of spec.messages.entries()) {
    if (issue.ids.includes(message.id) || issue.ids.includes(`${message.id}.label`)) {
      return `$.messages[${index}]`;
    }
  }
  for (const [index, note] of spec.notes.entries()) {
    if (issue.ids.includes(note.id) || issue.ids.includes(`${note.id}.leader`)) {
      return `$.notes[${index}]`;
    }
  }
  for (const [index, phase] of (spec.phases ?? []).entries()) {
    if (issue.ids.includes(phase.id)) {
      return `$.phases[${index}]`;
    }
  }
  for (const [index, participant] of spec.participants.entries()) {
    if (issue.ids.includes(participant.id)) {
      return `$.participants[${index}]`;
    }
  }
  return "$";
}

function elementIds(elements: ElementLike[]): string[] {
  return elements.flatMap((element) =>
    typeof element.id === "string" ? [element.id] : []
  );
}

function copyPoints(points: PointTuple[]): PointTuple[] {
  return points.map(([x, y]) => [x, y]);
}

function sequenceReadabilityDiagnostics(
  scene: Scene,
  messageLabelElements: ElementLike[],
  noteTextElements: ElementLike[],
): DiagramDiagnostic[] {
  if (scene.elements.length === 0 || messageLabelElements.length === 0) {
    return [];
  }
  const fittedFrame = estimateFittedSvgFrame(scene.elements, scene.target);
  const fittedWidth = Math.round(fittedFrame.width * 10) / 10;
  const scale = Math.min(1, READABILITY_TARGET_DISPLAY_WIDTH / fittedFrame.width);
  const minMessageFont = Math.min(
    ...messageLabelElements.map((element) => Number(element.fontSize ?? LABEL_SIZE)),
  );
  const effectiveMessageFont = Number((minMessageFont * scale).toFixed(1));
  const minNoteFont = noteTextElements.length > 0
    ? Math.min(...noteTextElements.map((element) => Number(element.fontSize ?? 12)))
    : null;
  const effectiveNoteFont = minNoteFont !== null
    ? Number((minNoteFont * scale).toFixed(1))
    : null;

  const messageBelowFloor = minMessageFont * scale < READABILITY_FLOOR_PX;
  const noteBelowFloor = minNoteFont !== null && minNoteFont * scale < READABILITY_FLOOR_PX;
  if (!messageBelowFloor && !noteBelowFloor) {
    return [];
  }

  let message: string;
  if (effectiveNoteFont !== null) {
    message = messageBelowFloor
      ? `message labels scale to ${effectiveMessageFont}px and note text scales to ${effectiveNoteFont}px at ${READABILITY_TARGET_DISPLAY_WIDTH}px display width (fitted width ${fittedWidth}px)`
      : `note text scales to ${effectiveNoteFont}px (message labels ${effectiveMessageFont}px) at ${READABILITY_TARGET_DISPLAY_WIDTH}px display width (fitted width ${fittedWidth}px)`;
  } else {
    message = `message labels scale to ${effectiveMessageFont}px at ${READABILITY_TARGET_DISPLAY_WIDTH}px display width (fitted width ${fittedWidth}px)`;
  }

  return [{
    severity: "warning",
    code: "LOW_READABILITY_SCALE",
    path: "$",
    message,
    hint: "On a zoomable canvas, check each exchange at reading zoom. For a fixed width, check the actual size and reflow or link views as needed. Keep essential messages and notes.",
  }];
}
