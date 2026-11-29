import type { SourceLocation, SourceLocations, SourceDiagnostic, LocatedSourceDiagnostic } from './types.js';

export interface PlantumlRow extends SourceLocation { text: string; rawDetails?: string }
export interface PlantumlArgument extends SourceLocation { value: string; name?: string }
export interface PlantumlCall extends PlantumlRow { name: string; args: PlantumlArgument[]; opens: boolean }

import { DrawSourceError } from './errors.js';

export const PLANTUML_LIMIT = 2_000_000;
export const isPlantumlAlias = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z][A-Za-z0-9_]{0,127}$/u.test(value)
  && !['prototype', 'constructor'].includes(value);

export function syntaxError(code: string, message: string, location: SourceLocation = { line: 1, column: 1 }): never {
  throw new DrawSourceError([{ code, path: '', severity: 'error', message, ...location }]);
}

export function decodePlantumlText(text: string, location: SourceLocation) {
  let result = '';
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '\\') {
      const next = text[++i];
      if (next !== 'n' && next !== '\\') syntaxError('TEXT_ESCAPE_UNSUPPORTED', 'Use \\n or \\\\; encode quotes with %chr(34) or %chr(39).', location);
      result += next === 'n' ? '\n' : '\\';
    } else if (char === '%' && /^%[A-Za-z_]\w*\(/u.test(text.slice(i))) {
      const match = text.slice(i).match(/^%chr\((34|39|37)\)/u);
      if (!match) syntaxError('TEXT_FUNCTION_UNSUPPORTED', 'Only %chr(34), %chr(39), and %chr(37) are supported.', location);
      result += String.fromCharCode(Number(match[1]));
      i += match[0].length - 1;
    } else result += char;
  }
  return result;
}

export const encodePlantumlText = (text: string): string => text.replace(/[%\\\n"']/gu, char => ({
  '%': '%chr(37)', '\\': '\\\\', '\n': '\\n', '"': '%chr(34)', "'": '%chr(39)',
} as Record<string, string>)[char]);
export const quotePlantumlText = (text: string): string => '"' + encodePlantumlText(text) + '"';

/** One closed block comment: its raw inner text and whether it occupies whole lines. */
export interface PlantumlBlockComment extends SourceLocation {
  text: string;
  endLine: number;
  /** Nothing but whitespace precedes the opening mark on its line. */
  opensLine: boolean;
  /** Nothing but whitespace follows the closing mark on its line. */
  closesLine: boolean;
}

/** Remove comments without moving the source locations or evaluating includes.
 * When `comments` is supplied, every closed block comment is appended to it in source order. */
export function plantumlLines(text: unknown, comments?: PlantumlBlockComment[]): PlantumlRow[] {
  if (typeof text !== 'string' || text.length > PLANTUML_LIMIT) syntaxError('INPUT_LIMIT', 'PlantUML input must contain at most 2,000,000 characters.');
  const lines = text.split(/\r\n|\r|\n/u);
  const offsets = [0, ...Array.from(text.matchAll(/\r\n|\r|\n/gu), match => match.index + match[0].length)];
  const rows: PlantumlRow[] = [];
  let block: (SourceLocation & { text: string; opensLine: boolean }) | null = null;
  let nativeEnd: string | undefined;
  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index];
    // These statements own literal bodies. A header-looking line there is not a declaration.
    const head = !block && !nativeEnd && raw.match(/^\s*(LM_Details\s*\(.*\))\s*<<([A-Za-z_]\w*)\s*$/u);
    if (head) {
      let end = index + 1;
      while (end < lines.length && lines[end] !== head[2]) end += 1;
      if (end === lines.length) syntaxError('SYNTAX_UNTERMINATED', 'Missing raw details delimiter ' + head[2] + '.', { line: index + 1, column: 1 });
      const rawDetails = text.slice(offsets[index + 1], offsets[end]).replace(/(?:\r\n|\r|\n)$/u, '');
      rows.push({ text: head[1].trim(), rawDetails, line: index + 1, column: raw.search(/\S/u) + 1 });
      while (index < end) rows.push({ text: '', line: ++index + 1, column: 1 });
      continue;
    }
    let result = '', quote = null, argumentStart = false, macro = false, callChecked = false;
    for (let i = 0; i < raw.length; i += 1) {
      const char = raw[i], pair = raw.slice(i, i + 2);
      if (block) {
        result += ' ';
        if (pair === "'/") {
          comments?.push({ line: block.line, column: block.column, text: block.text, endLine: index + 1,
            opensLine: block.opensLine, closesLine: !raw.slice(i + 2).trim() });
          result += ' '; i += 1; block = null;
        } else block.text += char;
      } else if (quote) {
        result += char;
        if (char === quote) quote = null;
      } else if (pair === "/'") {
        block = { line: index + 1, column: i + 1, text: '', opensLine: !result.trim() };
        result += '  '; i += 1;
      } else if (char === "'" && !result.trim()) {
        result += ' '.repeat(raw.length - i);
        break;
      } else {
        if (macro && (char === '"' || char === "'") && argumentStart) quote = char;
        result += char;
        if (char === '(' && !callChecked) {
          macro = /^\s*[A-Za-z_]\w*\s*\($/u.test(result);
          callChecked = true;
        }
        if (!/\s/u.test(char)) {
          argumentStart = ['(', ',', '='].includes(char);
        }
      }
    }
    if (index === lines.length - 1 && block) syntaxError('SYNTAX_UNTERMINATED', 'Unclosed block comment.', { line: block.line, column: block.column });
    if (block) block.text += '\n';
    const row = { text: result.trim(), line: index + 1, column: result.search(/\S/u) + 1 || 1 };
    if (nativeEnd) {
      if (row.text === nativeEnd) nativeEnd = undefined;
    } else if (row.text === 'footer') nativeEnd = 'end footer';
    else if (/^note (?:left|right|top|bottom) of [A-Za-z]\w*$/u.test(row.text)) nativeEnd = 'end note';
    else if (/^legend(?:\s|$)/u.test(row.text)) nativeEnd = 'endlegend';
    else if (/^(?:skinparam|caption|hide)(?:\s|$)/u.test(row.text) && row.text.endsWith('{')) nativeEnd = '}';
    rows.push(row);
  }
  return rows;
}

/** Tokenize one macro call; semantic owners bind its own parameter names. */
export function parsePlantumlCall(row: PlantumlRow, { opaque = false } = {}) {
  const match = row.text.match(/^([A-Za-z_]\w*)\s*\(/u);
  if (!match) syntaxError('STATEMENT_UNSUPPORTED', 'Expected a supported C4-PlantUML statement.', row);
  const args: PlantumlArgument[] = [];
  let start = match[0].length, quote = null, depth = 1, end = -1;
  for (let i = start; i < row.text.length; i += 1) {
    const char = row.text[i];
    if (quote) { if (char === quote) quote = null; continue; }
    if (char === '"' || char === "'") { quote = char; continue; }
    if (char === '(') depth += 1;
    if (char === ')') {
      depth -= 1;
      if (depth === 0) {
        if (row.text.slice(start, i).trim() || args.length) args.push(argument(row, start, i, opaque));
        end = i; break;
      }
    }
    if (char === ',' && depth === 1) { args.push(argument(row, start, i, opaque)); start = i + 1; }
  }
  if (end < 0) syntaxError('SYNTAX_UNTERMINATED', 'Unclosed string or macro parentheses.', row);
  const tail = row.text.slice(end + 1).trim();
  if (tail && tail !== '{') syntaxError('ARGUMENT_INVALID', 'Only one statement is allowed per line.', row);
  return { ...row, name: match[1], args, opens: tail === '{' };
}

function argument(row: PlantumlRow, start: number, end: number, opaque: boolean): PlantumlArgument {
  const raw = row.text.slice(start, end), trimmed = raw.trim();
  const location = { line: row.line, column: row.column + start + raw.search(/\S/u) };
  const named = trimmed.match(/^\$(\w+)\s*=\s*/u);
  const encoded = named ? trimmed.slice(named[0].length) : trimmed;
  if (!encoded) syntaxError('ARGUMENT_INVALID', 'An argument cannot be empty; quote an empty string explicitly.', location);
  if (opaque) return { value: encoded, name: named?.[1], ...location };
  let value;
  if (encoded[0] === '"' || encoded[0] === "'") {
    const delimiter = encoded[0];
    if (encoded.at(-1) !== delimiter || encoded.slice(1, -1).includes(delimiter)) {
      syntaxError('ARGUMENT_INVALID', 'Encode the string delimiter with %chr; do not escape it with a backslash.', location);
    }
    value = decodePlantumlText(encoded.slice(1, -1), location);
  } else {
    if (!/^(?:[A-Za-z_]\w*|[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)$/u.test(encoded)) {
      syntaxError('ARGUMENT_INVALID', 'Quote text, paths, tags, and IDs containing punctuation.', location);
    }
    value = encoded;
  }
  return { value, name: named?.[1], ...location };
}

export function bindPlantumlArguments(call: PlantumlCall, names: string[], required = 0, { allowExtra = false } = {}) {
  const values: Record<string, string> = Object.create(null), locations: Record<string, PlantumlArgument> = Object.create(null);
  let position = 0, named = false;
  for (const arg of call.args) {
    const name = arg.name ?? names[position++] ?? '#' + position;
    if ((!arg.name && named) || (!allowExtra && !names.includes(name)) || Object.hasOwn(values, name)) {
      syntaxError('ARGUMENT_INVALID', 'Unknown, repeated, or misplaced argument in ' + call.name + '.', arg);
    }
    named ||= arg.name !== undefined;
    values[name] = arg.value; locations[name] = arg;
  }
  for (const name of names.slice(0, required)) if (!Object.hasOwn(values, name)) {
    syntaxError('ARGUMENT_INVALID', call.name + ' requires $' + name + '.', call);
  }
  return { values, locations };
}

export function locatePlantumlDiagnostics(diagnostics: readonly SourceDiagnostic[], locations: SourceLocations, sourcePath: string): LocatedSourceDiagnostic[] {
  return diagnostics.map(diagnostic => {
    let path = diagnostic.path ?? '';
    while (path && !Object.hasOwn(locations, path)) path = path.slice(0, path.lastIndexOf('/'));
    const location = locations[path] ?? { line: 1, column: 1 };
    return { ...diagnostic, severity: diagnostic.severity ?? 'error', sourcePath,
      line: diagnostic.line ?? location.line, column: diagnostic.column ?? location.column };
  });
}
