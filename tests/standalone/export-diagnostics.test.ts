import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, expect, it, vi } from 'vitest';
import { Scene } from '../../src/authoring/scene.js';
import { initializeLayoutRuntime } from '../../src/graph-layout/engines-core.js';
import { exportWithChromium } from '../../src/standalone/node/exportSession.js';

// Exercise the real browser error envelope, timeout and cleanup without starting Chromium.
const closeBrowser = vi.fn();
const closeServer = vi.fn();
vi.mock('../../src/standalone/node/clientServer.js', () => ({ startExportClient: async () => ({
  origin: 'http://127.0.0.1:1', url: 'http://127.0.0.1:1/client.html', close: closeServer,
}) }));
vi.mock('playwright-core', () => ({ chromium: { launch: async () => ({
  close: closeBrowser, newPage: async () => ({
    on() {}, route: async () => {}, goto: async () => {}, waitForFunction: async () => {},
    evaluate: async (callback: (input: unknown) => unknown, input: unknown) => callback(input),
  }),
}) } }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

const scene = new Scene({ style: 'handwritten' });
scene.text(30, 30, 'Ready');
const input = { scene: scene.toSnapshot(), svg: true };
const options = { chromiumPath: process.execPath };
const rendered = { ...input, svg: '<svg/>', png: 'AQID', checks: { officialRestore: true }, diagnostics: [] };

it('retains runtime codes and nested causes across the browser boundary', async () => {
  const cause = new Error('prepared WASM fetch returned HTTP 503');
  const error = await initializeLayoutRuntime('browser-envelope-test', async () => { throw cause; }).catch(error => error);
  vi.stubGlobal('window', { __drawExport: async () => { throw error; } });
  await expect(exportWithChromium(input, options)).rejects.toMatchObject({
    diagnostics: [{ code: 'LAYOUT_RUNTIME_INITIALIZATION_FAILED', path: '/browser',
      message: expect.stringContaining('prepared WASM fetch returned HTTP 503') }],
  });
});

it('keeps a non-string browser error code out of the diagnostic contract', async () => {
  const error = Object.assign(new Error('The object could not be cloned.'), { code: 25 });
  vi.stubGlobal('window', { __drawExport: async () => { throw error; } });
  await expect(exportWithChromium(input, options)).rejects.toMatchObject({
    diagnostics: [{ code: 'BROWSER_BUILD_FAILED', path: '/browser', message: 'The object could not be cloned.' }],
  });
});

it('passes the styled scene and image options to the browser in one request', async () => {
  const render = vi.fn().mockResolvedValue(rendered);
  vi.stubGlobal('window', { __drawExport: render });
  const root = await mkdtemp(join(tmpdir(), 'draw-export-request-'));
  try {
    await scene.export(join(root, 'out'), { ...options, svg: true });
    expect(render).toHaveBeenCalledExactlyOnceWith(input);
    expect(input.scene.elements[0]).toMatchObject({ type: 'text', text: 'Ready', fontFamily: 5 });
    expect(await readFile(join(root, 'out/scene.svg'), 'utf8')).toBe(rendered.svg);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('rejects unavailable browsers and invalid deadlines before starting the page', async () => {
  await expect(exportWithChromium(input, { chromiumPath: '' })).rejects.toMatchObject({
    diagnostics: [expect.objectContaining({ code: 'BROWSER_REQUIRED' })],
  });
  await expect(exportWithChromium(input, { ...options, timeoutMs: 0 })).rejects.toMatchObject({
    diagnostics: [expect.objectContaining({ code: 'BROWSER_TIMEOUT' })],
  });
  expect(closeServer).not.toHaveBeenCalled();
});

it('gives each request a fresh deadline and clears it after refusal, success and timeout', async () => {
  const issue = { code: 'JS_RESTORE_CHANGED', path: '/elements/0', message: 'Restore changed the scene.' };
  const render = vi.fn()
    .mockRejectedValueOnce(Object.assign(new Error('Restore failed'), { diagnostics: [issue] }))
    .mockResolvedValueOnce(rendered)
    .mockImplementationOnce(() => new Promise(() => {}));
  vi.stubGlobal('window', { __drawExport: render });
  const set = vi.spyOn(globalThis, 'setTimeout');
  const clear = vi.spyOn(globalThis, 'clearTimeout');
  const exportScene = () => exportWithChromium(input, { ...options, timeoutMs: 100 });
  await expect(exportScene()).rejects.toMatchObject({ diagnostics: [issue] });
  await expect(exportScene()).resolves.toMatchObject({ checks: { officialRestore: true } });
  await expect(exportScene()).rejects.toMatchObject({ diagnostics: [{ code: 'BROWSER_TIMEOUT', path: '/browser' }] });
  const deadlines = set.mock.results.filter((_, index) => set.mock.calls[index][1] === 100).map(result => result.value);
  expect(deadlines).toHaveLength(3);
  for (const deadline of deadlines) expect(clear).toHaveBeenCalledWith(deadline);
  expect(closeBrowser).toHaveBeenCalledTimes(3);
  expect(closeServer).toHaveBeenCalledTimes(3);
});
