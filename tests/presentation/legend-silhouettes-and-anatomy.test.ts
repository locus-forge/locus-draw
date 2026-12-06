import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { describe, expect, it } from 'vitest';
import { inspectPresentation, reconcilePresentation } from '../../src/geometry/index.js';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';
import { renderSceneHtml } from '../../src/html/index.js';
import { cascadiaTextWidth } from '../../src/presentation/cards/text.js';
import {
  legendElementIds,
  legendStyleDiagnostics,
  matchesLegendSilhouette,
  pageLegendElementId,
} from '../../src/presentation/page.js';
import { buildScene } from '../../src/scene/index.js';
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

function minPointToSegmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const abx = bx - ax, aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  const cx = ax + t * abx, cy = ay + t * aby;
  return Math.hypot(px - cx, py - cy);
}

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
    const docPrimary = v5Built.elements.find((el) => el.id === pageLegendElementId(v5Model, 'doc', 'sample'))!;
    const docFold = v5Built.elements.find((el) => el.id === pageLegendElementId(v5Model, 'doc', 'sample-fold'))!;
    expect(docPrimary).toMatchObject({ type: 'line' });
    expect(docFold).toMatchObject({ type: 'line', width: 5, height: 5 });

    // Inset fold keeps >= 2px clearance from every document outer boundary segment (prevents PAGE_PART_HIDDEN).
    const docPts = docPrimary.points!.map(([px, py]) => [docPrimary.x + px, docPrimary.y + py] as const);
    const foldPts = docFold.points!.map(([px, py]) => [docFold.x + px, docFold.y + py] as const);
    for (const [fx, fy] of foldPts) {
      for (let i = 0; i < docPts.length - 1; i += 1) {
        const [ax, ay] = docPts[i], [bx, by] = docPts[i + 1];
        expect(minPointToSegmentDistance(fx, fy, ax, ay, bx, by)).toBeGreaterThanOrEqual(2);
      }
    }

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
    expect(v4Built.elements.find((el) => el.id === pageLegendElementId(v4Model, 'node-1', 'sample-fold'))).toMatchObject({ type: 'line', width: 5, height: 5 });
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
    const previous = cloneSnapshot(built);

    // 1. Mutate hexagon points -> LEGEND_SAMPLE_CHANGED
    const hexTampered = cloneSnapshot(built);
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

    // 2. Move sample-cap independently -> PAGE_PART_POSITION_CHANGED in both inspect & reconcile
    const movedCap = cloneSnapshot(built);
    const capEl = movedCap.elements.find((el) => el.id === pageLegendElementId(model, 'storeItem', 'sample-cap'))!;
    capEl.y += 8;
    expect(inspectPresentation(input, movedCap).diagnostics).toContainEqual(
      expect.objectContaining({ code: 'PAGE_PART_POSITION_CHANGED' }),
    );
    expect(reconcilePresentation(input, previous, movedCap)).toMatchObject({
      status: 'refused',
      diagnostics: expect.arrayContaining([expect.objectContaining({ code: 'PAGE_PART_POSITION_CHANGED' })]),
    });

    // 3. Tamper sample-fold points -> LEGEND_SAMPLE_CHANGED
    const foldTampered = cloneSnapshot(built);
    const foldEl = foldTampered.elements.find((el) => el.id === pageLegendElementId(model, 'docItem', 'sample-fold'))!;
    foldEl.points![0] = [2, 0];
    expect(inspectPresentation(input, foldTampered).diagnostics).toContainEqual(
      expect.objectContaining({ code: 'LEGEND_SAMPLE_CHANGED' }),
    );

    // 4. Tamper cardAnatomy frame paint -> LEGEND_SAMPLE_CHANGED in both inspect & reconcile
    const frameTampered = cloneSnapshot(built);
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
    const hatchPrev = cloneSnapshot(hatchBuilt);
    const hatchCapTamper = cloneSnapshot(hatchBuilt);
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

    // 6. Hatched c4-reference-v1 store legend retains cardHatches during reconcilePresentation on valid node move.
    const c4HatchInput = toDrawing(validateDiagramSource({
      schemaVersion: 1,
      id: 'c4-ref-hatch-move',
      title: 'Hatched C4 reference store move',
      profile: 'c4-reference-v1',
      layout: { mode: 'auto' },
      page: { legend: { mode: 'auto' } },
      nodes: [
        { id: 'app', kind: 'container', label: 'App', technology: 'Kotlin', body: 'UI layer.' },
        { id: 'db', kind: 'store', label: 'Primary DB', technology: 'SQLite', body: 'Local store.' },
      ],
      relations: [{ id: 'r1', from: 'app', to: 'db', kind: 'data', label: 'reads' }],
    }));
    const c4HatchBuilt = buildScene(c4HatchInput, { runtime, style: 'handwritten', handwrittenCardFill: 'hachure' });
    const c4HatchPrev = cloneSnapshot(c4HatchBuilt);
    const c4HatchMoved = cloneSnapshot(c4HatchBuilt);
    moveNode(c4HatchMoved, 'app', 24, 0);
    const c4Repair = reconcilePresentation(c4HatchInput, c4HatchPrev, c4HatchMoved);
    expect(c4Repair.status).toBe('repaired');
    const c4After = apply(c4HatchMoved, c4Repair);
    expect(inspectPresentation(c4HatchInput, c4After)).toMatchObject({ valid: true, diagnostics: [] });

    // Stripping hachure fillStyle from a c4-reference-v1 cylinder sample-cap is refused in reconcilePresentation.
    const c4HatchModel = drawingModel(c4HatchInput);
    const c4CapUnhatch = cloneSnapshot(c4HatchBuilt);
    c4CapUnhatch.elements.find((el) => el.id === pageLegendElementId(c4HatchModel, 'node-2', 'sample-cap'))!.fillStyle = 'solid';
    expect(reconcilePresentation(c4HatchInput, c4HatchPrev, c4CapUnhatch)).toMatchObject({
      status: 'refused',
      diagnostics: expect.arrayContaining([expect.objectContaining({ code: 'LEGEND_SAMPLE_CHANGED' })]),
    });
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

    // Preserves explicitly authored tags (including null suppression) when language is ru.
    const authoredTagsInput = toDrawing(validateDiagramSource({
      schemaVersion: 1,
      id: 'ru-c4-authored-tags',
      title: 'Авторские теги C4',
      profile: 'c4-reference-v1',
      language: 'ru',
      layout: { mode: 'auto' },
      nodes: [
        { id: 'c1', kind: 'component', tag: '«custom»', label: 'Свой тег' },
        { id: 'c2', kind: 'component', tag: null, label: 'Без тега' },
        { id: 'c3', kind: 'store', label: 'По умолчанию' },
      ],
    }));
    expect(authoredTagsInput.nodes.map((n) => n.technical?.tag)).toEqual(['«custom»', undefined, '«хранилище данных»']);

    // c4-reference-v1 cardAnatomy reflects its top-down «role» -> Title -> [Technology] -> Essence order.
    const c4EnAnatomy = buildScene(toDrawing(validateDiagramSource({
      schemaVersion: 1,
      id: 'c4-anatomy-en',
      title: 'C4 anatomy order',
      profile: 'c4-reference-v1',
      layout: { mode: 'auto' },
      page: { legend: { mode: 'auto', cardAnatomy: true } },
      nodes: [{ id: 'a', kind: 'container', label: 'API', technology: 'Go', body: 'Handles calls.' }],
    })), { runtime });
    const c4RuModel = drawingModel(ruInput);
    const c4EnModel = drawingModel(toDrawing(validateDiagramSource({
      schemaVersion: 1,
      id: 'c4-anatomy-en',
      title: 'C4 anatomy order',
      profile: 'c4-reference-v1',
      layout: { mode: 'auto' },
      page: { legend: { mode: 'auto', cardAnatomy: true } },
      nodes: [{ id: 'a', kind: 'container', label: 'API' }],
    })));
    expect([0, 1, 2, 3].map((i) =>
      c4EnAnatomy.elements.find((el) => el.id === pageLegendElementId(c4EnModel, 'anatomy', `slot-${i}`))?.originalText))
      .toEqual(['«role»', 'Title', '[Technology]', 'Essence / responsibility']);
    expect([0, 1, 2, 3].map((i) =>
      ruBuilt.elements.find((el) => el.id === pageLegendElementId(c4RuModel, 'anatomy', `slot-${i}`))?.originalText))
      .toEqual(['«роль»', 'Название', '[Технология]', 'Ответственность / суть']);
    // External current nodes in c4-reference-v1 use solid borders, so cardAnatomy must not claim dashed external borders.
    expect(ruBuilt.elements.find((el) => el.id === pageLegendElementId(c4RuModel, 'anatomy', 'note'))?.originalText)
      .toBe('Штриховая рамка — статус proposed (предложение)');
  });

  it('wraps and sizes cardAnatomy text using Cascadia metrics on monospace legend profiles', async () => {
    const runtime = await createLayoutRuntime();

    // 1. Built-in Russian task-card-v1 note with both proposed & unknown claims uses Cascadia metrics.
    const taskInput = toDrawing(validateDiagramSource({
      schemaVersion: 1,
      id: 'cascadia-task-note',
      title: 'Cascadia note metrics',
      profile: 'task-card-v1',
      language: 'ru',
      layout: { mode: 'auto' },
      page: { legend: { mode: 'auto', cardAnatomy: true } },
      nodes: [
        { id: 'a', kind: 'component', size: 'compact', status: 'proposed', tag: 'T-1', technology: 'draft', label: 'Черновая задача' },
        { id: 'b', kind: 'component', size: 'compact', status: 'unknown', tag: 'T-2', technology: 'tbd', label: 'Неясная задача' },
      ],
    }));
    const taskModel = drawingModel(taskInput);
    const taskBuilt = buildScene(taskInput, { runtime });
    expect(inspectPresentation(taskInput, cloneSnapshot(taskBuilt))).toMatchObject({ valid: true, diagnostics: [] });
    const noteEl = taskBuilt.elements.find((el) => el.id === pageLegendElementId(taskModel, 'anatomy', 'note'))!;
    expect(noteEl.fontFamily).toBe(3);
    for (const line of String(noteEl.text).split('\n')) {
      expect(cascadiaTextWidth(line, noteEl.fontSize!)).toBeLessThanOrEqual(noteEl.width!);
    }

    // 2. Narrow Helvetica glyphs on editorial-v2 Cascadia legend wrap properly inside frameHeight.
    const narrowInput = toDrawing(validateDiagramSource({
      schemaVersion: 1,
      id: 'cascadia-narrow-glyphs',
      title: 'Narrow glyph check',
      profile: 'editorial-v2',
      layout: { mode: 'auto' },
      page: {
        legend: {
          mode: 'auto',
          cardAnatomy: {
            slots: ['Identifier | Status | Pipeline | Link | Item'],
            note: 'Filter items: ii ll tt ff || ;; :: .. ,, !! 11',
          },
        },
      },
      nodes: [{ id: 'n1', kind: 'component', label: 'Worker', body: 'Runs task.' }],
    }));
    const narrowModel = drawingModel(narrowInput);
    const narrowBuilt = buildScene(narrowInput, { runtime });
    expect(inspectPresentation(narrowInput, cloneSnapshot(narrowBuilt))).toMatchObject({ valid: true, diagnostics: [] });
    const slot0 = narrowBuilt.elements.find((el) => el.id === pageLegendElementId(narrowModel, 'anatomy', 'slot-0'))!;
    const frame = narrowBuilt.elements.find((el) => el.id === pageLegendElementId(narrowModel, 'anatomy', 'frame'))!;
    const narrowNote = narrowBuilt.elements.find((el) => el.id === pageLegendElementId(narrowModel, 'anatomy', 'note'))!;
    expect(slot0.fontFamily).toBe(3);
    expect(String(slot0.text)).toContain('\n');
    expect(frame.height!).toBeGreaterThanOrEqual(20 + slot0.height!);
    for (const line of String(slot0.text).split('\n')) {
      expect(cascadiaTextWidth(line, slot0.fontSize!)).toBeLessThanOrEqual(slot0.width!);
    }
    for (const line of String(narrowNote.text).split('\n')) {
      expect(cascadiaTextWidth(line, narrowNote.fontSize!)).toBeLessThanOrEqual(narrowNote.width!);
    }
  });

  it('opens and reconciles pre-D2 flat-rectangle saved legend bundles while blocking silhouette downgrades', async () => {
    const runtime = await createLayoutRuntime();

    const flattenLegendSnapshot = (built: DrawSceneBuild): PresentationSnapshot => {
      const snap = cloneSnapshot(built);
      const capByPrefix = new Map<string, number>();
      const detailIds = new Set<string>();
      const sampleIds = new Set<string>();
      let titleId: string | undefined;
      for (const part of snap.geometry.parts) {
        if (part.kind !== 'page') continue;
        if (part.role === 'title') titleId = part.elementId;
        if (part.role === 'legend-sample') sampleIds.add(part.elementId);
        if (part.role === 'legend-sample-cap' || part.role === 'legend-sample-fold') detailIds.add(part.elementId);
        if (part.role === 'legend-sample-cap') {
          const el = snap.elements.find((candidate) => candidate.id === part.elementId);
          if (el) capByPrefix.set(part.elementId.replace(/:sample-cap$/u, ''), el.y);
        }
      }
      snap.elements = snap.elements.filter((el) => !detailIds.has(el.id)).map((el) => {
        if (sampleIds.has(el.id) && el.type === 'line') {
          const { points, ...rest } = el;
          const capY = capByPrefix.get(el.id.replace(/:sample$/u, ''));
          const hexOffsetX = points?.length === 7 ? 6 : 0;
          return {
            ...rest,
            x: el.x - hexOffsetX,
            y: capY ?? el.y,
            type: 'rectangle',
            width: 34,
            height: 22,
            roundness: el.roundness ?? null,
          };
        }
        return el;
      });
      snap.geometry.parts = snap.geometry.parts.filter((part) => !detailIds.has(part.elementId));
      for (const id of detailIds) delete snap.geometry.groupGeometry[id];
      const byId = new Map(snap.elements.map((el) => [el.id, el]));
      const titleEl = titleId ? byId.get(titleId) : undefined;
      if (titleEl) {
        for (const sampleId of sampleIds) {
          const el = byId.get(sampleId);
          if (el) {
            snap.geometry.groupGeometry[sampleId] = {
              dx: el.x - titleEl.x,
              dy: el.y - titleEl.y,
              width: el.width!,
              height: el.height!,
            };
          }
        }
      }
      return snap;
    };

    const legacySources: { source: DiagramSource; options?: { style?: 'handwritten'; handwrittenCardFill?: 'hachure' }; moveTarget: string }[] = [
      {
        moveTarget: 'app',
        source: validateDiagramSource({
          schemaVersion: 1,
          id: 'legacy-c4-flat',
          title: 'Saved C4 bundle',
          profile: 'c4-reference-v1',
          layout: { mode: 'explicit', positions: { app: { x: 0, y: 0 }, db: { x: 420, y: 0 } } },
          nodes: [
            { id: 'app', kind: 'container', label: 'Web App', technology: 'React', body: 'UI container.' },
            { id: 'db', kind: 'store', label: 'Orders DB', technology: 'Postgres', body: 'Persistent store.' },
          ],
          relations: [{ id: 'r1', from: 'app', to: 'db', kind: 'data', label: 'queries' }],
        }),
      },
      {
        moveTarget: 'act',
        source: validateDiagramSource({
          schemaVersion: 1,
          id: 'legacy-v4-flat',
          title: 'Saved v4 bundle',
          profile: 'editorial-v4',
          layout: { mode: 'explicit', positions: { act: { x: 0, y: 0 }, dec: { x: 420, y: 0 }, doc: { x: 840, y: 0 } } },
          nodes: [
            { id: 'act', kind: 'component', label: 'API', badge: 'Inline', body: 'Action card.' },
            { id: 'dec', kind: 'decision', label: 'Valid?', body: 'Decision branch.' },
            { id: 'doc', kind: 'artifact', label: 'Spec', body: 'Document artifact.' },
          ],
          relations: [
            { id: 'r1', from: 'act', to: 'dec', kind: 'flow' },
            { id: 'r2', from: 'dec', to: 'doc', kind: 'data' },
          ],
        }),
      },
      {
        moveTarget: 'db',
        options: { style: 'handwritten', handwrittenCardFill: 'hachure' },
        source: validateDiagramSource({
          schemaVersion: 1,
          id: 'legacy-c4-modern-hatch',
          title: 'Saved hatched C4 bundle',
          profile: 'c4-modern-v1',
          layout: { mode: 'auto' },
          nodes: [
            { id: 'app', kind: 'container', label: 'API', technology: 'Go', body: 'Service.' },
            { id: 'db', kind: 'store', label: 'Ledger DB', technology: 'SQLite', body: 'Hatched store.' },
          ],
          relations: [{ id: 'r1', from: 'app', to: 'db', kind: 'data', label: 'writes' }],
        }),
      },
      {
        moveTarget: 't1',
        source: validateDiagramSource({
          schemaVersion: 1,
          id: 'legacy-task-800',
          title: 'Saved 800px task board',
          profile: 'task-card-v1',
          layout: { mode: 'explicit', positions: { t1: { x: 0, y: 0 }, t2: { x: 0, y: 260 } } },
          nodes: [
            { id: 't1', kind: 'component', tag: 'T-1', technology: 'ready', label: 'Legacy 800px task', body: 'Keeps 50/50 header.' },
            { id: 't2', kind: 'component', status: 'proposed', tag: 'T-2', technology: 'draft', label: 'Second task' },
          ],
          relations: [{ id: 'e1', from: 't1', to: 't2', kind: 'flow', label: 'blocks' }],
        }),
      },
    ];

    for (const item of legacySources) {
      const input = toDrawing(item.source);
      const model = drawingModel(input);
      const built = buildScene(input, { runtime, ...item.options });
      const flatSnap = flattenLegendSnapshot(built);

      // Flat legacy bundle passes cold-open inspection.
      expect(inspectPresentation(input, flatSnap)).toMatchObject({ valid: true, diagnostics: [] });

      // Moving a node reconciles cleanly while keeping flat legend mode.
      const movedFlat = structuredClone(flatSnap);
      moveNode(movedFlat, item.moveTarget, 30, 15);
      const repaired = reconcilePresentation(input, flatSnap, movedFlat);
      expect(repaired.status).toBe('repaired');
      const after = apply(movedFlat, repaired);
      expect(inspectPresentation(input, after)).toMatchObject({ valid: true, diagnostics: [] });

      // Tampering paint on a flat rectangle swatch still fails LEGEND_SAMPLE_CHANGED.
      const paintTampered = structuredClone(flatSnap);
      const sampleIds = new Set(paintTampered.geometry.parts.filter((p) => p.kind === 'page' && p.role === 'legend-sample').map((p) => p.elementId));
      const flatSample = paintTampered.elements.find((el) => sampleIds.has(el.id) && !el.isDeleted)!;
      flatSample.backgroundColor = '#123456';
      expect(inspectPresentation(input, paintTampered).diagnostics).toContainEqual(
        expect.objectContaining({ code: 'LEGEND_SAMPLE_CHANGED' }),
      );
      expect(reconcilePresentation(input, flatSnap, paintTampered)).toMatchObject({
        status: 'refused',
        diagnostics: expect.arrayContaining([expect.objectContaining({ code: 'LEGEND_SAMPLE_CHANGED' })]),
      });

      // Downgrading a post-D2 silhouette scene back to flat rectangles against its silhouette baseline is refused.
      if (flatSnap.geometry.parts.length !== built.geometry.parts.length) {
        const silhouettePrev = cloneSnapshot(built);
        expect(inspectPresentation(input, flatSnap, { baseline: silhouettePrev }).valid).toBe(false);
        expect(reconcilePresentation(input, silhouettePrev, flatSnap).status).toBe('refused');
      }
      expect(pageLegendElementId(model, 'node-1', 'sample')).toBeTruthy();
    }

    // Distinct shapes sharing fill/stroke collapsed into fewer auto-legend rows pre-D2.
    const dedupSource = validateDiagramSource({
      schemaVersion: 1,
      id: 'legacy-auto-dedup',
      title: 'Saved auto-dedup bundle',
      profile: 'editorial-v4',
      layout: {
        mode: 'explicit',
        positions: { comp: { x: 0, y: 0 }, dec: { x: 420, y: 0 }, doc: { x: 840, y: 0 } },
      },
      page: { legend: { mode: 'auto' } },
      nodes: [
        { id: 'comp', kind: 'component', tone: 'positive', label: 'Service', body: 'Rectangle card.' },
        { id: 'dec', kind: 'decision', tone: 'positive', label: 'Valid?', body: 'Decision hexagon.' },
        { id: 'doc', kind: 'artifact', tone: 'positive', label: 'Spec', body: 'Document artifact.' },
      ],
      relations: [{ id: 'r1', from: 'comp', to: 'dec', kind: 'flow', label: 'checks' }],
    });
    const dedupInput = toDrawing(dedupSource);
    const dedupModel = drawingModel(dedupInput);
    const dedupBuilt = buildScene(dedupInput, { runtime });
    const dedupSnap = cloneSnapshot(dedupBuilt);
    const node2Prefix = `${pageLegendElementId(dedupModel, 'node-2', 'sample').replace(/:sample$/u, '')}:`;
    const node3Prefix = `${pageLegendElementId(dedupModel, 'node-3', 'sample').replace(/:sample$/u, '')}:`;
    const rel4SampleId = pageLegendElementId(dedupModel, 'relation-4', 'sample');
    const rel4LabelId = pageLegendElementId(dedupModel, 'relation-4', 'label');
    const rel2SampleId = pageLegendElementId(dedupModel, 'relation-2', 'sample');
    const rel2LabelId = pageLegendElementId(dedupModel, 'relation-2', 'label');
    const row2SampleY = dedupSnap.elements.find((el) => el.id === pageLegendElementId(dedupModel, 'node-2', 'sample'))!.y;
    const row4LabelY = dedupSnap.elements.find((el) => el.id === rel4LabelId)!.y;
    const row2LabelY = dedupSnap.elements.find((el) => el.id === pageLegendElementId(dedupModel, 'node-2', 'label'))!.y;
    const relShiftY = row2LabelY - row4LabelY;
    expect(Number.isFinite(row2SampleY)).toBe(true);
    const dedupTitleId = dedupSnap.geometry.parts.find((part) => part.kind === 'page' && part.role === 'title')!.elementId;
    const dedupTitleEl = dedupSnap.elements.find((el) => el.id === dedupTitleId)!;
    dedupSnap.elements = dedupSnap.elements
      .filter((el) => !el.id.startsWith(node2Prefix) && !el.id.startsWith(node3Prefix))
      .map((el) => {
        if (el.id === rel4SampleId || el.id === rel4LabelId) {
          const nextId = el.id === rel4SampleId ? rel2SampleId : rel2LabelId;
          const nextY = el.y + relShiftY;
          return {
            ...el,
            id: nextId,
            y: nextY,
            ...(el.part ? { part: { ...el.part, subjectId: 'legend:relation-2' } } : {}),
            ...(el.groupGeometry ? { groupGeometry: { ...el.groupGeometry, dy: nextY - dedupTitleEl.y } } : {}),
          };
        }
        return el;
      });
    dedupSnap.geometry.parts = dedupSnap.geometry.parts
      .filter((part) => !part.elementId.startsWith(node2Prefix) && !part.elementId.startsWith(node3Prefix))
      .map((part) => {
        if (part.elementId === rel4SampleId) return { ...part, elementId: rel2SampleId, subjectId: 'legend:relation-2' };
        if (part.elementId === rel4LabelId) return { ...part, elementId: rel2LabelId, subjectId: 'legend:relation-2' };
        return part;
      });
    delete dedupSnap.geometry.groupGeometry[rel4SampleId];
    delete dedupSnap.geometry.groupGeometry[rel4LabelId];
    for (const part of dedupSnap.geometry.parts) {
      if (part.elementId === rel2SampleId || part.elementId === rel2LabelId) {
        const el = dedupSnap.elements.find((candidate) => candidate.id === part.elementId)!;
        dedupSnap.geometry.groupGeometry[part.elementId] = {
          dx: el.x - dedupTitleEl.x,
          dy: el.y - dedupTitleEl.y,
          width: el.width!,
          height: el.height!,
        };
      }
    }
    for (const key of Object.keys(dedupSnap.geometry.groupGeometry)) {
      if (key.startsWith(node2Prefix) || key.startsWith(node3Prefix)) delete dedupSnap.geometry.groupGeometry[key];
    }

    expect(inspectPresentation(dedupInput, dedupSnap)).toMatchObject({ valid: true, diagnostics: [] });
    const movedDedup = structuredClone(dedupSnap);
    moveNode(movedDedup, 'comp', 30, 15);
    const repairedDedup = reconcilePresentation(dedupInput, dedupSnap, movedDedup);
    expect(repairedDedup.status).toBe('repaired');
    expect(inspectPresentation(dedupInput, apply(movedDedup, repairedDedup))).toMatchObject({ valid: true, diagnostics: [] });

    // Post-D2 auto-legend snapshot cannot silently revert to deduplicated flat legend.
    expect(inspectPresentation(dedupInput, dedupSnap, { baseline: cloneSnapshot(dedupBuilt) }).valid).toBe(false);
    expect(reconcilePresentation(dedupInput, cloneSnapshot(dedupBuilt), dedupSnap).status).toBe('refused');
  });

  const chromiumPath = process.env.CHROMIUM_PATH ?? chromium.executablePath();
  it.skipIf(!existsSync(chromiumPath))('exports Russian task-card-v1 and c4-reference-v1 with cardAnatomy via Chromium restore and HTML/SVG cleanly', async () => {
    const taskBoard = validateDiagramSource({
      schemaVersion: 1,
      id: 'ru-task-chromium',
      title: 'Компактные задачи с анатомией',
      profile: 'task-card-v1',
      language: 'ru',
      layout: {
        mode: 'grid',
        cells: { t1: [0, 0], t2: [0, 1], t3: [1, 0] },
      },
      page: {
        legend: { mode: 'auto', cardAnatomy: true },
      },
      nodes: [
        { id: 't1', kind: 'component', size: 'compact', tone: 'caution', tag: 'T-240', technology: 'doing', label: 'Зачёт раунда ровно один раз', body: 'Исключает повторный зачёт.' },
        { id: 't2', kind: 'component', size: 'compact', tone: 'positive', status: 'proposed', tag: 'T-264', technology: 'planned', label: 'Корпус оснований по Markdown', body: 'Набор контрпримеров.' },
        { id: 't3', kind: 'component', size: 'compact', status: 'unknown', tag: 'T-265', technology: 'tbd', label: 'Контроль неясного статуса', body: 'Пунктирная рамка.' },
      ],
    });
    const taskResult = await buildDrawing(taskBoard, { chromiumPath, style: 'default' });
    expect(taskResult.checks.officialRestore).toBe(true);
    expect(taskResult.checks.pngBytes).toBeGreaterThan(1000);
    expect(taskResult.diagnostics.filter((d: { code: string }) =>
      d.code === 'PAGE_PART_POSITION_CHANGED' || d.code === 'TEXT_WIDTH_OVERFLOW')).toEqual([]);
    const taskHtml = renderSceneHtml({ toSnapshot: () => taskResult.scene } as Parameters<typeof renderSceneHtml>[0], { autoBindings: false });
    expect(taskHtml.diagnostics).toEqual([]);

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
