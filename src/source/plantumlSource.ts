import { RELATION_SHAPES } from './relationShapes.js';
import type { SourceLocation, SourceLocations, SourceDiagnostic, LocatedSourceDiagnostic, PlantumlSourceResult } from './types.js';

// Macro fields are assembled before schema admission; this is never a public source type.
type Draft = Record<string, any>;
type LmEvent = { kind: 'lm'; name: string; v: Record<string, string>; p: Record<string, SourceLocation>; row: SourceLocation; format?: 'commonmark-v1' };
type Deferred = LmEvent | { kind: 'link'; object: Draft; value: string; row: SourceLocation };

import { citationDiagnostics } from './citations.js';
import { DrawSourceError } from './errors.js';
import { validateDiagramSource } from './diagramSource.js';
import {
  bindPlantumlArguments, decodePlantumlText, isPlantumlAlias, locatePlantumlDiagnostics,
  parsePlantumlCall, plantumlLines, syntaxError,
} from './plantumlSyntax.js';
import type { PlantumlBlockComment } from './plantumlSyntax.js';

const ELEMENT = /^(Person|System|Container|Component)(Db)?(_Ext)?$/u;
const BOUNDARY = /^(Boundary|System_Boundary|Container_Boundary|Enterprise_Boundary)$/u;
const DIRECTION: Record<string, string> = { D: 'D', Down: 'D', U: 'U', Up: 'U', L: 'L', Left: 'L', R: 'R', Right: 'R', Neighbor: 'R' };
const TAGS: Record<string, Record<string, [string, string | boolean]>> = {
  node: { accent: ['accent', true], external: ['external', true], library: ['kind', 'library'], artifact: ['kind', 'artifact'],
    compact: ['size', 'compact'], wide: ['size', 'wide'], 'extra-wide': ['size', 'extra-wide'], proposed: ['status', 'proposed'], unknown: ['status', 'unknown'] },
  relation: { accent: ['colour', 'accent'], api: ['colour', 'api'], muted: ['colour', 'muted'], async: ['line', 'dashed'],
    dashed: ['line', 'dashed'], dotted: ['line', 'dotted'], data: ['kind', 'data'], call: ['kind', 'call'],
    dependency: ['kind', 'dependency'], nolabel: ['displayLabel', false], proposed: ['status', 'proposed'], unknown: ['status', 'unknown'] },
  area: { dashed: ['style', 'dashed'], tinted: ['style', 'tinted'], outline: ['style', 'outline'] },
};
const LM_ARGS: Record<string, string[]> = {
  LM_Question: ['text'], LM_Language: ['code'], LM_Profile: ['profile'], LM_NodeOrder: ['ids'], LM_MainPath: ['ids'], LM_AreaOrder: ['ids'],
  LM_Rel: ['id', 'from', 'to', 'label', 'techn', 'tags', 'dir'],
  LM_Icon: ['id', 'iconId'], LM_NodeShape: ['id', 'shape'], LM_Badge: ['id', 'text'],
  LM_Decision: ['id'], LM_Tag: ['id', 'text'], LM_Outcome: ['id', 'text'], LM_Tone: ['id', 'tone'], LM_Technology: ['id', 'text'], LM_Details: ['id', 'text'],
  LM_Sources: ['id', ...Array.from({ length: 16 }, (_, i) => 's' + (i + 1))],
  LM_Condition: ['rel', 'text'], LM_Cell: ['id', 'row', 'column'], LM_GridGap: ['x', 'y'],
  LM_Position: ['id', 'x', 'y'], LM_Row: ['ids'], LM_Column: ['ids'], LM_Lane: ['ids'], LM_Place: ['id', 'place'],
  LM_LineShape: ['shape'], LM_Shape: ['rel', 'shape'], LM_Ports: ['rel', 'from', 'to'],
  LM_LabelAt: ['rel', 'at', 'side', 'gap'], LM_Route: ['rel', 'points'],
  LM_Note: ['id', 'text', 'place', 'area', 'tone'], LM_AreaNote: ['area', 'id', 'text'],
  LM_Legend: ['title', 'position', 'mode', 'cardAnatomy'], LM_LegendItem: ['id', 'label', 'sample'],
};
const LM_REQUIRED: Record<string, number> = { LM_Rel: 3, LM_Ports: 1, LM_LabelAt: 3, LM_Note: 2, LM_Legend: 0 };
const ELEMENT_STYLE_ARGS = ['bgColor', 'fontColor', 'borderColor', 'shadowing', 'shape', 'sprite', 'techn', 'legendText', 'legendSprite', 'borderStyle', 'borderThickness'];
const BOUNDARY_STYLE_ARGS = ['bgColor', 'fontColor', 'borderColor', 'shadowing', 'shape', 'type', 'legendText', 'borderStyle', 'borderThickness', 'sprite', 'legendSprite'];
const STYLE_CALLS: Record<string, { args: string[]; required: number }> = {
  AddElementTag: { args: ['tagStereo', ...ELEMENT_STYLE_ARGS], required: 1 },
  AddRelTag: { args: ['tagStereo', 'textColor', 'lineColor', 'lineStyle', 'sprite', 'techn', 'legendText', 'legendSprite', 'lineThickness'], required: 1 },
  AddBoundaryTag: { args: ['tagStereo', ...BOUNDARY_STYLE_ARGS], required: 1 },
  UpdateElementStyle: { args: ['elementName', ...ELEMENT_STYLE_ARGS], required: 1 },
  UpdateRelStyle: { args: ['textColor', 'lineColor'], required: 2 },
  UpdateBoundaryStyle: { args: ['elementName', ...BOUNDARY_STYLE_ARGS], required: 0 },
  HIDE_STEREOTYPE: { args: [], required: 0 },
  SHOW_PERSON_PORTRAIT: { args: [], required: 0 },
  SHOW_PERSON_SPRITE: { args: ['sprite'], required: 0 },
  SHOW_PERSON_OUTLINE: { args: [], required: 0 },
  LAYOUT_AS_SKETCH: { args: [], required: 0 },
  Lay_Distance: { args: ['from', 'to', 'distance'], required: 2 },
};
const words = (value: string) => value.trim() ? value.trim().split(/\s+/u) : [];
const DETAILS_BLOCK_HEAD = /^\s*LM_Details\s*\(/u;
const DETAILS_BLOCK_OPEN = /^\s*LM_Details\s*\(\s*(?:"([^"\n]+)"|([A-Za-z0-9][A-Za-z0-9_.:-]*))\s*\)\s*$/u;
const CODE_FILE = /\.(?:py|pyi|ts|tsx|js|jsx|mjs|cjs|md|json|ya?ml|toml|puml|java|kt|go|rs|rb|cs|cpp|c|h|sql|sh|ipynb)(?::\d+(?:-\d+)?)?$/iu;
/** A one-token canvas description that names a file or a nested path instead of a responsibility.
 * Short slash pairs such as read/write or I/O are responsibilities, not paths. */
const looksLikePath = (value: string) => {
  const token = value.trim();
  return !/\s/u.test(token) && (CODE_FILE.test(token) || /^(?:\.{1,2}\/|\/|~\/)/u.test(token) || token.split('/').length >= 3);
};

/** `/' LM_Details(id)` … `'/`: Markdown details with real line breaks that PlantUML reads as a comment. */
function detailsBlock(comment: PlantumlBlockComment): LmEvent {
  const at = { line: comment.line, column: comment.column };
  const [head, ...rest] = comment.text.split('\n');
  const open = head.match(DETAILS_BLOCK_OPEN);
  if (!open || !comment.opensLine) syntaxError('DETAILS_BLOCK_INVALID', "Open a details block with /' LM_Details(<id>) alone on its line.", at);
  if (!rest.length || rest.at(-1)!.trim() || !comment.closesLine) {
    syntaxError('DETAILS_BLOCK_INVALID', "Close a details block with '/ alone on its line; the text itself cannot contain '/.", { line: comment.endLine, column: 1 });
  }
  const content = rest.slice(0, -1);
  let first = 0, last = content.length;
  while (first < last && !content[first].trim()) first += 1;
  while (last > first && !content[last - 1].trim()) last -= 1;
  if (first === last) syntaxError('DETAILS_BLOCK_INVALID', 'A details block needs text.', at);
  const lines = content.slice(first, last);
  const indent = Math.min(...lines.filter(line => line.trim()).map(line => line.match(/^[ \t]*/u)![0].length));
  const text = lines.map(line => line.slice(indent).trimEnd()).join('\n');
  return { kind: 'lm', name: 'LM_Details', v: { id: open[1] ?? open[2], text },
    p: { id: at, text: { line: comment.line + 1 + first, column: 1 } }, row: at };
}

/** Import only the declared subset; includes and macros are data, never code. */
export function parsePlantumlSource(text: unknown, { sourcePath = '<input>' } = {}): PlantumlSourceResult {
  const diagnostics: LocatedSourceDiagnostic[] = [], origins = new WeakMap<object, { row: SourceLocation | undefined; fields: Record<string, SourceLocation | undefined> }>();
  let hadError = false, truncated = false;
  const report = (code: string, message: string, row?: Partial<SourceDiagnostic>, severity: 'error' | 'warning' = 'error') => {
    hadError ||= severity === 'error';
    if (diagnostics.length < 99) diagnostics.push({ code, path: row?.path ?? '', message, line: row?.line ?? 1, column: row?.column ?? 1, severity, sourcePath });
    else truncated = true;
  };
  const finishDiagnostics = (): LocatedSourceDiagnostic[] => truncated
    ? [...diagnostics, { code: 'DIAGNOSTICS_TRUNCATED', path: '', message: 'Further diagnostics omitted.', line: 1, column: 1, severity: hadError ? 'error' : 'warning', sourcePath }]
    : diagnostics;
  const warn = (code: string, message: string, row?: SourceLocation) => report(code, message, row, 'warning');
  const mark = <T extends object>(object: T, row?: SourceLocation, fields: Record<string, SourceLocation | undefined> = {}): T => { origins.set(object, { row, fields }); return object; };
  const set = (object: Draft, key: string | number, value: unknown, row?: SourceLocation) => {
    object[key] = value;
    const origin = origins.get(object) ?? { row, fields: {} };
    origin.fields[key] = row; origins.set(object, origin);
  };
  const add = (array: any[], value: unknown, row?: SourceLocation) => { set(array, array.length, value, row); };
  const source: Draft = mark({ schemaVersion: 1, profile: 'c4-reference-v1', language: 'en', nodes: [], relations: [], areas: [],
    layout: { mode: 'auto' }, page: { legend: false } }, { line: 1, column: 1 });
  const stack: Draft[] = [], deferred: Deferred[] = [], hints: { value: Draft; row: SourceLocation; relation?: boolean }[] = [];
  const once = new Set(), lmOnce = new Set(), nativeNotes = new Set();
  const nodeById = new Map<string, Draft>(), areaById = new Map<string, Draft>(), relationById = new Map<string, Draft>(), nodeMacros = new Map<object, { technology: boolean; type: boolean }>(), derivedPairs = new Set(), derived: { object: Draft; row: SourceLocation }[] = [];
  let started = false, ended = false, c4Level = -1, lmIncluded = false, needsLM = false, linetype: string | undefined, lineShape: string | undefined;
  let legendShown = false, legendSettings: LmEvent | undefined, legendItems: Draft[] = [], nodeOrder: LmEvent | undefined, areaOrder: LmEvent | undefined;
  const cells: Record<string, number[]> = {}, positions: Record<string, {x: number; y: number}> = {};
  let gap: number[] | undefined;
  const requireOnce = (key: string, row: SourceLocation, lm = false) => {
    const seen = lm ? lmOnce : once;
    if (seen.has(key)) syntaxError(lm ? 'LM_DUPLICATE' : 'STATEMENT_DUPLICATE', 'Repeated ' + key + '.', row);
    seen.add(key);
  };
  const alias = (id: string, row: SourceLocation) => { if (!isPlantumlAlias(id)) syntaxError('ALIAS_INVALID', 'Use a 1–128 character alias starting with a letter, followed by letters, digits or underscores.', row); };
  const requireC4 = (level: number, row: SourceLocation) => {
    if (c4Level < 0) syntaxError('C4_INCLUDE_MISSING', 'Include C4 before using its macros.', row);
    if (level > c4Level) syntaxError('C4_INCLUDE_INSUFFICIENT', 'Include the C4 level that defines this macro before calling it.', row);
  };
  const drawnEndpoint = (id: string, row: SourceLocation) => {
    alias(id, row);
    if (areaById.has(id)) syntaxError('RELATION_ENDPOINT_NOT_NODE', 'Relations and directional hints must name nodes, not areas.', row);
    if (!nodeById.has(id)) syntaxError('ALIAS_UNKNOWN', 'Declare node ' + id + ' before using it in a drawn relation, hint, or note.', row);
  };
  const drawn = (value: string, row: SourceLocation) => {
    if (/\\|\$[A-Za-z_]|[A-Za-z_]\w*\(/u.test(value)) warn('TEXT_PREVIEW_DIFFERS', 'PlantUML may expand this text; Locus Map preserves it literally.', row);
    return value;
  };
  const statementText = (value: string, row: SourceLocation) => drawn(decodePlantumlText(value.trim(), row), row);
  const tags = (value: string | undefined, kind: string, object: Draft, row: SourceLocation, family?: string) => {
    const fields = new Set();
    for (const tag of (value ?? '').split('+').filter(Boolean)) {
      const closed = Object.values(TAGS).some(table => Object.hasOwn(table, tag));
      needsLM ||= closed;
      if (closed && !lmIncluded) syntaxError('LM_INCLUDE_MISSING', 'Include locus-map.puml before using its closed tags.', row);
      if (!Object.hasOwn(TAGS[kind], tag)) { warn('TAG_IGNORED', 'Tag ' + tag + ' has no meaning on a ' + kind + '.', row); continue; }
      if (['library', 'artifact'].includes(tag) && !['Container', 'Component'].includes(family ?? '')) {
        syntaxError('TAG_NOT_ALLOWED', tag + ' requires a Container or Component macro.', row);
      }
      const [key, fieldValue] = TAGS[kind][tag];
      if (fields.has(key)) syntaxError('TAG_CONFLICT', 'Two tags set ' + key + '.', row);
      fields.add(key);
      if (key === 'accent') {
        if (source.accent !== undefined) syntaxError('TAG_CONFLICT', 'Only one node may be accent.', row);
        set(source, 'accent', object.id, row);
      } else set(object, key, fieldValue, row);
    }
  };
  const ignoredArgs = (values: Record<string, string>, keys: string[], row: SourceLocation) => {
    for (const key of keys) if (values[key] !== undefined && values[key] !== '') warn('PLANTUML_STYLE_IGNORED', '$' + key + ' is controlled by the profile.', row);
  };
  const directionHint = (from: string, to: string, direction: string | undefined, row: SourceLocation, relation = false) => {
    if (!direction) return;
    if (!['D', 'U', 'L', 'R'].includes(direction)) syntaxError('ARGUMENT_INVALID', 'Direction must be D, U, L, R, or empty.', row);
    const reverse = direction === 'U' || direction === 'L';
    hints.push({ value: mark({ node: reverse ? from : to, [direction === 'D' || direction === 'U' ? 'below' : 'rightOf']: reverse ? to : from }, row), row, relation });
  };
  let rows;
  const comments: PlantumlBlockComment[] = [];
  try { rows = plantumlLines(text, comments); }
  catch (error) { if (!(error instanceof DrawSourceError)) throw error; throw new DrawSourceError(locatePlantumlDiagnostics(error.diagnostics, {}, sourcePath)); }
  const detailBlocks = new Map(comments.filter(comment => {
    const head = comment.text.split('\n', 1)[0];
    return DETAILS_BLOCK_HEAD.test(head) && !/\)\s*<</u.test(head);
  })
    .map(comment => [comment.line - 1, comment]));
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index], line = row.text, block = detailBlocks.get(index);
    if (block) {
      try {
        if (!started || ended) syntaxError('DETAILS_BLOCK_INVALID', 'Place details blocks between @startuml and @enduml.', { line: block.line, column: block.column });
        deferred.push(detailsBlock(block)); needsLM = true;
      } catch (error) {
        if (!(error instanceof DrawSourceError)) throw error;
        for (const item of error.diagnostics) report(item.code, item.message, item);
      }
    }
    if (!line) continue;
    try {
      if (ended || (started && /^@startuml\b/u.test(line))) syntaxError('MULTIPLE_DIAGRAMS', 'Only one diagram is allowed.', row);
      if (!started) {
        const start = line.match(/^@startuml(?:\s+(\S+))?$/u);
        if (!start?.[1]) syntaxError('DIAGRAM_ID_MISSING', 'Start with @startuml <document-id>.', row);
        started = true; set(source, 'id', start[1], row); continue;
      }
      if (line === '@enduml') {
        if (stack.length) syntaxError('SYNTAX_UNTERMINATED', 'Close every boundary before @enduml.', row);
        ended = true; continue;
      }
      if (row.rawDetails !== undefined) {
        const call = parsePlantumlCall(row);
        const { values, locations } = bindPlantumlArguments(call, ['id'], 1);
        deferred.push({ kind: 'lm', name: 'LM_Details', format: 'commonmark-v1', v: { id: values.id, text: row.rawDetails },
          p: { id: locations.id, text: { line: row.line + 1, column: 1 } }, row });
        needsLM = true; continue;
      }
      if (line === '}') {
        if (!stack.length) syntaxError('SYNTAX_UNBALANCED', 'Closing boundary without an opening boundary.', row);
        stack.pop(); continue;
      }
      if (line.startsWith('!')) {
        const include = line.match(/^!include(?:url)?\s+(.+)$/u), target = include?.[1];
        const standard = target?.match(/^<C4\/(C4(?:_Context|_Container|_Component)?)>$/u);
        let remote;
        if (target?.startsWith('https://')) {
          try { remote = new URL(target).pathname.match(/\/(C4(?:_Context|_Container|_Component)?)\.puml$/u); } catch { /* Refused below. */ }
        }
        const level = standard?.[1] ?? remote?.[1];
        if (level) { c4Level = Math.max(c4Level, ['C4', 'C4_Context', 'C4_Container', 'C4_Component'].indexOf(level)); continue; }
        if (target && /(?:^|[/\\])locus-map\.puml$/u.test(target)) {
          if (c4Level < 0) syntaxError('LM_INCLUDE_ORDER', 'Include C4 before locus-map.puml.', row);
          lmIncluded = true; continue;
        }
        syntaxError('PREPROCESSOR_UNSUPPORTED', 'Only C4 and locus-map.puml includes are supported; nothing is fetched or evaluated.', row);
      }
      const copy = line.match(/^(title|header|footer)(?:\s+(.*))?$/u);
      if (copy) {
        const [, key] = copy; requireOnce(key, row);
        let value = copy[2] ?? '';
        if (key === 'footer' && !copy[2]) {
          const content = [];
          while (++index < rows.length && rows[index].text !== 'end footer') content.push(rows[index].text);
          if (index === rows.length) syntaxError('SYNTAX_UNTERMINATED', 'Missing end footer.', row);
          value = content.join('\n');
        }
        set(key === 'title' ? source : source.page, key === 'title' ? 'title' : key === 'header' ? 'eyebrow' : 'footer', statementText(value, row), row);
        continue;
      }
      const note = line.match(/^note (left|right|top|bottom) of ([A-Za-z]\w*)(?:\s*:\s*(.*))?$/u);
      if (note) {
        const [, side, target] = note;
        if (!nodeById.has(target)) syntaxError('ALIAS_UNKNOWN', 'Declare the note node before its native note.', row);
        if (nativeNotes.has(target)) syntaxError('NOTE_ID_REQUIRED', 'A second note on this node requires LM_Note with an explicit ID.', row);
        nativeNotes.add(target);
        let value = note[3];
        if (value === undefined) {
          const content = [];
          while (++index < rows.length && rows[index].text !== 'end note') content.push(rows[index].text);
          if (index === rows.length) syntaxError('SYNTAX_UNTERMINATED', 'Missing end note.', row);
          value = content.join('\n');
        }
        if (side !== 'bottom') warn('NOTE_PLACED_BELOW', 'Locus Map places this note below its node.', row);
        const object: Draft = mark({ id: target + '-note', text: statementText(value, row), below: target }, row);
        source.page.notes ??= []; add(source.page.notes, object, row);
        continue;
      }
      if (/^legend(?:\s|$)/u.test(line)) {
        while (++index < rows.length && rows[index].text !== 'endlegend') { /* Presentation only. */ }
        if (index === rows.length) syntaxError('SYNTAX_UNTERMINATED', 'Missing endlegend.', row);
        warn('LEGEND_BLOCK_IGNORED', 'Use LM_Legend and LM_LegendItem for an authored legend.', row); continue;
      }
      if (/^skinparam linetype(?:\s|$)/u.test(line)) {
        requireOnce('linetype', row);
        const value = line.slice('skinparam linetype'.length).trim();
        if (!['ortho', 'polyline'].includes(value)) syntaxError('ARGUMENT_INVALID', 'linetype must be ortho or polyline.', row);
        linetype = value === 'ortho' ? 'orthogonal' : 'straight'; set(source.layout, 'routing', linetype, row); continue;
      }
      if (/^(?:skinparam|caption|hide)(?:\s|$)/u.test(line)) {
        if (line.endsWith('{')) {
          while (++index < rows.length && rows[index].text !== '}') { /* Presentation only. */ }
          if (index === rows.length) syntaxError('SYNTAX_UNTERMINATED', 'Unclosed skinparam block.', row);
        }
        warn('PLANTUML_STYLE_IGNORED', 'Presentation is controlled by the selected profile.', row); continue;
      }
      const name = line.match(/^([A-Za-z_]\w*)\s*\(/u)?.[1];
      if (Object.hasOwn(LM_ARGS, name ?? '') && !lmIncluded) syntaxError('LM_INCLUDE_MISSING', 'Include locus-map.puml before calling LM_* procedures.', row);
      if (name && Object.hasOwn(STYLE_CALLS, name)) {
        requireC4(name.startsWith('SHOW_PERSON_') ? 1 : 0, row);
        const style = parsePlantumlCall(row, { opaque: true }), signature = STYLE_CALLS[name];
        if (style.opens) syntaxError('ARGUMENT_INVALID', 'Only boundaries open a block.', row);
        bindPlantumlArguments(style, signature.args, signature.required, { allowExtra: true });
        warn('PLANTUML_STYLE_IGNORED', 'Presentation is controlled by the selected profile.', row); continue;
      }
      if (/^(System|Container|Component)Queue(?:_Ext)?$/u.test(name ?? '')) syntaxError('ELEMENT_UNSUPPORTED', 'Queue shapes are unavailable; use a supported element.', row);
      if (/^(BiRel|Rel_Back)(?:_|$)/u.test(name ?? '')) syntaxError('RELATION_FORM_UNSUPPORTED', 'Write one or two explicit directed Rel statements.', row);
      const call = parsePlantumlCall(row), element = call.name.match(ELEMENT);
      if (element?.[1] === 'Person' && element[2]) syntaxError('STATEMENT_UNSUPPORTED', 'PersonDb is not a C4-PlantUML element; use a supported database macro.', row);
      if (call.opens && !BOUNDARY.test(call.name)) syntaxError('ARGUMENT_INVALID', 'Only boundaries open a block.', row);
      if (element) {
        const [, family, db, ext] = element, technology = ['Container', 'Component'].includes(family);
        const names = ['alias', 'label', ...(technology ? ['techn'] : []), 'descr', 'sprite', 'tags', 'link', ...(!technology ? ['type'] : []),
          ...(!db && family !== 'Person' ? ['baseShape'] : [])];
        const { values: v, locations: p } = bindPlantumlArguments(call, names, 2);
        alias(v.alias, p.alias); requireC4(family === 'Component' ? 3 : family === 'Container' ? 2 : 1, row);
        const object: Draft = mark({ id: v.alias, label: drawn(v.label, p.label),
          kind: db ? 'store' : family === 'System' && ext ? 'external' : family.toLowerCase() }, row, { id: p.alias, label: p.label });
        for (const [arg, field] of [['descr', 'body'], ['techn', 'technology'], ['type', 'tag']]) if (v[arg] !== undefined) {
          set(object, field, field === 'tag' && v[arg] === '' ? null : drawn(v[arg], p[arg]), p[arg]);
        }
        if (v.descr && looksLikePath(v.descr)) {
          warn('DESCR_LOOKS_LIKE_PATH', 'The card description shows a file path. Write one responsibility phrase; put the path in $techn or LM_Sources.', p.descr);
        }
        if (ext) set(object, 'external', true, row);
        tags(v.tags, 'node', object, p.tags ?? row, db ? undefined : family);
        ignoredArgs(v, ['sprite', 'baseShape'], row);
        source.nodes.push(object); nodeById.set(object.id, object); nodeMacros.set(object, { technology, type: v.type !== undefined });
        if (stack.length) add(stack.at(-1)!.nodes, object.id, row);
        if (v.link) deferred.push({ kind: 'link', object, value: v.link, row: p.link });
        continue;
      }
      if (BOUNDARY.test(call.name)) {
        if (!call.opens) syntaxError('SYNTAX_UNTERMINATED', 'A boundary must open with { on its declaration line.', row);
        if (stack.length >= 64) syntaxError('INPUT_LIMIT', 'Boundaries may nest at most 64 deep.', row);
        const names = ['alias', 'label', ...(call.name === 'Boundary' ? ['type'] : []), 'tags', 'link', 'descr'];
        const { values: v, locations: p } = bindPlantumlArguments(call, names, 2);
        alias(v.alias, p.alias); requireC4(call.name === 'Boundary' ? 0 : call.name === 'Container_Boundary' ? 2 : 1, row);
        const object: Draft = mark({ id: v.alias, title: drawn(v.label, p.label), nodes: [] }, row, { id: p.alias, title: p.label });
        if (v.descr !== undefined && v.descr !== '') set(object, 'subtitle', drawn(v.descr, p.descr), p.descr);
        if (stack.length) set(object, 'parent', stack.at(-1)!.id, row);
        tags(v.tags, 'area', object, p.tags ?? row); ignoredArgs(v, ['type', 'link'], row);
        source.areas.push(object); areaById.set(object.id, object); stack.push(object); continue;
      }
      const relation = call.name.match(/^Rel(?:_(D|Down|U|Up|L|Left|R|Right|Neighbor))?$/u);
      if (relation || call.name === 'LM_Rel') {
        requireC4(0, row);
        const lm = call.name === 'LM_Rel'; needsLM ||= lm;
        const { values: v, locations: p } = bindPlantumlArguments(call, lm ? LM_ARGS.LM_Rel : ['from', 'to', 'label', 'techn', 'descr', 'sprite', 'tags', 'link'], 3);
        if (v.descr !== undefined) syntaxError('RELATION_DESCR_UNSUPPORTED', 'Use LM_Details for Inspector text or the relation label for canvas text.', p.descr);
        drawnEndpoint(v.from, p.from); drawnEndpoint(v.to, p.to);
        const id = lm ? v.id : v.from + '-' + v.to;
        if (!lm) {
          const pair = v.from + '\0' + v.to;
          if (derivedPairs.has(pair)) syntaxError('RELATION_ID_REQUIRED', 'A second Rel for this ordered pair needs LM_Rel with an explicit ID.', row);
          derivedPairs.add(pair);
          if (id.length > 128) syntaxError('RELATION_ID_TOO_LONG', 'Use LM_Rel with a shorter explicit ID.', row);
        }
        const object: Draft = mark({ id, from: v.from, to: v.to }, row, { id: p.id ?? row, from: p.from, to: p.to });
        if (v.label !== undefined) set(object, 'label', drawn(v.label, p.label), p.label);
        if (v.techn !== undefined) set(object, 'technology', drawn(v.techn, p.techn), p.techn);
        tags(v.tags, 'relation', object, p.tags ?? row); ignoredArgs(v, ['sprite'], row);
        source.relations.push(object); relationById.set(id, object);
        if (!lm) derived.push({ object, row });
        if (v.link) deferred.push({ kind: 'link', object, value: v.link, row: p.link });
        directionHint(v.from, v.to, lm ? v.dir : DIRECTION[relation![1]], row, true); continue;
      }
      const lay = call.name.match(/^Lay_(D|Down|U|Up|L|Left|R|Right)$/u);
      if (lay) {
        requireC4(0, row);
        const { values: v, locations: p } = bindPlantumlArguments(call, ['from', 'to'], 2);
        drawnEndpoint(v.from, p.from); drawnEndpoint(v.to, p.to);
        directionHint(v.from, v.to, DIRECTION[lay[1]], row); continue;
      }
      if (['LAYOUT_TOP_DOWN', 'LAYOUT_LEFT_RIGHT', 'LAYOUT_LANDSCAPE'].includes(call.name)) {
        requireC4(0, row);
        bindPlantumlArguments(call, []); requireOnce('layout direction', row);
        set(source.layout, 'direction', call.name === 'LAYOUT_TOP_DOWN' ? 'TB' : 'LR', row); continue;
      }
      if (['SHOW_LEGEND', 'SHOW_FLOATING_LEGEND', 'LAYOUT_WITH_LEGEND'].includes(call.name)) {
        requireC4(call.name === 'LAYOUT_WITH_LEGEND' ? 1 : 0, row);
        bindPlantumlArguments(call, []); requireOnce('legend directive', row); legendShown = true; continue;
      }
      if (Object.hasOwn(LM_ARGS, call.name)) {
        needsLM = true;
        const names = LM_ARGS[call.name], required = LM_REQUIRED[call.name] ?? (call.name === 'LM_Sources' ? 2 : names.length);
        const { values: v, locations: p } = bindPlantumlArguments(call, names, required);
        deferred.push({ kind: 'lm', name: call.name, v, p, row }); continue;
      }
      syntaxError('STATEMENT_UNSUPPORTED', 'Unsupported statement ' + call.name + '.', row);
    } catch (error) {
      if (!(error instanceof DrawSourceError)) throw error;
      for (const item of error.diagnostics) report(item.code, item.message, item);
    }
  }
  const target = (id: string, kind: string, row: SourceLocation): Draft => {
    const object = kind === 'node' ? nodeById.get(id) : kind === 'area' ? areaById.get(id)
      : kind === 'relation' ? relationById.get(id) : nodeById.get(id) ?? relationById.get(id);
    if (!object) syntaxError('LM_TARGET_UNKNOWN', 'Unknown ' + kind + ' target ' + id + '.', row);
    return object;
  };
  const number = (value: string, row: SourceLocation) => {
    if (typeof value !== 'string' || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/u.test(value) || !Number.isFinite(Number(value))) {
      syntaxError('ARGUMENT_INVALID', 'Expected a finite number.', row);
    }
    return Number(value);
  };
  for (const event of deferred) {
    const { row } = event;
    try {
      if (event.kind === 'link') {
        if (citationDiagnostics(event.value).length) warn('LINK_IGNORED', 'Only portable source paths are imported from $link; use LM_Sources for citations.', row);
        else { event.object.sources ??= []; add(event.object.sources, event.value, row); }
        continue;
      }
      const { v, p, name, format } = event;
      const rootField = ({ LM_Question: 'question', LM_Language: 'language', LM_Profile: 'profile' } as Record<string, string>)[name];
      if (rootField) {
        requireOnce(name, row, true); set(source, rootField, Object.values(v)[0], Object.values(p)[0]); continue;
      }
      if (name === 'LM_MainPath') {
        requireOnce(name, row, true); set(source, 'mainPath', words(v.ids), p.ids); continue;
      }
      if (name === 'LM_NodeOrder' || name === 'LM_AreaOrder') {
        requireOnce(name, row, true);
        for (const id of words(v.ids)) target(id, name === 'LM_NodeOrder' ? 'node' : 'area', p.ids);
        if (name === 'LM_NodeOrder') nodeOrder = event; else areaOrder = event;
        continue;
      }
      if (name === 'LM_LineShape') { requireOnce(name, row, true); lineShape = v.shape; set(source.layout, 'routing', lineShape, p.shape); continue; }
      if (name === 'LM_Legend') { requireOnce(name, row, true); legendSettings = event; continue; }
      if (name === 'LM_LegendItem') {
        const sample = v.sample.match(/^(node|relation|area):(.+)$/u);
        if (!sample) syntaxError('ARGUMENT_INVALID', 'Legend sample must be node:<id>, relation:<id>, or area:<id>.', p.sample);
        target(sample[2], sample[1], p.sample);
        add(legendItems, mark({ id: v.id, label: v.label, sample: { [sample[1]]: sample[2] } }, row, { id: p.id, label: p.label, sample: p.sample }), row); continue;
      }
      if (name === 'LM_GridGap') {
        requireOnce(name, row, true); gap = mark([number(v.x, p.x), number(v.y, p.y)], row); continue;
      }
      if (['LM_Row', 'LM_Column', 'LM_Lane'].includes(name)) {
        for (const id of words(v.ids)) target(id, 'node', p.ids);
        hints.push({ value: mark({ [name.slice(3).toLowerCase()]: words(v.ids) }, row), row }); continue;
      }
      if (name === 'LM_Place') {
        target(v.id, 'node', p.id);
        hints.push({ value: mark({ node: v.id, place: v.place }, row), row }); continue;
      }
      if (name === 'LM_Note') {
        const object: Draft = mark({ id: v.id, text: v.text }, row, { id: p.id, text: p.text });
        if (v.place) {
          if (v.place.startsWith('below:')) {
            target(v.place.slice(6), 'node', p.place);
            set(object, 'below', v.place.slice(6), p.place);
          }
          else if (/^cell:[^,]+,[^,]+(?:,[^,]+)?$/u.test(v.place)) set(object, 'cell', v.place.slice(5).split(',').map(value => number(value, p.place)), p.place);
          else syntaxError('ARGUMENT_INVALID', 'Note placement must be below:<node> or cell:<row>,<column>[,<span>].', p.place);
        }
        if (v.area) target(v.area, 'area', p.area);
        for (const key of ['area', 'tone']) if (v[key]) set(object, key, v[key], p[key]);
        source.page.notes ??= []; add(source.page.notes, object, row); continue;
      }
      if (name === 'LM_AreaNote') {
        const object = target(v.area, 'area', p.area);
        object.notes ??= []; add(object.notes, mark({ id: v.id, text: v.text }, row, { id: p.id, text: p.text }), row); continue;
      }
      const kind = ['LM_Icon', 'LM_NodeShape', 'LM_Badge', 'LM_Decision', 'LM_Tag', 'LM_Tone', 'LM_Outcome', 'LM_Technology', 'LM_Cell', 'LM_Position'].includes(name) ? 'node'
        : ['LM_Details', 'LM_Sources'].includes(name) ? 'node or relation' : 'relation';
      const id = v.id ?? v.rel, object = target(id, kind, p.id ?? p.rel);
      if (!['LM_Details', 'LM_Sources'].includes(name)) requireOnce(name + ':' + id, row, true);
      if (name === 'LM_Icon' || name === 'LM_NodeShape' || name === 'LM_Badge') {
        const field = LM_ARGS[name][1];
        set(object, name === 'LM_Badge' ? 'badge' : field, v[field], p[field]);
      } else if (name === 'LM_Decision') {
        if (object.kind !== 'component' || object.external === true)
          syntaxError('PROFILE_KIND', 'LM_Decision requires an internal Component declaration.', row);
        set(object, 'kind', 'decision', p.id);
      } else if (name === 'LM_Tag') {
        if (nodeMacros.get(object)!.type) syntaxError('LM_DUPLICATE', 'LM_Tag and $type both set the node tag.', row);
        set(object, 'tag', v.text === '' ? null : v.text, p.text);
      } else if (name === 'LM_Outcome') set(object, 'outcome', v.text, p.text);
      else if (name === 'LM_Tone') set(object, 'tone', v.tone, p.tone);
      else if (name === 'LM_Technology') {
        if (nodeMacros.get(object)!.technology) syntaxError('LM_DUPLICATE', 'This macro already has $techn; use that argument.', row);
        set(object, 'technology', v.text, p.text);
      } else if (name === 'LM_Details') {
        if (object.details !== undefined && object.detailsFormat !== format) {
          syntaxError('DETAILS_FORMAT_CONFLICT', 'Do not mix raw CommonMark and legacy details for the same target.', row);
        }
        set(object, 'details', object.details === undefined ? v.text : object.details + '\n\n' + v.text, p.text);
        if (format) set(object, 'detailsFormat', format, row);
      } else if (name === 'LM_Sources') {
        object.sources ??= [];
        for (let i = 1; i <= 16; i += 1) if (v['s' + i] !== undefined && v['s' + i] !== '') add(object.sources, v['s' + i], p['s' + i]);
      } else if (name === 'LM_Condition') set(object, 'condition', v.text, p.text);
      else if (name === 'LM_Cell') set(cells, id, mark([number(v.row, p.row), number(v.column, p.column)], row, { 0: p.row, 1: p.column }), row);
      else if (name === 'LM_Position') set(positions, id, mark({ x: number(v.x, p.x), y: number(v.y, p.y) }, row, { x: p.x, y: p.y }), row);
      else if (name === 'LM_Shape') set(object, 'shape', v.shape, p.shape);
      else if (name === 'LM_Ports') {
        const ports = mark({}, row);
        for (const end of ['from', 'to']) if (v[end]) {
          const parts = words(v[end]);
          if (parts.length > 2) syntaxError('ARGUMENT_INVALID', 'A port is <side> or <side> <at>.', p[end]);
          set(ports, end, { side: parts[0], ...(parts.length === 2 ? { at: number(parts[1], p[end]) } : {}) }, p[end]);
        }
        set(object, 'ports', ports, row);
      } else if (name === 'LM_LabelAt') set(object, 'labelPosition', mark({
        at: number(v.at, p.at), side: v.side, ...(v.gap !== undefined && v.gap !== '' ? { gap: number(v.gap, p.gap) } : {}),
      }, row, { at: p.at, side: p.side, gap: p.gap }), row);
      else if (name === 'LM_Route') {
        const points = words(v.points).map(pair => {
          const parts = pair.split(',');
          if (parts.length !== 2) syntaxError('ARGUMENT_INVALID', 'Route points must be x,y pairs separated by spaces.', p.points);
          return { x: number(parts[0], p.points), y: number(parts[1], p.points) };
        });
        set(object, 'route', { waypoints: points }, p.points);
      }
    } catch (error) {
      if (!(error instanceof DrawSourceError)) throw error;
      for (const item of error.diagnostics) report(item.code, item.message, item);
    }
  }
  if (!started) report('DIAGRAM_ID_MISSING', 'Start with @startuml <document-id>.');
  if (!ended) report('DIAGRAM_END_MISSING', 'End the diagram with @enduml.');
  if (stack.length) report('SYNTAX_UNTERMINATED', 'Unclosed boundary.', origins.get(stack.at(-1)!)?.row);
  if (c4Level < 0) report('C4_INCLUDE_MISSING', 'Include a C4 library before declaring the diagram.');
  if (needsLM && !lmIncluded) report('LM_INCLUDE_MISSING', 'Include locus-map.puml after the C4 library.');
  if (source.title === undefined) report('TITLE_MISSING', 'Add title <text>.');
  const routing = lineShape ?? linetype;
  if (routing !== undefined && !RELATION_SHAPES.some(shape => shape === routing)) report('LINE_SHAPE_UNSUPPORTED',
    'Expected orthogonal, rounded, straight, or curved routing.', origins.get(source.layout)?.fields.routing);
  if (routing !== undefined) source.layout.routing = routing;
  if (Object.keys(cells).length && Object.keys(positions).length) {
    const firstCell = origins.get(Object.values(cells)[0])!.row!, firstPosition = origins.get(Object.values(positions)[0])!.row!;
    report('LAYOUT_MODE_CONFLICT', 'Do not combine LM_Cell and LM_Position.', firstCell.line > firstPosition.line ? firstCell : firstPosition);
  }
  source.layout.mode = Object.keys(cells).length ? 'grid' : Object.keys(positions).length ? 'explicit' : 'auto';
  if (source.layout.mode === 'grid') {
    source.layout.cells = cells;
    if (gap) set(source.layout, 'gap', gap, origins.get(gap)!.row);
    for (const node of source.nodes) if (!Object.hasOwn(cells, node.id)) report('GRID_CELL_MISSING', 'Add LM_Cell for ' + node.id + '.', origins.get(node)!.row);
  } else if (source.layout.mode === 'explicit') {
    source.layout.positions = positions;
    for (const node of source.nodes) if (!Object.hasOwn(positions, node.id)) report('POSITION_MISSING', 'Add LM_Position for ' + node.id + '.', origins.get(node)!.row);
  }
  if (gap && source.layout.mode !== 'grid') report('LAYOUT_MODE_CONFLICT', 'LM_GridGap requires grid placement.', origins.get(gap)!.row);
  for (const hint of hints.sort((left, right) => left.row.line - right.row.line)) {
    if (source.layout.mode !== 'auto') {
      if (!hint.relation) warn('LAYOUT_HINT_IGNORED', 'Auto placement hints are ignored in grid and explicit modes.', hint.row);
    }
  }
  if (source.layout.mode === 'auto') set(source.layout, 'hints', hints.map(item => item.value), hints[0]?.row);
  else delete source.layout.direction;
  const reorder = (field: 'nodes' | 'areas', event?: LmEvent) => {
    if (!event) return;
    const ids = words(event.v.ids), catalog = new Map<string, Draft>(source[field].map((item: Draft) => [item.id, item]));
    if (ids.length !== catalog.size || new Set(ids).size !== ids.length || ids.some(id => !catalog.has(id))) {
      report('ARGUMENT_INVALID', event.name + ' must list every ID exactly once.', event.row); return;
    }
    set(source, field, ids.map(id => catalog.get(id)), event.row);
  };
  reorder('nodes', nodeOrder); reorder('areas', areaOrder);
  if (source.page.notes) source.page.notes.sort((a: Draft, b: Draft) => origins.get(a)!.row!.line - origins.get(b)!.row!.line);
  if (legendShown || legendSettings || legendItems.length) {
    const v = legendSettings?.v ?? {}, p = legendSettings?.p ?? {}, row = legendSettings?.row;
    const mode = v.mode || (legendItems.length ? 'declared' : 'auto');
    if (mode === 'auto' && legendItems.length) report('LEGEND_MODE_CONFLICT', 'Auto legend cannot contain authored items.', row);
    const legend = mark({ mode, ...(mode === 'declared' ? { items: legendItems } : {}) }, row ?? { line: 1, column: 1 }, { mode: p.mode });
    for (const key of ['title', 'position']) if (v[key]) set(legend, key, v[key], p[key]);
    if (v.cardAnatomy !== undefined && v.cardAnatomy !== '') {
      if (v.cardAnatomy === 'true') set(legend, 'cardAnatomy', true, p.cardAnatomy);
      else if (v.cardAnatomy === 'false') set(legend, 'cardAnatomy', false, p.cardAnatomy);
      else report('ARGUMENT_INVALID', 'LM_Legend $cardAnatomy must be "true" or "false".', p.cardAnatomy);
    }
    set(source.page, 'legend', legend, row);
  }
  const ids = new Map<string, number>();
  for (const object of [...source.nodes, ...source.areas, ...source.relations, ...(source.page.notes ?? []), ...source.areas.flatMap((area: Draft) => area.notes ?? [])]) {
    ids.set(object.id, (ids.get(object.id) ?? 0) + 1);
  }
  for (const { object, row } of derived) if (ids.get(object.id)! > 1) report('RELATION_ID_COLLISION', 'Derived relation ID collides; use LM_Rel with a different explicit ID.', row);
  const locations: SourceLocations = {};
  const locate = (value: unknown, path: string, inherited?: SourceLocation): void => {
    const origin = value && typeof value === 'object' ? origins.get(value) : undefined;
    locations[path] = origin?.row ?? inherited ?? { line: 1, column: 1 };
    if (value && typeof value === 'object') for (const [key, child] of Object.entries(value)) {
      locate(child, path + '/' + key.replace(/~/gu, '~0').replace(/\//gu, '~1'), origin?.fields[key] ?? locations[path]);
    }
  };
  locate(source, '', { line: 1, column: 1 });
  if (hadError) throw new DrawSourceError(finishDiagnostics());
  let admitted;
  try { admitted = validateDiagramSource(source); }
  catch (error) {
    if (!(error instanceof DrawSourceError)) throw error;
    for (const item of locatePlantumlDiagnostics(error.diagnostics, locations, sourcePath)) report(item.code, item.message, item);
    throw new DrawSourceError(finishDiagnostics());
  }
  const meaning = (value: unknown) => typeof value === 'string' ? value.replace(/\s+/gu, ' ').trim() : '';
  for (const [field, objects] of [['nodes', admitted.nodes], ['relations', admitted.relations ?? []]] as const) {
    for (const [index, object] of objects.entries()) {
      const text = meaning(object.details);
      const canvas = field === 'nodes' ? [object.label, 'body' in object ? object.body : undefined] : [object.label];
      if (text && canvas.some(value => text === meaning(value))) {
        report('DETAILS_REPEATS_CANVAS', 'Details repeat the visible canvas copy.', {
          ...locations[`/${field}/${index}/details`], path: `/${field}/${index}/details`,
        }, 'warning');
      }
    }
  }
  return { source: admitted, diagnostics: finishDiagnostics(), locations };
}
