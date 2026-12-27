import { afterAll, expect } from 'vitest';
import { chromium } from 'playwright-core';
import { createServer, type ViteDevServer } from 'vite';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { toDrawing, type DiagramSource } from '../../src/source/index.js';
import { buildScene, needsLayoutEngines } from '../../src/scene/index.js';
import { inspectPresentation } from '../../src/geometry/index.js';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';
import { CLIENT_ROOT } from '../../src/standalone/node/clientServer.js';

declare global {
  interface Window {
    convertScene: typeof import('../../src/scene/browser.js').convertScene;
  }
}

// Vite serves the application's converter to tests. The installed page receives a finished scene.
let cacheDir: string | undefined;
let server: ViteDevServer | undefined;

async function testHost() {
  if (!server) {
    cacheDir = await mkdtemp(join(tmpdir(), 'draw-presentation-'));
    server = await createServer({
      configFile: false, publicDir: CLIENT_ROOT, cacheDir, logLevel: 'error',
      server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
      optimizeDeps: { noDiscovery: true, include: ['@excalidraw/excalidraw'] },
    });
    await server.listen();
  }
  return new URL(server.resolvedUrls!.local[0]);
}

afterAll(async () => {
  try {
    await server?.close();
  } finally {
    if (cacheDir) await rm(cacheDir, { recursive: true, force: true });
  }
});

export async function exportPresentation(source: Readonly<DiagramSource>, options: { chromiumPath: string; style: 'default' | 'handwritten' }) {
  const input = toDrawing(source);
  const runtime = needsLayoutEngines(input) ? await createLayoutRuntime() : undefined;
  const build = buildScene(input, { runtime, style: options.style });
  expect(build.diagnostics.filter(item => item.severity === 'error')).toEqual([]);
  const base = await testHost();
  const browser = await chromium.launch({ executablePath: options.chromiumPath });
  try {
    const page = await browser.newPage();
    await page.route('**/*', route => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort());
    await page.goto(new URL('client.html', base).href);
    expect(await page.evaluate(() => Object.keys(window).filter(key => key.startsWith('__draw')))).toEqual(['__drawExport']);
    await page.addScriptTag({
      type: 'module',
      content: 'import { convertScene } from "/src/scene/browser.ts"; window.convertScene = convertScene;',
    });
    await page.waitForFunction(() => typeof window.convertScene === 'function');
    const { baseline, exported } = await page.evaluate(async build => {
      const scene = await window.convertScene(build);
      const baseline = structuredClone(scene.elements);
      if (scene.type !== 'excalidraw' || scene.version !== 2) throw new Error('Invalid converted scene.');
      const exported = await window.__drawExport({ scene: scene as Parameters<Window['__drawExport']>[0]['scene'] });
      return { baseline, exported };
    }, build);
    const admission = inspectPresentation(input, {
      elements: exported.scene.elements as typeof baseline, geometry: build.geometry,
    }, { baseline: { elements: baseline, geometry: build.geometry } });
    expect(admission.valid, JSON.stringify(admission.diagnostics)).toBe(true);
    return { ...exported, diagnostics: [...build.diagnostics, ...exported.diagnostics] };
  } finally {
    await browser.close();
  }
}
