import { isExecutable, javaBinary, managedPlantuml } from "../standalone/node/tools.js";
import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, delimiter, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packageRoot } from '../package/paths.js';
import type { SourceDiagnostic } from '../source/types.js';
import { DrawSourceError } from '../source/errors.js';
import { expandIncludes, type ExpandedSource, type LineOrigin } from './includes.js';

/** Environment variable naming the PlantUML executable when no explicit path is given. */
export const PLANTUML_ENV = 'LOCUS_DRAW_PLANTUML';

/** Draw resources a source may include, such as the Draw style file (from the installed package). */
export const DRAW_RESOURCE_DIR = join(packageRoot(import.meta.url), 'skills', 'locus-draw', 'assets');

export interface PlantumlExecutable {
  path: string;
  /** The version PlantUML reports, for example `1.2026.6`. */
  version: string;
}

export interface RenderedPage {
  /** 1-based page number in source order: each diagram and each `newpage`. */
  page: number;
  /** File name PlantUML wrote, for diagnostics. */
  file: string;
  svg: string;
}

export interface RenderResult {
  pages: RenderedPage[];
  plantuml: PlantumlExecutable;
  /** Local files the source read, the source first. */
  files: string[];
  /** The text PlantUML rendered (local includes expanded) and where each of its lines came from. */
  text: string;
  origins: LineOrigin[];
  diagnostics: SourceDiagnostic[];
}

function failure(code: string, message: string, extra: Partial<SourceDiagnostic> = {}): DrawSourceError {
  return new DrawSourceError([{ code, path: '/plantuml', message, severity: 'error', ...extra }]);
}

interface Completed { code: number | null; stdout: string; stderr: string; timedOut: boolean }

async function run(command: string, args: readonly string[], options: { cwd: string; env: NodeJS.ProcessEnv; timeoutMs: number }): Promise<Completed> {
  if (command.endsWith(".jar")) {
    const java = await javaBinary(options.env);
    if (!java) throw failure("JAVA_REQUIRED", "PlantUML needs Java. Run locus-draw setup java.");
    args = ["-Djava.awt.headless=true", "-jar", command, ...args];
    command = java;
  }
  return new Promise((resolveRun, reject) => {
    const child = spawn(command, args, { cwd: options.cwd, env: options.env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '', timedOut = false;
    child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk; });
    child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk; });
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, options.timeoutMs);
    child.once('error', error => {
      clearTimeout(timer);
      reject(error);
    });
    child.once('close', code => {
      clearTimeout(timer);
      resolveRun({ code, stdout, stderr, timedOut });
    });
  });
}

async function readableJar(path: string) {
  try {
    await access(path, constants.R_OK);
    return (await stat(path)).isFile();
  } catch { return false; }
}

export async function locatePlantuml(plantumlPath: string | undefined, env: NodeJS.ProcessEnv) {
  const explicit = plantumlPath ?? env[PLANTUML_ENV];
  let path: string | undefined;
  if (explicit) {
    path = resolve(explicit);
    if (!(path.endsWith(".jar") ? await readableJar(path) : await isExecutable(path))) throw failure('PLANTUML_REQUIRED', `PlantUML is not an executable file at ${path}.`);
  } else {
    const names = process.platform === 'win32' ? ['plantuml.exe', 'plantuml.cmd', 'plantuml.bat'] : ['plantuml'];
    for (const dir of (env.PATH ?? '').split(delimiter).filter(Boolean)) {
      for (const name of names) if (!path && (await isExecutable(join(dir, name)))) path = join(dir, name);
    }
    if (!path && await readableJar(managedPlantuml())) path = managedPlantuml();
  }
  return path;
}

/**
 * Find the installed PlantUML: the explicit path, then `LOCUS_DRAW_PLANTUML`,
 * then `plantuml` on `PATH`, then the managed JAR. Refuses with `PLANTUML_REQUIRED` when none runs
 * and reports PlantUML's version.
 */
export async function findPlantuml({ plantumlPath, env = process.env, timeoutMs = 30000 }: {
  plantumlPath?: string; env?: NodeJS.ProcessEnv; timeoutMs?: number;
} = {}): Promise<PlantumlExecutable> {
  const path = await locatePlantuml(plantumlPath, env);
  if (!path) throw failure('PLANTUML_REQUIRED', `PlantUML was not found. Run locus-draw setup plantuml or pass its path with --plantuml or ${PLANTUML_ENV}.`);
  let completed: Completed;
  try {
    completed = await run(path, ['--version'], { cwd: dirname(path), env: plantumlEnvironment(env), timeoutMs });
  } catch (error) {
    if (error instanceof DrawSourceError) throw error;
    throw failure('PLANTUML_REQUIRED', `PlantUML at ${path} did not start: ${(error as Error).message}`);
  }
  const version = /PlantUML version\s+(\S+)/.exec(completed.stdout + completed.stderr)?.[1];
  if (completed.code !== 0 || !version) throw failure('PLANTUML_REQUIRED', `${path} did not report a PlantUML version.`);
  return { path, version };
}

/**
 * The child environment: the caller's environment without settings that
 * change PlantUML's security, plus the SANDBOX profile (no local file and no
 * network access; the standard library stays readable from the PlantUML jar).
 * PlantUML reads `PLANTUML_SECURITY_PROFILE` as a Java property first, then
 * from the environment; `_JAVA_OPTIONS` is applied after the launcher's own
 * `-D` options, so a wrapper script cannot widen the profile. With
 * `SERVER_NAME` set and `GV_FILE_PATH` removed, Graphviz 15 loads no image
 * named by `image`, `shapefile` or `imagepath`; that is all it is relied on for.
 */
export function plantumlEnvironment(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const child: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(env)) {
    if (/^plantuml[._](security|allow|include)/i.test(key) || key === 'SERVER_NAME' || key === 'GV_FILE_PATH') continue;
    if (/^(JAVA_TOOL_OPTIONS|JDK_JAVA_OPTIONS|_JAVA_OPTIONS)$/.test(key) && /plantuml/i.test(value ?? '')) continue;
    child[key] = value;
  }
  child.PLANTUML_SECURITY_PROFILE = 'SANDBOX';
  child._JAVA_OPTIONS = [child._JAVA_OPTIONS, '-DPLANTUML_SECURITY_PROFILE=SANDBOX'].filter(Boolean).join(' ');
  child.SERVER_NAME = 'locus-draw';
  return child;
}

const PNG = [0x89, 0x50, 0x4e, 0x47];
// The PlantUML version whose include repeats Draw follows: every !include,
// !include_once and !include_many inlines its file again.
const INCLUDES_CHECKED_WITH = '1.2026.6';
// Anything a diagram draws besides text: PlantUML's error pages have none of these.
const DRAWN = /<(rect|path|line|polygon|polyline|ellipse|circle)\b/;
// Texts of PlantUML error pages whose layout is not otherwise known; accepted
// on a text-only page without a diagram type only.
const OTHER_ERRORS = [/Syntax Error\?/, /There is an issue with your Dot\/Graphviz installation/i, /This feature has been suppressed/i];

/** Which PlantUML error page an SVG is, by the features that page always has; undefined for a diagram. */
function errorPage(svg: string, texts: readonly string[]): string | undefined {
  if (DRAWN.test(svg) || /<!-- Generated by graphviz/.test(svg)) return undefined;
  const root = /<svg\b[^>]*>/.exec(svg)?.[0] ?? '';
  const typed = /\bdata-diagram-type="/.test(root);
  const lines = texts.map(text => text.trim()).filter(Boolean);
  // The page for a source without a diagram.
  if (!typed && lines[0] === 'Welcome to PlantUML!' && lines.includes('You can start with a simple UML Diagram like:')) return 'empty diagram';
  // The crash report, which keeps the diagram type: the title, a quote in italics,
  // the version that crashed, then the diagram size and the Java runtime.
  const italic = [...svg.matchAll(/<text\b([^>]*)>/g)][1]?.[1]?.includes('font-style="italic"');
  if (/^An error has occurred(!| : \S.*)$/.test(lines[0] ?? '') && italic && /^PlantUML \([^)]+\) has crashed\.$/.test(lines[2] ?? '')
    && lines.some(line => /^Diagram size: \d+ lines? \/ \d+ characters?\.$/.test(line))
    && lines.some(line => line.startsWith('Java Runtime: '))) return 'crash';
  // The DOT runner's crash page: one green line on a black page.
  if (!typed && lines.length === 1 && lines[0] === 'GraphViz has crashed' && /background:#000000/i.test(root)) return 'Graphviz crash';
  if (!typed && lines.some(line => OTHER_ERRORS.some(pattern => pattern.test(line)))) return 'error';
  return undefined;
}

/**
 * Check one output file: an SVG of a diagram, not a raster (`PLANTUML_RASTER`)
 * and not an image of an error or of an empty diagram (`PLANTUML_FAILED`).
 *
 * PlantUML's error pages (empty diagram, crash report, failed `dot`) draw only
 * text, and each has its own fixed features (see `errorPage`). The same words
 * in a note, a label or a text-only diagram such as SALT do not make an error page.
 */
export function readPlantumlOutput(bytes: Uint8Array, page: number, file: string): string {
  if (PNG.every((byte, index) => bytes[index] === byte) || !/^\s*</.test(new TextDecoder().decode(bytes.subarray(0, 64)).replace(/^﻿/, ''))) {
    throw failure('PLANTUML_RASTER', `PlantUML wrote a raster image for page ${page} (${file}), so no editable scene can be made. Use the native PlantUML image instead.`, { path: `/pages/${page}` });
  }
  const svg = new TextDecoder().decode(bytes);
  const texts = [...svg.matchAll(/<text\b[^>]*>([^<]*)<\/text>/g)].map(match => match[1]!
    .replace(/&#160;/g, ' ').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
  if (errorPage(svg, texts)) {
    throw failure('PLANTUML_FAILED', `PlantUML drew an error instead of page ${page} (${file}): ${texts.slice(0, 6).join(' ').replace(/\s+/g, ' ').trim()}`, { path: `/pages/${page}` });
  }
  return svg;
}

function pageIndex(file: string, stem: string): number | undefined {
  if (file === `${stem}.svg`) return 0;
  const match = file.startsWith(`${stem}_`) ? /^_(\d{3,})\.svg$/.exec(file.slice(stem.length)) : null;
  return match ? Number(match[1]) : undefined;
}

/**
 * The pages PlantUML reports for this run in its `-v` log: each `Creating file:`
 * with the `File size :` that follows it (logged for some writers only) and the
 * `Number of image(s):` total.
 */
export function reportedPages(log: string): { files: Array<{ name: string; size?: number }>; total?: number } {
  const files: Array<{ name: string; size?: number }> = [];
  let total: number | undefined;
  for (const line of log.split(/\r?\n/)) {
    const created = /Creating file: (.+)$/.exec(line);
    if (created) files.push({ name: basename(created[1]!.trim()) });
    const size = /File size : (\d+)/.exec(line);
    if (size && files.length && files.at(-1)!.size === undefined) files.at(-1)!.size = Number(size[1]);
    const count = /Number of image\(s\): (\d+)/.exec(line);
    if (count) total = (total ?? 0) + Number(count[1]);
  }
  return { files, ...(total === undefined ? {} : { total }) };
}

/** Map PlantUML's `Error line N in file: …` to the original file and line. */
function located(output: string, origins: readonly LineOrigin[]): LineOrigin[] {
  return [...output.matchAll(/Error line (\d+) in file/g)].map(match => origins[Number(match[1]) - 1]).filter((origin): origin is LineOrigin => Boolean(origin));
}

function reasonOf(code: number | null): string {
  return code === 200 ? 'PlantUML reported a syntax error' : code === 100 ? 'PlantUML found no diagram in the source' : `PlantUML exited with code ${code}`;
}

/** The real Graphviz `dot`: `GRAPHVIZ_DOT`, then `dot` on `PATH`; '' when there is none. */
export async function findDot(env: NodeJS.ProcessEnv): Promise<string> {
  if (env.GRAPHVIZ_DOT && (await isExecutable(resolve(env.GRAPHVIZ_DOT)))) return resolve(env.GRAPHVIZ_DOT);
  const names = process.platform === 'win32' ? ['dot.exe'] : ['dot'];
  // Absolute, since PlantUML runs the guard from another directory and a PATH entry may be relative.
  for (const dir of (env.PATH ?? '').split(delimiter).filter(Boolean)) {
    for (const name of names) if (await isExecutable(resolve(dir, name))) return resolve(dir, name);
  }
  return '';
}

/**
 * Write the executable PlantUML runs as `dot` (passed with `--dot-path`, which
 * PlantUML 1.2026.6 prefers to the `GRAPHVIZ_DOT` a launcher sets): it starts
 * Node with the guard and its arguments. Checkout alone uses the local tsx CLI.
 */
export async function writeDotGuard(work: string, refusals: string, dot: string): Promise<string> {
  const checkout = import.meta.url.endsWith('.ts');
  const guard = fileURLToPath(new URL(checkout ? './dot-guard.ts' : './dot-guard.js', import.meta.url));
  const scripts = checkout ? [createRequire(import.meta.url).resolve('tsx/cli'), guard] : [guard];
  const command = [process.execPath, ...scripts, refusals, dot];
  if (process.platform === 'win32') {
    const path = join(work, 'dot-guard.cmd');
    const quote = (value: string) => `"${value.replaceAll('%', '%%')}"`;
    await writeFile(path, `@setlocal DisableDelayedExpansion\r\n@${command.map(quote).join(' ')} %*\r\n`);
    return path;
  }
  const quote = (value: string) => `'${value.replace(/'/g, `'\\''`)}'`;
  const path = join(work, 'dot-guard');
  await writeFile(path, `#!/bin/sh\nexec ${command.map(quote).join(' ')} "$@"\n`, { mode: 0o755 });
  return path;
}

/**
 * Render every page of a PlantUML source to SVG with the installed PlantUML.
 * Draw first expands the source's local includes itself ({@link expandIncludes}),
 * checking each opened file before reading it. That check is a guarantee for a
 * trusted directory tree that nothing changes during the build; a directory on
 * the path that another process swaps meanwhile is outside it (owner's
 * decision of 25 November 2026). PlantUML then renders that text in its SANDBOX
 * profile, and Graphviz runs with image loading off ({@link plantumlEnvironment}). One run, `-v --svg --no-error-image --ignore-startuml-filename`,
 * writes the pages as `<stem>.svg`, `<stem>_001.svg`, … in source order and
 * logs each file it creates and the number of images. The pages are accepted
 * only when the files on disk are exactly the files that run reports (with the
 * size it reports, when it reports one) and every page is a vector diagram; nothing is
 * written outside a temporary directory that is removed. `inspect` sees the
 * expanded text before PlantUML runs; a refusal it throws stops the render.
 */
export async function renderPlantumlPages(sourcePath: string, {
  plantuml, plantumlPath, env = process.env, resourceDirs = [DRAW_RESOURCE_DIR], timeoutMs = 60000, inspect,
}: {
  plantuml?: PlantumlExecutable; plantumlPath?: string; env?: NodeJS.ProcessEnv; resourceDirs?: readonly string[]; timeoutMs?: number;
  inspect?: (source: ExpandedSource) => void;
} = {}): Promise<RenderResult> {
  const source = resolve(sourcePath);
  const executableInfo = plantuml ?? await findPlantuml({ ...(plantumlPath ? { plantumlPath } : {}), env });
  const existingResources: string[] = [];
  for (const dir of resourceDirs) if ((await stat(dir).catch(() => undefined))?.isDirectory()) existingResources.push(resolve(dir));
  const expanded = await expandIncludes(source, { sourceDir: dirname(source), resourceDirs: existingResources });
  inspect?.(expanded);
  const stem = basename(source, extname(source));
  const work = await mkdtemp(join(tmpdir(), 'locus-draw-plantuml-'));
  try {
    const input = join(work, 'in', `${stem}.puml`), svgDir = join(work, 'svg');
    await mkdir(dirname(input));
    await writeFile(input, expanded.text);
    const options = { cwd: dirname(input), env: plantumlEnvironment(env), timeoutMs };
    const refusals = join(work, 'dot-refusals.jsonl');
    const dotPath = await writeDotGuard(work, refusals, await findDot(env));
    const completed = await run(executableInfo.path,
      ['--dot-path', dotPath, '-v', '--svg', '--no-error-image', '--ignore-startuml-filename', '--output-dir', svgDir, input], options);
    if (completed.timedOut) throw failure('PLANTUML_FAILED', `PlantUML did not finish within ${timeoutMs} ms.`);
    // The guard records refusals and Graphviz failures; PlantUML itself would draw them as an image and exit 0.
    const records = (await readFile(refusals, 'utf8').catch(() => '')).split('\n').filter(Boolean)
      .map(line => JSON.parse(line) as { attribute?: string; ambiguous?: string; failure?: string });
    const refusal = records.find(entry => entry.attribute || entry.ambiguous);
    if (refusal) {
      throw new DrawSourceError([{ code: 'PLANTUML_INCLUDE_REFUSED', path: '/plantuml', severity: 'error',
        message: refusal.attribute
          ? `The DOT that PlantUML built for Graphviz sets the file attribute ${refusal.attribute}, which makes dot read a local file. Refused: ${refusal.attribute}`
          : `The DOT that PlantUML built for Graphviz has ${refusal.ambiguous}, so it cannot be checked the way dot reads it. Refused: ${refusal.ambiguous}` }]);
    }
    if (records.some(entry => entry.failure === 'missing')) {
      throw failure('GRAPHVIZ_REQUIRED', 'This diagram needs Graphviz dot, which was not found. Install Graphviz, or set GRAPHVIZ_DOT to the dot executable.');
    }
    const failed = records.find(entry => entry.failure);
    if (failed) throw failure('PLANTUML_FAILED', `Graphviz failed while PlantUML laid out the diagram: ${failed.failure}.`);
    if (completed.code !== 0) {
      const result = completed;
      const output = result.stdout + result.stderr;
      const places = located(output, expanded.origins);
      const detail = output.split('\n').filter(line => line.trim() && !/^\(\d|^Picked up _JAVA_OPTIONS|^Error line \d+ in file/.test(line)).slice(0, 3).join(' ');
      throw new DrawSourceError((places.length ? places : [undefined]).map(place => ({
        code: 'PLANTUML_FAILED', path: '/plantuml', severity: 'error' as const,
        message: `${reasonOf(result.code)}${place ? ` at line ${place.line} of ${place.sourcePath}` : ''}. ${detail}`.trim(),
        ...(place ? { line: place.line, column: 1, sourcePath: place.sourcePath } : {}),
      })));
    }
    const reported = reportedPages(completed.stdout + completed.stderr);
    const written = await readdir(svgDir).catch(() => [] as string[]);
    const indexed = written.map(file => ({ file, index: pageIndex(file, stem) }));
    const unexpected = indexed.filter(entry => entry.index === undefined).map(entry => entry.file);
    if (unexpected.length) throw failure('PLANTUML_FAILED', `PlantUML wrote unexpected files: ${unexpected.join(', ')}.`);
    const ordered = indexed.sort((a, b) => a.index! - b.index!);
    if (!ordered.length) throw failure('PLANTUML_FAILED', 'PlantUML wrote no page.');
    ordered.forEach((entry, position) => {
      if (entry.index !== position) throw failure('PLANTUML_FAILED', `Page ${position + 1} is missing from the PlantUML output.`);
    });
    if (reported.total === undefined || reported.total !== reported.files.length) {
      throw failure('PLANTUML_FAILED', 'PlantUML did not report the pages it wrote (its -v log has no matching "Number of image(s)").');
    }
    // Compared as lists: a file name may itself contain ", ".
    const onDisk = ordered.map(entry => entry.file).sort(), logged = reported.files.map(file => file.name).sort();
    if (ordered.length !== reported.total || onDisk.length !== logged.length || onDisk.some((name, index) => name !== logged[index])) {
      const list = (names: string[]) => names.map(name => JSON.stringify(name)).join(', ');
      throw failure('PLANTUML_FAILED', `PlantUML reported ${reported.total} page(s) (${list(logged)}) but ${ordered.length} are present (${list(onDisk)}).`);
    }
    const pages: RenderedPage[] = [];
    for (const [position, entry] of ordered.entries()) {
      const bytes = await readFile(join(svgDir, entry.file));
      // PlantUML logs a size for some writers only (none for Graphviz-laid diagrams); when it does, it must match.
      const size = reported.files.find(file => file.name === entry.file)?.size;
      if (size !== undefined && size !== bytes.length) throw failure('PLANTUML_FAILED', `Page ${position + 1} (${entry.file}) has ${bytes.length} bytes; PlantUML reported ${size}.`);
      pages.push({ page: position + 1, file: entry.file, svg: readPlantumlOutput(bytes, position + 1, entry.file) });
    }
    const repeats = executableInfo.version === INCLUDES_CHECKED_WITH ? [] : expanded.repeated.map(path => ({
      code: 'TRANSFER_INCLUDE_REPEATED', path: '/source', severity: 'warning' as const, sourcePath: path,
      message: `${path} is included more than once. Draw inlines it at each include, as PlantUML ${INCLUDES_CHECKED_WITH} does; PlantUML ${executableInfo.version} may include it only once.`,
    }));
    return { pages, plantuml: executableInfo, files: expanded.files, text: expanded.text, origins: expanded.origins,
      diagnostics: [...expanded.diagnostics, ...repeats] };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
