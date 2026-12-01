import { existsSync, readFileSync } from 'node:fs';
import { cp, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { convertPlantumlSvg, placeOnGrid, readDrawRecords, type TransferPage } from '../../src/plantuml-transfer/index.js';

// Live Excalidraw 0.18.1 in Chromium. Skipped, with this reason, when no Chromium
// is available through CHROMIUM_PATH or the playwright-core browser cache.
const REPO = resolve(import.meta.dirname, '../..');
const FIXTURES = join(REPO, 'tests/fixtures/plantuml-transfer/cases');
const { chromium } = await import('playwright-core');
const chromiumPath = [process.env.CHROMIUM_PATH, (() => {
  try {
    return chromium.executablePath();
  } catch {
    return undefined;
  }
})()].find((path): path is string => Boolean(path && existsSync(path)));

type Element = Record<string, any>;
type Point = [number, number];
// `placed/<case>` is the case page with one element placed on its grid by a Draw record.
const PLACED: Record<string, string> = { '07': "'draw: place publish at (1.5, 3)", '02': "'draw: place loan_store at (1, 0.5)" };
const pageOf = (id: string): TransferPage => {
  const placed = /^placed\/(\d+)$/.exec(id)?.[1];
  if (placed) {
    const text = `@startuml\n${PLACED[placed]}\n@enduml`;
    const records = readDrawRecords(text, text.split('\n').map((_, index) => ({ sourcePath: 'plan.puml', line: index + 1 })), 1);
    return placeOnGrid(pageOf(placed), records.get(1)).page;
  }
  return convertPlantumlSvg(readFileSync(id.includes('/') ? join(FIXTURES, '..', `${id}.svg`) : join(FIXTURES, `case-${id}.svg`), 'utf8'));
};
const absolute = (element: Element): Point[] => element.points.map(([x, y]: Point) => [x + element.x, y + element.y]);
const gap = (point: Point, element: Element) => {
  const dx = Math.max(element.x - point[0], 0, point[0] - element.x - element.width);
  const dy = Math.max(element.y - point[1], 0, point[1] - element.y - element.height);
  return Math.hypot(dx, dy) || Math.min(point[0] - element.x, element.x + element.width - point[0], point[1] - element.y, element.y + element.height - point[1]);
};

describe.skipIf(!chromiumPath)(chromiumPath ? 'PlantUML transfer in Excalidraw 0.18.1 (Chromium)' : 'PlantUML transfer in Excalidraw 0.18.1: skipped, no Chromium in CHROMIUM_PATH or the playwright-core cache', () => {
  let out: string, server: Server, origin: string;
  let browser: Awaited<ReturnType<typeof chromium.launch>>;
  let page: Awaited<ReturnType<typeof browser.newPage>>;

  beforeAll(async () => {
    out = await mkdtemp(join(tmpdir(), 'draw-transfer-editor-'));
    const { build } = await import('vite');
    await build({
      configFile: false, root: REPO, logLevel: 'error', publicDir: false,
      resolve: { dedupe: ['react', 'react-dom', '@excalidraw/excalidraw'] },
      plugins: [{
        // Excalidraw loads Mermaid only for its import dialog, which this page never opens.
        name: 'draw-without-mermaid', enforce: 'pre',
        resolveId: (id: string) => (id === '@excalidraw/mermaid-to-excalidraw' ? '\0mermaid-stub' : null),
        load: (id: string) => (id === '\0mermaid-stub' ? 'export const parseMermaidToExcalidraw = async () => { throw new Error("unused"); };' : null),
      }],
      build: {
        outDir: out, emptyOutDir: true, reportCompressedSize: false, chunkSizeWarningLimit: 20000, minify: false,
        rollupOptions: {
          input: join(REPO, 'tests/plantuml-transfer/editor-page.js'),
          output: { format: 'es', entryFileNames: 'page.js', assetFileNames: '[name][extname]' },
          onwarn(warning, warn) {
            if (warning.code !== 'MODULE_LEVEL_DIRECTIVE') warn(warning);
          },
        },
      },
    });
    await cp(join(REPO, 'node_modules/@excalidraw/excalidraw/dist/prod/fonts'), join(out, 'fonts'), { recursive: true });
    const styles = (await readdir(out)).filter(file => file.endsWith('.css')).map(file => `<link rel="stylesheet" href="/${file}">`).join('');
    await writeFile(join(out, 'index.html'), `<!doctype html><meta charset="utf-8">${styles}<style>html,body{margin:0;height:100%}#editor{position:fixed;inset:0}</style><div id="editor"></div><script type="module" src="/page.js"></script>`);
    const types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
    server = createServer(async (request, response) => {
      const file = resolve(out, `.${new URL(request.url ?? '/', 'http://local').pathname.replace(/\/$/, '/index.html')}`);
      if (!file.startsWith(out + sep) || !types[extname(file)]) return void response.writeHead(404).end();
      try {
        const body = await readFile(file);
        response.writeHead(200, { 'Content-Type': types[extname(file)]! }).end(body);
      } catch {
        response.writeHead(404).end();
      }
    });
    await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
    origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    browser = await chromium.launch({ executablePath: chromiumPath!, headless: true });
    page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => (new URL(route.request().url()).origin === origin ? route.continue() : route.abort()));
    await page.goto(`${origin}/index.html`);
    await page.waitForFunction(() => typeof (window as any).__transferLoad === 'function');
    expect(errors).toEqual([]);
  }, 240000);

  afterAll(async () => {
    try {
      await browser?.close();
    } finally {
      if (server?.listening) {
        const closed = new Promise<void>((done, reject) => server.close(error => error ? reject(error) : done()));
        server.closeAllConnections();
        await closed;
      }
      if (out) await rm(out, { recursive: true, force: true });
    }
  }, 30000);

  const load = (transfer: TransferPage) => page.evaluate(input => (window as any).__transferLoad(input), transfer) as Promise<{ converted: Element[]; restored: Element[] }>;
  const state = () => page.evaluate(() => (window as any).__transferState()) as Promise<Element[]>;

  it('keeps the transferred geometry and bindings through official conversion and restore (ten cases and the link markers)', async () => {
    for (const id of ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', 'markers/sequence', 'markers/description', 'markers/graphviz-heads', 'placed/07', 'placed/02']) {
      const transfer = pageOf(id);
      const { converted, restored } = await load(transfer);
      const skeleton = new Map(transfer.elements.map(element => [element.id, element as Element]));
      const after = new Map(restored.map(element => [element.id, element]));
      expect(restored.length, id).toBe(transfer.elements.length);
      for (const before of converted) {
        const element = after.get(before.id)!;
        expect([element.x, element.y], `${id} ${before.id}`).toEqual([before.x, before.y]);
        if (before.type !== 'text') expect([element.width, element.height], `${id} ${before.id}`).toEqual([before.width, before.height]);
        expect(element.groupIds, `${id} ${before.id}`).toEqual(skeleton.get(before.id)!.groupIds);
        expect(element.customData, `${id} ${before.id}`).toEqual(skeleton.get(before.id)!.customData);
        // Shapes and lines keep the transferred SVG geometry; text keeps its baseline row.
        const source = skeleton.get(before.id)!;
        if (before.type === 'line') expect(absolute(element), `${id} ${before.id}`).toEqual(absolute(source));
        else if (before.type === 'text') expect(element.y, `${id} ${before.id}`).toBe(source.y);
        else if (before.type !== 'arrow') expect([element.x, element.y, element.width, element.height], `${id} ${before.id}`)
          .toEqual([source.x, source.y, source.width, source.height]);
        if (before.type === 'arrow') {
          // The SVG points survive the converter's 0.5 nudge and restore.
          expect(absolute(element), `${id} ${before.id}`).toEqual(absolute(source));
          expect(element.startBinding?.elementId, `${id} ${before.id}`).toBe(source.start?.id);
          expect(element.endBinding?.elementId, `${id} ${before.id}`).toBe(source.end?.id);
          for (const end of [source.start?.id, source.end?.id]) {
            expect(after.get(end).boundElements.some((bound: Element) => bound.id === before.id), `${id} ${end}`).toBe(true);
          }
        }
      }
    }
  }, 120000);

  it('exports restored scenes as PNG and an optional SVG at the PlantUML canvas size', async () => {
    for (const id of ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10']) {
      const transfer = pageOf(id);
      const svg = id === '08';
      const result = await page.evaluate(input => (window as any).__transferExport(input), { page: transfer, svg }) as {
        scene: { elements: Element[] }; png: string; svg?: string; checks: Record<string, unknown>;
      };
      const png = Buffer.from(result.png, 'base64');
      expect([...png.subarray(0, 8)], id).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
      expect(result.checks, id).toEqual({ rendererVersion: '0.18.1', elements: transfer.elements.length, pngBytes: png.length });
      expect(result.scene.elements.map(element => element.id), id).toEqual(transfer.elements.map(element => element.id));
      // No export padding: the image covers the transferred canvas, give or take content PlantUML draws on its edge.
      expect(Math.abs(png.readUInt32BE(16) - transfer.canvas.width), `${id} width`).toBeLessThanOrEqual(2);
      expect(Math.abs(png.readUInt32BE(20) - transfer.canvas.height), `${id} height`).toBeLessThanOrEqual(6);
      if (svg) {
        expect(result.svg).toMatch(/^<svg\b[^>]*viewBox="0 0 [1-9]\d* [1-9]\d*"/);
        expect(result.svg).toContain('Inventory');
      } else {
        expect(result.svg, id).toBeUndefined();
      }
    }
  }, 120000);

  it('fits handwritten labels inside their original solid PlantUML cards', async () => {
    const svg = readFileSync(join(FIXTURES, 'case-05.svg'), 'utf8');
    const transfer = convertPlantumlSvg(svg, { style: 'handwritten' });
    const { restored } = await load(transfer);
    for (const title of ['Ask sender to correct the address', 'Wait for the corrected address']) {
      const label = restored.find(element => element.text === title)!;
      const card = restored.find(element => element.type === 'rectangle'
        && element.groupIds.some((group: string) => label.groupIds.includes(group)))!;
      expect(label.fontFamily).toBe(5);
      expect(card.fillStyle).toBe('solid');
      expect(label.x, title).toBeGreaterThan(card.x);
      expect(label.x + label.width, title).toBeLessThan(card.x + card.width);
    }
  });

  it('keeps both arrows bound when a rounded Activity card is resized and reopened', async () => {
    await load(pageOf('05'));
    const before = await state();
    const label = before.find(element => element.text === 'Parcel scanned')!;
    const card = before.find(element => element.type === 'rectangle' && element.groupIds.includes(label.groupIds[0]))!;
    const arrows = before.filter(element => element.type === 'arrow'
      && (element.startBinding?.elementId === card.id || element.endBinding?.elementId === card.id));
    expect(arrows).toHaveLength(2);
    const view = await page.evaluate(() => (window as any).__transferView());
    const screenX = (x: number) => (x + view.scrollX) * view.zoom + view.offsetLeft;
    const screenY = (y: number) => (y + view.scrollY) * view.zoom + view.offsetTop;
    await page.mouse.click(screenX(card.x + card.width / 2), screenY(card.y + card.height / 2));
    const handleX = screenX(card.x + card.width) + 4;
    const handleY = screenY(card.y + card.height) + 4;
    await page.mouse.move(handleX, handleY);
    await page.mouse.down();
    await page.mouse.move(handleX + 35, handleY + 20, { steps: 10 });
    await page.mouse.up();
    const resized = (await state()).find(element => element.id === card.id)!;
    expect(resized.width).toBeGreaterThan(card.width + 10);
    expect(resized.height).toBeGreaterThan(card.height + 5);
    const { reopened } = await page.evaluate(() => (window as any).__transferReopen()) as { reopened: Element[] };
    const restored = reopened.find(element => element.id === card.id)!;
    expect(restored).toMatchObject({ type: 'rectangle', width: resized.width, height: resized.height, roundness: card.roundness });
    let followed = false;
    for (const arrow of arrows) {
      const now = reopened.find(element => element.id === arrow.id)!;
      for (const end of ['startBinding', 'endBinding']) {
        expect(now[end].elementId).toBe(arrow[end].elementId);
        const target = reopened.find(element => element.id === now[end].elementId)!;
        expect(target.boundElements).toContainEqual({ id: arrow.id, type: 'arrow' });
        const index = end === 'startBinding' ? 0 : -1;
        const point = absolute(now).at(index)!;
        expect(Math.abs(gap(point, target))).toBeLessThanOrEqual(6);
        const old = absolute(arrow).at(index)!;
        if (target.id === card.id && Math.hypot(point[0] - old[0], point[1] - old[1]) > 5) followed = true;
      }
    }
    expect(followed).toBe(true);
  }, 60000);

  // Drag the object in the editor, then save and reopen through the official serializer and loader.
  const cases: Array<[string, string, (elements: Element[]) => Element, Point]> = [
    ['js', 'a JS-authored review card', elements => elements.find(element => element.id === 'review')!, [45, 20]],
    ['07', 'a task card', elements => elements.find(element => element.id === 'entity:publish/shape')!, [60, 40]],
    // An element placed on the grid: its rerouted links stay bound in the editor and after reopening.
    ['placed/07', 'a task card placed by a Draw record', elements => elements.find(element => element.id === 'entity:publish/shape')!, [-60, 30]],
    ['placed/02', 'a C4 database placed by a Draw record', elements => elements.find(element => element.id === 'entity:library_loans.loan_store/bindingFrame')!, [80, 20]],
    ['08', 'a sequence participant', elements => elements.find(element => element.id === 'participant:reservation_api/head')!, [70, 0]],
    // ->> and ->x end in open marker strokes: the message line itself must be the arrow that follows.
    ['markers/sequence', 'a participant receiving ->, ->>, ->x and -\\ messages', elements => elements.find(element => element.id === 'participant:Bob/head')!, [70, 0]],
    ['09', 'an Activity step', elements => {
      const text = elements.find(element => element.text === 'Review claim')!;
      return elements.find(element => element.type === 'rectangle' && element.groupIds[0] === text.groupIds[0])!;
    }, [60, 40]],
  ];
  for (const [id, label, target, [dx, dy]] of cases) {
    it(`case ${id}: ${label} moves with the ends of its bound arrows, also after save and reopen`, async () => {
      if (id === 'js') {
        const file = await readFile(join(REPO, 'skills/locus-draw/assets/common-cases/review-build.excalidraw'), 'utf8');
        await page.evaluate(json => (window as any).__openDrawingFile(json), file);
        const arrow = (await state()).find(el => el.type === 'arrow')!;
        expect(arrow.startBinding.elementId).toBe('review');
        expect(arrow.endBinding.elementId).toBe('build');
        expect(absolute(arrow)).toEqual(absolute(JSON.parse(file).elements.find((el: Element) => el.type === 'arrow')));
        expect(arrow.endArrowhead).toBe('arrow');
      } else {
        await load(pageOf(id));
      }
      const before = await state();
      const grabbed = target(before);
      const group = grabbed.groupIds[0];
      const moved = new Set(before.filter(element => element.groupIds.includes(group)).map(element => element.id));
      const bound = before.filter(element => element.type === 'arrow'
        && (moved.has(element.startBinding?.elementId) || moved.has(element.endBinding?.elementId)));
      expect(bound.length).toBeGreaterThan(0);
      const view = await page.evaluate(() => (window as any).__transferView());
      const x = (grabbed.x + grabbed.width / 2 + view.scrollX) * view.zoom + view.offsetLeft;
      const y = (grabbed.y + grabbed.height / 2 + view.scrollY) * view.zoom + view.offsetTop;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx * view.zoom, y + dy * view.zoom, { steps: 12 });
      await page.mouse.up();
      const after = new Map((await state()).map(element => [element.id, element]));
      for (const element of before.filter(item => moved.has(item.id))) {
        expect(after.get(element.id)!.x - element.x, element.id).toBeCloseTo(dx, 6);
        expect(after.get(element.id)!.y - element.y, element.id).toBeCloseTo(dy, 6);
      }
      const drift: number[] = [];
      const beforeById = new Map(before.map(element => [element.id, element]));
      const check = (elements: Map<string, Element>) => {
        for (const arrow of bound) {
          const now = elements.get(arrow.id)!, points = absolute(now), old = absolute(arrow);
          for (const [end, index] of [['startBinding', 0], ['endBinding', points.length - 1]] as const) {
            const target = elements.get(arrow[end]?.elementId);
            expect(now[end]?.elementId, `${arrow.id} ${end}`).toBe(arrow[end]?.elementId);
            // Excalidraw re-projects both bound ends after a move; each stays on its own shape's outline,
            // or at its drawn distance from it (a ->x message stops 8 units short of the lifeline).
            expect(target!.boundElements).toContainEqual({ id: now.id, type: 'arrow' });
            const drawn = gap(old[index]!, beforeById.get(arrow[end]?.elementId)!);
            expect(gap(points[index]!, target!), `${arrow.id} ${end}`).toBeLessThanOrEqual(Math.max(6, drawn + 1.5));
            const shift = Math.hypot(points[index]![0] - old[index]![0], points[index]![1] - old[index]![1]);
            if (moved.has(arrow[end]?.elementId)) expect(shift, `${arrow.id} ${end} followed`).toBeGreaterThan(1);
            // A placed element's links are straight: Excalidraw re-aims both ends of a two-point
            // arrow, so the far end slides along its outline (the gap check above holds it there).
            else if (!(id.startsWith('placed/') && old.length === 2)) drift.push(shift);
          }
        }
      };
      check(after);
      // Ends at objects that did not move are re-projected onto their outline plus
      // the binding gap: measured at most 8.01 units in Excalidraw 0.18.1.
      expect(Math.max(0, ...drift)).toBeLessThanOrEqual(9);
      const { saved, reopened } = await page.evaluate(() => (window as any).__transferReopen()) as { saved: Element[]; reopened: Element[] };
      const reopenedById = new Map(reopened.map(element => [element.id, element]));
      check(reopenedById);
      for (const element of saved) {
        const again = reopenedById.get(element.id)!;
        expect([again.x, again.y], element.id).toEqual([element.x, element.y]);
        if (element.type === 'arrow') expect(absolute(again), element.id).toEqual(absolute(element));
      }
    }, 60000);
  }
});
