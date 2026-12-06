import { appearanceFields, isIconId, supportsNodeAppearance, validNodeBadge, validNodeShape } from './nodeAppearance.js';
import { readingTreeProblem } from "./readingTree.js";

import { RELATION_SHAPES, effectiveRelationShape } from './relationShapes.js';
import type { DiagramSource, JsonValue, SourceDiagnostic, SourceReporter } from './types.js';

import { copyJson, duplicateJsonKeys, isPlainText, isMarkdownText, isReservedKey, pointer } from './safety.js';
import { parseRelationshipBody } from './relationshipBody.js';
import { citationDiagnostics } from './citations.js';
import {
  C4_REFERENCE_PROFILE,
  EDITORIAL_PROFILE,
  EDITORIAL_V2_PROFILE,
  EDITORIAL_V3_PROFILE,
  C4_MODERN_V2_PROFILE, EDITORIAL_V4_PROFILE, EDITORIAL_V5_PROFILE,
  supportsCardWidthControl, NODE_WIDTH_MIN, NODE_WIDTH_MAX, FIT_TITLE_MIN_CAP, FIT_TITLE_MAX_CAP,
  C4_MODERN_PROFILE,
  supportsDecision,
  hasEditorialCardOptions,
  supportsCardTone,
  TASK_CARD_PROFILE,
  EDITORIAL_TONES,
  cardSizesForProfile,
  isEditorialPresentationProfile,
} from './profiles.js';
import { DrawSourceError } from './errors.js';

const ROOT_FIELDS = ['schemaVersion', 'id', 'title', 'profile', 'nodes', 'layout'];
const ROOT_OPTIONAL = ['question', 'language', 'relations', 'areas', 'page', 'accent', 'mainPath', 'readingTree'];
const NODE_FIELDS = ['id', 'label'];
const NODE_OPTIONAL = [...appearanceFields, 'kind', 'tag', 'technology', 'body', 'outcome', 'details', 'detailsFormat', 'sources', 'external', 'size', 'width', 'status', 'tone'];
const RELATION_FIELDS = ['id', 'from', 'to'];
const RELATION_OPTIONAL = ['kind', 'label', 'technology', 'details', 'detailsFormat', 'sources', 'condition', 'status', 'displayLabel', 'line', 'colour', 'labelPosition', 'ports', 'route', 'shape'];
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/u;
const MARKUP_NON_LIST = /(?:<\s*(?:\/?\s*[a-z][^>]*|![^>]*|\?[^>]*)>|(?:^|\n)\s*(?:#{1,6}\s|```)|!?\[[^\]]+\]\([^)]+\))/iu;
const MARKUP_LIST = /(?:^|\n)\s*(?:[-+*]\s|\d+\.\s)/u;
const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/u;
const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2060\u2063\u2066-\u2069\ufeff]/u;
const NODE_KINDS = ['person', 'system', 'container', 'component', 'store', 'external', 'library', 'artifact'];
const STATUSES = ['current', 'proposed', 'unknown'];
const SIDES = ['top', 'right', 'bottom', 'left'];
const SOURCE_PROFILES = [C4_REFERENCE_PROFILE, EDITORIAL_PROFILE, EDITORIAL_V2_PROFILE, EDITORIAL_V3_PROFILE, C4_MODERN_PROFILE, C4_MODERN_V2_PROFILE, EDITORIAL_V4_PROFILE, EDITORIAL_V5_PROFILE, TASK_CARD_PROFILE];
export const REGISTERED_SOURCE_PRESENTATION_PROFILES = Object.freeze({
  [C4_REFERENCE_PROFILE]: C4_REFERENCE_PROFILE,
  [EDITORIAL_PROFILE]: EDITORIAL_PROFILE,
  [EDITORIAL_V2_PROFILE]: EDITORIAL_V2_PROFILE,
  [EDITORIAL_V3_PROFILE]: EDITORIAL_V3_PROFILE,
  [C4_MODERN_V2_PROFILE]: C4_MODERN_V2_PROFILE,
  [EDITORIAL_V4_PROFILE]: EDITORIAL_V4_PROFILE,
  [EDITORIAL_V5_PROFILE]: EDITORIAL_V5_PROFILE,
  [C4_MODERN_PROFILE]: C4_MODERN_PROFILE,
  [TASK_CARD_PROFILE]: TASK_CARD_PROFILE,
});

const record = (value: unknown): value is Record<string, any> => value !== null && typeof value === 'object' && !Array.isArray(value);
const has = (value: unknown, key: string) => record(value) && Object.hasOwn(value, key);
const at = pointer;

function normalizedJson(input: unknown, report: SourceReporter): JsonValue | undefined {
  const copied = copyJson(input, report);
  const normalize = (value: JsonValue): JsonValue => {
    if (typeof value === 'string') return value.replace(/\r\n?/gu, '\n');
    if (Array.isArray(value)) return value.map(normalize);
    if (record(value)) return Object.fromEntries(Object.entries(value).map(([key, child]) =>
      [key, key === 'details' && value.detailsFormat === 'commonmark-v1' ? child : normalize(child)]));
    return value;
  };
  return copied === undefined ? undefined : normalize(copied);
}

/** Parse strict JSON without allowing duplicate catalog keys. */
export function parseDiagramSourceText(text: unknown): Readonly<DiagramSource> {
  if (typeof text !== 'string' || text.length > 2_000_000) throw new DrawSourceError([{
    code: 'INPUT_LIMIT', path: '', message: 'Diagram source JSON must contain at most 2,000,000 characters.',
  }]);
  let value;
  try { value = JSON.parse(text); }
  catch { throw new DrawSourceError([{ code: 'INVALID_JSON', path: '', message: 'Diagram source is not valid JSON.' }]); }
  const duplicates = duplicateJsonKeys(text);
  if (duplicates.length) throw new DrawSourceError(duplicates);
  return validateDiagramSource(value);
}

/** Full schema-v1 admission. Later slices add compilation, not more permissive parsing. */
export function validateDiagramSource(input: unknown): Readonly<DiagramSource> {
  const diagnostics: SourceDiagnostic[] = [];
  let truncated = false, issueCount = 0;
  const report: SourceReporter = (code, path, message) => {
    issueCount += 1;
    if (diagnostics.length < 100) diagnostics.push({ code, path, message });
    else truncated = true;
  };
  const source: unknown = normalizedJson(input, report);
  if (source === undefined) throw new DrawSourceError(diagnostics);

  const exact = (value: unknown, path: string, required: string[], optional: string[] = []): value is Record<string, any> => {
    if (!record(value)) { report('INVALID_TYPE', path, 'Expected a JSON object.'); return false; }
    for (const field of required) if (!has(value, field)) report('REQUIRED_FIELD', at(path, field), 'Required field is missing.');
    for (const field of Object.keys(value)) if (![...required, ...optional].includes(field)) report('UNKNOWN_FIELD', at(path, field), 'Field is not supported by diagram source schema v1.');
    return true;
  };
  const id = (value: unknown, path: string) => {
    if (typeof value !== 'string' || value.length < 1 || value.length > 128 || !ID.test(value) || isReservedKey(value)) {
      report('INVALID_ID', path, 'Expected a stable identifier of 1–128 letters, digits, dots, underscores, colons or hyphens.');
      return false;
    }
    return true;
  };
  const text = (value: unknown, path: string, maximum: number, { empty = false, nullable = false, bulletHint = false } = {}) => {
    if (nullable && value === null) return true;
    if (typeof value !== 'string') { report('INVALID_TYPE', path, 'Expected a string.'); return false; }
    if (value.length > maximum || (!empty && !value.trim())) report('OUT_OF_RANGE', path, `Text must contain ${empty ? '0' : '1'}–${maximum} characters.`);
    if (!isPlainText(value) || CONTROL.test(value) || MARKUP_NON_LIST.test(value)) {
      report('INVALID_TEXT', path, 'Use plain text without markup or control characters.');
    } else if (MARKUP_LIST.test(value)) {
      report(
        'INVALID_TEXT',
        path,
        bulletHint
          ? 'Use plain text without Markdown list syntax; prefix card body bullet lines with "• " (U+2022) or move Markdown lists to details.'
          : 'Use plain text without markup or control characters.',
      );
    }
    if (INVISIBLE.test(value) || (value.length > 0 && !value.replace(/[\s\u200b-\u200f\u202a-\u202e\u2060\u2063\u2066-\u2069\ufeff]/gu, '').length)) {
      report('INVISIBLE_TEXT', path, 'Remove invisible separators, bidi controls, BOM characters, and invisible-only filler text.');
    }
    return true;
  };
  const oneOf = (value: unknown, path: string, values: readonly unknown[], code = 'INVALID_VALUE') => {
    if (!values.includes(value)) report(code, path, `Expected one of: ${values.join(', ')}.`);
  };
  const finite = (value: any, path: string, minimum: number, maximum: number) => {
    if (!Number.isFinite(value) || value < minimum || value > maximum) report('OUT_OF_RANGE', path, `Expected a finite number from ${minimum} to ${maximum}.`);
  };
  const integer = (value: any, path: string, minimum: number, maximum: number) => {
    if (!Number.isInteger(value) || value < minimum || value > maximum) report('OUT_OF_RANGE', path, `Expected an integer from ${minimum} to ${maximum}.`);
  };
  const list = (value: unknown, path: string, maximum: number, visit: (item: any, path: string, index: number) => void, minimum = 0): any[] => {
    if (!Array.isArray(value)) { report('INVALID_TYPE', path, 'Expected an array.'); return []; }
    if (value.length < minimum || value.length > maximum) report('OUT_OF_RANGE', path, `Expected ${minimum}–${maximum} items.`);
    value.slice(0, maximum).forEach((item, index) => visit(item, at(path, index), index));
    return value.slice(0, maximum);
  };
  const idList = (value: unknown, path: string, maximum: number) => {
    const seen = new Set();
    return list(value, path, maximum, (item, itemPath) => {
      id(item, itemPath);
      if (seen.has(item)) report('DUPLICATE_ID', itemPath, `ID ${String(item)} is repeated.`);
      seen.add(item);
    });
  };
  const point = (value: unknown, path: string) => {
    if (!exact(value, path, ['x', 'y'])) return;
    finite(value.x, `${path}/x`, -100_000, 100_000);
    finite(value.y, `${path}/y`, -100_000, 100_000);
  };
  const fraction = (value: unknown, path: string, minimum = 0.1, maximum = 0.9) => finite(value, path, minimum, maximum);
  const details = (value: unknown, path: string, { relationship = false, commonmark = false } = {}) => {
    if (typeof value !== 'string') { report('INVALID_TYPE', path, 'Expected a string.'); return; }
    const maximum = commonmark ? 16_384 : 4_000;
    if (!value.trim() || value.length > maximum) report('OUT_OF_RANGE', path, `Details must contain 1–${maximum} characters.`);
    if (INVISIBLE.test(value)) report('INVISIBLE_TEXT', path, 'Remove invisible separators, bidi controls, BOM characters, and invisible-only filler text.');
    if (commonmark) {
      if (!isMarkdownText(value)) report(relationship ? 'INVALID_RELATION_BODY' : 'INVALID_TEXT', path, 'Use text without control characters.');
      return;
    }
    // Node and relation details share one bounded Markdown subset; only the diagnostic code differs.
    const parsed = parseRelationshipBody(value);
    if (relationship) {
      if (parsed.error) report('INVALID_RELATION_BODY', path, parsed.error);
    } else if (parsed.error) {
      report('INVALID_TEXT', path, 'Use paragraphs, "## " headings, "- " items and ```text or ```sh blocks, without HTML or control characters.');
    }
  };
  const detailsFormat = (value: Record<string, unknown>, path: string) => {
    if (!has(value, 'detailsFormat')) return;
    oneOf(value.detailsFormat, `${path}/detailsFormat`, ['commonmark-v1']);
    if (!has(value, 'details')) report('REQUIRED_FIELD', `${path}/details`, 'detailsFormat requires details.');
  };
  const citations = (value: unknown, path: string) => list(value, path, 16, (citation, citationPath) => {
    for (const diagnostic of citationDiagnostics(citation)) report(diagnostic.code, citationPath, diagnostic.message);
  }, 1);

  if (!exact(source, '', ROOT_FIELDS, ROOT_OPTIONAL)) throw new DrawSourceError(diagnostics);
  if (source.schemaVersion !== 1) report('SOURCE_VERSION', '/schemaVersion', 'Only diagram source schemaVersion 1 is supported.');
  id(source.id, '/id');
  text(source.title, '/title', 256);
  if (has(source, 'question')) text(source.question, '/question', 4_096);
  oneOf(source.profile, '/profile', SOURCE_PROFILES, 'PROFILE_KIND');
  if (has(source, 'language')) oneOf(source.language, '/language', ['en', 'ru']);

  const globalIds = new Map();
  const remember = (value: unknown, path: string, kind: string) => {
    if (typeof value !== 'string') return;
    if (globalIds.has(value)) report('DUPLICATE_ID', path, `${kind} ID ${value} is already used at ${globalIds.get(value)}.`);
    else globalIds.set(value, path);
  };
  const nodes = list(source.nodes, '/nodes', 500, (node, path) => {
    if (!exact(node, path, NODE_FIELDS, NODE_OPTIONAL)) return;
    id(node.id, `${path}/id`); remember(node.id, `${path}/id`, 'Node');
    text(node.label, `${path}/label`, 256);
    if (has(node, 'kind')) oneOf(node.kind, `${path}/kind`, supportsDecision(source.profile) ? [...NODE_KINDS, 'decision'] : NODE_KINDS, 'PROFILE_KIND');
    if (node.kind === 'decision' && node.external === true) report('PROFILE_KIND', `${path}/external`, 'A decision must be internal.');
    if (has(node, 'tag')) {
      text(node.tag, `${path}/tag`, 48, { nullable: true });
      if (isEditorialPresentationProfile(source.profile) && typeof node.tag === 'string' && node.tag !== node.tag.toLocaleUpperCase(source.language === 'ru' ? 'ru-RU' : 'en-US')) {
        report('PROFILE_KIND', `${path}/tag`, 'Editorial tags must be authored in uppercase.');
      }
    }
    if (has(node, 'technology')) text(node.technology, `${path}/technology`, 120, { empty: true });
    if (has(node, 'body')) text(node.body, `${path}/body`, 240, { empty: true, bulletHint: true });
    if (has(node, 'outcome')) {
      text(node.outcome, `${path}/outcome`, 240);
      if (source.profile !== TASK_CARD_PROFILE) report('PROFILE_KIND', `${path}/outcome`, 'Outcome text requires task-card-v1.');
    }
    detailsFormat(node, path);
    if (has(node, 'details')) details(node.details, `${path}/details`, { commonmark: node.detailsFormat === 'commonmark-v1' });
    if (has(node, 'sources')) citations(node.sources, `${path}/sources`);
    if (has(node, 'external') && typeof node.external !== 'boolean') report('INVALID_TYPE', `${path}/external`, 'external must be boolean.');
    if (node.kind === 'external' && node.external === false) report('PROFILE_KIND', `${path}/external`, 'kind external cannot explicitly set external to false.');
    for (const field of appearanceFields) {
      if (has(node, field) && !supportsNodeAppearance(source.profile))
        report('PROFILE_KIND', at(path, field), 'Node appearance requires an editorial role-card profile, editorial-v2 or a modern C4 profile.');
    }
    if (has(node, 'iconId') && !isIconId(node.iconId)) report('INVALID_ICON', at(path, 'iconId'), 'Use a canonical bundled icon ID.');
    if (has(node, 'shape') && !validNodeShape(node.shape, node.kind ?? 'component'))
      report('PROFILE_KIND', at(path, 'shape'), 'Choose a card shape compatible with the declared node kind.');
    if (has(node, 'badge') && !validNodeBadge(node.badge))
      report('INVALID_BADGE', at(path, 'badge'), 'Badge text must be one trimmed line of 1–24 characters.');
    if (has(node, 'tone')) {
      oneOf(node.tone, `${path}/tone`, EDITORIAL_TONES);
      if (!supportsCardTone(source.profile)) report('PROFILE_KIND', `${path}/tone`, 'Card tones require editorial-v2 through editorial-v5 or task-card-v1.');
      if (node.id === source.accent) report('TONE_CONFLICT', `${path}/tone`, 'Choose either a tone or the author accent for this card.');
    }
    if (has(node, 'size')) oneOf(node.size, `${path}/size`, cardSizesForProfile(source.profile));
    if (has(node, 'width')) {
      if (!supportsCardWidthControl(source.profile)) report('PROFILE_KIND', `${path}/width`, 'Card width requires a title-first profile or task-card-v1.');
      finite(node.width, `${path}/width`, NODE_WIDTH_MIN, NODE_WIDTH_MAX);
    }
    if (has(node, 'status')) oneOf(node.status, `${path}/status`, STATUSES);
  }, 1);
  const nodeIds = new Set(nodes.map(node => node?.id).filter(value => typeof value === 'string'));
  if (has(source, 'mainPath')) {
    const mainPath = idList(source.mainPath, '/mainPath', 500);
    if (mainPath.length < 2) report('OUT_OF_RANGE', '/mainPath', 'A main path needs at least two nodes.');
    for (const [index, nodeId] of mainPath.entries()) {
      if (!nodeIds.has(nodeId)) report('BROKEN_REFERENCE', `/mainPath/${index}`, `Unknown node ID ${String(nodeId)}.`);
    }
  }


  const relations = has(source, 'relations') ? list(source.relations, '/relations', 2_000, (relation, path) => {
    if (!exact(relation, path, RELATION_FIELDS, RELATION_OPTIONAL)) return;
    for (const field of RELATION_FIELDS) id(relation[field], `${path}/${field}`);
    remember(relation.id, `${path}/id`, 'Relation');
    if (has(relation, 'kind')) oneOf(relation.kind, `${path}/kind`, ['flow', 'data', 'call', 'dependency']);
    if (has(relation, 'label')) text(relation.label, `${path}/label`, 256, { empty: true });
    if (has(relation, 'technology')) text(relation.technology, `${path}/technology`, 120, { empty: true });
    detailsFormat(relation, path);
    if (has(relation, 'details')) details(relation.details, `${path}/details`, { relationship: true, commonmark: relation.detailsFormat === 'commonmark-v1' });
    if (has(relation, 'sources')) citations(relation.sources, `${path}/sources`);
    if (has(relation, 'condition')) text(relation.condition, `${path}/condition`, 2_048);
    if (has(relation, 'status')) oneOf(relation.status, `${path}/status`, STATUSES);
    if (has(relation, 'displayLabel') && typeof relation.displayLabel !== 'boolean') report('INVALID_TYPE', `${path}/displayLabel`, 'displayLabel must be boolean.');
    const label = typeof relation.label === 'string' ? relation.label : '';
    const technology = typeof relation.technology === 'string' ? relation.technology : '';
    const displayed = has(relation, 'displayLabel') ? relation.displayLabel : Boolean(label || technology);
    if (displayed === true && !label && !technology) report('LABEL_EMPTY', `${path}/displayLabel`, 'A visible relation label needs label or technology text.');
    if (has(relation, 'shape')) oneOf(relation.shape, `${path}/shape`, RELATION_SHAPES);
    if (has(relation, 'line')) oneOf(relation.line, `${path}/line`, ['solid', 'dashed', 'dotted']);
    if (has(relation, 'colour')) oneOf(relation.colour, `${path}/colour`, ['default', 'api', 'accent', 'muted']);
    if (has(relation, 'labelPosition')) {
      const anchor = relation.labelPosition;
      if (anchor !== 'auto' && exact(anchor, `${path}/labelPosition`, ['at', 'side'], ['gap'])) {
        fraction(anchor.at, `${path}/labelPosition/at`);
        oneOf(anchor.side, `${path}/labelPosition/side`, ['above', 'below', 'left', 'right']);
        if (has(anchor, 'gap')) finite(anchor.gap, `${path}/labelPosition/gap`, 8, 24);
      } else if (anchor !== 'auto' && !record(anchor)) report('INVALID_TYPE', `${path}/labelPosition`, 'Expected auto or a label anchor object.');
    }
    if (has(relation, 'ports')) {
      if (exact(relation.ports, `${path}/ports`, [], ['from', 'to'])) for (const end of ['from', 'to']) if (has(relation.ports, end)) {
        const port = relation.ports[end], portPath = `${path}/ports/${end}`;
        if (exact(port, portPath, ['side'], ['at'])) {
          oneOf(port.side, `${portPath}/side`, SIDES);
          if (has(port, 'at')) fraction(port.at, `${portPath}/at`);
        }
      }
    }
    if (has(relation, 'route')) {
      const routePath = `${path}/route`;
      if (exact(relation.route, routePath, ['waypoints'])) list(relation.route.waypoints, `${routePath}/waypoints`, 16, point, 1);
      if (!has(relation, 'ports') || !has(relation.ports, 'from') || !has(relation.ports, 'to')) report('PORT_CONFLICT', routePath, 'A waypoint route requires both from and to port sides.');
    }
  }) : [];
  const relationIds = new Set(relations.map(relation => relation?.id).filter(value => typeof value === 'string'));
  for (const [index, relation] of relations.entries()) {
    for (const field of ['from', 'to']) if (typeof relation?.[field] === 'string' && !nodeIds.has(relation[field])) report('BROKEN_REFERENCE', `/relations/${index}/${field}`, `Unknown node ID ${relation[field]}.`);
  }

  const areaRows: { area: Record<string, any>; path: string; notes: any[] }[] = [];
  const areas = has(source, 'areas') ? list(source.areas, '/areas', 64, (area, path) => {
    if (!exact(area, path, ['id', 'title', 'nodes'], ['subtitle', 'notes', 'parent', 'style'])) return;
    id(area.id, `${path}/id`); remember(area.id, `${path}/id`, 'Area');
    text(area.title, `${path}/title`, 256);
    if (has(area, 'subtitle')) text(area.subtitle, `${path}/subtitle`, 120);
    idList(area.nodes, `${path}/nodes`, 500);
    if (has(area, 'parent')) id(area.parent, `${path}/parent`);
    if (has(area, 'style')) oneOf(area.style, `${path}/style`, source.profile === 'c4-reference-v1' ? ['dashed'] : ['tinted', 'outline']);
    const notes = has(area, 'notes') ? list(area.notes, `${path}/notes`, 8, (note, notePath) => {
      if (!exact(note, notePath, ['id', 'text'])) return;
      id(note.id, `${notePath}/id`); remember(note.id, `${notePath}/id`, 'Note');
      text(note.text, `${notePath}/text`, 240);
    }) : [];
    areaRows.push({ area, path, notes });
  }) : [];
  const areaIds = new Set(areas.map(area => area?.id).filter(value => typeof value === 'string'));
  const directMembership = new Map();
  for (const { area, path } of areaRows) {
    for (const [index, nodeId] of (Array.isArray(area.nodes) ? area.nodes : []).entries()) {
      if (!nodeIds.has(nodeId)) report('BROKEN_REFERENCE', `${path}/nodes/${index}`, `Unknown node ID ${String(nodeId)}.`);
      if (directMembership.has(nodeId)) report('LAYOUT_COVERAGE', `${path}/nodes/${index}`, `Node ${String(nodeId)} already belongs directly to area ${directMembership.get(nodeId)}.`);
      directMembership.set(nodeId, area.id);
    }
    if (has(area, 'parent') && !areaIds.has(area.parent)) report('BROKEN_REFERENCE', `${path}/parent`, `Unknown parent area ${String(area.parent)}.`);
  }
  const visiting = new Set(), visited = new Set();
  const byArea = new Map(areas.map(area => [area?.id, area]));
  const visitArea = (areaId: string): void => {
    if (visited.has(areaId) || !byArea.has(areaId)) return;
    if (visiting.has(areaId)) { report('AREA_CYCLE', `/areas/${String(areaId)}`, 'Area parents must be acyclic.'); return; }
    visiting.add(areaId);
    const parent = byArea.get(areaId)?.parent;
    if (parent) visitArea(parent);
    visiting.delete(areaId); visited.add(areaId);
  };
  for (const areaId of areaIds) visitArea(areaId);
  for (const { area, path } of areaRows) {
    const childCount = areas.filter(candidate => candidate?.parent === area.id).length;
    if (!(Array.isArray(area.nodes) && area.nodes.length) && childCount === 0) report('LAYOUT_COVERAGE', path, 'An area needs at least one direct node or child area.');
  }

  const pageNotes: { note: Record<string, any>; path: string }[] = [], legendSamples: {kind: string; id: any; path: string}[] = [];
  if (has(source, 'page') && exact(source.page, '/page', [], ['eyebrow', 'footer', 'notes', 'legend'])) {
    if (has(source.page, 'eyebrow')) text(source.page.eyebrow, '/page/eyebrow', 120);
    if (has(source.page, 'footer')) text(source.page.footer, '/page/footer', 1_024);
    if (has(source.page, 'notes')) list(source.page.notes, '/page/notes', 16, (note, path) => {
      if (!exact(note, path, ['id', 'text'], ['area', 'cell', 'below', 'tone'])) return;
      id(note.id, `${path}/id`); remember(note.id, `${path}/id`, 'Note');
      text(note.text, `${path}/text`, 1_024);
      if (has(note, 'area')) id(note.area, `${path}/area`);
      if (has(note, 'below')) id(note.below, `${path}/below`);
      if (has(note, 'cell')) list(note.cell, `${path}/cell`, 3, (value, cellPath, index) => integer(value, cellPath, index === 2 ? 1 : 0, index === 2 ? 64 : 63), 2);
      if (has(note, 'cell') && has(note, 'below')) report('GRID_CELL_CONFLICT', path, 'Page note cell and below placement are mutually exclusive.');
      if (has(note, 'tone')) oneOf(note.tone, `${path}/tone`, ['normal', 'aside']);
      pageNotes.push({ note, path });
    });
    if (has(source.page, 'legend') && source.page.legend !== false) {
      const legend = source.page.legend, path = '/page/legend', legendIds = new Set();
      if (exact(legend, path, ['mode'], ['title', 'position', 'items', 'cardAnatomy'])) {
        oneOf(legend.mode, `${path}/mode`, ['auto', 'declared']);
        if (legend.mode === 'auto' && has(legend, 'items')) report('LAYOUT_MODE_CONFLICT', `${path}/items`, 'Auto legend items are generated; use declared mode for authored items.');
        if (legend.mode === 'declared' && !has(legend, 'items')) report('REQUIRED_FIELD', `${path}/items`, 'Declared legend mode requires items.');
        if (has(legend, 'title')) text(legend.title, `${path}/title`, 120);
        if (has(legend, 'position')) oneOf(legend.position, `${path}/position`, ['bottom', 'bottom-right']);
        if (has(legend, 'cardAnatomy')) {
          const anatomy = legend.cardAnatomy, anatomyPath = `${path}/cardAnatomy`;
          if (typeof anatomy === 'boolean') {
            // Accepted boolean toggle.
          } else if (record(anatomy)) {
            if (exact(anatomy, anatomyPath, [], ['title', 'slots', 'note'])) {
              if (has(anatomy, 'title')) text(anatomy.title, `${anatomyPath}/title`, 120);
              if (has(anatomy, 'slots')) list(anatomy.slots, `${anatomyPath}/slots`, 4, (slot, slotPath) => {
                text(slot, slotPath, 80);
              }, 1);
              if (has(anatomy, 'note')) text(anatomy.note, `${anatomyPath}/note`, 240);
            }
          } else {
            report('INVALID_TYPE', anatomyPath, 'Expected a boolean or card anatomy object.');
          }
        }
        if (has(legend, 'items')) list(legend.items, `${path}/items`, 128, (item, itemPath) => {
          if (!exact(item, itemPath, ['id', 'label', 'sample'])) return;
          if (legendIds.has(item.id)) report('DUPLICATE_ID', itemPath + '/id', 'Legend item IDs must be unique within the legend.');
          legendIds.add(item.id);
          id(item.id, `${itemPath}/id`); text(item.label, `${itemPath}/label`, 256);
          if (exact(item.sample, `${itemPath}/sample`, [], ['node', 'relation', 'area'])) {
            const keys = ['node', 'relation', 'area'].filter(key => has(item.sample, key));
            if (keys.length !== 1) report('INVALID_VALUE', `${itemPath}/sample`, 'Legend sample must name exactly one node, relation, or area.');
            for (const key of keys) {
              id(item.sample[key], `${itemPath}/sample/${key}`);
              legendSamples.push({ kind: key, id: item.sample[key], path: `${itemPath}/sample/${key}` });
            }
          }
        });
      }
    }
  }

  const layout = source.layout, validatedHints: Record<string, any>[] = [];
  const gridCells = new Map();
  if (exact(layout, '/layout', ['mode'], ['direction', 'hints', 'cells', 'gap', 'positions', 'routing', 'cardWidthPolicy'])) {
    oneOf(layout.mode, '/layout/mode', ['auto', 'grid', 'explicit']);
    if (has(layout, 'routing')) {
      oneOf(layout.routing, '/layout/routing', RELATION_SHAPES);
    }
    if (has(layout, 'cardWidthPolicy')) {
      const policy = layout.cardWidthPolicy, path = '/layout/cardWidthPolicy';
      if (!supportsCardWidthControl(source.profile)) report('PROFILE_KIND', path, 'Card width policy requires a title-first profile or task-card-v1.');
      if (exact(policy, path, ['mode'], ['maxWidth', 'hexagonMaxWidth'])) {
        oneOf(policy.mode, `${path}/mode`, ['tier', 'fit-title']);
        for (const field of ['maxWidth', 'hexagonMaxWidth']) if (has(policy, field)) {
          if (policy.mode === 'tier') report('INVALID_VALUE', at(path, field), 'Width caps require fit-title mode.');
          if (policy.mode === 'fit-title') finite(policy[field], at(path, field), FIT_TITLE_MIN_CAP, FIT_TITLE_MAX_CAP);
        }
      }
    }
    const allowedByMode: Record<string, string[]> = {
      auto: ['mode', 'direction', 'hints', 'routing', 'cardWidthPolicy'],
      grid: ['mode', 'cells', 'gap', 'routing', 'cardWidthPolicy'],
      explicit: ['mode', 'positions', 'routing', 'cardWidthPolicy'],
    };
    const allowed = Object.hasOwn(allowedByMode, layout.mode) ? allowedByMode[layout.mode] : ['mode'];
    for (const field of Object.keys(layout)) if (!allowed.includes(field)) report('LAYOUT_MODE_CONFLICT', `/layout/${field}`, `Field ${field} is not available in ${String(layout.mode)} mode.`);
    if (has(layout, 'direction')) oneOf(layout.direction, '/layout/direction', ['TB', 'LR']);
    const boundedHintCatalog = Array.isArray(layout.hints) && layout.hints.length <= 500;
    if (has(layout, 'hints')) list(layout.hints, '/layout/hints', 500, (hint, path) => {
      const before = issueCount;
      if (!record(hint)) { report('INVALID_TYPE', path, 'Expected a layout hint object.'); return; }
      const forms = ['row', 'column', 'lane'].filter(key => has(hint, key));
      if (forms.length) {
        if (forms.length !== 1 || Object.keys(hint).length !== 1) report('LAYOUT_MODE_CONFLICT', path, 'A row, column, or lane hint must be the only form in its record.');
        const members = idList(hint[forms[0]], `${path}/${forms[0]}`, 500);
        for (const [index, nodeId] of members.entries()) if (!nodeIds.has(nodeId)) report('BROKEN_REFERENCE', `${path}/${forms[0]}/${index}`, `Unknown node ID ${String(nodeId)}.`);
        if (boundedHintCatalog && issueCount === before) validatedHints.push({ [forms[0]]: members });
      } else if (exact(hint, path, ['node'], ['place', 'below', 'rightOf'])) {
        id(hint.node, `${path}/node`);
        if (!nodeIds.has(hint.node)) report('BROKEN_REFERENCE', `${path}/node`, `Unknown node ID ${String(hint.node)}.`);
        const choices = ['place', 'below', 'rightOf'].filter(key => has(hint, key));
        if (choices.length !== 1) report('LAYOUT_MODE_CONFLICT', path, 'A node hint needs exactly one of place, below, or rightOf.');
        if (has(hint, 'place')) oneOf(hint.place, `${path}/place`, ['top', 'bottom', 'left', 'right']);
        for (const key of ['below', 'rightOf']) if (has(hint, key)) {
          id(hint[key], `${path}/${key}`);
          if (!nodeIds.has(hint[key])) report('BROKEN_REFERENCE', `${path}/${key}`, `Unknown node ID ${String(hint[key])}.`);
        }
        if (boundedHintCatalog && issueCount === before) validatedHints.push(hint);
      }
    });
    if (layout.mode === 'grid' && record(layout.cells)) {
      for (const field of Object.keys(layout.cells)) {
        if (!nodeIds.has(field)) report('BROKEN_REFERENCE', `/layout/cells/${field}`, `Unknown node ID ${field}.`);
        list(layout.cells[field], `/layout/cells/${field}`, 2, (value, path) => integer(value, path, 0, 63), 2);
      }
      for (const nodeId of nodeIds) if (!has(layout.cells, nodeId)) report('LAYOUT_COVERAGE', '/layout/cells', `Grid is missing node ${nodeId}.`);
      const occupied = new Map();
      for (const [nodeId, cell] of Object.entries(layout.cells)) if (Array.isArray(cell) && cell.length === 2) {
        const key = `${cell[0]},${cell[1]}`;
        if (occupied.has(key)) report('GRID_CELL_CONFLICT', `/layout/cells/${nodeId}`, `Grid cell ${key} is already occupied by ${occupied.get(key)}.`);
        occupied.set(key, nodeId);
        gridCells.set(nodeId, cell);
      }
    } else if (layout.mode === 'grid') report('INVALID_TYPE', '/layout/cells', 'Grid mode requires an ID-keyed cells object.');
    if (has(layout, 'gap')) list(layout.gap, '/layout/gap', 2, (value, path) => finite(value, path, 24, 240), 2);
    if (layout.mode === 'explicit' && record(layout.positions)) {
      for (const [nodeId, position] of Object.entries(layout.positions)) {
        if (!nodeIds.has(nodeId)) report('BROKEN_REFERENCE', `/layout/positions/${nodeId}`, `Unknown node ID ${nodeId}.`);
        point(position, `/layout/positions/${nodeId}`);
      }
      for (const nodeId of nodeIds) if (!has(layout.positions, nodeId)) report('LAYOUT_COVERAGE', '/layout/positions', `Explicit layout is missing node ${nodeId}.`);
    } else if (layout.mode === 'explicit') report('INVALID_TYPE', '/layout/positions', 'Explicit mode requires an ID-keyed positions object.');
  }

  if (validatedHints.length) {
    const graph = {
      row: new Map([...nodeIds].map(nodeId => [nodeId, [] as string[]])),
      column: new Map([...nodeIds].map(nodeId => [nodeId, [] as string[]])),
    };
    const aligned = { row: new Set(), column: new Set() };
    const pairKey = (left: string, right: string) => left < right ? `${left}\u0000${right}` : `${right}\u0000${left}`;
    for (const hint of validatedHints) {
      let axis: 'row' | 'column' | undefined, members: string[] = [];
      if (Array.isArray(hint.row)) { axis = 'row'; members = hint.row; }
      else if (Array.isArray(hint.column)) { axis = 'column'; members = hint.column; }
      else if (Array.isArray(hint.lane)) { axis = (layout.direction ?? 'TB') === 'TB' ? 'column' : 'row'; members = hint.lane; }
      if (axis) {
        for (let left = 0; left < members.length; left += 1) {
          if (left + 1 < members.length) graph[axis].get(members[left])?.push(members[left + 1]);
          for (let right = left + 1; right < members.length; right += 1) aligned[axis].add(pairKey(members[left], members[right]));
        }
      } else if (typeof hint.node === 'string') {
        if (typeof hint.below === 'string') graph.column.get(hint.below)?.push(hint.node);
        if (typeof hint.rightOf === 'string') graph.row.get(hint.rightOf)?.push(hint.node);
      }
    }
    for (const key of aligned.row) if (aligned.column.has(key)) report('LAYOUT_MODE_CONFLICT', '/layout/hints', 'The same nodes cannot share both a hard row and a hard column.');
    for (const [axis, adjacency] of Object.entries(graph)) {
      const visitingHints = new Set(), visitedHints = new Set();
      const visitHint = (nodeId: string): void => {
        if (visitedHints.has(nodeId)) return;
        if (visitingHints.has(nodeId)) { report('LAYOUT_MODE_CONFLICT', '/layout/hints', `${axis} ordering constraints must be acyclic.`); return; }
        visitingHints.add(nodeId);
        for (const child of adjacency.get(nodeId) ?? []) visitHint(child);
        visitingHints.delete(nodeId); visitedHints.add(nodeId);
      };
      for (const nodeId of nodeIds) visitHint(nodeId);
    }
  }

  for (const [index, relation] of relations.entries()) {
    const shape = effectiveRelationShape(relation, layout?.routing ?? 'curved');
    if (shape === 'straight' && relation?.route) report('SHAPE_ROUTE_CONFLICT', `/relations/${index}/route`, 'Straight relations cannot declare waypoints.');
    if (shape !== 'orthogonal') continue;
    const waypoints = relation?.route?.waypoints;
    if (!Array.isArray(waypoints)) continue;
    for (let pointIndex = 1; pointIndex < waypoints.length; pointIndex += 1) {
      const left = waypoints[pointIndex - 1], right = waypoints[pointIndex];
      if (record(left) && record(right) && left.x !== right.x && left.y !== right.y) report('UNSUPPORTED_ROUTE_STYLE',
        `/relations/${index}/route/waypoints/${pointIndex}`, 'Orthogonal author waypoints cannot form diagonal segments.');
    }
  }

  if (isEditorialPresentationProfile(source.profile)) {
    if (source.profile === EDITORIAL_PROFILE && !has(source, 'accent')) report('ACCENT_REQUIRED', '/accent', 'editorial-v1 requires one internal accent node ID.');
    if (has(source, 'accent')) {
      id(source.accent, '/accent');
      const accent = nodes.find(node => node?.id === source.accent);
      if (!accent) report('BROKEN_REFERENCE', '/accent', `Unknown accent node ${String(source.accent)}.`);
      else if (accent.kind === 'external' || accent.external === true) report('ACCENT_EXTERNAL', '/accent', 'Editorial accent must reference an internal node.');
    }
  } else if (has(source, 'accent')) report('PROFILE_KIND', '/accent', 'C4 profile does not accept an accent node.');

  for (const { note, path } of pageNotes) {
    if (has(note, 'area') && !areaIds.has(note.area)) report('BROKEN_REFERENCE', `${path}/area`, `Unknown area ID ${String(note.area)}.`);
    if (has(note, 'below') && !nodeIds.has(note.below)) report('BROKEN_REFERENCE', `${path}/below`, `Unknown node ID ${String(note.below)}.`);
    if (has(note, 'cell') && source.layout?.mode !== 'grid') report('GRID_CELL_CONFLICT', `${path}/cell`, 'Page note cells require grid layout.');
    if (has(note, 'area') && has(note, 'below') && directMembership.get(note.below) !== note.area) report('LAYOUT_COVERAGE', path, 'Page note area and below node must agree on direct area membership.');
  }
  for (const sample of legendSamples) {
    const catalog = sample.kind === 'node' ? nodeIds : sample.kind === 'relation' ? relationIds : areaIds;
    if (!catalog.has(sample.id)) report('BROKEN_REFERENCE', sample.path, `Unknown ${sample.kind} ID ${String(sample.id)}.`);
  }
  const cellNotes = pageNotes.filter(({ note }) => Array.isArray(note.cell) && note.cell.length >= 2);
  for (const [index, { note, path }] of cellNotes.entries()) {
    const [row, column, declaredSpan] = note.cell, span = declaredSpan ?? 1;
    if (Number.isInteger(column) && Number.isInteger(span) && column + span > 64) report('OUT_OF_RANGE', `${path}/cell`, 'Page note column span must stay within columns 0–63.');
    if (source.layout?.mode !== 'grid' || ![row, column, span].every(Number.isInteger)
        || row < 0 || row > 63 || column < 0 || column > 63 || span < 1 || span > 64 || column + span > 64) continue;
    for (let covered = column; covered < column + span; covered += 1) {
      if (![...gridCells.values()].some(cell => cell[1] === covered)) report('LAYOUT_COVERAGE', `${path}/cell`, `Spanning note references empty column ${covered}.`);
    }
    if ([...gridCells.values()].some(cell => cell[0] === row && cell[1] >= column && cell[1] < column + span)) report('GRID_CELL_CONFLICT', `${path}/cell`, 'Page note cell overlaps a node cell.');
    for (const other of cellNotes.slice(0, index).map(item => item.note)) {
      const [otherRow, otherColumn, otherDeclaredSpan] = other.cell, otherSpan = otherDeclaredSpan ?? 1;
      if (row === otherRow && column < otherColumn + otherSpan && otherColumn < column + span) report('GRID_CELL_CONFLICT', `${path}/cell`, 'Page note cell overlaps another page note.');
    }
  }

  if (truncated) diagnostics.push({ code: 'DIAGNOSTICS_OMITTED', path: '', message: 'Additional source diagnostics were omitted after the first 100.' });
  if (source.readingTree !== undefined && !diagnostics.length) {
    const problem = readingTreeProblem(source.readingTree, [...nodeIds], source.relations ?? []);
    if (problem) report('INVALID_READING_TREE', '/readingTree', problem);
  }
  if (diagnostics.length) throw new DrawSourceError(diagnostics);
  return Object.freeze(source) as Readonly<DiagramSource>;
}
