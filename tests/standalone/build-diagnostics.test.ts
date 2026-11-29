import { afterEach, expect, it, vi } from 'vitest';
import { buildDrawing } from '../../src/standalone/node/build.js';
import { initializeLayoutRuntime } from '../../src/graph-layout/engines-core.js';

// Exercise the real browser-to-Node error envelope without opening sockets or Chromium.
vi.mock('../../src/standalone/node/clientServer.js', () => ({ startExportClient: async () => ({
  origin: 'http://127.0.0.1:1', url: 'http://127.0.0.1:1/client.html', close: async () => {},
}) }));
vi.mock('playwright-core', () => ({ chromium: { launch: async () => ({
  close: async () => {}, newPage: async () => ({
    on() {}, route: async () => {}, goto: async () => {}, waitForFunction: async () => {},
    evaluate: async (callback: any, source: any) => callback(source),
  }),
}) } }));
afterEach(() => vi.unstubAllGlobals());

it('retains the runtime code and actual cause through the standalone browser build refusal', async () => {
  const cause = new Error('prepared WASM fetch returned HTTP 503');
  const error = await initializeLayoutRuntime('browser-envelope-test', async () => { throw cause; }).catch(error => error);
  vi.stubGlobal('window', { __drawBuild: async () => { throw error; } });
  await expect(buildDrawing({}, { chromiumPath: process.execPath })).rejects.toMatchObject({
    diagnostics: [{ code: 'LAYOUT_RUNTIME_INITIALIZATION_FAILED', path: '/browser',
      message: expect.stringContaining('prepared WASM fetch returned HTTP 503') }],
  });
});

it('keeps a non-string browser error code out of the diagnostic contract', async () => {
  // DOMException.code is numeric, for example 25 for DataCloneError.
  const error = Object.assign(new Error('The object could not be cloned.'), { code: 25 });
  vi.stubGlobal('window', { __drawBuild: async () => { throw error; } });
  await expect(buildDrawing({}, { chromiumPath: process.execPath })).rejects.toMatchObject({
    diagnostics: [{ code: 'BROWSER_BUILD_FAILED', path: '/browser', message: 'The object could not be cloned.' }],
  });
});

import { toDrawing, printPlantumlSource, buildWithDefaultRouting, canRetryDefaultRouting } from '../../src/source/index.js';
import { buildScene } from '../../src/scene/index.js';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';

import { sourceMain } from '../../src/cli/source.js';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const loopSource = () => ({
  schemaVersion: 1, id: 'looped-parcel', title: 'Delivery', question: 'Can the parcel leave?', profile: 'c4-reference-v1',
  nodes: [{ id: 'sender', label: 'Sender' }, { id: 'receiver', label: 'Receiver' }, { id: 'obstacle', label: 'Obstacle' }],
  relations: [{ id: 'parcel-transfer', from: 'sender', to: 'receiver', label: 'carries parcels',
    ports: { from: { side: 'right' }, to: { side: 'right' } }, route: { waypoints: [{ x: 1050, y: 100 }, { x: 1050, y: 700 }] } }],
  layout: { mode: 'explicit', positions: { sender: { x: 0, y: 0 }, receiver: { x: 700, y: 600 }, obstacle: { x: 1100, y: 160 } } },
  page: { legend: false },
});

function useSceneWorker() {
  const attempts: any[] = [];
  // Only transport and official raster conversion are replaced; routing is the real builder.
  vi.stubGlobal('window', { __drawBuild: async (source: any) => {
    attempts.push(structuredClone(source));
    const built = buildScene(toDrawing(source), { runtime: await createLayoutRuntime() });
    if (built.diagnostics.some((item: any) => item.severity === 'error'))
      throw Object.assign(new Error('Layout failed.'), { diagnostics: built.diagnostics });
    return { scene: built, png: '', diagnostics: built.diagnostics, checks: { officialScene: false } };
  } });
  return attempts;
}

const parcelCards = (names: Record<string, string>) => Object.entries(names).map(([id, label]) => ({ id, label, kind: 'component' }));

// r5 is explicitly curved; the curve of r3, which only inherits the default, blocks it.
const blockedExplicitCurve = () => ({
  schemaVersion: 1, id: 'parcel-flow', title: 'Parcel flow', question: 'Which stage receives a parcel?', profile: 'c4-reference-v1',
  nodes: parcelCards({ n0: 'Sender', n1: 'Receiver', n2: 'Sorting', n4: 'Courier', n5: 'Ledger', n6: 'Scanner', n7: 'Archive' }),
  relations: [{ id: 'r0', from: 'n4', to: 'n7', label: 'returns the receipt' }, { id: 'r1', from: 'n4', to: 'n2', label: 'returns the receipt' },
    { id: 'r3', from: 'n1', to: 'n6', label: 'confirms the route' }, { id: 'r5', from: 'n1', to: 'n2', label: 'forwards the invoice', shape: 'curved' }],
  layout: { mode: 'grid', cells: { n0: [2, 0], n1: [2, 1], n2: [0, 0], n4: [1, 1], n5: [1, 2], n6: [1, 0], n7: [1, 3] }, gap: [120, 90] },
  page: { legend: false },
});

// The curve of r2 doubles back; the orthogonal r2 has no free label slot instead.
const differentRefusals = () => ({
  schemaVersion: 1, id: 'parcel-flow', title: 'Parcel flow', question: 'Which stage receives a parcel?', profile: 'c4-reference-v1',
  nodes: parcelCards({ n0: 'Sender', n1: 'Receiver', n2: 'Sorting', n3: 'Depot', n4: 'Courier', n5: 'Ledger' }),
  relations: [{ id: 'r0', from: 'n1', to: 'n3', label: 'sends the manifest' }, { id: 'r2', from: 'n0', to: 'n4', label: 'requests a pickup' },
    { id: 'r4', from: 'n5', to: 'n2', label: 'sends the manifest' }],
  layout: { mode: 'grid', cells: { n0: [1, 1], n1: [0, 0], n2: [1, 0], n3: [1, 2], n4: [0, 1], n5: [0, 2] }, gap: [48, 40] },
  page: { legend: false },
});

const layoutWarning = { code: 'LAYOUT_DIRECTION_IGNORED', severity: 'warning', path: '/layout/direction', message: 'Direction is ignored.' };
const curveRefusal = { code: 'CURVE_UNREADABLE', severity: 'error', path: '/relations/parcel-transfer', message: 'Curve is unreadable.' };
const refusal = (diagnostics: any[]) => Object.assign(new Error('Layout failed.'), { diagnostics });
const later = (ms: number) => new Promise(done => setTimeout(done, ms));
const builtOk = { scene: {}, png: '', diagnostics: [], checks: {} };

/** Replays one scripted worker step per attempt across the real browser envelope. */
function useScriptedWorker(...steps: Array<() => Promise<any>>) {
  const attempts: any[] = [];
  vi.stubGlobal('window', { __drawBuild: async (source: any) => {
    attempts.push(structuredClone(source));
    return steps[attempts.length - 1]();
  } });
  return attempts;
}

it('standalone retries the real curve refusal and publishes a warning in files and stdout', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'draw-default-routing-'));
  const source = loopSource(), original = structuredClone(source), attempts = useSceneWorker();
  const sourcePath = join(directory, 'source.puml'), out = join(directory, 'output');
  await writeFile(sourcePath, printPlantumlSource(source));
  const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  try {
    await expect(sourceMain(['build', '--source', sourcePath, '--out-dir', out, '--chromium', process.execPath, '--mode', 'legacy'])).resolves.toBe(0);
    expect(attempts).toHaveLength(2);
    expect(attempts[0].layout.routing).toBeUndefined();
    expect(attempts[1].layout.routing).toBe('orthogonal');
    const report = JSON.parse(await readFile(join(out, 'diagnostics.json'), 'utf8'));
    expect(report.diagnostics).toEqual([expect.objectContaining({ code: 'DEFAULT_ROUTING_FALLBACK', severity: 'warning', path: '/relations/parcel-transfer' })]);
    expect(report.diagnostics[0].message).toMatch(/CURVE_UNREADABLE.*parcel-transfer/);
    expect(report.diagnostics[0].message).toContain('skinparam linetype ortho');
    expect(JSON.parse(String(stdout.mock.calls.at(-1)![0])).diagnostics).toEqual(report.diagnostics);
    expect(JSON.parse(await readFile(join(out, 'source.map.json'), 'utf8')).layout.routing).toBeUndefined();
    expect(source).toEqual(original);
  } finally { stdout.mockRestore(); await rm(directory, { recursive: true, force: true }); }
});

it('explicit curved refuses once with the unchanged reason', async () => {
  const attempts = useSceneWorker(), source = loopSource();
  source.layout.routing = 'curved';
  await expect(buildDrawing(source, { chromiumPath: process.execPath })).rejects.toMatchObject({ diagnostics: [{ code: 'CURVE_UNREADABLE' }] });
  expect(attempts).toHaveLength(1);
});

it('retains explicit relation shapes while changing only the default', async () => {
  const source: any = loopSource();
  source.nodes.push({ id: 'a', label: 'A' }, { id: 'b', label: 'B' });
  source.layout.positions.a = { x: 0, y: 1100 }; source.layout.positions.b = { x: 700, y: 1200 };
  source.relations.push({ id: 'explicit-curve', from: 'a', to: 'b', shape: 'curved' });
  const parsed = (await import('../../src/source/index.js')).parsePlantumlSource(printPlantumlSource(source)).source;
  const { result, diagnostics } = await buildWithDefaultRouting(parsed, async value => buildScene(toDrawing(value), { runtime: await createLayoutRuntime() }));
  expect(diagnostics[0].code).toBe('DEFAULT_ROUTING_FALLBACK');
  expect(result.elements.find((e: any) => e.id === 'lm:edge:explicit-curve:arrow').roundness).toEqual({ type: 2 });
  expect(result.elements.find((e: any) => e.id === 'lm:edge:parcel-transfer:arrow').roundness ?? null).toBeNull();
});

it('reports the same refusal of both shapes once, as the original error', async () => {
  const source: any = loopSource();
  source.nodes = source.nodes.slice(0, 2); source.layout.positions.receiver = { x: 50, y: 0 };
  delete source.relations[0].route; delete source.layout.positions.obstacle;
  const attempts = useSceneWorker();
  const error: any = await buildDrawing(source, { chromiumPath: process.execPath }).catch(error => error);
  expect(attempts).toHaveLength(2);
  expect(error.diagnostics).toEqual([expect.objectContaining({ code: 'DECLARED_ROUTE_OBSTRUCTED', path: '/relations/parcel-transfer' })]);
  expect(error.message).not.toMatch(/attempt:/);
  expect(error.diagnostics[0].message).not.toMatch(/attempt:/);
});

it('keeps both prefixed reasons when the real attempts refuse differently', async () => {
  const attempts = useSceneWorker();
  const error: any = await buildDrawing(differentRefusals(), { chromiumPath: process.execPath }).catch(error => error);
  expect(attempts).toHaveLength(2);
  expect(error.diagnostics.filter((item: any) => item.severity !== 'warning')).toEqual([
    expect.objectContaining({ code: 'CURVE_UNREADABLE', path: '/relations/r2', message: expect.stringMatching(/^Default curved attempt: /) }),
    expect.objectContaining({ code: 'LABEL_NO_SLOT', path: '/relations/r2', message: expect.stringMatching(/^Orthogonal fallback attempt: /) }),
  ]);
});

it('retries an explicit curve blocked by a relation that inherits the default', async () => {
  const attempts = useSceneWorker(), source = blockedExplicitCurve();
  const { scene, diagnostics } = await buildDrawing(source, { chromiumPath: process.execPath });
  expect(attempts).toHaveLength(2);
  expect(diagnostics.filter((item: any) => item.code === 'DEFAULT_ROUTING_FALLBACK')).toEqual([
    expect.objectContaining({ severity: 'warning', path: '/relations/r5', message: expect.stringMatching(/CURVE_UNREADABLE.*"r3"/) }),
  ]);
  const arrow = (id: string) => scene.elements.find((element: any) => element.id === `lm:edge:${id}:arrow`);
  expect(arrow('r5').roundness).toEqual({ type: 2 });
  expect(arrow('r3').roundness ?? null).toBeNull();
});

it('reports a mixed source once when the explicit curve refuses under both defaults', async () => {
  const source: any = loopSource();
  source.relations[0].shape = 'curved';
  source.nodes.push({ id: 'a', label: 'A' }, { id: 'b', label: 'B' });
  source.layout.positions.a = { x: 0, y: 1100 }; source.layout.positions.b = { x: 700, y: 1200 };
  source.relations.push({ id: 'inherited', from: 'a', to: 'b' });
  const attempts = useSceneWorker();
  const error: any = await buildDrawing(source, { chromiumPath: process.execPath }).catch(error => error);
  expect(attempts).toHaveLength(2);
  expect(error.diagnostics).toEqual([expect.objectContaining({ code: 'CURVE_UNREADABLE', path: '/relations/parcel-transfer' })]);
  expect(error.diagnostics[0].message).not.toMatch(/attempt:/);
});

it('ignores warning rows of a refused build when classifying and reporting it', async () => {
  const source = loopSource();
  const attempts = useScriptedWorker(async () => { throw refusal([layoutWarning, curveRefusal]); }, async () => builtOk);
  const { diagnostics } = await buildDrawing(source, { chromiumPath: process.execPath });
  expect(attempts).toHaveLength(2);
  expect(diagnostics).toEqual([expect.objectContaining({ code: 'DEFAULT_ROUTING_FALLBACK', severity: 'warning', path: curveRefusal.path })]);
  expect(canRetryDefaultRouting(source, refusal([layoutWarning]))).toBe(false);
});

it('compares only the refusal reasons of the two attempts', async () => {
  const attempts = useScriptedWorker(async () => { throw refusal([layoutWarning, curveRefusal]); }, async () => { throw refusal([curveRefusal]); });
  const error: any = await buildDrawing(loopSource(), { chromiumPath: process.execPath }).catch(error => error);
  expect(attempts).toHaveLength(2);
  expect(error.diagnostics).toEqual([layoutWarning, curveRefusal]);
});

it('gives the orthogonal attempt its own full deadline after a late curve refusal', async () => {
  const attempts = useScriptedWorker(
    async () => { await later(150); throw refusal([curveRefusal]); },
    async () => { await later(150); return builtOk; },
  );
  const { diagnostics } = await buildDrawing(loopSource(), { chromiumPath: process.execPath, timeoutMs: 200 });
  expect(attempts).toHaveLength(2);
  expect(diagnostics).toEqual([expect.objectContaining({ code: 'DEFAULT_ROUTING_FALLBACK' })]);
});

it('still ends an orthogonal attempt at its deadline and reports both reasons', async () => {
  useScriptedWorker(async () => { throw refusal([curveRefusal]); }, () => new Promise(() => {}));
  await expect(buildDrawing(loopSource(), { chromiumPath: process.execPath, timeoutMs: 50 })).rejects.toMatchObject({ diagnostics: [
    { code: 'CURVE_UNREADABLE', message: expect.stringMatching(/^Default curved attempt: /) },
    { code: 'BROWSER_TIMEOUT', message: expect.stringMatching(/^Orthogonal fallback attempt: /) },
  ] });
});

it('clears the deadline of every attempt on every exit path', async () => {
  const timeoutMs = 299999;
  const paths: Array<[number, Array<() => Promise<any>>]> = [
    [1, [async () => builtOk]],
    [1, [async () => { throw new Error('worker failed'); }]],
    [2, [async () => { throw refusal([curveRefusal]); }, async () => builtOk]],
    [2, [async () => { throw refusal([curveRefusal]); }, async () => { throw refusal([curveRefusal]); }]],
  ];
  for (const [count, steps] of paths) {
    const set = vi.spyOn(globalThis, 'setTimeout'), clear = vi.spyOn(globalThis, 'clearTimeout');
    useScriptedWorker(...steps);
    await buildDrawing(loopSource(), { chromiumPath: process.execPath, timeoutMs }).catch(() => {});
    const deadlines = set.mock.results.filter((_, index) => set.mock.calls[index][1] === timeoutMs).map(result => result.value);
    expect(deadlines).toHaveLength(count);
    for (const deadline of deadlines) expect(clear).toHaveBeenCalledWith(deadline);
    set.mockRestore(); clear.mockRestore();
  }
});

it('retries shape-dependent errors only, using the serialized browser fields', () => {
  const source: any = loopSource();
  const failure = (code: string, path: string) => ({ diagnostics: [{ code, path, message: 'reason' }] });
  for (const code of ['CURVE_UNREADABLE', 'DECLARED_ROUTE_OBSTRUCTED', 'LAYOUT_RESOURCE_LIMIT'])
    expect(canRetryDefaultRouting(source, failure(code, code === 'LAYOUT_RESOURCE_LIMIT' ? '/layout/labels/parcel-transfer' : '/relations/parcel-transfer'))).toBe(true);
  for (const code of ['BROWSER_TIMEOUT', 'LAYOUT_RUNTIME_INITIALIZATION_FAILED', 'UNSUPPORTED_ROUTE_GEOMETRY', 'INVALID_VALUE', 'PLACEMENT_FAILED'])
    expect(canRetryDefaultRouting(source, failure(code, '/relations/parcel-transfer'))).toBe(false);
  expect(canRetryDefaultRouting(source, failure('LAYOUT_RESOURCE_LIMIT', '/scene'))).toBe(false);
  expect(canRetryDefaultRouting(source, failure('LAYOUT_RESOURCE_LIMIT', '/layout/labels'))).toBe(true);
  expect(canRetryDefaultRouting(source, failure('RASTER_LIMIT', '/export/png'))).toBe(true);
  expect(canRetryDefaultRouting(source, failure('MEASUREMENT_COMPLETE', '/check/MEASUREMENT_COMPLETE'))).toBe(true);
  for (const code of ['FIT_ZOOM_MIN', 'RENDERED_TEXT_MIN'])
    expect(canRetryDefaultRouting(source, failure(code, `/check/${code}`))).toBe(true);
  expect(canRetryDefaultRouting(source, failure('CARD_TEXT_OVERFLOW', '/check/CARD_TEXT_OVERFLOW'))).toBe(false);
  expect(canRetryDefaultRouting(source, { diagnostics: [
    { code: 'FIT_ZOOM_MIN', path: '/check/FIT_ZOOM_MIN', message: 'scale' },
    { code: 'CARD_TEXT_OVERFLOW', path: '/check/CARD_TEXT_OVERFLOW', message: 'card' },
  ] })).toBe(false);
  expect(canRetryDefaultRouting(source, { diagnostics: [
    { code: 'CURVE_UNREADABLE', path: '/relations/parcel-transfer', message: 'curve' },
    { code: 'BROWSER_TIMEOUT', path: '/browser', message: 'deadline' },
  ] })).toBe(false);
  source.relations[0].shape = 'straight';
  expect(canRetryDefaultRouting(source, failure('DECLARED_ROUTE_OBSTRUCTED', '/relations/parcel-transfer'))).toBe(false);
});

it('compile preserves the absent routing setting through printing and reimport', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'draw-compile-default-'));
  const sourcePath = join(directory, 'source.puml'), output = join(directory, 'source.map.json');
  const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  try {
    await writeFile(sourcePath, printPlantumlSource(loopSource()));
    expect(await sourceMain(['compile', '--source', sourcePath, '--out', output])).toBe(0);
    const compiled = JSON.parse(await readFile(output, 'utf8'));
    expect(compiled.layout).not.toHaveProperty('routing');
    const printed = printPlantumlSource(compiled);
    expect(printed).not.toMatch(/linetype|LM_LineShape/);
    const { parsePlantumlSource } = await import('../../src/source/index.js');
    expect(parsePlantumlSource(printed).source.layout).not.toHaveProperty('routing');
  } finally { stdout.mockRestore(); await rm(directory, { recursive: true, force: true }); }
});
