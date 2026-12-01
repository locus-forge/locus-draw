import * as fsp from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { access, chmod, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildMode, sourceMain } from '../../src/cli/source.js';
import { findPlantuml, type PlantumlExecutable } from '../../src/plantuml-transfer/index.js';

// `build` in the transfer mode through `sourceMain`, with the real runner and converter.
// PlantUML is a fake executable that copies saved PlantUML SVG pages; the browser and
// the export-page server are replaced, so no socket, Java or Chromium is needed.
vi.mock('../../src/standalone/node/clientServer.js', () => ({ startExportClient: async () => ({
  origin: 'http://127.0.0.1:1', url: 'http://127.0.0.1:1/client.html', close: async () => {},
}) }));
vi.mock('playwright-core', () => ({ chromium: { launch: async () => ({
  close: async () => {}, newPage: async () => ({
    on() {}, route: async () => {}, goto: async () => {}, waitForFunction: async () => {},
    evaluate: async (callback: any, input: any) => callback(input),
  }),
}) } }));
// Writes and renames pass through; tests make a write fail part-way, or another process race the publication.
vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();
  return { ...actual, writeFile: vi.fn(actual.writeFile), rename: vi.fn(actual.rename) };
});

const FIXTURES = join(import.meta.dirname, '../fixtures/plantuml-transfer');
const FAKE_PLANTUML = `#!/bin/sh
if [ "$1" = "--version" ]; then echo "PlantUML version 1.2026.6 (fake)"; exit 0; fi
# Called as: --dot-path GUARD -v --svg --no-error-image --ignore-startuml-filename --output-dir DIR SOURCE.
# Logs each page like PlantUML's -v run; the last DRAW_FAKE_UNWRITTEN pages are logged but not written.
out="$8"; stem=$(basename "$9" .puml); index=0; mkdir -p "$out"
count=$(echo $DRAW_FAKE_PAGES | wc -w | tr -d ' '); keep=$((count - \${DRAW_FAKE_UNWRITTEN:-0}))
for page in $DRAW_FAKE_PAGES; do
  if [ $index -eq 0 ]; then name="$stem.svg"; else name=$(printf '%s_%03d.svg' "$stem" $index); fi
  echo "(0.1 - 32 Mo) 19 Mo - Creating file: $out/$name" >&2
  if [ $index -lt $keep ]; then cp "$page" "$out/$name"; fi
  echo "(0.1 - 32 Mo) 19 Mo - File size : $(wc -c < "$page" | tr -d ' ')" >&2
  index=$((index + 1))
done
echo "(0.2 - 32 Mo) 20 Mo - Number of image(s): $count" >&2
`;
/** A PNG signature and IHDR chunk, enough for the size read. */
const png = (width: number, height: number) => {
  const bytes = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(bytes);
  bytes.write('IHDR', 12);
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
};

let root: string, plantuml: string, source: string, legacySource: string;
let calls: any[];
const out = (name: string) => join(root, 'out', name);
const pages = (...files: string[]) => vi.stubEnv('DRAW_FAKE_PAGES', files.map(file => join(FIXTURES, file)).join(' '));
const browser = (fail?: (page: any, index: number) => Error | undefined) => {
  calls = [];
  vi.stubGlobal('window', { __drawTransfer: async ({ page, svg }: { page: any; svg?: boolean }) => {
    const error = fail?.(page, calls.length);
    calls.push(page);
    if (error) throw error;
    return {
      scene: { type: 'excalidraw', version: 2, source: 'locus-draw', elements: page.elements, appState: page.appState, files: page.files },
      png: png(100 + calls.length, 50).toString('base64'),
      ...(svg ? { svg: `<svg viewBox="0 0 100 50"><title>Page ${calls.length}</title></svg>` } : {}),
      checks: { rendererVersion: '0.18.1', elements: page.elements.length, pngBytes: 33 },
    };
  } });
};
const build = (destination: string, ...extra: string[]) =>
  sourceMain(['build', '--source', source, '--out-dir', destination, '--chromium', process.execPath, '--plantuml', plantuml, ...extra]);
const absent = (path: string) => expect(access(path)).rejects.toMatchObject({ code: 'ENOENT' });

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'draw-transfer-build-'));
  plantuml = join(root, 'plantuml');
  await writeFile(plantuml, FAKE_PLANTUML);
  await chmod(plantuml, 0o755);
  source = join(root, 'orders.puml');
  await writeFile(source, '@startuml\nA -> B\n@enduml\n');
  legacySource = join(root, 'legacy.puml');
  await writeFile(legacySource, '@startuml\n!include ../locus-map.puml\nLM_Profile(c4)\n@enduml\n');
});
afterAll(() => rm(root, { recursive: true, force: true }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('build transfers a .puml source by default', () => {
  it('publishes the rendered SVG for each requested page and reports its filename', async () => {
    pages('cases/case-08.svg', 'cases/case-10.svg');
    browser();
    const destination = out('with-svg');
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    try {
      expect(await build(destination, '--svg')).toBe(0);
      const printed = JSON.parse(String(stdout.mock.calls.at(-1)![0]));
      expect(printed.pages.map((page: { svg: string }) => page.svg)).toEqual(['orders.svg', 'orders_001.svg']);
    } finally {
      stdout.mockRestore();
    }
    expect(await readFile(join(destination, 'orders.svg'), 'utf8')).toContain('<title>Page 1</title>');
    expect(await readFile(join(destination, 'orders_001.svg'), 'utf8')).toContain('<title>Page 2</title>');
  });

  it('publishes one scene and PNG per page in source order, with diagnostics and checks', async () => {
    pages('cases/case-08.svg', 'simplifications/gradient.svg', 'cases/case-10.svg');
    browser();
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    let printed: any;
    try {
      expect(await build(out('three'))).toBe(0);
      printed = JSON.parse(String(stdout.mock.calls.at(-1)![0]));
    } finally {
      stdout.mockRestore();
    }
    expect((await readdir(out('three'))).sort()).toEqual([
      'diagnostics.json', 'orders.excalidraw', 'orders.grid.json', 'orders.png', 'orders_001.excalidraw', 'orders_001.grid.json', 'orders_001.png',
      'orders_002.excalidraw', 'orders_002.grid.json', 'orders_002.png',
    ]);
    expect(calls.map(page => page.diagramType)).toEqual(['SEQUENCE', 'DESCRIPTION', 'GRAPHVIZ']);
    const report = JSON.parse(await readFile(join(out('three'), 'diagnostics.json'), 'utf8'));
    expect(report.checks).toMatchObject({ mode: 'transfer', plantumlVersion: '1.2026.6', rendererVersion: '0.18.1', officialScene: true, officialRestore: true });
    expect(report.checks.pages.map((page: any) => [page.page, page.scene, page.png, page.grid, page.diagramType, page.width, page.height])).toEqual([
      [1, 'orders.excalidraw', 'orders.png', 'orders.grid.json', 'SEQUENCE', 101, 50],
      [2, 'orders_001.excalidraw', 'orders_001.png', 'orders_001.grid.json', 'DESCRIPTION', 102, 50],
      [3, 'orders_002.excalidraw', 'orders_002.png', 'orders_002.grid.json', 'GRAPHVIZ', 103, 50],
    ]);
    // Every page reports its grid, also without Draw records: a sequence page has none.
    const grids = await Promise.all(['orders', 'orders_001', 'orders_002'].map(async name => JSON.parse(await readFile(join(out('three'), `${name}.grid.json`), 'utf8'))));
    expect(grids.map(grid => [grid.page, grid.scene, grid.origin?.element ?? null])).toEqual([
      [1, 'orders.excalidraw', null], [2, 'orders_001.excalidraw', expect.any(String)], [3, 'orders_002.excalidraw', 'receive'],
    ]);
    expect(grids[0].notOnGrid.map((entry: any) => entry.name)).toEqual(['client', 'reservation_api', 'inventory']);
    expect(report.checks.pages[0]).toMatchObject({ objects: 3, arrows: 6, boundArrows: 6 });
    // Each simplification is a named warning on its page.
    expect(report.diagnostics).toEqual([
      expect.objectContaining({ code: 'TRANSFER_SIMPLIFIED_BOLD', severity: 'warning', path: '/pages/1' }),
      expect.objectContaining({ code: 'TRANSFER_SIMPLIFIED_GRADIENT', severity: 'warning', path: '/pages/2' }),
      ...['receive', 'register', 'diagnose', 'repair', 'inspect', 'pack', 'release'].map(name =>
        expect.objectContaining({ code: 'TRANSFER_SIMPLIFIED_CORNER_RADIUS', severity: 'warning', path: `/pages/3/node:${name}/shape` })),
      expect.objectContaining({ code: 'TRANSFER_SIMPLIFIED_BOLD', severity: 'warning', path: '/pages/3' }),
    ]);
    const scene = JSON.parse(await readFile(join(out('three'), 'orders.excalidraw'), 'utf8'));
    expect(scene.elements).toEqual(calls[0].elements);
    expect([...(await readFile(join(out('three'), 'orders_001.png'))).subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(printed).toMatchObject({ output: out('three'), mode: 'transfer', plantumlVersion: '1.2026.6', diagnostics: report.diagnostics });
    expect(printed.pages.map((page: any) => page.scene)).toEqual(['orders.excalidraw', 'orders_001.excalidraw', 'orders_002.excalidraw']);
  });

  it('warns about the legacy dialect without switching the mode', async () => {
    // A stub include that leaves the allowed roots is refused, with the same hint.
    pages('cases/case-01.svg');
    browser();
    await expect(sourceMain(['build', '--source', legacySource, '--out-dir', out('legacy-outside'), '--chromium', process.execPath, '--plantuml', plantuml]))
      .rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'PLANTUML_INCLUDE_REFUSED', message: expect.stringContaining('--mode legacy') })] });
    await absent(out('legacy-outside'));
    await writeFile(legacySource, '@startuml\n!include locus-map.puml\nLM_Profile(c4)\n@enduml\n');
    pages('cases/case-01.svg');
    browser();
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    try {
      expect(await sourceMain(['build', '--source', legacySource, '--out-dir', out('legacy-dialect'), '--chromium', process.execPath, '--plantuml', plantuml])).toBe(0);
    } finally {
      stdout.mockRestore();
    }
    const report = JSON.parse(await readFile(join(out('legacy-dialect'), 'diagnostics.json'), 'utf8'));
    expect(report.checks.mode).toBe('transfer');
    expect(report.diagnostics).toEqual([
      expect.objectContaining({ code: 'TRANSFER_LEGACY_DIALECT', line: 2, message: expect.stringContaining('--mode legacy') }),
      expect.objectContaining({ code: 'TRANSFER_SIMPLIFIED_BOLD' }),
      expect.objectContaining({ code: 'TRANSFER_SIMPLIFIED_ITALIC' }),
    ]);
    expect(await readdir(out('legacy-dialect'))).not.toContain('source.map.json');
  });
});

describe('build refuses before the output directory exists', () => {
  it('publishes nothing when a later page fails in the browser', async () => {
    pages('cases/case-01.svg', 'cases/case-02.svg');
    browser((_page, index) => (index === 1 ? Object.assign(new Error('Official restore changed the transferred scene.'), {
      diagnostics: [{ code: 'TRANSFER_RESTORE_CHANGED', path: '/scene', severity: 'error', message: 'x moved' }],
    }) : undefined));
    await expect(build(out('late-failure'))).rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'TRANSFER_RESTORE_CHANGED' })] });
    expect(calls).toHaveLength(2);
    await absent(out('late-failure'));
  });

  it('publishes nothing when PlantUML exits 0 without writing the last page it reports', async () => {
    pages('cases/case-08.svg', 'cases/case-08.svg', 'cases/case-08.svg');
    vi.stubEnv('DRAW_FAKE_UNWRITTEN', '1');
    browser();
    await expect(build(out('short'))).rejects.toMatchObject({
      diagnostics: [expect.objectContaining({ code: 'PLANTUML_FAILED', message: expect.stringContaining('reported 3 page(s)') })],
    });
    expect(calls).toEqual([]);
    await absent(out('short'));
  });

  it('publishes nothing when a write fails after the first pair, and the same path builds afterwards', async () => {
    const write = vi.mocked(fsp.writeFile);
    const actual = (await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises')).writeFile;
    write.mockImplementation(async (path, ...rest) => {
      if (String(path).endsWith('orders_001.excalidraw')) throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' });
      return actual(path, ...rest);
    });
    pages('cases/case-01.svg', 'cases/case-02.svg');
    browser();
    try {
      await expect(build(out('disk-full'))).rejects.toMatchObject({ code: 'ENOSPC' });
    } finally {
      write.mockImplementation(actual);
    }
    await absent(out('disk-full'));
    // The partial set was removed with its staging directory.
    expect((await readdir(join(root, 'out'))).filter(name => name.includes('disk-full'))).toEqual([]);
    browser();
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    try {
      expect(await build(out('disk-full'))).toBe(0);
    } finally {
      stdout.mockRestore();
    }
    expect((await readdir(out('disk-full'))).sort()).toEqual(['diagnostics.json', 'orders.excalidraw', 'orders.grid.json', 'orders.png', 'orders_001.excalidraw', 'orders_001.grid.json', 'orders_001.png']);
  });

  it('never replaces or removes what another process puts at the output path while the build publishes', async () => {
    const write = vi.mocked(fsp.writeFile), move = vi.mocked(fsp.rename);
    const actual = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
    const stagingLeft = async (name: string) => (await readdir(join(root, 'out'))).filter(entry => entry.startsWith(`.${name}.partial-`));
    pages('cases/case-01.svg');
    // An empty directory created after the first check, while the pages are written.
    write.mockImplementation(async (path, ...rest) => {
      if (String(path).endsWith('diagnostics.json')) await actual.mkdir(out('raced-empty'), { recursive: true });
      return actual.writeFile(path, ...rest);
    });
    browser();
    try {
      await expect(build(out('raced-empty'))).rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'OUTPUT_EXISTS' })] });
    } finally {
      write.mockImplementation(actual.writeFile);
    }
    expect(await readdir(out('raced-empty'))).toEqual([]);
    expect(await stagingLeft('raced-empty')).toEqual([]);
    // A file written into the directory Draw claimed, just before the rename.
    move.mockImplementationOnce(async (from, to) => {
      await actual.writeFile(join(String(to), 'theirs.txt'), 'foreign');
      return actual.rename(from, to);
    });
    browser();
    await expect(build(out('raced-file'))).rejects.toMatchObject({
      diagnostics: [expect.objectContaining({ code: 'OUTPUT_EXISTS', message: expect.stringContaining('files were kept') })],
    });
    expect(await readdir(out('raced-file'))).toEqual(['theirs.txt']);
    expect(await readFile(join(out('raced-file'), 'theirs.txt'), 'utf8')).toBe('foreign');
    expect(await stagingLeft('raced-file')).toEqual([]);
  });

  it('publishes on Windows, which renames a directory only to a free name, and keeps what a racing process creates', async () => {
    const move = vi.mocked(fsp.rename);
    const actual = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
    const platform = Object.getOwnPropertyDescriptor(process, 'platform')!;
    // MoveFileExW refuses an existing directory as the new name; libuv reports EPERM.
    const windowsRename = async (from: any, to: any) => {
      if (await actual.stat(to).then(() => true, () => false)) throw Object.assign(new Error(`EPERM: operation not permitted, rename '${from}' -> '${to}'`), { code: 'EPERM' });
      return actual.rename(from, to);
    };
    Object.defineProperty(process, 'platform', { value: 'win32' });
    try {
      move.mockImplementation(windowsRename);
      pages('cases/case-01.svg');
      browser();
      const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
      try {
        expect(await build(out('windows'))).toBe(0);
      } finally {
        stdout.mockRestore();
      }
      expect((await readdir(out('windows'))).sort()).toEqual(['diagnostics.json', 'orders.excalidraw', 'orders.grid.json', 'orders.png']);
      // Another process takes the name between the released claim and the rename.
      move.mockImplementation(async (from, to) => {
        await actual.mkdir(to);
        await actual.writeFile(join(String(to), 'theirs.txt'), 'foreign');
        return windowsRename(from, to);
      });
      browser();
      await expect(build(out('windows-raced'))).rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'OUTPUT_EXISTS' })] });
      expect(await readdir(out('windows-raced'))).toEqual(['theirs.txt']);
      expect((await readdir(join(root, 'out'))).filter(entry => entry.startsWith('.windows-raced.partial-'))).toEqual([]);
    } finally {
      Object.defineProperty(process, 'platform', platform);
      move.mockImplementation(actual.rename);
    }
  });

  it('accepts page names with a comma, compared as names and not as one joined string', async () => {
    const commaSource = join(root, 'plan, notes.puml');
    await writeFile(commaSource, '@startuml\nA -> B\nnewpage\nB -> A\n@enduml\n');
    pages('cases/case-01.svg', 'cases/case-02.svg');
    browser();
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    try {
      expect(await sourceMain(['build', '--source', commaSource, '--out-dir', out('comma'), '--chromium', process.execPath, '--plantuml', plantuml])).toBe(0);
    } finally {
      stdout.mockRestore();
    }
    expect((await readdir(out('comma'))).sort()).toEqual(['diagnostics.json', 'plan, notes.excalidraw', 'plan, notes.grid.json', 'plan, notes.png', 'plan, notes_001.excalidraw', 'plan, notes_001.grid.json', 'plan, notes_001.png']);
  });

  it.each([
    ['a raster page', ['cases/case-01.svg', 'simplifications/ditaa.svg'], 'PLANTUML_RASTER'],
    ['an error image', ['errors/empty-diagram.svg'], 'PLANTUML_FAILED'],
    ['a Graphviz crash page with a diagram type', ['cases/case-01.svg', 'errors/graphviz-crash-class.svg'], 'PLANTUML_FAILED'],
    ['no page', [], 'PLANTUML_FAILED'],
  ])('refuses %s without opening the browser', async (_label, files, code) => {
    pages(...files);
    browser();
    const name = `${code}-${_label.replace(/\W+/g, '-')}`;
    await expect(build(out(name))).rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code })] });
    expect(calls).toEqual([]);
    await absent(out(name));
  });

  it('refuses a missing PlantUML, a refused include and bad browser options', async () => {
    pages('cases/case-01.svg');
    browser();
    await expect(sourceMain(['build', '--source', source, '--out-dir', out('no-plantuml'), '--chromium', process.execPath, '--plantuml', join(root, 'absent')]))
      .rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'PLANTUML_REQUIRED' })] });
    const include = join(root, 'include.puml');
    await writeFile(include, '@startuml\n!include /etc/hosts\n@enduml\n');
    await expect(sourceMain(['build', '--source', include, '--out-dir', out('include'), '--chromium', process.execPath, '--plantuml', plantuml]))
      .rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'PLANTUML_INCLUDE_REFUSED', line: 2 })] });
    // Browser options are checked before PlantUML runs.
    await expect(sourceMain(['build', '--source', source, '--out-dir', out('no-browser'), '--chromium', join(root, 'absent'), '--plantuml', join(root, 'absent')]))
      .rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'BROWSER_REQUIRED' })] });
    await expect(build(out('timeout'), '--timeout', '0')).rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'BROWSER_TIMEOUT' })] });
    await expect(build(join(root, 'orders.puml'))).rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'OUTPUT_EXISTS' })] });
    expect(calls).toEqual([]);
    for (const name of ['no-plantuml', 'include', 'no-browser', 'timeout']) await absent(out(name));
  });
});

describe('build mode selection', () => {
  it('transfers .puml by default, keeps .json on the previous path and validates the flags', () => {
    expect(buildMode('build', { '--source': 'a.puml' })).toBe('transfer');
    expect(buildMode('build', { '--source': 'a.PUML', '--mode': 'transfer' })).toBe('transfer');
    expect(buildMode('build', { '--source': 'a.puml', '--mode': 'legacy' })).toBe('legacy');
    expect(buildMode('build', { '--source': 'a.map.json' })).toBe('legacy');
    expect(buildMode('compile', { '--source': 'a.puml' })).toBeUndefined();
    expect(buildMode('preview', { '--source': 'a.puml' })).toBeUndefined();
    for (const [command, flags] of [
      ['build', { '--source': 'a.puml', '--mode': 'fast' }],
      ['build', { '--source': 'a.map.json', '--mode': 'transfer' }],
      ['build', { '--source': 'a.puml', '--mode': 'legacy', '--plantuml': 'plantuml' }],
      ['build', { '--source': 'a.map.json', '--plantuml': 'plantuml' }],
      ['compile', { '--source': 'a.puml', '--mode': 'legacy' }],
      ['preview', { '--source': 'a.puml', '--plantuml': 'plantuml' }],
    ] as const) {
      expect(() => buildMode(command, flags), JSON.stringify(flags)).toThrow(expect.objectContaining({
        diagnostics: [expect.objectContaining({ code: 'CLI_ARGUMENT' })],
      }));
    }
  });
});

// Live PlantUML through the ordinary `build` entry: Draw reads the includes, PlantUML runs in SANDBOX.
let live: PlantumlExecutable | undefined;
try {
  live = await findPlantuml();
} catch {
  live = undefined;
}
describe.skipIf(!live)(live ? `build reads files only through Draw (live PlantUML ${live.version})` : 'build read boundary: skipped, no plantuml executable on PATH or in LOCUS_DRAW_PLANTUML', () => {
  let project: string, outside: string;
  const texts = () => calls.flatMap(page => page.elements.filter((element: any) => element.type === 'text').map((element: any) => element.text));
  const run = async (body: string, name: string) => {
    const file = join(project, `${name}.puml`);
    await writeFile(file, body);
    browser();
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    try {
      return await sourceMain(['build', '--source', file, '--out-dir', out(`live-${name}`), '--chromium', process.execPath, '--plantuml', live!.path]);
    } finally {
      stdout.mockRestore();
    }
  };

  beforeAll(async () => {
    project = join(root, 'live/project');
    outside = join(root, 'live/outside');
    await mkdir(join(project, 'parts'), { recursive: true });
    await mkdir(outside, { recursive: true });
    await writeFile(join(project, 'parts/actors.iuml'), 'Person(buyer, "Inside buyer")\n');
    await writeFile(join(project, 'secret.json'), '{"word": "INSIDE-SECRET"}\n');
    await writeFile(join(outside, 'leak.iuml'), 'Person(thief, "OUTSIDE-LEAK")\n');
    await writeFile(join(outside, 'secret.json'), '{"word": "OUTSIDE-SECRET"}\n');
    await symlink(outside, join(project, 'link'));
  });

  it('builds with the standard library, files below the source and Draw resources', async () => {
    expect(await run('@startuml\n!include <C4/C4_Context>\n!include parts/actors.iuml\n!include locus-map.puml\nSystem(shop, "Shop")\nRel(buyer, shop, "orders")\n@enduml\n', 'allowed')).toBe(0);
    expect(texts()).toEqual(expect.arrayContaining(['Inside buyer', 'Shop', 'orders']));
    const report = JSON.parse(await readFile(join(out('live-allowed'), 'diagnostics.json'), 'utf8'));
    expect(report.diagnostics.map((item: any) => item.code))
      .toEqual(['TRANSFER_LEGACY_DIALECT', 'TRANSFER_SIMPLIFIED_ITALIC', 'TRANSFER_SIMPLIFIED_BOLD']);
  }, 60000);

  const refused: Array<[string, string, string, number?]> = [
    ['symlink', '!include link/leak.iuml', 'resolves outside'],
    ['parent', '!include ../outside/leak.iuml', 'source directory'],
    ['variable', '!$p = "../outside/leak.iuml"\n!include $p', 'literal', 3],
    ['function', '!include %dirpath()/../outside/leak.iuml', 'literal'],
    ['json', '!$d = %load_json(%dirpath() + "/../outside/secret.json")\ntitle $d.word', 'load_json'],
    ['image', 'A -> B : <img:link/pic.png>', 'img'],
    ['network', '!include https://example.invalid/x.iuml', 'Network'],
    ['dot', '@enduml\n@startdot\ndigraph g {\n  a [image="link/pic.png"]\n}\n@enddot\n@startuml\nA -> B', 'image', 5],
  ];
  for (const [name, body, message, line = 2] of refused) {
    it(`refuses ${name} reads before PlantUML runs and publishes nothing`, async () => {
      await expect(run(`@startuml\n${body}\n@enduml\n`, `refused-${name}`)).rejects.toMatchObject({
        diagnostics: [expect.objectContaining({ code: 'PLANTUML_INCLUDE_REFUSED', line, message: expect.stringContaining(message) })],
      });
      expect(calls).toEqual([]);
      await absent(out(`live-refused-${name}`));
    }, 60000);
  }

  it('refuses a file function called by a computed name, which the sandbox would block without a word', async () => {
    // %call_user_func assembles %load_json: PlantUML 1.2026.6 returns the file's content without SANDBOX, and nothing, silently, with it.
    await expect(run('@startuml\n!$d = %call_user_func("%load" + "_json", "secret.json")\ntitle Word: $d.word\nA -> B\n@enduml\n', 'sandbox')).rejects.toMatchObject({
      diagnostics: [expect.objectContaining({ code: 'PLANTUML_INCLUDE_REFUSED', line: 2, message: expect.stringContaining('computed function name') })],
    });
    await absent(out('live-sandbox'));
    // The same words with a space before ( are text outside a directive, as in PlantUML.
    expect(await run('@startuml\n!$name = "x"\nA -> B : Document %call_user_func ($name)\n@enduml\n', 'call-text')).toBe(0);
    expect(texts()).toEqual(expect.arrayContaining(['Document %call_user_func (x)']));
    // A user function named literally is called as usual.
    expect(await run('@startuml\n!function $word()\n!return "called"\n!endfunction\ntitle %call_user_func("$word")\nA -> B\n@enduml\n', 'literal-call')).toBe(0);
    expect(texts()).toEqual(expect.arrayContaining(['called']));
  }, 60000);

  const pageTexts = (index: number) => calls[index].elements.filter((element: any) => element.type === 'text').map((element: any) => element.text.trim());

  /** Texts of each page PlantUML draws natively, in its default profile, from the same file. */
  const nativeTexts = (name: string) => {
    const dir = join(root, 'native', name);
    const result = spawnSync(live!.path, ['--svg', '--ignore-startuml-filename', '--output-dir', dir, join(project, `${name}.puml`)], { encoding: 'utf8' });
    expect(result.status, result.stderr).toBe(0);
    return readdirSync(dir).sort().map(file => [...readFileSync(join(dir, file), 'utf8').matchAll(/<text\b[^>]*>([^<]*)<\/text>/g)].map(match => match[1]!));
  };
  const count = (list: string[], text: string) => list.filter(item => item === text).length;

  it('inlines each include where it stands, so pages hold what PlantUML draws natively', async () => {
    await writeFile(join(project, 'parts/fragment.iuml'), 'Alice -> Bob : local fragment\n');
    const cases: Record<string, string> = {
      'once-twice': '@startuml\n!include_once parts/fragment.iuml\n!include_once parts/fragment.iuml\nA -> B : tail\n@enduml\n',
      'once-inactive-first': '@startuml\n!if (0)\n!include_once parts/fragment.iuml\n!endif\n!include_once parts/fragment.iuml\nA -> B : tail\n@enduml\n',
      'once-blocks': '@startuml\n!include_once parts/fragment.iuml\nA -> B : first\n@enduml\n@startuml\n!include_once parts/fragment.iuml\nC -> D : second\n@enduml\n',
      'include-twice': '@startuml\n!include parts/fragment.iuml\n!include parts/fragment.iuml\nA -> B : tail\n@enduml\n',
      'many-twice': '@startuml\n!include_many parts/fragment.iuml\n!include_many parts/fragment.iuml\nA -> B : tail\n@enduml\n',
    };
    await writeFile(join(project, 'parts/open-end.iuml'), "!startsub PART\n/'\n!endsub\n'/\nA -> B : discarded\n!endsub\n");
    cases['includesub-open-comment'] = '@startuml\n!includesub parts/open-end.iuml!PART\nA -> B : tail\n@enduml\n';
    for (const [name, body] of Object.entries(cases)) {
      expect(await run(body, name), name).toBe(0);
      const native = nativeTexts(name);
      expect(calls.length, name).toBe(native.length);
      native.forEach((page, index) => {
        for (const text of ['local fragment', 'tail', 'first', 'second', 'Alice', 'C']) expect(count(pageTexts(index), text), `${name} page ${index + 1} ${text}`).toBe(count(page, text));
      });
    }
    // Observed in PlantUML 1.2026.6: a repeated !include_once draws the fragment twice; one in an inactive branch draws it once.
    expect(nativeTexts('once-twice')[0]!.filter(text => text === 'local fragment')).toHaveLength(2);
    expect(nativeTexts('once-inactive-first')[0]!.filter(text => text === 'local fragment')).toHaveLength(1);
  }, 120000);

  it('leaves directives in comments and missing files to PlantUML', async () => {
    expect(await run("@startuml\n/'\n!include absent.puml\n!include ../outside/leak.iuml\n'/\n' !include link/leak.iuml\n/' !include absent.puml '/\nA -> B : visible\n@enduml\n", 'comments')).toBe(0);
    expect(pageTexts(0)).toEqual(expect.arrayContaining(['visible']));
    expect(await run('@startuml\n!if (0)\n!include absent.puml\n!endif\nA -> B : visible\n@enduml\n', 'inactive-branch')).toBe(0);
    expect(pageTexts(0)).toEqual(expect.arrayContaining(['visible']));
    // In an active branch PlantUML's own refusal is reported at the source line.
    await expect(run('@startuml\nA -> B\n!include absent.puml\n@enduml\n', 'missing-active')).rejects.toMatchObject({
      diagnostics: [expect.objectContaining({ code: 'PLANTUML_FAILED', line: 3 })],
    });
    await absent(out('live-missing-active'));
    // A file outside the allowed directories is still refused before PlantUML runs, also in an inactive branch.
    await expect(run('@startuml\n!if (0)\n!include ../outside/leak.iuml\n!endif\nA -> B\n@enduml\n', 'inactive-outside')).rejects.toMatchObject({
      diagnostics: [expect.objectContaining({ code: 'PLANTUML_INCLUDE_REFUSED', line: 3 })],
    });
  }, 60000);

  it('reads DOT with its own lexicon: strings, HTML labels, comments and longer names are not file attributes', async () => {
    const dot = (body: string) => `@startdot\ndigraph g {\n${body}\n}\n@enddot\n`;
    expect(await run(dot('  a -> b [label="image=field"];\n  c [label=<<b>shapefile=x</b>>];'), 'dot-strings')).toBe(0);
    expect(pageTexts(0)).toEqual(expect.arrayContaining(['image=field', 'shapefile=x']));
    expect(await run(dot("  /' image=example '/\n  // imagepath=x\n  a [préimage=\"x\"];\n  a -> b; # image=illustration\n  c // %call_user_func ($x)"), 'dot-comments')).toBe(0);
    expect(pageTexts(0)).toEqual(expect.arrayContaining(['a', 'b', 'c']));
    for (const [name, body] of [['quoted', '  a ["image"="link/pic.png"]'], ['graph', '  imagepath="/etc"; a'], ['commented', '  a [shapefile /* x */ = "x.ps"]'], ['fontpath', '  fontpath="/etc"; a'], ['joined', '  a ["font" + <path>="fonts"]']]) {
      await expect(run(dot(body!), `dot-${name}`)).rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'PLANTUML_INCLUDE_REFUSED', line: 3 })] });
    }
  }, 60000);

  it('checks the DOT Graphviz receives, so an attribute name PlantUML assembles is refused too', async () => {
    const cases: Record<string, string> = {
      'built-fontpath': '@startdot\n!$a = "font" + "path"\ndigraph g {\n  graph [$a="fonts"];\n  a -> b;\n}\n@enddot\n',
      'built-image': '@startdot\n!$a = "ima" + "ge"\ndigraph g {\n  a [$a="link/pic.png", label=""];\n  a -> b;\n}\n@enddot\n',
      'built-shapefile': '@startdot\n!$a = "shape" + "file"\ndigraph g {\n  a [$a="x.ps"];\n}\n@enddot\n',
      // %chr(0) puts a NUL before /*: Graphviz drops the rest of that line and reads the fontpath below as code.
      'built-a NUL character': '@startdot\ndigraph G {\n!$z = %chr(0)\na $z/*\nb [fontpath="fonts"]\n# */\n}\n@enddot\n',
      'built-imagepath': '@startdot\n!$a = "image" + "path"\ndigraph g {\n  $a="/etc";\n  a -> b;\n}\n@enddot\n',
    };
    for (const [name, body] of Object.entries(cases)) {
      await expect(run(body, name), name).rejects.toMatchObject({
        diagnostics: [expect.objectContaining({ code: 'PLANTUML_INCLUDE_REFUSED', message: expect.stringContaining(`Refused: ${name.slice(6)}`) })],
      });
      await absent(out(`live-${name}`));
    }
    // In a diagram PlantUML lays out with dot, names and labels do not reach the DOT as attributes.
    const laidOut = '@startuml\n!pragma layout dot\n!$a = "font" + "path"\nclass "X\\"];$a=\\"/etc" as X\nclass Y\nX --> Y : "];fontpath="/etc\n@enduml\n';
    expect(await run(laidOut, 'laid-out')).toBe(0);
    expect(pageTexts(0).join(' ')).toContain('fontpath');
  }, 60000);

  it('fails with a reason, and publishes nothing, when the diagram needs dot and dot is missing or fails', async () => {
    const classes = '@startuml\n!pragma layout dot\nclass First\nclass Then\nFirst --> Then\n@enduml\n';
    const tools = join(root, 'tools');
    await mkdir(tools, { recursive: true });
    const failing = join(tools, 'failing-dot');
    await writeFile(failing, '#!/bin/sh\ncase "$*" in *-V*) echo "dot - graphviz version 15.0.0" >&2; exit 0;; esac\ncat > /dev/null\nexit 1\n', { mode: 0o755 });
    const realDot = spawnSync('sh', ['-c', 'command -v dot'], { encoding: 'utf8' }).stdout.trim();
    try {
      // No dot: an empty GRAPHVIZ_DOT and a PATH without Graphviz.
      vi.stubEnv('GRAPHVIZ_DOT', '');
      vi.stubEnv('PATH', '/usr/bin:/bin');
      await expect(run(classes, 'no-dot')).rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'GRAPHVIZ_REQUIRED' })] });
      await absent(out('live-no-dot'));
      // A sequence diagram does not need Graphviz.
      expect(await run('@startuml\nA -> B : without dot\n@enduml\n', 'no-dot-sequence')).toBe(0);
      expect(pageTexts(0)).toEqual(expect.arrayContaining(['without dot']));
      // A dot that exits 1.
      vi.stubEnv('GRAPHVIZ_DOT', failing);
      await expect(run(classes, 'failing-dot')).rejects.toMatchObject({
        diagnostics: [expect.objectContaining({ code: 'PLANTUML_FAILED', message: expect.stringContaining('exited with code 1') })],
      });
      await absent(out('live-failing-dot'));
      // A relative PATH entry is resolved before PlantUML runs the guard elsewhere.
      if (realDot) {
        const bin = join(root, "relative % command's bin");
        await mkdir(bin, { recursive: true });
        await symlink(realDot, join(bin, 'dot')).catch(() => {});
        vi.stubEnv('GRAPHVIZ_DOT', '');
        vi.stubEnv('PATH', `${relative(process.cwd(), bin)}:/usr/bin:/bin`);
        expect(await run(classes, 'relative-dot')).toBe(0);
        expect(pageTexts(0)).toEqual(expect.arrayContaining(['First', 'Then']));
      }
    } finally {
      vi.unstubAllEnvs();
    }
  }, 120000);

  it('does not read what a PlantUML comment holds, also after code on the same line', async () => {
    const body = "@startuml\nA -> B : visible /' <img:link/pic.png> '/\n/' <img:link/pic.png> '/ B -> A : after\n/'\n!include ../outside/leak.iuml\n%load_json(\"x\")\nend '/\nA -> B : one /' a '/ two\n@enduml\n";
    expect(await run(body, 'inline-comment')).toBe(0);
    const native = nativeTexts('inline-comment')[0]!;
    for (const text of ['visible', 'after', "one /' a '/ two"]) expect(count(pageTexts(0), text), text).toBe(count(native, text));
    expect(count(native, "one /' a '/ two")).toBe(1);
  }, 60000);

  it('takes the pages from the render itself: a newpage in a note, and a branch on %random', async () => {
    expect(await run('@startuml\nAlice -> Bob : visible start\nnote over Alice, Bob\nnewpage\nvisible body\nend note\n@enduml\n', 'note-page')).toBe(0);
    expect(calls).toHaveLength(1);
    const counts = new Set<number>();
    for (let attempt = 0; attempt < 10; attempt++) {
      await rm(out('live-random'), { recursive: true, force: true });
      expect(await run('@startuml\n!$r = %random(2)\nA -> B : one\n!if ($r == 1)\nnewpage\nB -> A : two\n!endif\n@enduml\n', 'random')).toBe(0);
      counts.add(calls.length);
    }
    expect([...counts].every(count => count === 1 || count === 2)).toBe(true);
  }, 120000);

  it('builds diagrams whose text repeats the words of an error page', async () => {
    expect(await run('@startuml\nA -> B : ordinary message\nnote over A\nGraphViz has crashed\nend note\n@enduml\n', 'note-crash')).toBe(0);
    expect(pageTexts(0)).toEqual(expect.arrayContaining(['GraphViz has crashed']));
    expect(await run('@startdot\ndigraph G {\n a [label="This feature has been suppressed"];\n a -> b;\n}\n@enddot\n', 'dot-suppressed')).toBe(0);
    expect(pageTexts(0)).toEqual(expect.arrayContaining(['This feature has been suppressed']));
  }, 60000);

  it('keeps a record-like line that PlantUML draws as text, and explains a raw details block PlantUML cannot draw', async () => {
    // A multi-line activity label and a note whose stereotype holds a colon: PlantUML draws the line, and so does the scene.
    expect(await run('@startuml\nstart\n:first line\nLM_Details(api, "x")\nlast line;\nstop\n@enduml\n', 'activity-label')).toBe(0);
    expect(texts().join(' ')).toContain('LM_Details(api, "x")');
    expect(await run('@startuml\nAlice -> Bob: before\nnote over Alice <<team:loan>>\nLM_Details(Alice, "displayed")\nend note\n@enduml\n', 'note-label')).toBe(0);
    expect(texts().join(' ')).toContain('LM_Details(Alice, "displayed")');
    for (const [body, name, hint] of [
      ['LM_Details(Alice) <<MARKDOWN\nHandles **loan** requests.\nMARKDOWN', 'raw-markdown', "/' LM_Details(Alice)"],
    ] as const) {
      await expect(run(`@startuml\nAlice -> Bob: before\n${body}\n@enduml\n`, name))
        .rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'DRAW_DETAILS_FORM', line: 3, message: expect.stringContaining(hint) })] });
      await absent(out(`live-${name}`));
    }
    // A plain call PlantUML cannot draw fails as PlantUML reports it.
    await expect(run('@startuml\nAlice -> Bob: before\nLM_Sources(Alice, "docs/loans.md")\n@enduml\n', 'call'))
      .rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'PLANTUML_FAILED', line: 3 })] });
    await absent(out('live-call'));
  }, 60000);

  it('refuses a details block that would split the diagram or that its included file leaves open', async () => {
    // PlantUML finds @startuml inside the comment and would draw only the arrow after it.
    await expect(run("@startuml\nAlice -> Bob: before\n/' LM_Details(Alice)\n@startuml\n'/\nAlice -> Bob: after\n@enduml\n", 'split'))
      .rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'DRAW_DETAILS_FORM', line: 4 })] });
    await absent(out('live-split'));
    // In an included file the boundary would make PlantUML include the fenced arrow instead of the details.
    await writeFile(join(project, 'meta.inc'), "/' LM_Details(Alice)\n```text\n@startuml\nAlice -> Bob: example\n```\n'/\n");
    await expect(run('@startuml\nAlice -> Bob: before\n!include meta.inc\n@enduml\n', 'include-split'))
      .rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'DRAW_DETAILS_FORM', line: 3, sourcePath: expect.stringContaining('meta.inc') })] });
    await absent(out('live-include-split'));
    await writeFile(join(project, 'open.inc'), "/' LM_Details(Alice)\nSome details\n");
    await expect(run('@startuml\nAlice -> Bob: before\n!include open.inc\n@enduml\n', 'include-open'))
      .rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'DRAW_DETAILS_FORM', line: 1, sourcePath: expect.stringContaining('open.inc') })] });
    await absent(out('live-include-open'));
  }, 60000);

  it('transfers what PlantUML reads as on 745c4ed: other LM_* names, drawing procedures and unselected parts', async () => {
    // Only LM_Sources is defined, so the note line is text.
    expect(await run('@startuml\nAlice -> Bob: before\n!unquoted procedure LM_Sources($id, $path)\n!endprocedure\nnote over Alice\nLM_Details(Alice, "displayed")\nend note\nAlice -> Bob: after\n@enduml\n', 'unrelated-definition')).toBe(0);
    expect(texts()).toEqual(expect.arrayContaining(['LM_Details(Alice, "displayed")']));
    // A procedure that draws runs as written.
    expect(await run('@startuml\nAlice -> Bob: before\n!unquoted procedure LM_Details($id, $text)\nAlice -> Bob: $text\n!endprocedure\nLM_Details(Alice, "macro draws a message")\nAlice -> Bob: after\n@enduml\n', 'drawing-procedure')).toBe(0);
    expect(texts()).toEqual(expect.arrayContaining(['macro draws a message']));
    // A boundary inside a details block of a part or diagram PlantUML does not select is not read.
    await writeFile(join(project, 'unselected-sub.inc'), "!startsub selected\nAlice -> Bob: selected\n!endsub\n!startsub unused\n/' LM_Details(Alice)\n@startuml\n'/\n!endsub\n");
    expect(await run('@startuml\nAlice -> Bob: before\n!includesub unselected-sub.inc!selected\nAlice -> Bob: after\n@enduml\n', 'unselected-sub')).toBe(0);
    expect(texts()).toEqual(expect.arrayContaining(['before', 'selected', 'after']));
    await writeFile(join(project, 'unselected-diagram.inc'), "@startuml\nAlice -> Bob: selected\n@enduml\n@startuml\nAlice -> Bob: unused\n/' LM_Details(Alice)\n@startuml\n'/\n@enduml\n");
    expect(await run('@startuml\nAlice -> Bob: before\n!include unselected-diagram.inc\nAlice -> Bob: after\n@enduml\n', 'unselected-diagram')).toBe(0);
    expect(texts()).toEqual(expect.arrayContaining(['before', 'selected', 'after']));
    expect(texts()).not.toContain('unused');
  }, 60000);

  it('transfers overloaded and per-diagram LM_Details procedures and a preamble @enduml as PlantUML draws them', async () => {
    expect(await run('@startuml\nAlice -> Bob: before\n!unquoted procedure LM_Details($id, $text)\nAlice -> Bob: $text\n!endprocedure\n!unquoted procedure LM_Details($id, $text, $style)\n!endprocedure\nLM_Details(Alice, "two argument procedure draws")\nAlice -> Bob: after\n@enduml\n', 'overloaded-empty')).toBe(0);
    expect(texts()).toEqual(expect.arrayContaining(['before', 'two argument procedure draws', 'after']));
    expect(await run('@startuml\nAlice -> Bob: before\n!unquoted procedure LM_Details($id, $text)\n!endprocedure\n!unquoted procedure LM_Details($id, $text, $style)\nAlice -> Bob: $text\n!endprocedure\nLM_Details(Alice, "two argument stub consumes this")\nAlice -> Bob: after\n@enduml\n', 'overloaded-drawing')).toBe(0);
    expect(texts()).not.toContain('two argument stub consumes this');
    expect(await run('@startuml\nAlice -> Bob: first diagram\n!unquoted procedure LM_Details($id, $text)\n!endprocedure\n@enduml\n@startuml\nAlice -> Bob: second diagram\nnote over Alice\nLM_Details(Alice, "visible after page reset")\nend note\n@enduml\n', 'cross-diagram-stub')).toBe(0);
    expect(texts()).toEqual(expect.arrayContaining(['LM_Details(Alice, "visible after page reset")']));
    await writeFile(join(project, 'preamble-end.inc'), " /' LM_Details(Alice)\n@enduml\n'/\n@startuml\nAlice -> Bob: selected\n@enduml\n");
    expect(await run('@startuml\nAlice -> Bob: before\n!include preamble-end.inc\nAlice -> Bob: after\n@enduml\n', 'preamble-end')).toBe(0);
    expect(texts()).toEqual(expect.arrayContaining(['before', 'selected', 'after']));
  }, 60000);

  it('refuses a details block that !includesub keeps only in part, and reads a block wholly inside or outside the sub', async () => {
    for (const [name, text] of [
      ['wrong-record', "/' LM_Details(Alice)\nExample of syntax.\n!startsub selected\n' LM_Sources(Bob, docs/example.md)\n'/\nAlice -> Bob: selected\n!endsub\n"],
      ['missing-open', " /' LM_Details(Alice)\nIntroduction.\n!startsub selected\n' Selected part of the details.\n'/\nAlice -> Bob: selected\n!endsub\n"],
    ] as const) {
      await writeFile(join(project, `${name}.inc`), text);
      await expect(run(`@startuml\nAlice -> Bob: before\n!includesub ${name}.inc!selected\nAlice -> Bob: after\n@enduml\n`, `sub-${name}`))
        .rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'DRAW_DETAILS_FORM', line: 1, sourcePath: expect.stringContaining(`${name}.inc`) })] });
      await absent(out(`live-sub-${name}`));
    }
    await writeFile(join(project, 'discarded.inc'), "!startsub other\n /' LM_Details(Alice)\nHidden details.\n'/\n!endsub\n!startsub selected\nAlice -> Bob: selected\n!endsub\n");
    expect(await run('@startuml\nAlice -> Bob: before\n!includesub discarded.inc!selected\nAlice -> Bob: after\n@enduml\n', 'sub-discarded')).toBe(0);
    await absent(join(out('live-sub-discarded'), 'sub-discarded.details.json'));
    await writeFile(join(project, 'whole.inc'), "!startsub selected\n /' LM_Details(Alice)\nIntroduction.\n' Selected part of the details.\n'/\nAlice -> Bob: selected\n!endsub\n");
    expect(await run('@startuml\nAlice -> Bob: before\n!includesub whole.inc!selected\nAlice -> Bob: after\n@enduml\n', 'sub-whole')).toBe(0);
    const whole = JSON.parse(await readFile(join(out('live-sub-whole'), 'sub-whole.details.json'), 'utf8'));
    expect(whole.elements).toEqual([expect.objectContaining({ name: 'Alice', details: "Introduction.\n' Selected part of the details." })]);
  }, 60000);

  it('warns about the stub for every include form, quoted paths with spaces included', async () => {
    await mkdir(join(project, 'parts dir'), { recursive: true });
    const stubText = readFileSync(join(import.meta.dirname, '../../skills/locus-draw/assets/locus-map.puml'), 'utf8');
    await writeFile(join(project, 'parts dir/locus-map.puml'), stubText);
    for (const [name, include] of [
      ['stub-standard', '!include locus-map.puml'], ['stub-once', '!include_once locus-map.puml'],
      ['stub-many', '!include_many locus-map.puml'], ['stub-space', '!include "parts dir/locus-map.puml"'],
    ] as const) {
      expect(await run(`@startuml\n!include <C4/C4_Container>\n${include}\nContainer(api, "Service", "Node")\nLM_Details(api, "previous details")\n@enduml\n`, name), name).toBe(0);
      const report = JSON.parse(await readFile(join(out(`live-${name}`), 'diagnostics.json'), 'utf8'));
      expect(report.diagnostics.filter((item: any) => item.code === 'TRANSFER_LEGACY_DIALECT'), name)
        .toEqual([expect.objectContaining({ line: 3, message: expect.stringContaining('LM_Details or LM_Sources calls') })]);
    }
  }, 60000);

  it('refuses a details block that spans two parts of !includesub, publishing nothing', async () => {
    await writeFile(join(project, 'subsection.inc'), "!startsub selected\n/' LM_Details(Alice)\nFirst paragraph.\n!endsub\nThis text disappears.\n!startsub selected\nLast paragraph.\n'/\n!endsub\n");
    await expect(run('@startuml\nAlice -> Bob: before\n!includesub subsection.inc!selected\nAlice -> Bob: after\n@enduml\n', 'subsection-loss'))
      .rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'DRAW_DETAILS_FORM', line: 2, sourcePath: expect.stringContaining('subsection.inc') })] });
    await absent(out('live-subsection-loss'));
  }, 60000);

  it('draws a source with details records as without them, and writes the details beside the scene', async () => {
    const plain = readFileSync(join(FIXTURES, 'cases/case-02.puml'), 'utf8');
    const recorded = plain.replace('\n@enduml', "\n/' LM_Details(loan_api)\nHandles **loan** requests.\n'/\n' LM_Sources(loan_api, docs/loans.md)\n@enduml");
    expect(recorded).not.toBe(plain);
    expect(await run(plain, 'details-plain')).toBe(0);
    const without = calls[0].elements;
    expect(await run(recorded, 'details-recorded')).toBe(0);
    expect(calls[0].elements).toEqual(without);
    await absent(join(out('live-details-plain'), 'details-plain.details.json'));
    const file = JSON.parse(await readFile(join(out('live-details-recorded'), 'details-recorded.details.json'), 'utf8'));
    expect(file.elements).toEqual([expect.objectContaining({ name: 'library_loans.loan_api', sceneId: 'entity:library_loans.loan_api/shape' })]);
  }, 60000);

  it("refuses a Draw record whose page a procedure's newpage makes uncertain, and reads it when PlantUML draws one page", async () => {
    const procedure = "@startuml\nAlice -> Bob: first\n!procedure $split()\n  newpage\n!endprocedure\n'draw: grid step (101, 202)\n$split()\nBob -> Alice: second\n@enduml\n";
    await expect(run(procedure, 'procedure-page')).rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'DRAW_RECORD_PAGE', line: 6 })] });
    await absent(out('live-procedure-page'));
    // A malformed record does not hide the page refusal: both come after PlantUML, with their lines.
    const both = "@startuml\nAlice -> Bob: first\n!procedure $split()\n  newpage\n!endprocedure\n'draw: grid step (101, 202)\n'draw: bogus\n$split()\nBob -> Alice: second\n@enduml\n";
    await expect(run(both, 'procedure-both')).rejects.toMatchObject({ diagnostics: [
      expect.objectContaining({ code: 'DRAW_RECORD_PAGE', line: 6 }), expect.objectContaining({ code: 'DRAW_COMMAND_UNKNOWN', line: 7 }),
    ] });
    await absent(out('live-procedure-both'));
    // Two macros: a newpage that is a message and a break the count does not see, with the same number of pages.
    const macro = "@startuml\nAlice -> Bob: page one\n!define newpage Alice -> Bob: still page one\nnewpage\n'draw: grid step (101, 202)\n!undef newpage\n!define SPLIT newpage\nSPLIT\nBob -> Alice: page two\n@enduml\n";
    await expect(run(macro, 'macro-page')).rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'DRAW_RECORD_PAGE', line: 5,
      message: expect.stringContaining('own source') })] });
    await absent(out('live-macro-page'));
    // A newpage inside a note is text: one page, and the record applies to it.
    expect(await run("@startuml\nAlice -> Bob: first\nnote over Alice\nnewpage\nend note\n'draw: grid step (101, 202)\n@enduml\n", 'note-record')).toBe(0);
    expect(calls).toHaveLength(1);
    expect(JSON.parse(await readFile(join(out('live-note-record'), 'note-record.grid.json'), 'utf8')).step).toMatchObject({ x: 101, y: 202 });
  }, 60000);
});

describe("build applies 'draw: records before the browser step", () => {
  const buildFrom = async (text: string, destination: string) => {
    const file = join(root, 'plan.puml');
    await writeFile(file, text);
    return sourceMain(['build', '--source', file, '--out-dir', destination, '--chromium', process.execPath, '--plantuml', plantuml]);
  };
  const quiet = async <T>(work: () => Promise<T>) => {
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    try {
      return await work();
    } finally {
      stdout.mockRestore();
    }
  };

  it('moves the named element onto its cell, reroutes its links and reports the grid', async () => {
    pages('cases/case-07.svg');
    browser();
    expect(await quiet(() => buildFrom("@startuml\nA -> B\n'draw: place publish at (1.5, 3)\n@enduml\n", out('placed')))).toBe(0);
    const grid = JSON.parse(await readFile(join(out('placed'), 'plan.grid.json'), 'utf8'));
    const publish = grid.elements.find((entry: any) => entry.name === 'publish');
    expect(publish).toMatchObject({ cell: [1.5, 3], nearest: [1.5, 3], placed: { from: [0.986, 2], to: [1.5, 3] } });
    expect(publish.center.x).toBeCloseTo(grid.origin.x + 1.5 * grid.step.x, 9);
    expect(publish.center.y).toBeCloseTo(grid.origin.y + 3 * grid.step.y, 9);
    const shape = calls[0].elements.find((element: any) => element.id === 'entity:publish/shape');
    expect(shape.x + shape.width / 2).toBeCloseTo(publish.center.x, 6);
    const scene = JSON.parse(await readFile(join(out('placed'), 'plan.excalidraw'), 'utf8'));
    expect(scene.elements.find((element: any) => element.id === 'link:rollout->publish/arrow')).toMatchObject({
      start: { id: 'entity:rollout/shape' }, end: { id: 'entity:publish/shape' }, points: [[0, 0], expect.any(Array)],
    });
    const report = JSON.parse(await readFile(join(out('placed'), 'diagnostics.json'), 'utf8'));
    expect(report.diagnostics).toEqual([expect.objectContaining({ code: 'TRANSFER_SIMPLIFIED_BOLD' })]);
  });

  it('refuses an unknown name, a cell off the half-step grid and an unknown command, publishing nothing', async () => {
    for (const [line, code, name] of [
      ['place missing at (1, 1)', 'DRAW_NAME_UNKNOWN', 'unknown-name'],
      ['place publish at (3, 2.3)', 'DRAW_CELL_INVALID', 'off-grid'],
      ['move publish to (3, 2)', 'DRAW_COMMAND_UNKNOWN', 'unknown-command'],
    ] as const) {
      pages('cases/case-07.svg');
      browser();
      await expect(buildFrom(`@startuml\nA -> B\n'draw: ${line}\n@enduml\n`, out(name)))
        .rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code, line: 3, sourcePath: expect.stringContaining('plan.puml') })] });
      expect(calls, name).toEqual([]);
      await absent(out(name));
    }
  });

  it('warns when the placed element overlaps another', async () => {
    pages('cases/case-07.svg');
    browser();
    expect(await quiet(() => buildFrom("@startuml\nA -> B\n'draw: place publish at (1, 1)\n@enduml\n", out('overlap')))).toBe(0);
    const report = JSON.parse(await readFile(join(out('overlap'), 'diagnostics.json'), 'utf8'));
    expect(report.diagnostics).toEqual([
      expect.objectContaining({ code: 'TRANSFER_SIMPLIFIED_BOLD' }),
      expect.objectContaining({ code: 'DRAW_PLACE_OVERLAP', severity: 'warning', message: expect.stringContaining('rollout') }),
    ]);
  });

  it('writes the details of named elements beside the scene, bound by id and name, only for pages with records', async () => {
    pages('cases/case-02.svg', 'cases/case-06.svg');
    browser();
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    let printed: any;
    try {
      const text = "@startuml\nA -> B\n/' LM_Details(loan_api)\nHandles **loan** requests.\n'/\n' LM_Sources(loan_api, docs/loans.md)\n' LM_Sources(reader_web, web/form.tsx)\nnewpage\nB -> A\n@enduml\n";
      expect(await buildFrom(text, out('details'))).toBe(0);
      printed = JSON.parse(String(stdout.mock.calls.at(-1)![0]));
    } finally {
      stdout.mockRestore();
    }
    expect((await readdir(out('details'))).sort()).toEqual([
      'diagnostics.json', 'plan.details.json', 'plan.excalidraw', 'plan.grid.json', 'plan.png', 'plan_001.excalidraw', 'plan_001.grid.json', 'plan_001.png',
    ]);
    const file = JSON.parse(await readFile(join(out('details'), 'plan.details.json'), 'utf8'));
    expect(file).toEqual({ version: 1, page: 1, scene: 'plan.excalidraw', elements: [
      { name: 'library_loans.loan_api', kind: 'entity', sceneId: 'entity:library_loans.loan_api/shape', details: 'Handles **loan** requests.',
        detailsFormat: 'commonmark-v1', sources: ['docs/loans.md'] },
      { name: 'library_loans.reader_web', kind: 'entity', sceneId: 'entity:library_loans.reader_web/shape', sources: ['web/form.tsx'] },
    ] });
    const scene = JSON.parse(await readFile(join(out('details'), 'plan.excalidraw'), 'utf8'));
    for (const entry of file.elements) {
      expect(scene.elements.find((element: any) => element.id === entry.sceneId).customData.plantuml.name).toBe(entry.name);
    }
    const report = JSON.parse(await readFile(join(out('details'), 'diagnostics.json'), 'utf8'));
    expect(report.checks.pages.map((page: any) => [page.details, page.detailsElements])).toEqual([['plan.details.json', 2], [undefined, undefined]]);
    expect(printed.pages.map((page: any) => page.details)).toEqual(['plan.details.json', undefined]);
  });

  it('warns that the calls of the stub are not transferred, and still builds', async () => {
    pages('cases/case-02.svg');
    browser();
    expect(await quiet(() => buildFrom('@startuml\n!include <C4/C4_Container>\n!include locus-map.puml\nLM_Details(loan_api, "Handles loan requests.")\n@enduml\n', out('stub-call')))).toBe(0);
    const report = JSON.parse(await readFile(join(out('stub-call'), 'diagnostics.json'), 'utf8'));
    expect(report.diagnostics).toEqual([
      expect.objectContaining({ code: 'TRANSFER_LEGACY_DIALECT', line: 3,
        message: expect.stringMatching(/LM_Details or LM_Sources calls.*\/' LM_Details\(<name>\)/) }),
      expect.objectContaining({ code: 'TRANSFER_SIMPLIFIED_BOLD' }),
      expect.objectContaining({ code: 'TRANSFER_SIMPLIFIED_ITALIC' }),
    ]);
    expect(await readdir(out('stub-call'))).not.toContain('plan.details.json');
  });

  it('refuses a malformed record before PlantUML runs, and an unknown name after it, publishing nothing', async () => {
    for (const [body, line, name] of [
      ["Alice -> Bob: after /' LM_Details(Alice) '/", 3, 'trailing'],
      ["/' LM_Details(Alice)\n@startuml\n'/", 4, 'boundary'],
    ] as const) {
      // PlantUML would draw an error page: the refusal comes first.
      pages('errors/empty-diagram.svg');
      browser();
      await expect(buildFrom(`@startuml\nA -> B\n${body}\n@enduml\n`, out(name)))
        .rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'DRAW_DETAILS_FORM', line })] });
      await absent(out(name));
    }
    pages('cases/case-02.svg');
    browser();
    await expect(buildFrom("@startuml\nA -> B\n' LM_Sources(loan_gateway, x.md)\n@enduml\n", out('details-unknown')))
      .rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'DRAW_NAME_UNKNOWN', line: 3 })] });
    expect(calls).toEqual([]);
    await absent(out('details-unknown'));
  });

  it('refuses details whose element the exported scene does not hold, publishing nothing', async () => {
    pages('cases/case-02.svg');
    // A browser step that renames elements: the details would point at nothing.
    calls = [];
    vi.stubGlobal('window', { __drawTransfer: async ({ page }: { page: any }) => {
      calls.push(page);
      const elements = page.elements.map((element: any) => ({ ...element, id: `renamed:${element.id}` }));
      return { scene: { type: 'excalidraw', version: 2, source: 'locus-draw', elements, appState: page.appState, files: page.files },
        png: png(100, 50).toString('base64'), checks: { rendererVersion: '0.18.1', elements: elements.length, pngBytes: 33 } };
    } });
    await expect(buildFrom("@startuml\nA -> B\n' LM_Sources(loan_api, x.md)\n@enduml\n", out('details-unbound')))
      .rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'DRAW_DETAILS_UNBOUND' })] });
    await absent(out('details-unbound'));
  });

  it('matches records to pages by @start lines and newpage, and refuses when that count differs from the pages drawn', async () => {
    pages('cases/case-08.svg', 'cases/case-07.svg');
    browser();
    expect(await quiet(() => buildFrom("@startuml\nA -> B\nnewpage\n'draw: place publish at (0, 2)\nB -> A\n@enduml\n", out('second-page')))).toBe(0);
    const second = JSON.parse(await readFile(join(out('second-page'), 'plan_001.grid.json'), 'utf8'));
    expect(second.elements.find((entry: any) => entry.name === 'publish').placed.to).toEqual([0, 2]);
    pages('cases/case-08.svg', 'cases/case-07.svg');
    browser();
    await expect(buildFrom("@startuml\nA -> B\nnewpage\nnewpage\n'draw: place publish at (0, 2)\n@enduml\n", out('extra-page')))
      .rejects.toMatchObject({ diagnostics: [expect.objectContaining({ code: 'DRAW_RECORD_PAGE', line: 5 })] });
    await absent(out('extra-page'));
  });
});
