import type { SourceDiagnostic } from '../source/types.js';
import { DrawSourceError } from '../source/errors.js';
import { stripComments } from './comments.js';
import type { LineOrigin } from './includes.js';

/**
 * Draw's records in a PlantUML source: comment lines that PlantUML ignores
 * and Draw reads after include expansion, so PlantUML draws the source as
 * without them.
 *
 * ```text
 * 'draw: place <name> at (<x>, <y>)
 * 'draw: grid step (<x>, <y>)
 * /' LM_Details(<name>)
 * CommonMark text
 * '/
 * ' LM_Sources(<name>, <source>, …)
 * ```
 *
 * `./placement.ts` applies `place` and `grid step`; `./details.ts` binds
 * details and sources to the scene.
 */
export const DRAW_PREFIX = "'draw:";

const NUMBER = String.raw`([-+]?\d+(?:\.\d+)?)`;
const PAIR = String.raw`\(\s*${NUMBER}\s*,\s*${NUMBER}\s*\)`;
const PLACE = new RegExp(String.raw`^place\s+(?:"([^"]+)"|([^\s"()]+))\s+at\s*${PAIR}$`);
const GRID_STEP = new RegExp(String.raw`^grid\s+step\s*${PAIR}$`);
const START = /^@start\w*/i;
const NEWPAGE = /^newpage\b/i;

type Cell = [number, number];
export interface PlaceRecord { name: string; cell: [number, number]; origin: LineOrigin }
export interface PageRecords {
  page: number;
  place: PlaceRecord[];
  details: DetailsRecord[];
  step?: { x: number; y: number; origin: LineOrigin };
}

export const refusal = (code: string, message: string, origin?: LineOrigin): SourceDiagnostic => ({
  code, path: '/source', severity: 'error', message, ...(origin ? { ...origin, column: 1 } : {}),
});

const isHalf = (value: number) => Math.abs(value * 2 - Math.round(value * 2)) < 1e-9;

// Preprocessor directives that cannot define or move a page break; any other one
// (`!define`, `!procedure`, `!function`, `!unquoted`, `!if`, `!$var = …`, …) can.
const INERT_DIRECTIVE = /^!(?:include\w*|pragma|theme|log|assert|dump_memory|startsub|endsub)\b/i;
// Multi-line text blocks, inside which `newpage` is text.
const TEXT_OPEN = /^(?:(?:floating\s+)?[rh]?note\b(?!\s+")(?!.*:)|legend\b|ref\s+over\b(?!.*:)|(?:(?:left|right|center)\s+)?(?:header|footer)\s*$|title\s*$|caption\s*$)/i;
const TEXT_CLOSE = /^end\s*(?:[rh]?note|legend|ref|header|footer|title|caption)\b/i;

/** Kept by `LM_Details` and `LM_Sources` records for one named element. */
export interface DetailsRecord {
  name: string;
  /** CommonMark text of a `/' LM_Details(<name>)` … `'/` block, its lines as written. */
  details?: string;
  /** Sources of a `' LM_Sources(<name>, <source>, …)` line, in order. */
  sources?: string[];
  origin: LineOrigin;
}

type Found = { page: number; record: { place: PlaceRecord } | { step: NonNullable<PageRecords['step']> } | { details: DetailsRecord } };

/** The records of an expanded source as read from its text, before the pages PlantUML drew are known. */
export interface DrawRecordScan {
  found: Found[];
  /** Pages counted at each `@start…` line and `newpage` outside text blocks (at least 1). */
  pages: number;
  /** The first preprocessor directive that can define or move a page break. */
  directive?: LineOrigin;
  /** Refusals of malformed `'draw:` records, given with the page refusals by {@link recordsByPage}. */
  problems: SourceDiagnostic[];
  /** Refusals of malformed details records (`DRAW_DETAILS_FORM`), which need no page and stop the build before PlantUML runs. */
  forms: SourceDiagnostic[];
  /**
   * Lines in the raw form of the previous dialect, `LM_Details(id) <<DELIMITER`.
   * They are PlantUML's: text in a label or note, or an error that
   * {@link detailsCallFailure} explains.
   */
  rawDetails: Array<{ origin: LineOrigin; head: string }>;
}

// `LM_Details` and `LM_Sources` records: PlantUML comments, so PlantUML draws the source as without them.
const DETAILS_RECORD = /^LM_(?:Details|Sources)\b/;
const DETAILS_OPEN = /^LM_Details\s*\(\s*(?:"([^"]+)"|([^\s"(),]+))\s*\)$/;
const SOURCES_LINE = /^LM_Sources\s*\((.*)\)$/;
const RAW_DETAILS = /^LM_Details\s*\([^)]*\)\s*<</;
const DIAGRAM_START = /^@start\w*/i;
const DIAGRAM_END = /^@end\w*/i;
const DETAILS_HINT = "Write details as a block comment that opens with /' LM_Details(<name>) and closes with '/ on its own line, "
  + "and sources as a line comment ' LM_Sources(<name>, <source>, …); or build the previous Draw dialect with --mode legacy.";

/**
 * Split `a, "b, c", d` at commas outside double quotes. A quoted argument is
 * kept exactly without its quotes; an unquoted one is trimmed. Undefined when
 * a quote is not closed or stands inside an argument.
 */
function splitArguments(text: string): string[] | undefined {
  const parts: string[] = [];
  let current = '', quoted = false;
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    if (char === ',' && !quoted) {
      parts.push(current);
      current = '';
    } else current += char;
  }
  if (quoted) return undefined;
  parts.push(current);
  const args: string[] = [];
  for (const part of parts) {
    const value = part.trim();
    const inner = value.length >= 2 && value.startsWith('"') && value.endsWith('"') ? value.slice(1, -1) : value;
    if (inner.includes('"')) return undefined;
    args.push(inner);
  }
  return args;
}

const rawHint = (head: string) => `${head} <<… is a raw details block of the previous Draw dialect and is not PlantUML. `
  + `Put the CommonMark text in a block comment: /' ${head} on its own line, the text as written, then '/ on its own line; or build with --mode legacy.`;

/**
 * A diagram boundary inside a `/' LM_Details(<name>)` block of one file, read
 * as PlantUML reads the file: it finds `@start…` and `@end…` lines before it
 * removes comments, so such a line would split the diagram while Draw read it
 * as details. Every `@start…` line starts a diagram; an `@end…` line ends one
 * only after a start, so one before the first diagram bounds nothing.
 * Undefined when the lines have no such boundary.
 */
export function detailsBlockBoundary(lines: ReadonlyArray<{ text: string; line: number }>, sourcePath: string): SourceDiagnostic | undefined {
  let inBlock = false, inDiagram = false, details: number | undefined;
  for (const { text, line } of lines) {
    const wasInBlock = inBlock;
    const trimmed = text.trim();
    inBlock = stripComments(text, inBlock).inBlock;
    const boundary = DIAGRAM_START.test(trimmed) || (inDiagram && DIAGRAM_END.test(trimmed));
    if (DIAGRAM_START.test(trimmed)) inDiagram = true;
    else if (DIAGRAM_END.test(trimmed)) inDiagram = false;
    if (!wasInBlock && inBlock) details = DETAILS_RECORD.test(trimmed.slice(2).trim()) ? line : undefined;
    else if (wasInBlock && details !== undefined && boundary) {
      return refusal('DRAW_DETAILS_FORM', `The details block opened at line ${details} holds ${trimmed.split(/\s/)[0]}, which PlantUML reads as a diagram boundary even in a comment. Remove the line or change it.`, { sourcePath, line });
    }
  }
  return undefined;
}

/**
 * A details block of an included file that PlantUML includes only in part:
 * some of its lines, from `/' LM_Details(<name>)` to `'/`, are among the
 * `selected` lines (the sub `!includesub` selects, or the file's first
 * diagram) and some are not. Its kept lines would read as other records or
 * text, so the build refuses it. A block wholly outside the selection is not
 * read; one wholly inside is read as usual. Undefined when there is none.
 */
export function partlySelectedDetails(file: ReadonlyArray<{ text: string; line: number }>, selected: ReadonlyArray<{ line: number }>,
  sourcePath: string): SourceDiagnostic | undefined {
  const chosen = new Set(selected.map(entry => entry.line));
  let inBlock = false, block: number[] | undefined;
  const partial = (lines: number[]) => {
    const kept = lines.filter(line => chosen.has(line)).length;
    return kept > 0 && kept < lines.length;
  };
  for (const { text, line } of file) {
    const wasInBlock = inBlock;
    inBlock = stripComments(text, inBlock).inBlock;
    if (!wasInBlock && inBlock) block = DETAILS_RECORD.test(text.trim().slice(2).trim()) ? [line] : undefined;
    else if (wasInBlock && block) {
      block.push(line);
      if (!inBlock && partial(block)) break;
      if (!inBlock) block = undefined;
    }
  }
  return block && partial(block)
    ? refusal('DRAW_DETAILS_FORM', `The details block opened at line ${block[0]} is only partly in the lines PlantUML includes from this file (lines ${block[0]}–${block.at(-1)}). `
      + 'Keep the whole block inside the selected sub or diagram, or wholly outside it.', { sourcePath, line: block[0]! })
    : undefined;
}

/**
 * Read the Draw records of an expanded source: `'draw:` lines, and the
 * details of named elements, `/' LM_Details(<name>)` … `'/` blocks and
 * `' LM_Sources(<name>, <source>, …)` lines. Records inside another block
 * comment are text. A details block opens alone on its line and closes with
 * `'/` alone on its line of the same file; its lines in between are kept as
 * written. Any other comment that starts with `LM_Details` or `LM_Sources`
 * is refused with `DRAW_DETAILS_FORM`: a one-line block, a block at the end of
 * a line, a details line comment, a sources block, a block whose lines are
 * not consecutive in its file (it spans `!startsub` or `!endsub`). A line
 * that calls `LM_Details` or `LM_Sources` is PlantUML's and no record: text
 * in a label or note, a procedure of the source, or, in the raw form
 * `LM_Details(id) <<DELIMITER`, an error that {@link detailsCallFailure}
 * explains. A source that includes the previous dialect's stub gets the
 * warning `TRANSFER_LEGACY_DIALECT` when its includes are expanded.
 * Other refusals: `DRAW_COMMAND_UNKNOWN`, `DRAW_COMMAND_INVALID`,
 * `DRAW_CELL_INVALID`. The scan does not throw; {@link recordsByPage} does.
 */
export function scanDrawRecords(text: string, origins: readonly LineOrigin[]): DrawRecordScan {
  const found: Found[] = [];
  const problems: SourceDiagnostic[] = [], forms: SourceDiagnostic[] = [];
  const rawDetails: DrawRecordScan['rawDetails'] = [];
  let inBlock = false, page = 0, started = false, inText = false;
  let directive: LineOrigin | undefined;
  let open: { name: string; origin: LineOrigin; page: number; lines: string[]; last: LineOrigin; broken?: LineOrigin } | undefined;
  text.split(/\r?\n/).forEach((line, index) => {
    const origin = origins[index] ?? { sourcePath: '', line: index + 1 };
    const wasInBlock = inBlock;
    const stripped = stripComments(line, inBlock);
    inBlock = stripped.inBlock;
    const code = stripped.code.trim();
    if (code.startsWith('!') && !INERT_DIRECTIVE.test(code)) directive ??= origin;
    if (inText) {
      if (TEXT_CLOSE.test(code)) inText = false;
    } else if (START.test(code)) {
      page += 1;
      started = true;
    } else if (NEWPAGE.test(code)) page += 1;
    else if (TEXT_OPEN.test(code)) inText = true;
    const trimmed = line.trim();
    const at = started ? page : 1;
    if (open) {
      // A block keeps the lines of its file in order; !includesub leaves out the lines between two parts.
      if (origin.sourcePath === open.last.sourcePath && origin.line !== open.last.line + 1) open.broken ??= origin;
      open.last = origin;
      if (inBlock) open.lines.push(line);
      else {
        // An included file that ends inside the block is closed by the expansion, not by its author.
        if (origin.sourcePath !== open.origin.sourcePath) {
          forms.push(refusal('DRAW_DETAILS_FORM', `The details block of ${open.name} is never closed in its file; close it with '/ alone on its line.`, open.origin));
        } else if (open.broken) {
          forms.push(refusal('DRAW_DETAILS_FORM', `The details block of ${open.name} spans a !startsub or !endsub line: PlantUML leaves out its lines before line ${open.broken.line}. Keep the whole block in one part.`, open.origin));
        } else if (line.replace(/\t/g, ' ').trim() !== "'/") {
          forms.push(refusal('DRAW_DETAILS_FORM', `Close the details block of ${open.name} with '/ alone on its line; read: ${trimmed}`, origin));
        } else found.push({ page: open.page, record: { details: { name: open.name, details: open.lines.join('\n'), origin: open.origin } } });
        open = undefined;
      }
      return;
    }
    if (wasInBlock) return;
    if (stripped.trailing !== undefined && DETAILS_RECORD.test(line.slice(stripped.trailing + 2).trim())) {
      forms.push(refusal('DRAW_DETAILS_FORM', `A details record cannot end a line. ${DETAILS_HINT} Read: ${trimmed}`, origin));
    }
    const comment = trimmed.startsWith("/'") ? trimmed.slice(2).trim() : trimmed.startsWith("'") ? trimmed.slice(1).trim() : undefined;
    if (comment !== undefined && DETAILS_RECORD.test(comment)) {
      const head = DETAILS_OPEN.exec(comment), sources = SOURCES_LINE.exec(comment);
      if (trimmed.startsWith("/'") && head && inBlock) open = { name: head[1] ?? head[2]!, origin, page: at, lines: [], last: origin };
      else if (!trimmed.startsWith("/'") && sources) {
        const args = splitArguments(sources[1]!);
        if (!args || args.length < 2 || args.some(arg => !arg)) {
          forms.push(refusal('DRAW_DETAILS_FORM', `Write ' LM_Sources(<name>, <source>, …) with a name and at least one source, none empty; quote a value with a comma. Read: ${trimmed}`, origin));
        } else found.push({ page: at, record: { details: { name: args[0]!, sources: args.slice(1), origin } } });
      } else forms.push(refusal('DRAW_DETAILS_FORM', `Unsupported form of a details record. ${DETAILS_HINT} Read: ${trimmed}`, origin));
      return;
    }
    if (RAW_DETAILS.test(code)) {
      rawDetails.push({ origin, head: code.split('<<')[0]!.trim() });
      return;
    }
    if (!trimmed.startsWith(DRAW_PREFIX)) return;
    const command = trimmed.slice(DRAW_PREFIX.length).trim();
    const place = PLACE.exec(command), step = GRID_STEP.exec(command);
    if (place) {
      const cell: Cell = [Number(place[3]), Number(place[4])];
      if (!cell.every(isHalf)) {
        problems.push(refusal('DRAW_CELL_INVALID', `Cell (${place[3]}, ${place[4]}) is not on the grid: use whole steps or half steps (multiples of 0.5).`, origin));
        return;
      }
      found.push({ page: at, record: { place: { name: place[1] ?? place[2]!, cell: cell.map(value => value + 0) as Cell, origin } } });
    } else if (step) {
      const [x, y] = [Number(step[1]), Number(step[2])];
      if (!(x > 0 && y > 0)) {
        problems.push(refusal('DRAW_COMMAND_INVALID', 'A grid step must be positive on both axes.', origin));
        return;
      }
      found.push({ page: at, record: { step: { x, y, origin } } });
    } else {
      const word = command.split(/\s+/)[0] ?? '';
      problems.push(word === 'place' || word === 'grid'
        ? refusal('DRAW_COMMAND_INVALID', `Write '${DRAW_PREFIX} place <name> at (<x>, <y>)' or '${DRAW_PREFIX} grid step (<x>, <y>)'; read: ${trimmed}`, origin)
        : refusal('DRAW_COMMAND_UNKNOWN', `Unknown Draw command: use place or grid step; read: ${trimmed}`, origin));
    }
  });
  if (open) forms.push(refusal('DRAW_DETAILS_FORM', `The details block of ${open.name} is never closed; close it with '/ alone on its line.`, open.origin));
  const byLine = (a: SourceDiagnostic, b: SourceDiagnostic) => (a.line ?? Infinity) - (b.line ?? Infinity);
  return { found, pages: Math.max(page, 1), ...(directive ? { directive } : {}), problems: problems.sort(byLine), forms: forms.sort(byLine), rawDetails };
}

/**
 * A PlantUML failure at a line in the raw form `LM_Details(id) <<DELIMITER`
 * ({@link DrawRecordScan.rawDetails}) becomes `DRAW_DETAILS_FORM` with the
 * form Draw reads; any other error is returned as it is.
 */
export function detailsCallFailure(error: unknown, scan: DrawRecordScan | undefined): unknown {
  if (!(error instanceof DrawSourceError) || !scan?.rawDetails.length) return error;
  const explained = error.diagnostics.flatMap(item => {
    if (item.code !== 'PLANTUML_FAILED') return [];
    const raw = scan.rawDetails.find(entry => entry.origin.line === item.line && entry.origin.sourcePath === item.sourcePath);
    return raw ? [refusal('DRAW_DETAILS_FORM', `PlantUML cannot draw this line. ${rawHint(raw.head)}`, raw.origin)] : [];
  });
  return explained.length ? new DrawSourceError(explained) : error;
}

/**
 * Give each scanned record its page. A source that PlantUML drew as one page
 * gives every record to that page. Otherwise a record belongs to the page
 * whose text holds it: pages are counted at each `@start…` line and each
 * `newpage` outside comments and multi-line notes, legends, titles, headers
 * and footers. That count must equal the pages PlantUML drew, and the text
 * may hold no preprocessor directive that can define or move a page break
 * (anything but `!include…`, `!pragma`, `!theme`, `!log`, `!assert`,
 * `!dump_memory`, `!startsub`, `!endsub`): a macro, procedure or condition
 * can make a break the count does not see. Otherwise the build refuses with
 * `DRAW_RECORD_PAGE` at the first record, and with `DRAW_COMMAND_INVALID`
 * for a second grid step on a page. Throws these with the scan's problems,
 * sorted by line.
 */
export function recordsByPage(scan: DrawRecordScan, pageCount: number): Map<number, PageRecords> {
  const { found, pages: total, directive } = scan;
  const problems = [...scan.forms, ...scan.problems];
  const recordOrigin = ({ record }: Found) => ('place' in record ? record.place.origin : 'step' in record ? record.step.origin : record.details.origin);
  if (found.length && pageCount > 1) {
    if (directive) {
      problems.push(refusal('DRAW_RECORD_PAGE', `PlantUML drew ${pageCount} pages and the source has a preprocessor directive (line ${directive.line} of ${directive.sourcePath}) that can make a page break Draw does not see, so the page of a Draw record cannot be confirmed. Move the diagram with Draw records into its own source, or remove the macros, procedures and conditions.`, recordOrigin(found[0]!)));
    } else if (total !== pageCount) {
      problems.push(refusal('DRAW_RECORD_PAGE',
        `The source text has ${total} page(s) by its @start lines and newpage, but PlantUML drew ${pageCount}, so a Draw record cannot be matched to its page.`,
        recordOrigin(found[0]!)));
    }
  }
  const records = new Map<number, PageRecords>();
  for (const entry of found) {
    const at = pageCount === 1 ? 1 : entry.page;
    const pageRecords = records.get(at) ?? { page: at, place: [], details: [] };
    if ('place' in entry.record) pageRecords.place.push(entry.record.place);
    else if ('details' in entry.record) pageRecords.details.push(entry.record.details);
    else if (pageRecords.step) {
      problems.push(refusal('DRAW_COMMAND_INVALID', `Page ${at} already sets its grid step at line ${pageRecords.step.origin.line}.`, entry.record.step.origin));
    } else pageRecords.step = entry.record.step;
    records.set(at, pageRecords);
  }
  if (problems.length) throw new DrawSourceError(problems.sort((a, b) => (a.line ?? Infinity) - (b.line ?? Infinity)));
  return records;
}

/** {@link scanDrawRecords} and {@link recordsByPage} in one step. */
export function readDrawRecords(text: string, origins: readonly LineOrigin[], pageCount: number): Map<number, PageRecords> {
  return recordsByPage(scanDrawRecords(text, origins), pageCount);
}
