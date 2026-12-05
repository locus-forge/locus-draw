import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { describe, expect, it } from 'vitest';
import { inspectPresentation, reconcilePresentation } from '../../src/geometry/index.js';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';
import {
  legendElementIds,
  legendStyleDiagnostics,
  matchesLegendSilhouette,
  pageLegendElementId,
} from '../../src/presentation/page.js';
import { buildScene } from '../../src/scene/index.js';
import { drawingModel } from '../../src/scene/input.js';
import { buildDrawing } from '../../src/standalone/node/build.js';
import {
  parsePlantumlSource,
  printPlantumlSource,
  toDrawing,
  validateDiagramSource,
  type DiagramSource,
} from '../../src/source/index.js';
import { snapshot } from '../geometry/helpers.js';

describe('legend silhouettes, optional card anatomy, and C4 localization', () => {
  it('draws real matching silhouettes for store, decision, artifact/document, and dashed nodes', async () => {
    const runtime = await createLayoutRuntime();

    const c4Input = toDrawing(validateDiagramSource({
      schemaVersion: 1,
      id: 'silhouettes-c4',
      title: 'Standard C4 silhouettes',
      profile: 'c4-reference-v1',
      layout: { mode: 'auto' },
      page: {
        legend: {
          mode: 'declared',
          items: [
            { id: 'store-item', label: 'Database store', sample: { node: 'db' } },
            { id: 'ext-item', label: 'External service', sample: { node: 'ext' } },
          ],
        },
      },
      nodes: [
        { id: 'db', kind: 'store', label: 'Ledger DB', technology: 'Postgres', body: 'Stores records.' },
        { id: 'ext', kind: 'external', status: 'proposed', label: 'Billing API', body: 'External provider.' },
      ],
      relations: [{ id: 'r1', from: 'ext', to: 'db', kind: 'data', label: 'writes' }],
    }));

    const c4Built = buildScene(c4Input, { runtime });
    const c4Model = drawingModel(c4Input);
    expect(inspectPresentation(c4Input, snapshot(c4Built))).toMatchObject({ valid: true, diagnostics: [] });

    const storeSample = c4Built.elements.find((el) => el.id === pageLegendElementId(c4Model, 'store-item', 'sample'));
    const storeCap = c4Built.elements.find((el) => el.id === pageLegendElementId(c4Model, 'store-item', 'sample-cap'));
    const extSample = c4Built.elements.find((el) => el.id === pageLegendElementId(c4Model, 'ext-item', 'sample'));
    expect(storeSample).toMatchObject({ type: 'line' });
    expect(storeCap).toMatchObject({ type: 'ellipse', width: 34, height: 6 });
    expect(extSample).toMatchObject({ type: 'rectangle', strokeStyle: 'dashed' });

    const v5Input = toDrawing(validateDiagramSource({
      schemaVersion: 1,
      id: 'silhouettes-v5',
      title: 'Pipeline silhouettes',
      profile: 'editorial-v5',
      layout: { mode: 'auto' },
      page: {
        legend: {
          mode: 'declared',
          items: [
            { id: 'check', label: 'Decision gate', sample: { node: 'gate' } },
            { id: 'artifact', label: 'Plain artifact card', sample: { node: 'rawArtifact' } },
            { id: 'doc', label: 'Explicit document shape', sample: { node: 'specDoc' } },
          ],
        },
      },
      nodes: [
        { id: 'gate', kind: 'decision', label: 'Schema valid?', body: 'Checks inputs.' },
        { id: 'rawArtifact', kind: 'artifact', label: 'Compiled Bundle', body: 'Default editorial-v5 artifact is unfolded.' },
        { id: 'specDoc', kind: 'artifact', shape: 'document', label: 'Release Notes', body: 'Explicit document dog-ear.' },
      ],
      relations: [
        { id: 'r1', from: 'rawArtifact', to: 'gate', kind: 'flow' },
        { id: 'r2', from: 'gate', to: 'specDoc', kind: 'data' },
      ],
    }));

    const v5Built = buildScene(v5Input, { runtime });
    const v5Model = drawingModel(v5Input);
    expect(inspectPresentation(v5Input, snapshot(v5Built))).toMatchObject({ valid: true, diagnostics: [] });
    expect(v5Built.elements.find((el) => el.id === pageLegendElementId(v5Model, 'check', 'sample'))).toMatchObject({
      type: 'line',
      points: expect.arrayContaining([[0, 0]]),
    });
    expect(v5Built.elements.find((el) => el.id === pageLegendElementId(v5Model, 'check', 'sample'))?.points).toHaveLength(7);

    // editorial-v5 keeps default artifact cards & legend swatches unfolded while shape:"document" renders folded + sample-fold.
    expect(v5Built.elements.find((el) => el.id === 'lm:node:rawArtifact:card-fold')).toBeUndefined();
    expect(v5Built.elements.find((el) => el.id === pageLegendElementId(v5Model, 'artifact', 'sample'))).toMatchObject({ type: 'rectangle' });
    expect(v5Built.elements.find((el) => el.id === pageLegendElementId(v5Model, 'artifact', 'sample-fold'))).toBeUndefined();
    expect(v5Built.elements.find((el) => el.id === pageLegendElementId(v5Model, 'doc', 'sample'))).toMatchObject({ type: 'line' });
    expect(v5Built.elements.find((el) => el.id === pageLegendElementId(v5Model, 'doc', 'sample-fold'))).toMatchObject({ type: 'line', width: 6, height: 6 });

    // editorial-v4 retains legacy folded corner compatibility for kind:"artifact".
    const v4Input = toDrawing(validateDiagramSource({
      schemaVersion: 1,
      id: 'silhouettes-v4',
      title: 'Legacy v4 document artifact',
      profile: 'editorial-v4',
      layout: { mode: 'auto' },
      nodes: [{ id: 'doc', kind: 'artifact', label: 'Legacy artifact', body: 'Retains dog-ear in v4.' }],
    }));
    const v4Built = buildScene(v4Input, { runtime });
    const v4Model = drawingModel(v4Input);
    expect(v4Built.elements.find((el) => el.id === 'lm:node:doc:card-fold')).toBeDefined();
    expect(v4Built.elements.find((el) => el.id === pageLegendElementId(v4Model, 'node-1', 'sample-fold'))).toMatchObject({ type: 'line', width: 6, height: 6 });
  });

  it('distinguishes silhouettes in sampleTreatment without emitting false LEGEND_STYLE_COLLISION', async () => {
    const runtime = await createLayoutRuntime();
    const source: DiagramSource = {
      schemaVersion: 1,
      id: 'silhouette-distinct',
      title: 'Distinct artifact shapes',
      profile: 'editorial-v5',
      layout: { mode: 'auto' },
      page: {
        legend: {
          mode: 'declared',
          items: [
            { id: 'rect-artifact', label: 'Artifact card', sample: { node: 'rawArtifact' } },
            { id: 'doc-artifact', label: 'Document shape', sample: { node: 'docArtifact' } },
          ],
        },
      },
      nodes: [
        { id: 'rawArtifact', kind: 'artifact', label: 'Artifact Card', body: 'Unfolded rectangle.' },
        { id: 'docArtifact', kind: 'artifact', shape: 'document', label: 'Document Card', body: 'Folded corner document.' },
      ],
    };

    const input = toDrawing(source);
    const model = drawingModel(input);
    expect(legendStyleDiagnostics(model).filter((d) => d.code === 'LEGEND_STYLE_COLLISION')).toEqual([]);

    const autoInput = toDrawing({ ...source, id: 'silhouette-distinct-auto', page: { legend: { mode: 'auto' } } });
    const autoBuilt = buildScene(autoInput, { runtime });
    expect(inspectPresentation(autoInput, snapshot(autoBuilt))).toMatchObject({ valid: true, diagnostics: [] });
    const autoModel = drawingModel(autoInput);
    const labels = autoBuilt.elements.filter((el) => legendElementIds(autoModel).includes(el.id) && el.id.endsWith(':label'));
    expect(labels).toHaveLength(2);
  });

  it('detects legend silhouette, detail position, hatched owner cap, and cardAnatomy frame tampering', async () => {
    const runtime = await createLayoutRuntime();
    const gridSource = validateDiagramSource({
      schemaVersion: 1,
      id: 'tamper-grid',
      title: 'Tamper protection',
      profile: 'editorial-v5',
      layout: {
        mode: 'grid',
        cells: {
          gate: [0, 0],
          store: [0, 1],
          doc: [0, 2],
        },
      },
      page: {
        legend: {
          mode: 'declared',
          cardAnatomy: true,
          items: [
            { id: 'gateItem', label: 'Decision', sample: { node: 'gate' } },
            { id: 'storeItem', label: 'Store', sample: { node: 'store' } },
            { id: 'docItem', label: 'Document', sample: { node: 'doc' } },
          ],
        },
      },
      nodes: [
        { id: 'gate', kind: 'decision', label: 'Approve?', body: 'Decision branch.' },
        { id: 'store', kind: 'store', label: 'Cache', body: 'Cylinder store.' },
        { id: 'doc', kind: 'artifact', shape: 'document', label: 'Report', body: 'Folded doc.' },
      ],
    });

    const input = toDrawing(gridSource);
    const model = drawingModel(input);
    const built = buildScene(input, { runtime });
    const previous = snapshot(built);

    // 1. Mutate hexagon points -> LEGEND_SAMPLE_CHANGED
    const hexTampered = snapshot(built);
    const hexEl = hexTampered.elements.find((el) => el.id === pageLegendElementId(model, 'gateItem', 'sample'))!;
    hexEl.points![2] = [30, 11];
    expect(matchesLegendSilhouette(hexEl, { type: 'line', width: 34, height: 22, points: [[0, 0]] })).toBe(false);
    expect(inspectPresentation(input, hexTampered).diagnostics).toContainEqual(
      expect.objectContaining({ code: 'LEGEND_SAMPLE_CHANGED' }),
    );
    expect(reconcilePresentation(input, previous, hexTampered)).toMatchObject({
      status: 'refused',
      diagnostics: expect.arrayContaining([expect.objectContaining({ code: 'LEGEND_SAMPLE_CHANGED' })]),
    });

    // 2. Move sample-cap independently -> PAGE_PART_POSITION_CHANGED
    const movedCap = snapshot(built);
    const capEl = movedCap.elements.find((el) => el.id === pageLegendElementId(model, 'storeItem', 'sample-cap'))!;
    capEl.y += 8;
    expect(inspectPresentation(input, movedCap).diagnostics).toContainEqual(
      expect.objectContaining({ code: 'PAGE_PART_POSITION_CHANGED' }),
    );
    expect(reconcilePresentation(input, previous, movedCap)).toMatchObject({ status: 'refused' });

    // 3. Tamper sample-fold points -> LEGEND_SAMPLE_CHANGED
    const foldTampered = snapshot(built);
    const foldEl = foldTampered.elements.find((el) => el.id === pageLegendElementId(model, 'docItem', 'sample-fold'))!;
    foldEl.points![0] = [2, 0];
    expect(inspectPresentation(input, foldTampered).diagnostics).toContainEqual(
      expect.objectContaining({ code: 'LEGEND_SAMPLE_CHANGED' }),
    );

    // 4. Tamper cardAnatomy frame paint -> LEGEND_SAMPLE_CHANGED in both inspect & reconcile
    const frameTampered = snapshot(built);
    const frameEl = frameTampered.elements.find((el) => el.id === pageLegendElementId(model, 'anatomy', 'frame'))!;
    frameEl.backgroundColor = '#FF0000';
    expect(inspectPresentation(input, frameTampered).diagnostics).toContainEqual(
      expect.objectContaining({ code: 'LEGEND_SAMPLE_CHANGED' }),
    );
    expect(reconcilePresentation(input, previous, frameTampered)).toMatchObject({
      status: 'refused',
      diagnostics: expect.arrayContaining([expect.objectContaining({ code: 'LEGEND_SAMPLE_CHANGED' })]),
    });

    // 5. Mutate hatched role-card owner's card-cap -> LEGEND_OWNER_STYLE_CHANGED
    const hatchInput = toDrawing(validateDiagramSource({
      schemaVersion: 1,
      id: 'tamper-hatch-cap',
      title: 'Hatched store',
      profile: 'c4-modern-v1',
      layout: { mode: 'auto' },
      nodes: [{ id: 'db', kind: 'store', label: 'Primary DB', technology: 'Postgres', body: 'Stores entities.' }],
    }));
    const hatchModel = drawingModel(hatchInput);
    const hatchBuilt = buildScene(hatchInput, { runtime, style: 'handwritten', handwrittenCardFill: 'hachure' });
    const hatchPrev = snapshot(hatchBuilt);
    const hatchCapTamper = snapshot(hatchBuilt);
    const ownerCap = hatchCapTamper.elements.find((el) => el.id === 'lm:node:db:card-cap')!;
    ownerCap.backgroundColor = '#000000';
    expect(inspectPresentation(hatchInput, hatchCapTamper).diagnostics).toContainEqual(
      expect.objectContaining({ code: 'LEGEND_OWNER_STYLE_CHANGED' }),
    );
    expect(reconcilePresentation(hatchInput, hatchPrev, hatchCapTamper)).toMatchObject({
      status: 'refused',
      diagnostics: expect.arrayContaining([expect.objectContaining({ code: 'LEGEND_OWNER_STYLE_CHANGED' })]),
    });
    expect(hatchBuilt.elements.find((el) => el.id === pageLegendElementId(hatchModel, 'node-1', 'sample-cap'))?.fillStyle).toBe('hachure');
  });

  it('renders optional page.legend.cardAnatomy across languages, layouts, styles, and PlantUML round-trip', async () => {
    const runtime = await createLayoutRuntime();

    const makeSource = (
      overrides: Partial<DiagramSource> & {
        legend?: NonNullable<DiagramSource['page']>['legend'];
      },
    ): DiagramSource => validateDiagramSource({
      schemaVersion: 1,
      id: overrides.id ?? 'anatomy-case',
      title: 'Anatomy verification',
      profile: overrides.profile ?? 'editorial-v5',
      language: overrides.language ?? 'en',
      layout: overrides.layout ?? { mode: 'auto' },
      page: {
        legend: overrides.legend ?? { mode: 'auto', cardAnatomy: true },
      },
      nodes: [
        { id: 'a', kind: 'component', label: 'Core worker', technology: 'Node.js', body: 'Processes incoming jobs.' },
        { id: 'b', kind: 'external', status: 'proposed', label: 'Future webhook', body: 'Optional external sink.' },
      ],
      relations: [{ id: 'r1', from: 'a', to: 'b', kind: 'call', label: 'notifies' }],
    });

    for (const variant of [
      { id: 'auto-en-hand', language: 'en' as const, layout: { mode: 'auto' as const }, style: 'handwritten' as const, position: 'bottom' as const, expectedHeading: 'Card anatomy' },
      { id: 'grid-ru-bottom-right', language: 'ru' as const, layout: { mode: 'grid' as const, cells: { a: [0, 0], b: [0, 1] } as Record<string, [number, number]> }, style: 'default' as const, position: 'bottom-right' as const, expectedHeading: 'Структура карточки' },
      { id: 'explicit-en', language: 'en' as const, layout: { mode: 'explicit' as const, positions: { a: { x: 0, y: 0 }, b: { x: 420, y: 0 } } }, style: 'default' as const, position: 'bottom' as const, expectedHeading: 'Card anatomy' },
    ]) {
      const input = toDrawing(makeSource({
        id: variant.id,
        language: variant.language,
        layout: variant.layout,
        legend: { mode: 'auto', position: variant.position, cardAnatomy: true },
      }));
      const model = drawingModel(input);
      const built = buildScene(input, { runtime, style: variant.style });
      expect(inspectPresentation(input, snapshot(built))).toMatchObject({ valid: true, diagnostics: [] });

      const heading = built.elements.find((el) => el.id === pageLegendElementId(model, 'anatomy', 'heading'));
      const frame = built.elements.find((el) => el.id === pageLegendElementId(model, 'anatomy', 'frame'));
      const slot0 = built.elements.find((el) => el.id === pageLegendElementId(model, 'anatomy', 'slot-0'));
      const slot1 = built.elements.find((el) => el.id === pageLegendElementId(model, 'anatomy', 'slot-1'));
      const slot2 = built.elements.find((el) => el.id === pageLegendElementId(model, 'anatomy', 'slot-2'));
      const note = built.elements.find((el) => el.id === pageLegendElementId(model, 'anatomy', 'note'));
      expect(heading?.originalText).toBe(variant.expectedHeading);
      expect(frame).toMatchObject({ type: 'rectangle' });
      expect(slot0).toBeDefined();
      expect(slot1).toBeDefined();
      expect(slot2).toBeDefined();
      expect(note).toBeDefined();
    }

    // cardAnatomy: false omits all anatomy elements.
    const disabledInput = toDrawing(makeSource({
      id: 'anatomy-disabled',
      legend: { mode: 'auto', cardAnatomy: false },
    }));
    const disabledBuilt = buildScene(disabledInput, { runtime });
    const disabledModel = drawingModel(disabledInput);
    expect(inspectPresentation(disabledInput, snapshot(disabledBuilt))).toMatchObject({ valid: true, diagnostics: [] });
    expect(legendElementIds(disabledModel).some((id) => id.includes(':anatomy:'))).toBe(false);
    expect(disabledBuilt.elements.some((el) => el.id.includes(':anatomy:'))).toBe(false);

    // Custom cardAnatomy object renders verbatim fields and refuses in printPlantumlSource.
    const customSource = makeSource({
      id: 'anatomy-custom',
      legend: {
        mode: 'auto',
        cardAnatomy: { title: 'Anatomy key', slots: ['Card Title', '[Kind]', 'Purpose text'], note: 'Dashed outline = planned' },
      },
    });
    const customInput = toDrawing(customSource);
    const customModel = drawingModel(customInput);
    const customBuilt = buildScene(customInput, { runtime });
    expect(inspectPresentation(customInput, snapshot(customBuilt))).toMatchObject({ valid: true, diagnostics: [] });
    expect(customBuilt.elements.find((el) => el.id === pageLegendElementId(customModel, 'anatomy', 'heading'))?.originalText).toBe('Anatomy key');
    expect(customBuilt.elements.find((el) => el.id === pageLegendElementId(customModel, 'anatomy', 'slot-1'))?.originalText).toBe('[Kind]');
    expect(customBuilt.elements.find((el) => el.id === pageLegendElementId(customModel, 'anatomy', 'note'))?.originalText).toBe('Dashed outline = planned');
    expect(() => printPlantumlSource(customSource)).toThrow();
    try {
      printPlantumlSource(customSource);
    } catch (error) {
      expect((error as { diagnostics?: { code: string }[] }).diagnostics).toContainEqual(
        expect.objectContaining({ code: 'TEXT_NOT_REPRESENTABLE' }),
      );
    }

    // PlantUML boolean $cardAnatomy round-trip.
    const puml = `@startuml anatomy-puml
!include <C4/C4_Container>
!include artifacts/locus-map.puml
LM_Profile("editorial-v5")
LM_Language(ru)
LM_Legend("Ключ", "bottom-right", $mode="auto", $cardAnatomy="true")
title Архитектура с ключом карточки
Container(app, "Приложение", "Kotlin", "Основной UI")
@enduml`;
    const parsed = parsePlantumlSource(puml);
    expect(parsed.source.page?.legend).toMatchObject({ mode: 'auto', title: 'Ключ', position: 'bottom-right', cardAnatomy: true });
    const printed = printPlantumlSource(parsed.source);
    expect(printed).toContain('$cardAnatomy="true"');
    expect(parsePlantumlSource(printed).source.page?.legend).toMatchObject({
      mode: 'auto',
      title: 'Ключ',
      position: 'bottom-right',
      cardAnatomy: true,
    });
  });

  it('localizes C4 stereotypes in Russian c4-reference-v1 and c4-modern-v2 while keeping English defaults intact', async () => {
    const runtime = await createLayoutRuntime();

    const ruRef = validateDiagramSource({
      schemaVersion: 1,
      id: 'ru-c4-ref',
      title: 'Стандартный C4 на русском',
      profile: 'c4-reference-v1',
      language: 'ru',
      layout: { mode: 'auto' },
      page: { legend: { mode: 'auto', cardAnatomy: true } },
      nodes: [
        { id: 'u', kind: 'person', label: 'Ученик', body: 'Проходит тесты.' },
        { id: 'eu', kind: 'person', external: true, label: 'Гость', body: 'Внешний пользователь.' },
        { id: 'sys', kind: 'system', label: 'Платформа', body: 'Внутренняя система.' },
        { id: 'esys', kind: 'system', external: true, label: 'OpenRouter', body: 'Внешний провайдер LLM.' },
        { id: 'api', kind: 'container', label: 'API шлюз', technology: 'Kotlin', body: 'Маршрутизация.' },
        { id: 'mod', kind: 'component', label: 'Валидатор', body: 'Проверка схем.' },
        { id: 'db', kind: 'store', label: 'Хранилище', technology: 'Room', body: 'База SQLite.' },
      ],
    });

    const ruInput = toDrawing(ruRef);
    expect(ruInput.nodes.map((n) => [n.id, n.technical?.tag, n.technical?.type])).toEqual([
      ['u', '«человек»', 'Person'],
      ['eu', '«внешний человек»', 'Person'],
      ['sys', '«программная система»', 'Software System'],
      ['esys', '«внешняя система»', 'Software System'],
      ['api', '«контейнер»', 'Container'],
      ['mod', '«компонент»', 'Component'],
      ['db', '«хранилище данных»', 'Data Store'],
    ]);

    const ruBuilt = buildScene(ruInput, { runtime });
    expect(inspectPresentation(ruInput, snapshot(ruBuilt))).toMatchObject({ valid: true, diagnostics: [] });
    // Standard 264px c4-reference-v1 cards accommodate all Russian stereotype tags without CARD_TEXT_OVERFLOW.
    expect(ruBuilt.elements.find((el) => el.id === 'lm:node:eu:shape')?.width).toBe(264);

    // English and omitted language preserve lowercase English stereotypes.
    const enInput = toDrawing(validateDiagramSource({
      schemaVersion: 1,
      id: 'en-c4-ref',
      title: 'Standard C4 in English',
      profile: 'c4-reference-v1',
      layout: { mode: 'auto' },
      nodes: [
        { id: 'u', kind: 'person', label: 'Learner' },
        { id: 'esys', kind: 'external', label: 'Provider' },
        { id: 'db', kind: 'store', label: 'Store' },
      ],
    }));
    expect(enInput.nodes.map((n) => n.technical?.tag)).toEqual(['«person»', '«software system»', '«data store»']);

    // c4-modern-v2 in Russian renders localized [Role] metadata headers cleanly.
    const ruModern = toDrawing(validateDiagramSource({
      schemaVersion: 1,
      id: 'ru-c4-modern',
      title: 'Современный C4 на русском',
      profile: 'c4-modern-v2',
      language: 'ru',
      layout: { mode: 'auto' },
      nodes: [
        { id: 'u', kind: 'person', label: 'Ученик' },
        { id: 'eu', kind: 'person', external: true, label: 'Гость' },
        { id: 'db', kind: 'store', label: 'База', technology: 'SQLite' },
        { id: 'd', kind: 'decision', label: 'В сети?' },
      ],
    }));
    const modernBuilt = buildScene(ruModern, { runtime });
    expect(inspectPresentation(ruModern, snapshot(modernBuilt))).toMatchObject({ valid: true, diagnostics: [] });
    expect(modernBuilt.elements.find((el) => el.id === 'lm:node:u:type')?.originalText).toBe('Человек');
    expect(modernBuilt.elements.find((el) => el.id === 'lm:node:eu:type')?.originalText).toBe('Внешний участник · Человек');
    expect(modernBuilt.elements.find((el) => el.id === 'lm:node:db:type')?.originalText).toBe('Хранилище данных: SQLite');
    expect(modernBuilt.elements.find((el) => el.id === 'lm:node:d:type')?.originalText).toBe('Решение');
  });

  const chromiumPath = process.env.CHROMIUM_PATH ?? chromium.executablePath();
  it.skipIf(!existsSync(chromiumPath))('exports Russian task-card-v1 and c4-reference-v1 with cardAnatomy via Chromium restore cleanly', async () => {
    const taskBoard = validateDiagramSource({
      schemaVersion: 1,
      id: 'ru-task-chromium',
      title: 'Компактные задачи с анатомией',
      profile: 'task-card-v1',
      language: 'ru',
      layout: {
        mode: 'grid',
        cells: { t1: [0, 0], t2: [0, 1] },
      },
      page: {
        legend: { mode: 'auto', cardAnatomy: true },
      },
      nodes: [
        { id: 't1', kind: 'component', size: 'compact', tone: 'caution', tag: 'T-240', technology: 'doing', label: 'Зачёт раунда ровно один раз', body: 'Исключает повторный зачёт.' },
        { id: 't2', kind: 'component', size: 'compact', tone: 'positive', status: 'proposed', tag: 'T-264', technology: 'planned', label: 'Корпус оснований по Markdown', body: 'Набор контрпримеров.' },
      ],
    });
    const taskResult = await buildDrawing(taskBoard, { chromiumPath, style: 'default' });
    expect(taskResult.checks.officialRestore).toBe(true);
    expect(taskResult.checks.pngBytes).toBeGreaterThan(1000);
    expect(taskResult.diagnostics.filter((d: { code: string }) =>
      d.code === 'PAGE_PART_POSITION_CHANGED' || d.code === 'TEXT_WIDTH_OVERFLOW')).toEqual([]);

    const c4Ru = validateDiagramSource({
      schemaVersion: 1,
      id: 'ru-c4-chromium',
      title: 'Стандартный C4 с анатомией',
      profile: 'c4-reference-v1',
      language: 'ru',
      layout: { mode: 'auto' },
      page: {
        legend: { mode: 'auto', cardAnatomy: true },
      },
      nodes: [
        { id: 'u', kind: 'person', label: 'Пользователь', body: 'Выбирает тему.' },
        { id: 'db', kind: 'store', label: 'Хранилище', technology: 'SQLite', body: 'Локальные данные.' },
        { id: 'ext', kind: 'external', status: 'proposed', label: 'Внешний провайдер', body: 'Опциональный адаптер.' },
      ],
      relations: [
        { id: 'r1', from: 'u', to: 'db', kind: 'data', label: 'читает' },
        { id: 'r2', from: 'db', to: 'ext', kind: 'dependency', label: 'опционально' },
      ],
    });
    const c4Result = await buildDrawing(c4Ru, { chromiumPath, style: 'default' });
    expect(c4Result.checks.officialRestore).toBe(true);
    expect(c4Result.checks.pngBytes).toBeGreaterThan(1000);
    expect(c4Result.diagnostics.filter((d: { code: string }) =>
      d.code === 'PAGE_PART_POSITION_CHANGED' || d.code === 'TEXT_WIDTH_OVERFLOW')).toEqual([]);
  }, 60000);
});
