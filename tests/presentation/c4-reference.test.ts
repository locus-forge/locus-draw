import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { describe, expect, it } from 'vitest';
import {
  inspectPresentation,
  inspectSceneLayout,
  reconcilePresentation,
} from '../../src/geometry/index.js';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';
import { renderSceneHtml, toHtmlDocument } from '../../src/html/index.js';
import {
  legendElementIds,
  legendStyleDiagnostics,
  pageLegendElementId,
} from '../../src/presentation/page.js';
import { buildScene, presentation } from '../../src/scene/index.js';
import { drawingModel } from '../../src/scene/input.js';
import type { DrawSceneBuild, PresentationSnapshot } from '../../src/scene/types.js';
import { buildDrawing } from '../../src/standalone/node/build.js';
import {
  parsePlantumlSource,
  printPlantumlSource,
  toDrawing,
  validateDiagramSource,
  type DiagramSource,
} from '../../src/source/index.js';
import { apply, moveNode, snapshot } from '../geometry/helpers.js';

const cloneSnapshot = (built: DrawSceneBuild): PresentationSnapshot => structuredClone(snapshot(built));

const cyrillicQuizeSource = (): DiagramSource => validateDiagramSource({
  schemaVersion: 1,
  id: 'quize-cyrillic-person-normal',
  language: 'ru',
  profile: 'c4-reference-v1',
  title: 'Образец v2 · Архитектура (стандартный C4)',
  question: 'Как выглядят роли, цвета, границы и связи в c4-reference-v1?',
  layout: {
    mode: 'grid',
    cells: { user: [0, 0], app: [0, 1], engine: [0, 2], data: [1, 2], server: [0, 3] },
    gap: [150, 120],
  },
  areas: [
    { id: 'device', title: 'На устройстве Android (Local-first v1)', nodes: ['app', 'engine', 'data'] },
  ],
  nodes: [
    {
      id: 'user',
      kind: 'person',
      size: 'normal',
      label: 'Пользователь Android',
      technology: 'BYO-key',
      body: 'Выбирает базу знаний, читает теорию и проходит адаптивные квизы.',
    },
    {
      id: 'app',
      kind: 'container',
      label: 'Приложение :app',
      technology: 'Kotlin · Compose',
      body: 'Экраны обучения, читалка TeX без WebView, квиз и настройки.',
    },
    {
      id: 'engine',
      kind: 'container',
      label: 'Доменное ядро :engine',
      technology: 'Pure JVM · Порты',
      body: 'Валидация вопросов, отбор тем, RoundSession и локальный агент.',
    },
    {
      id: 'data',
      kind: 'store',
      label: 'Хранилище :data',
      technology: 'Room v6 · Keystore',
      body: 'Слои L1–L5: файлы, wiki-проза, кэш вопросов, прогресс и ключи.',
    },
    {
      id: 'server',
      kind: 'external',
      status: 'proposed',
      label: 'Будущий серверный шов',
      technology: 'RemoteWorkflowProvider',
      body: 'Опциональный перенос генерации за портом без переписывания :app.',
    },
  ],
  relations: [
    { id: 'r1', from: 'user', to: 'app', label: 'Учится и импортирует' },
    { id: 'r2', from: 'app', to: 'engine', label: 'Сессия и агент' },
    { id: 'r3', from: 'engine', to: 'data', kind: 'data', label: 'Читает и пишет L1–L5' },
    { id: 'r4', from: 'engine', to: 'server', label: 'Будущий адаптер', line: 'dashed' },
  ],
  page: {
    legend: {
      mode: 'declared',
      title: 'Обозначения C4',
      items: [
        { id: 'person', label: 'Пользователь (Person)', sample: { node: 'user' } },
        { id: 'container', label: 'Контейнер приложения', sample: { node: 'app' } },
        { id: 'store', label: 'Хранилище на устройстве', sample: { node: 'data' } },
        { id: 'external', label: 'Внешний / будущий шов', sample: { node: 'server' } },
        { id: 'main', label: 'Основной поток', sample: { relation: 'r1' } },
        { id: 'future', label: 'Будущий адаптер', sample: { relation: 'r4' } },
        { id: 'boundary', label: 'Граница устройства', sample: { area: 'device' } },
      ],
    },
  },
});

const fullC4ReferenceSource = (): DiagramSource => validateDiagramSource({
  schemaVersion: 1,
  id: 'c4-reference-complete-set',
  language: 'en',
  profile: 'c4-reference-v1',
  title: 'Order Fulfillment · C4 Reference',
  question: 'How do all canonical C4 entities render in c4-reference-v1?',
  layout: {
    mode: 'grid',
    cells: {
      customer: [0, 0],
      storefront: [0, 1],
      api: [0, 2],
      provider: [0, 3],
      db: [1, 1],
      worker: [1, 2],
    },
    gap: [150, 120],
  },
  areas: [
    {
      id: 'platform',
      title: 'Order Fulfillment Platform',
      subtitle: '[software system]',
      nodes: ['storefront', 'api', 'worker', 'db'],
    },
  ],
  nodes: [
    { id: 'customer', kind: 'person', label: 'Customer', technology: 'Web & Mobile', body: 'Browses the catalog and places orders.' },
    { id: 'storefront', kind: 'system', label: 'Storefront System', technology: 'Next.js', body: 'Serves product pages and checkout.' },
    { id: 'api', kind: 'container', label: 'Order API', technology: 'Node.js · HTTP', body: 'Validates carts and starts checkout.' },
    { id: 'worker', kind: 'component', label: 'Fulfillment Worker', technology: 'OrderProcessor', body: 'Dispatches paid orders and updates status.' },
    { id: 'db', kind: 'store', label: 'Orders Database', technology: 'PostgreSQL', body: 'Stores orders, line items, and ledger state.' },
    { id: 'provider', kind: 'external', label: 'Payment Provider', technology: 'REST API', body: 'Authorizes and settles card charges.' },
  ],
  relations: [
    { id: 'browse', from: 'customer', to: 'storefront', label: 'Places order', technology: 'HTTPS' },
    { id: 'checkout', from: 'storefront', to: 'api', label: 'Submits checkout', technology: 'JSON/HTTPS' },
    { id: 'charge', from: 'api', to: 'provider', label: 'Charges card', technology: 'HTTPS' },
    { id: 'enqueue', from: 'api', to: 'worker', label: 'Enqueues job', technology: 'Queue', line: 'dashed' },
    { id: 'persist', from: 'worker', to: 'db', kind: 'data', label: 'Writes state', technology: 'SQL' },
  ],
  page: {
    legend: {
      mode: 'declared',
      title: 'C4 Reference Legend',
      cardAnatomy: true,
      items: [
        { id: 'person', label: 'Person', sample: { node: 'customer' } },
        { id: 'system', label: 'Software System', sample: { node: 'storefront' } },
        { id: 'container', label: 'Container', sample: { node: 'api' } },
        { id: 'component', label: 'Component', sample: { node: 'worker' } },
        { id: 'store', label: 'Data Store', sample: { node: 'db' } },
        { id: 'external', label: 'External System', sample: { node: 'provider' } },
        { id: 'boundary', label: 'System Boundary', sample: { area: 'platform' } },
        { id: 'sync', label: 'Synchronous call', sample: { relation: 'browse' } },
        { id: 'async', label: 'Asynchronous event', sample: { relation: 'enqueue' } },
      ],
    },
  },
});

describe('c4-reference-v1 canonical Person and reference entity set', () => {
  it('centers the C4 Person silhouette above text with zero glyphTextOverlaps on normal 264px Cyrillic cards', async () => {
    const runtime = await createLayoutRuntime();
    const input = toDrawing(cyrillicQuizeSource());
    const built = buildScene(input, { runtime });
    const snap = snapshot(built);

    expect(inspectPresentation(input, snap)).toMatchObject({ valid: true, diagnostics: [] });
    const layout = inspectSceneLayout(snap);
    expect(layout.counts.glyphTextOverlaps).toBe(0);
    expect(layout.diagnostics.filter((d) => d.kind === 'glyphTextOverlaps')).toEqual([]);

    const byId = new Map(built.elements.map((el) => [el.id, el]));
    const frame = byId.get('lm:node:user:shape')!;
    const head = byId.get('lm:node:user:icon-body')!;
    const shoulders = byId.get('lm:node:user:icon-detail')!;
    const tag = byId.get('lm:node:user:tag')!;
    const name = byId.get('lm:node:user:name')!;

    expect(frame.width).toBe(264);
    expect(head).toMatchObject({ type: 'ellipse', backgroundColor: '#17375B', strokeColor: '#17375B' });
    expect(shoulders).toMatchObject({ type: 'line', backgroundColor: '#17375B', strokeColor: '#17375B' });
    expect(byId.get('lm:node:user:icon-tab')).toBeUndefined();

    // Horizontally centered on the 264px card (check both anchor and painted point extents).
    const cardCenterX = frame.x + frame.width! / 2;
    expect(Math.abs(head.x + head.width! / 2 - cardCenterX)).toBeLessThan(0.5);
    const shoulderXs = shoulders.points!.map(([px]) => shoulders.x + px);
    const shouldersCenterX = (Math.min(...shoulderXs) + Math.max(...shoulderXs)) / 2;
    expect(Math.abs(shouldersCenterX - cardCenterX)).toBeLessThan(0.5);
    expect(Math.max(...shoulderXs) - Math.min(...shoulderXs)).toBeCloseTo(30, 5);

    // Strictly above every text tier (tag and Cyrillic name) with clear vertical gap.
    const silhouetteBottom = Math.max(head.y + head.height!, shoulders.y + shoulders.height!);
    expect(tag.y).toBeGreaterThanOrEqual(silhouetteBottom + 8);
    expect(name.y).toBeGreaterThan(tag.y + tag.height!);
    expect(name.text).toBe('Пользователь Android');
    expect(tag.text).toBe('«человек»');

    // Also verifies Person works cleanly when tag is suppressed (tag: null) and for external Person.
    const noTagExternal = toDrawing(validateDiagramSource({
      schemaVersion: 1,
      id: 'person-no-tag-ext',
      language: 'ru',
      profile: 'c4-reference-v1',
      title: 'Внешний пользователь без тега',
      layout: { mode: 'auto' },
      nodes: [
        { id: 'extUser', kind: 'person', external: true, tag: null, label: 'Пользователь Android', body: 'Внешний клиент.' },
      ],
    }));
    const extBuilt = buildScene(noTagExternal, { runtime });
    expect(inspectPresentation(noTagExternal, snapshot(extBuilt))).toMatchObject({ valid: true, diagnostics: [] });
    expect(inspectSceneLayout(snapshot(extBuilt)).counts.glyphTextOverlaps).toBe(0);
    const extById = new Map(extBuilt.elements.map((el) => [el.id, el]));
    expect(extById.get('lm:node:extUser:icon-body')).toMatchObject({ backgroundColor: '#35455B' });
    expect(extById.get('lm:node:extUser:name')!.y).toBeGreaterThanOrEqual(
      extById.get('lm:node:extUser:icon-detail')!.y + extById.get('lm:node:extUser:icon-detail')!.height! + 8,
    );
  });

  it('renders all 7 canonical C4 entities and distinct Person vs Software System legend silhouettes', async () => {
    const runtime = await createLayoutRuntime();
    const input = toDrawing(fullC4ReferenceSource());
    const model = drawingModel(input);
    const built = buildScene(input, { runtime });
    const snap = snapshot(built);

    expect(legendStyleDiagnostics(model)).toEqual([]);
    expect(inspectPresentation(input, snap)).toMatchObject({ valid: true, diagnostics: [] });
    expect(inspectSceneLayout(snap).counts.glyphTextOverlaps).toBe(0);

    const byId = new Map(built.elements.map((el) => [el.id, el]));
    // Person swatch includes centered head + shoulders details; Software System is a distinct rectangle swatch.
    expect(byId.get(pageLegendElementId(model, 'person', 'sample'))).toMatchObject({
      type: 'rectangle',
      backgroundColor: '#D9E8FA',
      strokeColor: '#4B6F99',
    });
    expect(byId.get(pageLegendElementId(model, 'person', 'sample-head'))).toMatchObject({
      type: 'ellipse',
      width: 6,
      height: 6,
      backgroundColor: '#17375B',
    });
    expect(byId.get(pageLegendElementId(model, 'person', 'sample-torso'))).toMatchObject({
      type: 'line',
      width: 14,
      height: 8,
      backgroundColor: '#17375B',
    });
    expect(byId.get(pageLegendElementId(model, 'system', 'sample'))).toMatchObject({
      type: 'rectangle',
      backgroundColor: '#D9E8FA',
      strokeColor: '#4B6F99',
    });
    expect(byId.get(pageLegendElementId(model, 'system', 'sample-head'))).toBeUndefined();
    expect(byId.get(pageLegendElementId(model, 'store', 'sample-cap'))).toMatchObject({ type: 'ellipse' });
    expect(byId.get(pageLegendElementId(model, 'boundary', 'sample'))).toMatchObject({
      type: 'rectangle',
      strokeStyle: 'dashed',
    });

    // Data Store card uses the same 1.4 strokeWidth as other c4-reference-v1 cards.
    expect(byId.get('lm:node:db:card-outline')).toMatchObject({ strokeWidth: 1.4 });
    expect(byId.get('lm:node:db:card-cap')).toMatchObject({ strokeWidth: 1.4 });

    // Auto-legend keeps Person and Software System as two separate items (no deduplication collision).
    const autoInput = toDrawing(validateDiagramSource({
      schemaVersion: 1,
      id: 'c4-ref-auto-person-system',
      title: 'Person and system',
      profile: 'c4-reference-v1',
      layout: { mode: 'auto' },
      page: { legend: { mode: 'auto' } },
      nodes: [
        { id: 'u', kind: 'person', label: 'Customer', body: 'Starts checkout.' },
        { id: 's', kind: 'system', label: 'Shop', body: 'Accepts orders.' },
      ],
      relations: [{ id: 'r', from: 'u', to: 's', label: 'submits' }],
    }));
    const autoModel = drawingModel(autoInput);
    const autoBuilt = buildScene(autoInput, { runtime });
    const autoLegendLabels = autoBuilt.elements
      .filter((el) => legendElementIds(autoModel).includes(el.id) && el.id.endsWith(':label'))
      .map((el) => el.text);
    expect(autoLegendLabels).toContain('Person');
    expect(autoLegendLabels).toContain('Software System');

    // Tampering with the Person legend silhouette is refused in inspect & reconcile.
    const previous = cloneSnapshot(built);
    const tamperedHead = cloneSnapshot(built);
    tamperedHead.elements.find((el) => el.id === pageLegendElementId(model, 'person', 'sample-head'))!.width = 10;
    expect(inspectPresentation(input, tamperedHead).diagnostics).toContainEqual(
      expect.objectContaining({ code: 'LEGEND_SAMPLE_CHANGED' }),
    );
    expect(reconcilePresentation(input, previous, tamperedHead).status).toBe('refused');

    const movedTorso = cloneSnapshot(built);
    movedTorso.elements.find((el) => el.id === pageLegendElementId(model, 'person', 'sample-torso'))!.y += 4;
    expect(inspectPresentation(input, movedTorso).diagnostics).toContainEqual(
      expect.objectContaining({ code: 'PAGE_PART_POSITION_CHANGED' }),
    );
    expect(reconcilePresentation(input, previous, movedTorso).status).toBe('refused');

    // Valid node move preserves reconciliation and legend silhouette integrity.
    const moved = cloneSnapshot(built);
    moveNode(moved, 'customer', 16, 0);
    const repair = reconcilePresentation(input, previous, moved);
    expect(repair.status).toBe('repaired');
    expect(inspectPresentation(input, apply(moved, repair))).toMatchObject({ valid: true, diagnostics: [] });
  });

  it('keeps handwritten + hachure Person cards and legend silhouettes valid across inspect and reconcile', async () => {
    const runtime = await createLayoutRuntime();
    const input = toDrawing(cyrillicQuizeSource());
    const model = drawingModel(input);
    const built = buildScene(input, { runtime, style: 'handwritten', handwrittenCardFill: 'hachure' });
    const prev = cloneSnapshot(built);

    expect(inspectPresentation(input, prev)).toMatchObject({ valid: true, diagnostics: [] });
    expect(inspectSceneLayout(prev).counts.glyphTextOverlaps).toBe(0);
    expect(built.elements.find((el) => el.id === pageLegendElementId(model, 'person', 'sample'))).toMatchObject({
      fillStyle: 'hachure',
    });
    expect(built.elements.find((el) => el.id === pageLegendElementId(model, 'person', 'sample-head'))).toMatchObject({
      fillStyle: 'solid',
      backgroundColor: '#17375B',
    });

    const moved = cloneSnapshot(built);
    moveNode(moved, 'user', 20, 0);
    const repaired = reconcilePresentation(input, prev, moved);
    expect(repaired.status).toBe('repaired');
    expect(inspectPresentation(input, apply(moved, repaired))).toMatchObject({ valid: true, diagnostics: [] });
  });

  it('keeps legacy flat-rectangle Person legend snapshots backward compatible (including post-D2 store + cardAnatomy)', async () => {
    const runtime = await createLayoutRuntime();
    const input = toDrawing(fullC4ReferenceSource());
    const built = buildScene(input, { runtime });
    const flat = cloneSnapshot(built);
    const detailIds = new Set(
      flat.geometry.parts
        .filter((part) => part.role === 'legend-sample-head' || part.role === 'legend-sample-torso')
        .map((part) => part.elementId),
    );
    expect(detailIds.size).toBe(2);
    // Keep store cylinder sample-cap and cardAnatomy intact to verify post-D2 mixed-silhouette compatibility.
    expect(flat.geometry.parts.some((part) => part.role === 'legend-sample-cap')).toBe(true);
    expect(flat.geometry.parts.some((part) => part.role === 'legend-anatomy-frame')).toBe(true);
    flat.elements = flat.elements.filter((el) => !detailIds.has(el.id));
    flat.geometry.parts = flat.geometry.parts.filter((part) => !detailIds.has(part.elementId));
    for (const id of detailIds) delete flat.geometry.groupGeometry[id];

    expect(inspectPresentation(input, flat)).toMatchObject({ valid: true, diagnostics: [] });
    const movedFlat = structuredClone(flat);
    moveNode(movedFlat, 'customer', 20, 0);
    const repaired = reconcilePresentation(input, flat, movedFlat);
    expect(repaired.status).toBe('repaired');
    expect(inspectPresentation(input, apply(movedFlat, repaired))).toMatchObject({ valid: true, diagnostics: [] });
    // Post-upgrade snapshot cannot silently downgrade to flat Person legend.
    expect(reconcilePresentation(input, cloneSnapshot(built), flat).status).toBe('refused');
  });

  it('keeps non-c4-reference-v1 person templates untouched and matches shipped c4-reference-v1 and c4 PlantUML examples', async () => {
    const runtime = await createLayoutRuntime();
    for (const pumlPath of [
      '../../skills/locus-draw/assets/examples/presentation-profiles/c4-reference-v1.puml',
      '../../skills/locus-draw/assets/examples/c4.puml',
    ]) {
      const pumlText = await readFile(new URL(pumlPath, import.meta.url), 'utf8');
      const parsed = parsePlantumlSource(pumlText, { sourcePath: pumlPath });
      expect(parsed.diagnostics).toEqual([]);
      expect(validateDiagramSource(parsed.source)).toEqual(parsed.source);
      expect(parsePlantumlSource(printPlantumlSource(parsed.source)).source).toEqual(parsed.source);

      const input = toDrawing(parsed.source);
      const built = buildScene(input, { runtime });
      expect(inspectPresentation(input, snapshot(built))).toMatchObject({ valid: true, diagnostics: [] });
      expect(inspectSceneLayout(snapshot(built)).counts.glyphTextOverlaps).toBe(0);
    }

    // Shipped Excalidraw scenes (declarative c4-reference-v1 & JS Scene c4-context) render cleanly to HTML/SVG with filled closed polygons.
    for (const scenePath of [
      '../../skills/locus-draw/assets/examples/presentation-profiles/c4-reference-v1.excalidraw',
      '../../skills/locus-draw/assets/types/c4-context/draw-code.excalidraw',
    ]) {
      const shippedScene = JSON.parse(await readFile(new URL(scenePath, import.meta.url), 'utf8'));
      const html = renderSceneHtml(
        { toSnapshot: () => shippedScene } as Parameters<typeof renderSceneHtml>[0],
        { title: 'C4 Reference', theme: 'editorial', autoBindings: false },
      );
      expect(html.diagnostics).toEqual([]);
      const doc = toHtmlDocument(html.artifact);
      expect(doc).toContain('<svg');
      expect(html.artifact.pages[0].svg).toMatch(/<path[^>]*Z"[^>]*fill="(?!none)[^"]+"/);
    }

    // Ensure editorial-v2 / c4-modern-v2 person layout did not shift.
    const edInput = toDrawing(validateDiagramSource({
      schemaVersion: 1,
      id: 'ed2-person',
      title: 'Editorial person',
      profile: 'editorial-v2',
      layout: { mode: 'auto' },
      nodes: [{ id: 'p', kind: 'person', label: 'Reviewer', body: 'Checks work.' }],
    }));
    const edTemplate = presentation.modelCardTemplate({ ...edInput, presentationProfile: edInput.profile });
    expect(edTemplate.person.glyphSize).toBe(24);
  });

  const chromiumPath = process.env.CHROMIUM_PATH ?? chromium.executablePath();
  it.skipIf(!existsSync(chromiumPath))('exports Cyrillic normal-width Person and full C4 reference set cleanly via Chromium restore and HTML/SVG', async () => {
    const ruResult = await buildDrawing(cyrillicQuizeSource(), { chromiumPath, style: 'default' });
    expect(ruResult.checks.officialScene).toBe(true);
    expect(ruResult.checks.officialRestore).toBe(true);
    expect(ruResult.checks.pngBytes).toBeGreaterThan(1000);
    expect(ruResult.diagnostics.filter((d: { code: string }) =>
      ['GLYPH_TEXT_OVERLAP', 'TEXT_WIDTH_OVERFLOW', 'PAGE_PART_POSITION_CHANGED', 'LEGEND_SAMPLE_COLLISION'].includes(d.code),
    )).toEqual([]);

    const ruHtml = renderSceneHtml(
      { toSnapshot: () => ruResult.scene } as Parameters<typeof renderSceneHtml>[0],
      { title: 'Quize C4', theme: 'editorial', autoBindings: false },
    );
    expect(ruHtml.diagnostics).toEqual([]);

    const enResult = await buildDrawing(fullC4ReferenceSource(), { chromiumPath, style: 'default' });
    expect(enResult.checks.officialScene).toBe(true);
    expect(enResult.checks.officialRestore).toBe(true);
    expect(enResult.checks.pngBytes).toBeGreaterThan(1000);
    expect(enResult.diagnostics.filter((d: { code: string }) =>
      ['GLYPH_TEXT_OVERLAP', 'TEXT_WIDTH_OVERFLOW', 'PAGE_PART_POSITION_CHANGED', 'LEGEND_SAMPLE_COLLISION'].includes(d.code),
    )).toEqual([]);
  }, 60000);
});
