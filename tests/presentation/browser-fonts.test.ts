import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

it('registers and awaits Cascadia once for active saved text before native measurement', async () => {
  const events: string[] = [];
  let finish!: () => void;
  const loaded = new Promise<void>(resolve => { finish = resolve; });
  vi.stubGlobal('window', { EXCALIDRAW_ASSET_PATH: '/', location: { origin: 'http://draw.test' } });
  vi.stubGlobal('document', { fonts: { add: () => events.push('registered'), ready: Promise.resolve() } });
  vi.stubGlobal('FontFace', class {
    constructor(family: string, source: string) {
      expect(family).toBe('Cascadia');
      expect(source).toContain('http://draw.test/fonts/Cascadia/CascadiaCode-Regular.woff2');
    }
    async load() { events.push('loading'); await loaded; events.push('loaded'); return this; }
  });
  const { loadSceneFonts } = await import('../../src/scene/browser.js');
  const elements = [{ type: 'text', text: 'RESULT', fontFamily: 3, autoResize: false }];
  const before = structuredClone(elements);
  const first = loadSceneFonts(elements), second = loadSceneFonts(elements);
  let ready = false;
  void first.then(() => { ready = true; });
  await Promise.resolve();
  expect(ready).toBe(false);
  expect(events).toEqual(['loading']);
  finish(); await Promise.all([first, second]);
  await loadSceneFonts(elements);
  expect(events).toEqual(['loading', 'loaded', 'registered']);
  expect(elements).toEqual(before);
});

it('skips unused fonts and retries a failed Cascadia load without accepting a fallback', async () => {
  vi.stubGlobal('window', { EXCALIDRAW_ASSET_PATH: '/', location: { origin: 'http://draw.test' } });
  vi.stubGlobal('document', { fonts: { add: vi.fn(), ready: Promise.resolve() } });
  const load = vi.fn().mockRejectedValueOnce(new Error('font missing')).mockResolvedValue({});
  vi.stubGlobal('FontFace', class { load = load; });
  const { loadSceneFonts } = await import('../../src/scene/browser.js');
  await loadSceneFonts([{ type: 'text', fontFamily: 2 }, { type: 'text', fontFamily: 3, isDeleted: true }]);
  expect(load).not.toHaveBeenCalled();
  await expect(loadSceneFonts([{ type: 'text', fontFamily: 3 }])).rejects.toMatchObject({
    diagnostics: [expect.objectContaining({ code: 'SCENE_FONT_UNAVAILABLE' })],
  });
  await loadSceneFonts([{ type: 'text', fontFamily: 3 }]);
  expect(load).toHaveBeenCalledTimes(2);
});
