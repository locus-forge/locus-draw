import { beforeAll, describe, expect, it } from 'vitest';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';
import { createWorkBudget, DRAW_RESOURCE_LIMITS } from '../../src/limits.js';
import { inspectPresentation, reconcilePresentation } from '../../src/geometry/index.js';
import { paintedTextBox } from '../../src/presentation/layoutDiagnostics.js';
import { reanchorDiagramLabels, reconcileDiagramEndpoints } from '../../src/presentation/relationLabels.js';
import { buildScene, hydrateSnapshot } from '../../src/scene/index.js';
import { drawingModel } from '../../src/scene/input.js';
import { toDrawing, type DiagramSource } from '../../src/source/index.js';
import { apply, moveNode, snapshot, worldPoints } from './helpers.js';

let runtime: Awaited<ReturnType<typeof createLayoutRuntime>>;
beforeAll(async () => {
  runtime = await createLayoutRuntime();
});

const repairGridSource: DiagramSource = {
  schemaVersion: 1,
  id: 'painted-text-repair',
  title: 'Repair corridor',
  question: 'Does live move repair preserve painted-text corridor clearance?',
  profile: 'c4-modern-v2',
  nodes: [
    { id: 'left', kind: 'container', label: 'Client shell', size: 'wide' },
    { id: 'center', kind: 'container', label: 'Core engine', size: 'wide' },
    { id: 'right', kind: 'container', label: 'Worker pool', size: 'wide' },
    { id: 'top', kind: 'external', label: 'Remote seam', size: 'wide' },
  ],
  relations: [
    {
      id: 'r-vertical',
      from: 'center',
      to: 'top',
      shape: 'orthogonal',
      ports: { from: { side: 'top', at: 0.5 }, to: { side: 'bottom', at: 0.5 } },
      label: 'sync bridge',
      labelPosition: { at: 0.25, side: 'right', gap: 10 },
    },
  ],
  areas: [
    {
      id: 'runtimeZone',
      title: 'Local runtime',
      subtitle: 'On-device pipeline',
      style: 'outline',
      nodes: ['left', 'center', 'right'],
    },
  ],
  layout: {
    mode: 'grid',
    cells: {
      top: [0, 2],
      left: [1, 1],
      center: [1, 2],
      right: [1, 3],
    },
    gap: [152, 180],
  },
  page: { legend: false },
};

describe('interactive repair with painted text obstacle bounds', () => {
  it('keeps direct vertical corridor across empty area title/subtitle whitespace on card move', () => {
    const input = toDrawing(repairGridSource);
    const previous = snapshot(buildScene(input, { runtime }));
    expect(worldPoints(previous.elements.find(e => e.id === 'lm:edge:r-vertical:arrow'))).toHaveLength(2);

    const moved = structuredClone(previous);
    moveNode(moved, 'top', 0, -40);
    const result = reconcilePresentation(input, previous, moved);
    expect(result.status).toBe('repaired');
    const after = apply(moved, result);
    const pts = worldPoints(after.elements.find(e => e.id === 'lm:edge:r-vertical:arrow'));
    expect(pts).toHaveLength(2);
    expect(pts[0][0]).toBeCloseTo(pts[1][0], 6);
    expect(Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1])).toBeCloseTo(220, 4);
    expect(inspectPresentation(input, after, { baseline: previous }).valid).toBe(true);
  });

  it('reanchors labels using painted page text bounds instead of trailing whitespace', () => {
    const input = toDrawing(repairGridSource);
    const built = buildScene(input, { runtime });
    const model = drawingModel(input);
    const hydrated = hydrateSnapshot(snapshot(built));

    const titleEl = hydrated.find(e => e.id === 'lm:page:painted-text-repair:role:title')!;
    const arrowEl = hydrated.find(e => e.id === 'lm:edge:r-vertical:arrow')!;
    const labelEl = hydrated.find(e => e.id === 'lm:edge:r-vertical:label')!;
    const maskEl = hydrated.find(e => e.id === 'lm:edge:r-vertical:label-mask')!;

    // Place a wide page-text container spanning over the label while its painted glyphs remain on the left.
    titleEl.width = 2000;
    titleEl.y = labelEl.y;
    const paintedTitle = paintedTextBox(titleEl as any, createWorkBudget('inspection'))!;
    expect(paintedTitle.x + paintedTitle.width).toBeLessThan(labelEl.x - 20);
    expect(titleEl.x + titleEl.width!).toBeGreaterThan(labelEl.x + labelEl.width!);

    const untouched = reanchorDiagramLabels(hydrated, createWorkBudget('inspection'), model);
    expect(untouched.find(e => e.id === arrowEl.id)!.labelAnchor).toEqual(arrowEl.labelAnchor);
    expect(untouched.find(e => e.id === labelEl.id)).toEqual(labelEl);
    expect(untouched.find(e => e.id === maskEl.id)).toEqual(maskEl);

    // When painted glyphs actually overlap the label, reanchorDiagramLabels moves the label away.
    titleEl.x = labelEl.x - 4;
    const movedLabel = reanchorDiagramLabels(hydrated, createWorkBudget('inspection'), model);
    expect(movedLabel.find(e => e.id === arrowEl.id)!.labelAnchor).not.toEqual(arrowEl.labelAnchor);
  });

  it('caches page text obstacle bounds once across multiple edges during reconcileDiagramEndpoints', () => {
    const multiEdgeSource: DiagramSource = {
      ...repairGridSource,
      id: 'painted-text-multi-edge-repair',
      relations: [
        { id: 'r1', from: 'left', to: 'center', shape: 'orthogonal' },
        { id: 'r2', from: 'center', to: 'right', shape: 'orthogonal' },
        { id: 'r3', from: 'center', to: 'top', shape: 'orthogonal' },
      ],
    };
    const input = toDrawing(multiEdgeSource);
    const built = buildScene(input, { runtime });
    const previous = snapshot(built);
    const moved = structuredClone(previous);
    // Moving center triggers automatic repair on all 3 incident relations.
    moveNode(moved, 'center', 0, -24);

    // 60,000 lines fits once within the remaining 150,000-comparison allowance, but 3x60,000 would exhaust it.
    const freeText = {
      id: 'large-free-note',
      type: 'text',
      text: '\n'.repeat(59_999) + 'Note',
      originalText: '\n'.repeat(59_999) + 'Note',
      x: 0,
      y: 10000,
      width: 200,
      height: 120_000,
      angle: 0,
      fontSize: 14,
      fontFamily: 2,
      lineHeight: 1.25,
      textAlign: 'left',
      isDeleted: false,
      groupIds: [],
      boundElements: [],
    };
    previous.elements.push(freeText as any);
    moved.elements.push(freeText as any);

    const diagnostics: any[] = [];
    const budget = createWorkBudget('inspection');
    budget.charge('comparisons', DRAW_RESOURCE_LIMITS.comparisons - 150_000, '/setup');
    const model = drawingModel(input);
    const repaired = reconcileDiagramEndpoints(model, hydrateSnapshot(previous), hydrateSnapshot(moved), budget, diagnostics);
    expect(diagnostics).toEqual([]);
    expect(repaired).not.toBe(moved.elements);
  });
});
