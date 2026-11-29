import type { SourceDiagnostic } from '../source/types.js';
import { DrawSourceError } from '../source/errors.js';
import { citationDiagnostics } from '../source/citations.js';
import { isMarkdownText } from '../source/safety.js';
import type { LineOrigin } from './includes.js';
import { namedObjects, resolve, type NamedObject } from './placement.js';
import { refusal, type DetailsRecord } from './records.js';
import type { TransferElement, TransferPage } from './scene.js';

/** The details of every element are CommonMark kept as written. */
export const DETAILS_FORMAT = 'commonmark-v1';
/** The limits of the previous Draw dialect for raw CommonMark details and sources; its citation rules check each source. */
const DETAILS_LIMIT = 16_384;
const SOURCES_LIMIT = 16;

/** The details and sources of one named element of a page. */
export interface DetailsEntry {
  /** The element's full name, `customData.plantuml.name` in the scene. */
  name: string;
  kind: string;
  /** The scene element links bind to: its binding frame or main shape, else its first element. */
  sceneId: string;
  details?: string;
  detailsFormat?: typeof DETAILS_FORMAT;
  sources?: string[];
}
/** The `<stem>.details.json` written beside a page's scene that has details records. */
export interface DetailsReport {
  version: 1;
  page: number;
  scene: string;
  elements: DetailsEntry[];
}
/** A page's details and, for each entry, the line of its first record. */
export interface DetailsBinding {
  report: DetailsReport;
  origins: LineOrigin[];
}

/**
 * A name such as `a->b` or `a-b` whose two ends name the ends of a link of
 * the page: such a link has no name of its own. Undefined when no link of
 * the page joins the two elements.
 */
function linkEnds(page: TransferPage, objects: readonly NamedObject[], name: string): [string, string] | undefined {
  const linked = new Set(page.elements.flatMap(element => {
    const address = (element.customData as { plantuml?: { from?: string; to?: string } } | undefined)?.plantuml;
    return address?.from && address.to ? [`${address.from}\u0000${address.to}`, `${address.to}\u0000${address.from}`] : [];
  }));
  for (const match of name.matchAll(/\s*(?:<-+|-+>|\.+>|-+)\s*/g)) {
    const [from, to] = [resolve(objects, name.slice(0, match.index)), resolve(objects, name.slice(match.index + match[0].length))];
    if (from.length === 1 && to.length === 1 && linked.has(`${from[0]!.name}\u0000${to[0]!.name}`)) return [from[0]!.name, to[0]!.name];
  }
  return undefined;
}

/**
 * Bind one page's `LM_Details` and `LM_Sources` records to the named
 * elements of its transferred scene. A record names an element as `place`
 * does: its full name, or the last dotted segment when that is unique.
 * Records for one element join in source order: details as paragraphs
 * (`\n\n`), sources one after another, at most 16 in all. Elements come in
 * the order of their first record. Undefined for a page without records.
 *
 * Refuses, with the record's line: `DRAW_NAME_UNKNOWN` (no named element,
 * which also covers an element PlantUML gives no name, such as an activity
 * step), `DRAW_NAME_AMBIGUOUS`, `DRAW_DETAILS_UNSUPPORTED` (a link: PlantUML
 * 1.2026.6 names only its ends, which parallel links share) and
 * `DRAW_DETAILS_INVALID` (details without text, over 16384 characters or
 * with control characters; a source the previous dialect's citation rules
 * refuse: anything but a portable relative path, optionally with `:line` or
 * `:start-end`; more than 16 sources).
 */
export function detailsOf(page: TransferPage, records: readonly DetailsRecord[] | undefined, { pageNumber = 1, scene = '' }: { pageNumber?: number; scene?: string } = {}):
  DetailsBinding | undefined {
  if (!records?.length) return undefined;
  const objects = namedObjects(page.elements);
  const problems: SourceDiagnostic[] = [];
  const entries = new Map<NamedObject, { entry: DetailsEntry; details: string[]; origin: LineOrigin }>();
  for (const record of records) {
    const found = resolve(objects, record.name);
    if (found.length !== 1) {
      const ends = found.length ? undefined : linkEnds(page, objects, record.name);
      problems.push(found.length > 1
        ? refusal('DRAW_NAME_AMBIGUOUS', `${record.name} names ${found.length} elements on page ${pageNumber} (${found.map(object => `${object.kind} ${object.name}`).join(', ')}); write the full name.`, record.origin)
        : ends
          ? refusal('DRAW_DETAILS_UNSUPPORTED', `${record.name} names a link between ${ends[0]} and ${ends[1]}. A PlantUML link has no name of its own in the scene, only its ends, which another link can share, so it cannot carry details; put them on one of its ends.`, record.origin)
          : refusal('DRAW_NAME_UNKNOWN', `Page ${pageNumber} has no named element ${record.name}. Details attach to elements PlantUML names (data-qualified-name or Graphviz title), not to visible labels; an element without a name, such as an activity step, cannot carry them. Named elements: ${objects.map(object => object.name).join(', ') || 'none'}.`, record.origin));
      continue;
    }
    const object = found[0]!;
    const target: TransferElement = object.target ?? object.elements[0]!;
    const item = entries.get(object) ?? { entry: { name: object.name, kind: object.kind, sceneId: target.id }, details: [], origin: record.origin };
    entries.set(object, item);
    if (record.details !== undefined) {
      if (!record.details.trim()) problems.push(refusal('DRAW_DETAILS_INVALID', `The details block of ${record.name} has no text.`, record.origin));
      else if (!isMarkdownText(record.details)) problems.push(refusal('DRAW_DETAILS_INVALID', `The details of ${record.name} contain control characters.`, record.origin));
      item.details.push(record.details);
      if (item.details.join('\n\n').length > DETAILS_LIMIT) {
        problems.push(refusal('DRAW_DETAILS_INVALID', `The details of ${object.name} exceed ${DETAILS_LIMIT} characters.`, record.origin));
      }
    }
    for (const source of record.sources ?? []) {
      for (const problem of citationDiagnostics(source)) {
        problems.push(refusal('DRAW_DETAILS_INVALID', `Source ${source} of ${record.name}: ${problem.message}`, record.origin));
      }
    }
    if (record.sources) {
      const sources = [...(item.entry.sources ?? []), ...record.sources];
      if (sources.length > SOURCES_LIMIT) problems.push(refusal('DRAW_DETAILS_INVALID', `${object.name} has ${sources.length} sources; at most ${SOURCES_LIMIT} are allowed.`, record.origin));
      item.entry.sources = sources;
    }
  }
  if (problems.length) throw new DrawSourceError(problems);
  const items = [...entries.values()];
  return {
    report: {
      version: 1, page: pageNumber, scene,
      elements: items.map(({ entry, details }) => {
        const { sources, ...rest } = entry;
        return { ...rest, ...(details.length ? { details: details.join('\n\n'), detailsFormat: DETAILS_FORMAT } : {}), ...(sources ? { sources } : {}) };
      }),
    },
    origins: items.map(item => item.origin),
  };
}

/**
 * Confirm that every entry of a page's details names an element of the
 * scene that was written: the element with `sceneId` exists and carries the
 * entry's name in `customData.plantuml.name`. Refuses with
 * `DRAW_DETAILS_UNBOUND` otherwise, at the line of the entry's first record.
 */
export function confirmDetails({ report, origins }: DetailsBinding, scene: { elements: ReadonlyArray<{ id: string; isDeleted?: boolean; customData?: unknown }> }): void {
  const byId = new Map(scene.elements.filter(element => !element.isDeleted).map(element => [element.id, element]));
  const problems = report.elements.flatMap((entry, index) =>
    (byId.get(entry.sceneId)?.customData as { plantuml?: { name?: string } } | undefined)?.plantuml?.name === entry.name ? []
      : [refusal('DRAW_DETAILS_UNBOUND', `The scene ${report.scene} has no element ${entry.sceneId} named ${entry.name}, so its details cannot be written.`, origins[index])]);
  if (problems.length) throw new DrawSourceError(problems);
}
