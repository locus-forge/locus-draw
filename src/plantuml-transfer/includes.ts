import { constants } from 'node:fs';
import { open, realpath, stat, type FileHandle } from 'node:fs/promises';
import { basename, dirname, isAbsolute, resolve, sep } from 'node:path';
import type { SourceDiagnostic } from '../source/types.js';
import { DrawSourceError } from '../source/errors.js';
import { stripComments } from './comments.js';
import { dotFileAttribute } from './dot-lexicon.js';
import { detailsBlockBoundary, partlySelectedDetails } from './records.js';

export { dotFileAttribute, stripComments };

/** Where a transferred PlantUML source may read from. */
export interface IncludeRoots {
  /** Directory of the source; the source may read it and its subdirectories. */
  sourceDir: string;
  /** Extra readable directories searched like PlantUML's include path (Draw resources). */
  resourceDirs: readonly string[];
}

/** Where a line of the expanded text came from, for PlantUML's line-numbered errors. */
export interface LineOrigin { sourcePath: string; line: number }

export interface ExpandedSource {
  /** The source with every local include replaced by the text it includes. */
  text: string;
  /** `origins[n - 1]` is where line `n` of `text` came from. */
  origins: LineOrigin[];
  /** Real paths of every local file read, the source first. */
  files: string[];
  /** Warnings that do not stop the transfer, such as legacy Draw declarations. */
  diagnostics: SourceDiagnostic[];
  /** Real paths of files inlined more than once (each include directive inlines its file again). */
  repeated: string[];
}

const INCLUDE = /^\s*!(include(?:_many|_once|sub|def|url)?)\b\s*(.*?)\s*$/i;
/** The target of an include directive: its text without one pair of enclosing quotes. */
const includeTarget = (directive: RegExpExecArray): string => directive[2]!.replace(/^"(.*)"$/, '$1');
const LIBRARY_TARGET = /^<[^>]*>$/;
const URL_TARGET = /^[a-z][\w+.-]*:\/\//i;
const COMPUTED_TARGET = /[$%]/;
const LM_PROFILE = /^\s*LM_Profile\s*\(/;
/** The stub of the previous Draw dialect, recognised by the base name of an included path. */
const LEGACY_STUB = 'locus-map.puml';
const LEGACY_HINT = ' This is the legacy Draw dialect: build it with --mode legacy.';
// Every other way a PlantUML source can read a file or a URL. PlantUML's
// SANDBOX profile closes them anyway; these give the refusal a place and a name.
const READERS: Array<[RegExp, string]> = [
  [/^\s*!import\b/i, '!import reads an archive of local files.'],
  [/^\s*!theme\s+\S+\s+from\b/i, 'A theme from a directory or URL reads outside the PlantUML standard library.'],
  [/%(load_json|file_exists)\s*\(/i, 'File functions (%load_json, %file_exists) read local files.'],
  [/<img[\s:]/i, 'Images from files or URLs (<img>) are read by PlantUML.'],
];
// Calls whose function name is a value: PlantUML's SANDBOX blocks a file
// function reached this way without any message, so Draw needs a literal name.
// PlantUML 1.2026.6 calls a function in a directive (`!$x = …`) also with a
// space before `(`, and in other lines only without one: there
// `%call_user_func ($x)` stays text.
const DIRECTIVE_CALLS = /%(call_user_func|invoke_procedure)\s*\(\s*/gi;
const TEXT_CALLS = /%(call_user_func|invoke_procedure)\(\s*/gi;
const FILE_FUNCTION = /^%?(load_json|file_exists)$/i;
const MAX_FILES = 200, MAX_DEPTH = 32, MAX_BYTES = 4 * 1024 * 1024;

function refusal(origin: LineOrigin, target: string, message: string): DrawSourceError {
  return new DrawSourceError([{ code: 'PLANTUML_INCLUDE_REFUSED', path: '/source', severity: 'error', ...origin, column: 1,
    message: `${message} Refused: ${target}` }]);
}

function inside(root: string, path: string): boolean {
  return path === root || path.startsWith(root.endsWith(sep) ? root : root + sep);
}

/** The file operations admission uses; tests replace them to stage a race. */
export interface AdmissionFs {
  realpath(path: string): Promise<string>;
  open(path: string, flags: number): Promise<Pick<FileHandle, 'stat' | 'readFile' | 'close'>>;
  stat(path: string): Promise<{ dev: number; ino: number }>;
}
const NODE_FS: AdmissionFs = { realpath, open, stat };

/**
 * Admit and read one file. The admission is bound to the object actually
 * opened, and it is complete before a byte is read:
 *
 * 1. open the symlink-free path with `O_NOFOLLOW` and take the handle's
 *    `dev`/`ino` and type;
 * 2. resolve the path again with `realpath`, require it inside an allowed root,
 *    and require `stat` of that real path to give the same `dev`/`ino`;
 * 3. only then read through the handle.
 *
 * This is a guarantee for a trusted directory tree that nothing changes during
 * the build (a directory swapped meanwhile by another process is outside it):
 * the file read is the open file whose `dev`/`ino` matched a separate `stat`
 * of the name the second `realpath` placed inside an allowed root. A tree that
 * another process changes during the read is not covered. Returns undefined
 * when the path does not exist.
 */
export async function readAdmitted(candidate: string, allowed: readonly string[], origin: LineOrigin, target: string,
  fs: AdmissionFs = NODE_FS): Promise<{ real: string; text: string } | undefined> {
  let resolved: string;
  try {
    resolved = await fs.realpath(candidate);
  } catch {
    return undefined;
  }
  if (!allowed.some(root => inside(root, resolved))) throw refusal(origin, target, 'The include resolves outside the source directory and Draw resources.');
  const handle = await fs.open(resolved, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)).catch(() => {
    throw refusal(origin, target, 'The include cannot be opened as a regular file.');
  });
  try {
    const opened = await handle.stat();
    if (!opened.isFile()) throw refusal(origin, target, 'The include is not a regular file.');
    if (opened.size > MAX_BYTES) throw refusal(origin, target, 'The include is larger than 4 MiB.');
    const real = await fs.realpath(resolved).catch(() => '');
    if (!real || !allowed.some(root => inside(root, real))) throw refusal(origin, target, 'The include resolves outside the source directory and Draw resources.');
    const named = await fs.stat(real).catch(() => undefined);
    if (named?.dev !== opened.dev || named?.ino !== opened.ino) throw refusal(origin, target, 'The opened file is not the file inside the allowed directory; the path changed while it was checked.');
    return { real, text: await handle.readFile('utf8') };
  } finally {
    await handle.close();
  }
}

interface Line { text: string; line: number }

/** The lines of a file; a final line break ends the last line and adds no empty one, as PlantUML reads it. */
const numbered = (text: string): Line[] => {
  const lines = text.split(/\r?\n/);
  if (lines.length > 1 && lines.at(-1) === '') lines.pop();
  return lines.map((value, index) => ({ text: value, line: index + 1 }));
};

/** PlantUML includes the first diagram of a file that has `@start…`/`@end…` blocks, and the whole file otherwise. */
function firstBlock(lines: Line[]): Line[] {
  const { start, end } = firstBlockBounds(lines);
  return start < 0 ? lines : lines.slice(start + 1, end < 0 ? undefined : end);
}

/** The lines PlantUML reads to find a file's first diagram: up to its `@end…` line, or the whole file. */
function throughFirstBlock(lines: Line[]): Line[] {
  const { start, end } = firstBlockBounds(lines);
  return start < 0 || end < 0 ? lines : lines.slice(0, end + 1);
}

function firstBlockBounds(lines: Line[]): { start: number; end: number } {
  const start = lines.findIndex(line => /^\s*@start\w*/i.test(line.text));
  return { start, end: start < 0 ? -1 : lines.findIndex((line, index) => index > start && /^\s*@end\w*/i.test(line.text)) };
}

/**
 * Lines between `!startsub NAME` and `!endsub`, in every such part of the
 * file. As in PlantUML 1.2026.6 the markers count also inside comments.
 */
function subBlock(lines: Line[], name: string): Line[] | undefined {
  const result: Line[] = [];
  let open = false, found = false;
  for (const line of lines) {
    const start = /^\s*!startsub\s+(\S+)/i.exec(line.text);
    if (start) {
      open = start[1] === name;
      found ||= open;
      continue;
    }
    if (/^\s*!endsub\b/i.test(line.text)) {
      open = false;
      continue;
    }
    if (open) result.push(line);
  }
  return found ? result : undefined;
}

/**
 * Diagram blocks whose text goes to Graphviz as written: `@startdot` or a
 * `digraph`/`graph` body. `lines` are the expanded lines without PlantUML comments.
 */
function checkGraphvizReads(lines: string[], origins: LineOrigin[]): void {
  let block: number[] | undefined, first = false;
  const check = (indexes: number[]) => {
    const text = indexes.map(index => lines[index]).join('\n');
    const found = dotFileAttribute(text);
    if (!found) return;
    const line = indexes[text.slice(0, found.offset).split('\n').length - 1]!;
    throw refusal(origins[line]!, found.name, found.ambiguous
      ? `DOT with ${found.name} cannot be checked the way dot reads it.`
      : `The Graphviz attribute ${found.name} makes dot read a local file.`);
  };
  for (const [index, text] of lines.entries()) {
    const start = /^\s*@start(\w*)/i.exec(text);
    if (start) {
      block = start[1]!.toLowerCase() === 'dot' ? [] : undefined;
      first = !block;
      continue;
    }
    if (/^\s*@end\w*/i.test(text)) {
      if (block) check(block);
      block = undefined;
      first = false;
      continue;
    }
    if (first && text.trim()) {
      block = /^\s*(strict\s+)?(di)?graph\b/i.test(text) ? [] : undefined;
      first = false;
    }
    block?.push(index);
  }
  if (block) check(block);
}

/**
 * Why the line `!include NAME` would not read the file NAME beside the source
 * in both PlantUML and the transfer, or undefined when it would. NAME is a
 * file name without a directory. Refused: control characters and line breaks
 * (they split the directive), surrounding spaces or quotes (the directive
 * drops them), a standard library or URL form, `$` and `%` (computed paths),
 * `!` (PlantUML 1.2026.6 reads `file!part` as a part selector), and text that
 * PlantUML would read as a comment.
 */
export function includeNameProblem(name: string): string | undefined {
  if (/[\u0000-\u001f\u007f]/.test(name)) return 'a control character or line break would split the include line';
  const line = `!include ${name}`;
  const directive = INCLUDE.exec(line);
  if (!directive || includeTarget(directive) !== name) return 'surrounding spaces or quotes are dropped from an include';
  if (LIBRARY_TARGET.test(name) || URL_TARGET.test(name)) return 'it reads as a standard library or network include';
  if (COMPUTED_TARGET.test(name)) return '$ and % make the include path computed';
  if (name.includes('!')) return 'PlantUML reads ! in an include as a part selector';
  if (stripComments(line, false).code !== line) return 'part of the include line reads as a PlantUML comment';
  return undefined;
}

/**
 * Expand a PlantUML source into the text PlantUML will render, reading every
 * local include in Draw: `!include`, `!include_many`, `!include_once` and
 * `!includesub` of a file in the source directory, its subdirectories or a
 * Draw resource directory, after `realpath`. Standard library includes
 * (`<C4/...>`) stay for PlantUML, which renders the result in its SANDBOX
 * profile with no file or network access, so this is the only place a local
 * file is read.
 *
 * Draw decides nothing PlantUML's preprocessor decides. Each include directive
 * is replaced by its file's text where it stands, so `!if` branches select it
 * as they would select the directive, and every directive inlines its file
 * again: PlantUML 1.2026.6 includes a file on each `!include`, `!include_once`
 * and `!include_many`, also twice in one diagram (`repeated` names such files).
 * PlantUML comments (see {@link stripComments}) are left as they are and
 * nothing in them is read or checked. A missing file inside the roots stays an
 * `!include` line for PlantUML, which reads nothing in SANDBOX: an inactive
 * `!if` branch skips it and an active one fails with its line.
 *
 * Refused with `PLANTUML_INCLUDE_REFUSED`, naming the file, line and target:
 * URLs, paths outside the roots (also through links, also in an inactive
 * branch), paths built from variables, `!includedef`, part selection with
 * `file!N`, `!import`, `!theme … from`, `%load_json`, `%file_exists`, a
 * `%call_user_func` or `%invoke_procedure` whose function name is not a
 * literal, `<img>`, and the Graphviz attributes `image`, `shapefile` and
 * `imagepath` and `fontpath`. A diagram boundary inside a Draw details block
 * is refused with `DRAW_DETAILS_FORM` ({@link detailsBlockBoundary}) in the
 * source and in the lines of an included file that PlantUML reads: the
 * selected sub, or the file through its first diagram.
 */
export async function expandIncludes(sourcePath: string, roots: IncludeRoots): Promise<ExpandedSource> {
  const allowed = [await realpath(roots.sourceDir), ...(await Promise.all(roots.resourceDirs.map(dir => realpath(dir))))];
  const sourceOrigin = { sourcePath: resolve(sourcePath), line: 1 };
  const source = await readAdmitted(resolve(sourcePath), allowed.slice(0, 1), sourceOrigin, sourcePath);
  if (!source) throw refusal(sourceOrigin, sourcePath, 'The source cannot be read.');
  const files = [source.real];
  const diagnostics: SourceDiagnostic[] = [];
  const inlined = new Map<string, number>();
  // `out` is the text for PlantUML; `code` is the same lines without comments, for the checks.
  const out: string[] = [], code: string[] = [], origins: LineOrigin[] = [];
  let bytes = 0;

  const locate = async (file: string, origin: LineOrigin, raw: string, path: string, legacy: boolean) => {
    const candidates = isAbsolute(path) ? [path] : [resolve(dirname(file), path), ...allowed.slice(1).map(dir => resolve(dir, path))];
    let lexicallyAllowed = false;
    try {
      for (const candidate of candidates) {
        if (!allowed.some(root => inside(root, resolve(candidate)))) continue;
        lexicallyAllowed = true;
        const read = await readAdmitted(candidate, allowed, origin, raw);
        if (read) return read;
      }
    } catch (error) {
      if (legacy && error instanceof DrawSourceError) {
        throw new DrawSourceError(error.diagnostics.map(item => ({ ...item, message: item.message + LEGACY_HINT })));
      }
      throw error;
    }
    // A missing file is left to PlantUML: an inactive !if branch skips it, an active one fails with its line.
    if (lexicallyAllowed) return undefined;
    throw refusal(origin, raw, `Includes may read only the source directory, its subdirectories and Draw resources.${legacy ? LEGACY_HINT : ''}`);
  };

  const checkReaders = (line: string, origin: LineOrigin) => {
    for (const [pattern, message] of READERS) if (pattern.test(line)) throw refusal(origin, line.trim(), message);
    for (const call of line.matchAll(line.trim().startsWith('!') ? DIRECTIVE_CALLS : TEXT_CALLS)) {
      const literal = /^(?:"([^"]*)"|'([^']*)')\s*[,)]/.exec(line.slice(call.index + call[0].length));
      if (!literal) throw refusal(origin, line.trim(), `%${call[1]} with a computed function name cannot be checked; name the function literally.`);
      if (FILE_FUNCTION.test((literal[1] ?? literal[2])!.trim())) throw refusal(origin, line.trim(), READERS[2]![1]);
    }
  };

  // Read in the original lines, where PlantUML finds the boundaries before it removes comments.
  const legacyDialect = (origin: LineOrigin) => {
    if (diagnostics.some(item => item.code === 'TRANSFER_LEGACY_DIALECT')) return;
    diagnostics.push({ code: 'TRANSFER_LEGACY_DIALECT', path: '/source', severity: 'warning', ...origin, column: 1,
      message: 'The source declares the legacy Draw dialect (LM_Profile or locus-map.puml); build it with --mode legacy to keep the previous result. '
        + "The transfer does not read LM_Details or LM_Sources calls: write details as /' LM_Details(<name>) … '/ and sources as ' LM_Sources(<name>, …) comments." });
  };

  const checkDetailsBoundary = (lines: Line[], shown: string) => {
    const problem = detailsBlockBoundary(lines, shown);
    if (problem) throw new DrawSourceError([problem]);
  };

  /** Inline `lines`; returns whether they end inside an unclosed `/' … '/` comment. */
  const expand = async (file: string, lines: Line[], stack: string[]): Promise<boolean> => {
    // The source keeps the path it was given; included files are named by their real path.
    const shown = file === source.real ? resolve(sourcePath) : file;
    let inBlock = false;
    for (const { text, line } of lines) {
      const origin = { sourcePath: shown, line };
      const stripped = stripComments(text, inBlock);
      inBlock = stripped.inBlock;
      const keep = () => {
        out.push(text);
        code.push(stripped.code);
        origins.push(origin);
      };
      if (!stripped.code.trim()) {
        keep();
        continue;
      }
      if (LM_PROFILE.test(stripped.code)) legacyDialect(origin);
      checkReaders(stripped.code, origin);
      const directive = INCLUDE.exec(stripped.code);
      if (!directive) {
        keep();
        continue;
      }
      const kind = directive[1]!.toLowerCase();
      const raw = includeTarget(directive);
      if (!raw) throw refusal(origin, text.trim(), 'An include without a target.');
      if (LIBRARY_TARGET.test(raw)) {
        if (raw.includes('..')) throw refusal(origin, raw, 'A standard library name cannot leave the library.');
        keep();
        continue;
      }
      if (kind === 'includeurl' || URL_TARGET.test(raw)) throw refusal(origin, raw, 'Network includes are closed.');
      if (kind === 'includedef') throw refusal(origin, raw, '!includedef is not supported by the transfer.');
      if (COMPUTED_TARGET.test(raw)) throw refusal(origin, raw, 'Only literal include paths can be checked.');
      const selector = /!([\w-]+)$/.exec(raw);
      if (kind === 'includesub' ? !selector : selector) {
        throw refusal(origin, raw, kind === 'includesub' ? '!includesub needs file!NAME.' : 'Selecting a diagram of a file with file!N is not supported by the transfer.');
      }
      const path = selector ? raw.slice(0, -selector[0].length) : raw;
      // Every include form, quoted or not, names the stub by its path.
      const stub = basename(path) === LEGACY_STUB;
      if (stub) legacyDialect(origin);
      const target = await locate(file, origin, raw, path, stub || LM_PROFILE.test(stripped.code));
      if (!target) {
        keep();
        continue;
      }
      if (stack.includes(target.real)) throw refusal(origin, raw, 'The include includes itself.');
      if (!files.includes(target.real)) files.push(target.real);
      inlined.set(target.real, (inlined.get(target.real) ?? 0) + 1);
      bytes += target.text.length;
      if (files.length > MAX_FILES || stack.length >= MAX_DEPTH || bytes > MAX_BYTES) {
        throw refusal(origin, raw, `Includes may read at most ${MAX_FILES} files, ${MAX_DEPTH} levels deep and 4 MiB in all.`);
      }
      const included = numbered(target.text);
      const body = kind === 'includesub' ? subBlock(included, selector![1]!) : firstBlock(included);
      if (!body) throw refusal(origin, raw, `The file has no !startsub ${selector![1]}.`);
      // Only what PlantUML reads to select the part: the selected sub, or the file through its first diagram.
      checkDetailsBoundary(kind === 'includesub' ? body : throughFirstBlock(included), target.real);
      const partial = partlySelectedDetails(included, body, target.real);
      if (partial) throw new DrawSourceError([partial]);
      // PlantUML reads an included file or section with its own line reader, so a
      // comment left open there ends with it and does not hide the including file.
      if (await expand(target.real, body, [...stack, target.real])) {
        out.push("'/");
        code.push('');
        origins.push(origin);
      }
      // A comment that ends the directive's line stays after the included text.
      if (stripped.trailing !== undefined) {
        out.push(text.slice(stripped.trailing));
        code.push('');
        origins.push(origin);
      }
    }
    return inBlock;
  };

  const lines = numbered(source.text);
  checkDetailsBoundary(lines, resolve(sourcePath));
  await expand(source.real, lines, [source.real]);
  checkGraphvizReads(code, origins);
  return { text: out.join('\n'), origins, files, diagnostics, repeated: [...inlined].filter(([, count]) => count > 1).map(([path]) => path) };
}
