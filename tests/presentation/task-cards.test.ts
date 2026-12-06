import { describe, expect, it } from 'vitest';
import { inspectPresentation, reconcilePresentation } from '../../src/geometry/index.js';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';
import { buildScene } from '../../src/scene/index.js';
import { parsePlantumlSource, printPlantumlSource, toDrawing, validateDiagramSource } from '../../src/source/index.js';
import { nativeCardLayout, nativeCardDecorations } from '../../src/presentation/nativePresentation.js';
import { modelCardTemplate } from '../../src/presentation/cards/template.js';
import { drawingModel } from '../../src/scene/input.js';
import { apply, moveNode, snapshot } from '../geometry/helpers.js';

const title = 'Review the saved parcel records and explain when each destination first became available';
const text = `@startuml parcel-review
!include <C4/C4_Component>
!include locus-map.puml
LM_Profile("task-card-v1")
LM_Question("What does the review produce?")
title Parcel review
Component(review, "${title}", "Ready", "Check saved destinations against their known delivery dates.")
LM_Tag(review, "JOB-12")
LM_Outcome(review, "A list of matching records and explicit unknown dates.")
LM_Cell(review, 0, 0)
@enduml`;

describe('task cards through the public source route', () => {
  it('round-trips the complete title, description and separate outcome without aliases', () => {
    const source = parsePlantumlSource(text).source;
    const printed = printPlantumlSource(source);
    expect(printed).toContain('LM_Outcome(review,');
    expect(parsePlantumlSource(printed).source).toEqual(source);
    expect(source.nodes[0].label).toBe(title);
    expect(source.nodes[0].outcome).toBe('A list of matching records and explicit unknown dates.');
    const drawing = toDrawing(source);
    const template = modelCardTemplate({ ...drawing, presentationProfile: drawing.profile });
    expect(template.id).toBe('task-card-v1');
    const node = drawing.nodes[0];
    const layout = nativeCardLayout(node, {}, undefined, { template });
    const tier = (role: string) => layout.tiers.find((part: { role: string }) => part.role === role)!;
    expect(tier('tag').y).toBe(tier('technology').y);
    expect(tier('tag').inset).toBeLessThan(tier('technology').inset);
    expect(tier('name').originalText).toBe(title);
    expect(tier('name').text.replace(/\s+/g, ' ')).toBe(title);
    expect(tier('responsibility').y).toBeGreaterThan(tier('name').y);
    expect(tier('outcome').y).toBeGreaterThan(tier('responsibility').y);
    expect(tier('outcome').text).toContain('Outcome: A list');
    expect(nativeCardDecorations(node, { x: 0, y: 0, ...layout }, { template })).toHaveLength(1);
    expect(layout.glyph).toBe(null);
  });

  it('grows for long names and retains all title words beyond the old two-line budget', () => {
    const source = structuredClone(parsePlantumlSource(text).source);
    source.nodes[0].label = Array(12).fill('Complete destination record').join(' ').slice(0, 250);
    const drawing = toDrawing(source), template = modelCardTemplate({ ...drawing, presentationProfile: drawing.profile });
    const layout = nativeCardLayout(drawing.nodes[0], {}, undefined, { template });
    const name = layout.tiers.find((part: { role: string }) => part.role === 'name')!;
    expect(name.text.split('\n').length).toBeGreaterThan(2);
    expect(name.text.replace(/\s+/g, ' ')).toBe(source.nodes[0].label);
    expect(layout.height).toBeGreaterThan(template.card.minHeight);
  });

  it('localizes the expected-result row and omits it when no outcome was authored', () => {
    const source = structuredClone(parsePlantumlSource(text).source);
    source.language = 'ru';
    let drawing = toDrawing(source), template = modelCardTemplate({ ...drawing, presentationProfile: drawing.profile });
    let layout = nativeCardLayout(drawing.nodes[0], {}, undefined, { template });
    expect(layout.tiers.find((part: { role: string }) => part.role === 'outcome')!.text).toMatch(/^На выходе:/);
    delete source.nodes[0].outcome;
    drawing = toDrawing(source); template = modelCardTemplate({ ...drawing, presentationProfile: drawing.profile });
    layout = nativeCardLayout(drawing.nodes[0], {}, undefined, { template });
    expect(layout.tiers.some((part: { role: string }) => part.role === 'outcome')).toBe(false);
    expect(nativeCardDecorations(drawing.nodes[0], { x: 0, y: 0, ...layout }, { template })).toEqual([]);
  });

  it('refuses blank, malformed and oversized outcomes and keeps older profiles closed', () => {
    const source = structuredClone(parsePlantumlSource(text).source);
    for (const outcome of ['', ' ', 'x'.repeat(241), '<script>run()</script>']) {
      expect(() => validateDiagramSource({ ...source, nodes: [{ ...source.nodes[0], outcome }] })).toThrow();
    }
    expect(() => validateDiagramSource({ ...source, profile: 'c4-reference-v1' })).toThrow();
    const drawing = toDrawing(source);
    for (const outcome of ['', ' ', 'x'.repeat(241)]) {
      expect(() => drawingModel({ ...drawing, nodes: [{ ...drawing.nodes[0], technical: { ...drawing.nodes[0].technical, outcome } }] })).toThrow();
    }
  });
});

describe('task-card-v1 compact grids, custom widths, and semantic tones', () => {
  it('renders 420px compact multi-column grids with semantic tones while keeping 800px neutral defaults', async () => {
    const runtime = await createLayoutRuntime();
    const source = validateDiagramSource({
      schemaVersion: 1,
      id: 'task-board-compact',
      title: 'Sprint board',
      profile: 'task-card-v1',
      layout: {
        mode: 'grid',
        cells: {
          blocker: [0, 0],
          caution: [0, 1],
          ready: [0, 2],
          wideItem: [1, 0],
        },
      },
      nodes: [
        { id: 'blocker', kind: 'component', size: 'compact', tone: 'negative', tag: 'T-10', technology: 'blocked', label: 'Fix Android migration check', body: 'Resolve schema check failure.', outcome: 'Checks green' },
        { id: 'caution', kind: 'component', size: 'compact', tone: 'caution', tag: 'T-11', technology: 'review', label: 'Audit offline pack checksum', body: 'Compare embedded checksum.', outcome: 'Manifest matches' },
        { id: 'ready', kind: 'component', size: 'compact', tone: 'positive', tag: 'T-12', technology: 'ready', label: 'Ship badge row alignment', body: 'Keep sibling cards aligned.' },
        { id: 'wideItem', kind: 'component', tag: 'T-01', technology: 'backlog', label: 'Default full-width task strip', body: 'Keeps legacy 800px rectangle and neutral palette.' },
      ],
    });

    const input = toDrawing(source);
    const built = buildScene(input, { runtime });
    expect(inspectPresentation(input, snapshot(built))).toMatchObject({ valid: true, diagnostics: [] });

    const el = (id: string, role: string) => built.elements.find((item) => item.id === `lm:node:${id}:${role}`)!;
    expect(el('blocker', 'shape')).toMatchObject({ width: 420, backgroundColor: '#F9DEDD', strokeColor: '#A64B49' });
    expect(el('blocker', 'outcome-rule')).toMatchObject({ backgroundColor: '#A64B49', height: 1 });
    expect(el('caution', 'shape')).toMatchObject({ width: 420, backgroundColor: '#FAEAC4', strokeColor: '#956D26' });
    expect(el('caution', 'outcome-rule')).toMatchObject({ backgroundColor: '#956D26', height: 1 });
    expect(el('ready', 'shape')).toMatchObject({ width: 420, backgroundColor: '#DFEFDF', strokeColor: '#47794E' });
    expect(el('wideItem', 'shape')).toMatchObject({ width: 800, backgroundColor: '#F7F8FA', strokeColor: '#CBD1D9' });

    // Compact siblings sit left-to-right on the same row.
    expect(el('blocker', 'shape').y).toBe(el('caution', 'shape').y);
    expect(el('caution', 'shape').y).toBe(el('ready', 'shape').y);
    expect(el('blocker', 'shape').x).toBeLessThan(el('caution', 'shape').x);
    expect(el('caution', 'shape').x).toBeLessThan(el('ready', 'shape').x);

    // 800px cards preserve the legacy 50/50 header split while compact 420px cards fit tag tightly.
    expect(el('wideItem', 'tag').width).toBe((800 - 32 - 16) / 2);
    expect(el('wideItem', 'technology').width).toBe((800 - 32 - 16) / 2);
    expect(el('blocker', 'technology').width!).toBeGreaterThan(el('blocker', 'tag').width!);
  });

  it('supports explicit node.width and fit-title policy with CARD_TITLE_WRAP diagnostics', async () => {
    const runtime = await createLayoutRuntime();
    const source = validateDiagramSource({
      schemaVersion: 1,
      id: 'task-fit-title',
      title: 'Adaptive task cards',
      profile: 'task-card-v1',
      layout: {
        mode: 'grid',
        cardWidthPolicy: { mode: 'fit-title', maxWidth: 512 },
        cells: {
          pinned: [0, 0],
          short: [0, 1],
          wraps: [1, 0],
        },
      },
      nodes: [
        { id: 'pinned', kind: 'component', width: 360, label: 'Pinned column width card', body: 'Explicit width wins over fit-title.' },
        { id: 'short', kind: 'component', label: 'Short title', body: 'Quantizes up to the 320 step.' },
        { id: 'wraps', kind: 'component', label: 'Comprehensive Verification Of All Cross Module Persistence Invariants Under Constrained Policy', body: 'Exceeds 512px single-line width.' },
      ],
    });

    const input = toDrawing(source);
    const built = buildScene(input, { runtime });
    expect(inspectPresentation(input, snapshot(built))).toMatchObject({ valid: true, diagnostics: [] });
    expect(built.elements.find((item) => item.id === 'lm:node:pinned:shape')?.width).toBe(360);
    expect(built.elements.find((item) => item.id === 'lm:node:short:shape')?.width).toBe(320);
    expect(built.elements.find((item) => item.id === 'lm:node:wraps:shape')?.width).toBe(512);
    expect(built.diagnostics).toContainEqual(expect.objectContaining({
      code: 'CARD_TITLE_WRAP',
      ids: ['wraps'],
    }));
  });

  it('round-trips compact tags and LM_Tone in PlantUML while refusing JSON-only widths', () => {
    const { source } = parsePlantumlSource(`@startuml task-roundtrip
!include <C4/C4_Component>
!include artifacts/locus-map.puml
LM_Profile("task-card-v1")
title Task board roundtrip
Component(t1, "Verify compact PlantUML task", "ready", "Runs quick validation", $tags="compact")
LM_Tag(t1, "T-42")
LM_Tone(t1, "positive")
LM_Outcome(t1, "Shipped safely")
@enduml`);

    expect(source.nodes[0]).toMatchObject({
      id: 't1',
      size: 'compact',
      tone: 'positive',
      tag: 'T-42',
      outcome: 'Shipped safely',
    });

    const printed = printPlantumlSource(source);
    expect(printed).toContain('LM_Tone(t1, "positive")');
    const reparsed = parsePlantumlSource(printed).source;
    expect(reparsed.nodes[0]).toMatchObject({
      size: 'compact',
      tone: 'positive',
      tag: 'T-42',
      outcome: 'Shipped safely',
    });

    const withWidth = {
      schemaVersion: 1,
      id: 'width-refused',
      title: 'Width refused',
      profile: 'task-card-v1',
      layout: { mode: 'auto' },
      nodes: [{ id: 'a', kind: 'component', width: 440, label: 'Custom width task' }],
    };
    expect(() => printPlantumlSource(withWidth)).toThrow();
    try {
      printPlantumlSource(withWidth);
    } catch (error) {
      expect((error as { diagnostics?: { code: string }[] }).diagnostics).toContainEqual(
        expect.objectContaining({ code: 'TEXT_NOT_REPRESENTABLE' }),
      );
    }
  });

  it('reconciles moved compact toned task cards without losing inspection validity', async () => {
    const runtime = await createLayoutRuntime();
    const source = validateDiagramSource({
      schemaVersion: 1,
      id: 'task-reconcile',
      title: 'Task dependency step',
      profile: 'task-card-v1',
      layout: {
        mode: 'explicit',
        positions: {
          a: { x: 0, y: 0 },
          b: { x: 520, y: 0 },
        },
      },
      nodes: [
        { id: 'a', kind: 'component', size: 'compact', tone: 'caution', tag: 'T-1', technology: 'in progress', label: 'Prepare release notes', outcome: 'Draft reviewed' },
        { id: 'b', kind: 'component', size: 'compact', tone: 'positive', tag: 'T-2', technology: 'ready', label: 'Publish npm package', outcome: 'Tag pushed' },
      ],
      relations: [{ id: 'e1', from: 'a', to: 'b', kind: 'flow', label: 'unblocks' }],
    });

    const input = toDrawing(source);
    const built = buildScene(input, { runtime });
    const previous = snapshot(built);
    const moved = snapshot(built);
    moveNode(moved, 'b', 40, 20);

    const repair = reconcilePresentation(input, previous, moved);
    expect(repair.status).toBe('repaired');
    const after = apply(moved, repair);
    expect(inspectPresentation(input, after)).toMatchObject({ valid: true, diagnostics: [] });
  });
});
