import { beforeAll, describe, expect, it } from 'vitest';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';
import { DRAW_RESOURCE_LIMITS, LayoutResourceError } from '../../src/limits.js';
import { inspectPresentation, inspectSceneLayout } from '../../src/geometry/index.js';
import { areaElementId, inspectAreaLayout } from '../../src/presentation/areas.js';
import { resolveGridLayout } from '../../src/presentation/gridLayout.js';
import { createPageLayer, inspectPageLayout } from '../../src/presentation/page.js';
import { buildScene, hydrateSnapshot } from '../../src/scene/index.js';
import { drawingModel } from '../../src/scene/input.js';
import { toDrawing, type DiagramSource } from '../../src/source/index.js';
import { snapshot as rawSnapshot, worldPoints } from '../geometry/helpers.js';

function snapshot(build: ReturnType<typeof buildScene>) {
  const saved = rawSnapshot(build);
  for (const element of saved.elements) {
    if (element.type === 'arrow' && Array.isArray(element.points)) {
      const xs = element.points.map(([x]) => x);
      const ys = element.points.map(([, y]) => y);
      element.width = Math.max(...xs) - Math.min(...xs);
      element.height = Math.max(...ys) - Math.min(...ys);
    }
  }
  return saved;
}

let runtime: Awaited<ReturnType<typeof createLayoutRuntime>>;
beforeAll(async () => {
  runtime = await createLayoutRuntime();
});

describe('grid layout per-boundary rowGaps and inter-area columnGaps', () => {
  it.each([
    ['explicit tight gap', [120, 64] as [number, number]],
    ['omitted default gap', undefined],
  ])('reserves vertical headroom only on cross-area boundaries while keeping sibling rows tight (%s)', (_label, gap) => {
    const source: DiagramSource = {
      schemaVersion: 1,
      id: 'stacked-areas-grid',
      title: 'Stacked areas',
      question: 'Do sibling rows stay tight while cross-area boundaries reserve header headroom?',
      profile: 'editorial-v5',
      nodes: [
        { id: 'a1', kind: 'component', label: 'Ingress gateway' },
        { id: 'a2', kind: 'component', label: 'Auth filter' },
        { id: 'a3', kind: 'component', label: 'Rate limiter' },
        { id: 'a4', kind: 'component', label: 'Policy cache' },
        { id: 'b1', kind: 'component', label: 'Order service' },
        { id: 'b2', kind: 'component', label: 'Ledger writer' },
        { id: 'b3', kind: 'store', label: 'Audit log' },
        { id: 'b4', kind: 'store', label: 'Event bus' },
      ],
      relations: [
        { id: 'a-inner', from: 'a1', to: 'a3', shape: 'orthogonal', label: 'check' },
        { id: 'cross', from: 'a4', to: 'b2', shape: 'orthogonal', label: 'dispatch' },
        { id: 'b-inner', from: 'b1', to: 'b3', shape: 'orthogonal', label: 'record' },
      ],
      areas: [
        {
          id: 'edgeZone',
          title: 'Edge intake',
          subtitle: 'Public boundary checks',
          style: 'outline',
          nodes: ['a1', 'a2', 'a3', 'a4'],
        },
        {
          id: 'coreZone',
          title: 'Core execution',
          subtitle: 'Transactional workers and stores',
          style: 'tinted',
          nodes: ['b1', 'b2', 'b3', 'b4'],
        },
      ],
      layout: {
        mode: 'grid',
        cells: {
          a1: [0, 0], a2: [0, 1],
          a3: [1, 0], a4: [1, 1],
          b1: [2, 0], b2: [2, 1],
          b3: [3, 0], b4: [3, 1],
        },
        ...(gap ? { gap } : {}),
      },
      page: { legend: false },
    };

    const input = toDrawing(source);
    const built = buildScene(input, { runtime });
    expect(built.diagnostics.filter(d => d.severity === 'error')).toEqual([]);

    const grid = built.layout.grid!;
    expect(grid.gap[1]).toBe(64);
    expect(grid.rowGaps).toHaveLength(3);
    // Sibling rows within each area keep the base vertical gap.
    expect(grid.rowGaps[0]).toBe(64);
    expect(grid.rowGaps[2]).toBe(64);
    // Only the cross-area boundary (row 1 -> row 2) expands for area bottom + header headroom.
    expect(grid.rowGaps[1]).toBeGreaterThan(64);
    expect(grid.rows[1].y - grid.rows[0].y - grid.rows[0].height).toBeCloseTo(64, 6);
    expect(grid.rows[2].y - grid.rows[1].y - grid.rows[1].height).toBeCloseTo(grid.rowGaps[1], 6);
    expect(grid.rows[3].y - grid.rows[2].y - grid.rows[2].height).toBeCloseTo(64, 6);

    const model = drawingModel(input);
    const edgeShape = built.elements.find(e => e.id === areaElementId(model, 'edgeZone', 'shape'))!;
    const coreShape = built.elements.find(e => e.id === areaElementId(model, 'coreZone', 'shape'))!;
    expect(coreShape.y - (edgeShape.y + edgeShape.height!)).toBeCloseTo(36, 4);

    const saved = snapshot(built);
    const hydrated = hydrateSnapshot(saved);
    expect(inspectPresentation(input, saved).valid).toBe(true);
    expect(inspectPageLayout(model, hydrated)).toEqual([]);
    expect(inspectAreaLayout(model, hydrated, { checkNoteBoundaries: true })).toEqual([]);
    const sceneLayout = inspectSceneLayout(saved);
    expect(sceneLayout.complete).toBe(true);
    expect(sceneLayout.counts.textOverlaps).toBe(0);
    expect(sceneLayout.counts.edgeTextIntersections).toBe(0);
  });

  it('preserves direct painted-text routing across empty area header whitespace with tight vertical gaps', () => {
    const source: DiagramSource = {
      schemaVersion: 1,
      id: 'painted-header-tight-gap',
      title: 'Tight gap area entry',
      question: 'Does a tight vertical gap reserve entry headroom without breaking direct painted-text routing?',
      profile: 'c4-modern-v2',
      nodes: [
        { id: 'top', kind: 'external', label: 'Remote seam', size: 'wide' },
        { id: 'left', kind: 'container', label: 'Client shell', size: 'wide' },
        { id: 'center', kind: 'container', label: 'Core engine', size: 'wide' },
        { id: 'right', kind: 'container', label: 'Worker pool', size: 'wide' },
        { id: 'bottom', kind: 'store', label: 'Local store', size: 'wide' },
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
        {
          id: 'r-inner',
          from: 'center',
          to: 'bottom',
          shape: 'orthogonal',
          label: 'persists',
        },
      ],
      areas: [
        {
          id: 'runtimeZone',
          title: 'Local runtime',
          subtitle: 'On-device pipeline',
          style: 'outline',
          nodes: ['left', 'center', 'right', 'bottom'],
        },
      ],
      layout: {
        mode: 'grid',
        cells: {
          top: [0, 1],
          left: [1, 0],
          center: [1, 1],
          right: [1, 2],
          bottom: [2, 1],
        },
        gap: [152, 64],
      },
      page: { legend: false },
    };

    const input = toDrawing(source);
    const built = buildScene(input, { runtime });
    expect(built.diagnostics.filter(d => d.severity === 'error')).toEqual([]);

    const grid = built.layout.grid!;
    // Row 0 -> Row 1 enters runtimeZone and expands; Row 1 -> Row 2 stays inside runtimeZone at 64.
    expect(grid.rowGaps[0]).toBeGreaterThan(64);
    expect(grid.rowGaps[1]).toBe(64);

    const model = drawingModel(input);
    const topCard = built.elements.find(e => e.id === 'lm:node:top:shape')!;
    const areaShape = built.elements.find(e => e.id === areaElementId(model, 'runtimeZone', 'shape'))!;
    expect(areaShape.y - (topCard.y + topCard.height!)).toBeCloseTo(36, 4);

    // Direct vertical route still crosses empty header whitespace without detouring.
    const arrow = built.elements.find(e => e.id === 'lm:edge:r-vertical:arrow')!;
    const pts = worldPoints(arrow);
    expect(pts).toHaveLength(2);
    expect(pts[0][0]).toBeCloseTo(pts[1][0], 6);

    const saved = snapshot(built);
    const hydrated = hydrateSnapshot(saved);
    expect(inspectPresentation(input, saved).valid).toBe(true);
    expect(inspectPageLayout(model, hydrated)).toEqual([]);
    expect(inspectAreaLayout(model, hydrated, { checkNoteBoundaries: true })).toEqual([]);
    expect(inspectSceneLayout(saved).counts.edgeTextIntersections).toBe(0);
    expect(inspectSceneLayout(saved).counts.textOverlaps).toBe(0);
  });

  it('keeps local painted-text header detours clean when entering a titled area on a tight vertical gap', () => {
    const source: DiagramSource = {
      schemaVersion: 1,
      id: 'painted-header-local-detour',
      title: 'Header detour with tight gap',
      question: 'Does a vertical edge crossing painted area header text still detour locally?',
      profile: 'c4-modern-v2',
      nodes: [
        { id: 'topLeft', kind: 'external', label: 'Remote caller', size: 'wide' },
        { id: 'farLeft', kind: 'component', label: 'Outer client', size: 'wide' },
        { id: 'left', kind: 'container', label: 'Client shell', size: 'wide' },
        { id: 'center', kind: 'container', label: 'Core engine', size: 'wide' },
        { id: 'bottom', kind: 'store', label: 'Local store', size: 'wide' },
      ],
      relations: [
        {
          id: 'r-left-up',
          from: 'left',
          to: 'topLeft',
          shape: 'orthogonal',
          ports: { from: { side: 'top', at: 0.5 }, to: { side: 'bottom', at: 0.5 } },
          label: 'sync',
        },
      ],
      areas: [
        {
          id: 'runtimeZone',
          title: 'Local runtime processing core',
          subtitle: 'On-device pipeline execution layer',
          style: 'outline',
          nodes: ['left', 'center', 'bottom'],
        },
      ],
      layout: {
        mode: 'grid',
        cells: {
          topLeft: [0, 1],
          farLeft: [1, 0],
          left: [1, 1],
          center: [1, 2],
          bottom: [2, 1],
        },
        gap: [152, 64],
      },
      page: { legend: false },
    };

    const input = toDrawing(source);
    const built = buildScene(input, { runtime });
    expect(built.diagnostics.filter(d => d.severity === 'error')).toEqual([]);

    const grid = built.layout.grid!;
    expect(grid.rowGaps[0]).toBeGreaterThan(64);
    expect(grid.rowGaps[1]).toBe(64);

    const arrow = built.elements.find(e => e.id === 'lm:edge:r-left-up:arrow')!;
    const pts = worldPoints(arrow);
    expect(pts.length).toBeGreaterThan(2);
    const farLeftCard = built.elements.find(e => e.id === 'lm:node:farLeft:shape')!;
    const centerCard = built.elements.find(e => e.id === 'lm:node:center:shape')!;
    const xs = pts.map(p => p[0]);
    expect(Math.min(...xs)).toBeGreaterThan(farLeftCard.x + farLeftCard.width!);
    expect(Math.max(...xs)).toBeLessThan(centerCard.x);

    const saved = snapshot(built);
    const hydrated = hydrateSnapshot(saved);
    const model = drawingModel(input);
    expect(inspectPresentation(input, saved).valid).toBe(true);
    expect(inspectPageLayout(model, hydrated)).toEqual([]);
    expect(inspectSceneLayout(saved).counts.edgeTextIntersections).toBe(0);
    expect(inspectSceneLayout(saved).counts.textOverlaps).toBe(0);
  });

  it('measures wrapped multi-line area titles, subtitles, and notes at the final solved width', () => {
    const source: DiagramSource = {
      schemaVersion: 1,
      id: 'wrapped-area-header',
      title: 'Wrapped area header',
      question: 'Does a multi-line area header reserve its full wrapped height?',
      profile: 'editorial-v5',
      nodes: [
        { id: 'upstream', kind: 'component', label: 'Upstream caller' },
        { id: 'worker', kind: 'component', label: 'Worker' },
      ],
      relations: [{ id: 'flow', from: 'upstream', to: 'worker', shape: 'orthogonal' }],
      areas: [
        {
          id: 'narrowZone',
          title: 'Long multi-line area heading that wraps across several lines inside one column',
          subtitle: 'Secondary explanation line that also wraps inside the single column width',
          notes: [{ id: 'n1', text: 'Area note describing retention and retry behavior across restarts.' }],
          style: 'outline',
          nodes: ['worker'],
        },
      ],
      layout: {
        mode: 'grid',
        cells: { upstream: [0, 0], worker: [1, 0] },
        gap: [64, 64],
      },
      page: { legend: false },
    };

    const input = toDrawing(source);
    const built = buildScene(input, { runtime });
    expect(built.diagnostics.filter(d => d.severity === 'error')).toEqual([]);

    const model = drawingModel(input);
    const upstreamShape = built.elements.find(e => e.id === 'lm:node:upstream:shape')!;
    const areaShape = built.elements.find(e => e.id === areaElementId(model, 'narrowZone', 'shape'))!;
    expect(areaShape.y - (upstreamShape.y + upstreamShape.height!)).toBeCloseTo(36, 4);
    expect(built.layout.grid!.rowGaps[0]).toBeGreaterThan(180);

    const saved = snapshot(built);
    const hydrated = hydrateSnapshot(saved);
    expect(inspectPresentation(input, saved).valid).toBe(true);
    expect(inspectPageLayout(model, hydrated)).toEqual([]);
    const areaWarnings = inspectAreaLayout(model, hydrated, { checkNoteBoundaries: true });
    expect(areaWarnings.filter(w => w.code.startsWith('AREA_'))).toEqual([]);
    const sceneLayout = inspectSceneLayout(saved);
    expect(sceneLayout.counts.textOverlaps).toBe(0);
    expect(sceneLayout.counts.edgeTextIntersections).toBe(0);
  });

  it('reserves stacked header headroom for nested areas entering at the same or inner rows', () => {
    const source: DiagramSource = {
      schemaVersion: 1,
      id: 'nested-areas-grid',
      title: 'Nested areas',
      question: 'Do nested area headers and bottom borders clear neighboring rows?',
      profile: 'editorial-v5',
      nodes: [
        { id: 'outsideTop', kind: 'component', label: 'External trigger' },
        { id: 'innerTop', kind: 'component', label: 'Inner step 1' },
        { id: 'innerNext', kind: 'component', label: 'Inner step 2' },
        { id: 'outsideBottom', kind: 'component', label: 'Downstream sink' },
      ],
      relations: [],
      areas: [
        {
          id: 'outer',
          title: 'Outer cluster',
          subtitle: 'Shared boundary',
          style: 'outline',
          nodes: [],
        },
        {
          id: 'innerA',
          title: 'Inner stage A',
          parent: 'outer',
          style: 'tinted',
          nodes: ['innerTop'],
        },
        {
          id: 'innerB',
          title: 'Inner stage B',
          parent: 'outer',
          style: 'tinted',
          nodes: ['innerNext'],
        },
      ],
      layout: {
        mode: 'grid',
        cells: {
          outsideTop: [0, 0],
          innerTop: [1, 0],
          innerNext: [2, 0],
          outsideBottom: [3, 0],
        },
        gap: [64, 64],
      },
      page: { legend: false },
    };

    const input = toDrawing(source);
    const built = buildScene(input, { runtime });
    expect(built.diagnostics.filter(d => d.severity === 'error')).toEqual([]);

    const model = drawingModel(input);
    const topCard = built.elements.find(e => e.id === 'lm:node:outsideTop:shape')!;
    const bottomCard = built.elements.find(e => e.id === 'lm:node:outsideBottom:shape')!;
    const outerShape = built.elements.find(e => e.id === areaElementId(model, 'outer', 'shape'))!;
    const innerAShape = built.elements.find(e => e.id === areaElementId(model, 'innerA', 'shape'))!;
    const innerBShape = built.elements.find(e => e.id === areaElementId(model, 'innerB', 'shape'))!;

    // Row 0 -> Row 1 clears BOTH outer and innerA headers.
    expect(outerShape.y - (topCard.y + topCard.height!)).toBeCloseTo(36, 4);
    // Row 1 -> Row 2 clears innerA bottom and innerB header.
    expect(innerBShape.y - (innerAShape.y + innerAShape.height!)).toBeCloseTo(36, 4);
    // Row 2 -> Row 3 clears nested bottom frames (innerB + outer).
    expect(bottomCard.y - (outerShape.y + outerShape.height!)).toBeCloseTo(36, 4);

    const saved = snapshot(built);
    const hydrated = hydrateSnapshot(saved);
    expect(inspectPresentation(input, saved).valid).toBe(true);
    expect(inspectPageLayout(model, hydrated)).toEqual([]);
    expect(inspectAreaLayout(model, hydrated, { checkNoteBoundaries: true })).toEqual([]);
  });

  it('widens inter-area columnGaps selectively and reflects them in spanning cell notes', () => {
    const source: DiagramSource = {
      schemaVersion: 1,
      id: 'side-by-side-areas',
      title: 'Side by side areas',
      question: 'Do side-by-side areas separate horizontally without widening internal column gaps?',
      profile: 'editorial-v5',
      nodes: [
        { id: 'l1', kind: 'component', label: 'Left A' },
        { id: 'l2', kind: 'component', label: 'Left B' },
        { id: 'r1', kind: 'component', label: 'Right A' },
        { id: 'r2', kind: 'component', label: 'Right B' },
      ],
      relations: [],
      areas: [
        { id: 'leftZone', title: 'Left domain', style: 'outline', nodes: ['l1', 'l2'] },
        { id: 'rightZone', title: 'Right domain', style: 'outline', nodes: ['r1', 'r2'] },
      ],
      layout: {
        mode: 'grid',
        cells: { l1: [0, 0], l2: [0, 1], r1: [0, 2], r2: [0, 3] },
      },
      page: {
        legend: false,
        notes: [{ id: 'bridge', text: 'Spans across inter-area boundary', cell: [1, 1, 2] }],
      },
    };

    const input = toDrawing(source);
    const built = buildScene(input, { runtime });
    expect(built.diagnostics.filter(d => d.severity === 'error')).toEqual([]);

    const grid = built.layout.grid!;
    // Editorial default horizontal gap is 48: internal columns stay 48, inter-area boundary widens to 72 (24 + 24 + 24).
    expect(grid.columnGaps).toEqual([48, 72, 48]);

    const model = drawingModel(input);
    const leftShape = built.elements.find(e => e.id === areaElementId(model, 'leftZone', 'shape'))!;
    const rightShape = built.elements.find(e => e.id === areaElementId(model, 'rightZone', 'shape'))!;
    expect(rightShape.x - (leftShape.x + leftShape.width!)).toBeCloseTo(24, 4);

    const bridgeNote = grid.noteCells.get('bridge')!;
    expect(bridgeNote.width).toBeCloseTo(
      grid.columns[2].x + grid.columns[2].width - grid.columns[1].x,
      6,
    );

    const saved = snapshot(built);
    const hydrated = hydrateSnapshot(saved);
    expect(inspectPresentation(input, saved).valid).toBe(true);
    expect(inspectAreaLayout(model, hydrated, { checkNoteBoundaries: true })).toEqual([]);
  });

  it('accounts for attached below-notes inside an exiting area before the next row', () => {
    const source: DiagramSource = {
      schemaVersion: 1,
      id: 'attached-below-note-area',
      title: 'Attached below note',
      question: 'Does an area with an attached below-note clear the next area?',
      profile: 'editorial-v5',
      nodes: [
        { id: 'a', kind: 'component', label: 'Alpha' },
        { id: 'b', kind: 'component', label: 'Beta' },
      ],
      relations: [],
      areas: [
        { id: 'topArea', title: 'Upper zone', style: 'outline', nodes: ['a'] },
        { id: 'botArea', title: 'Lower zone', style: 'outline', nodes: ['b'] },
      ],
      layout: {
        mode: 'grid',
        cells: { a: [0, 0], b: [1, 0] },
        gap: [64, 64],
      },
      page: {
        legend: false,
        notes: [
          {
            id: 'belowA',
            text: 'Detailed operational note attached below Alpha inside the upper zone.',
            below: 'a',
            area: 'topArea',
          },
        ],
      },
    };

    const input = toDrawing(source);
    const built = buildScene(input, { runtime });
    expect(built.diagnostics.filter(d => d.severity === 'error')).toEqual([]);

    const model = drawingModel(input);
    const topShape = built.elements.find(e => e.id === areaElementId(model, 'topArea', 'shape'))!;
    const botShape = built.elements.find(e => e.id === areaElementId(model, 'botArea', 'shape'))!;
    expect(botShape.y - (topShape.y + topShape.height!)).toBeCloseTo(36, 4);

    const saved = snapshot(built);
    const hydrated = hydrateSnapshot(saved);
    expect(inspectPresentation(input, saved).valid).toBe(true);
    expect(inspectAreaLayout(model, hydrated, { checkNoteBoundaries: true })).toEqual([]);
    expect(inspectPageLayout(model, hydrated)).toEqual([]);
  });

  it('keeps unrelated columns from inflating sibling rows inside a neighboring multi-row area', () => {
    const source: DiagramSource = {
      schemaVersion: 1,
      id: 'disjoint-column-area',
      title: 'Disjoint column entry',
      question: 'Does an area entering under empty space avoid inflating an unrelated column?',
      profile: 'editorial-v5',
      nodes: [
        { id: 'left0', kind: 'component', label: 'Left 0' },
        { id: 'left1', kind: 'component', label: 'Left 1' },
        { id: 'right1', kind: 'component', label: 'Right 1' },
      ],
      relations: [],
      areas: [
        { id: 'leftCol', title: 'Left column', style: 'outline', nodes: ['left0', 'left1'] },
        { id: 'rightCol', title: 'Right column', subtitle: 'Starts at row 1', style: 'outline', nodes: ['right1'] },
      ],
      layout: {
        mode: 'grid',
        cells: { left0: [0, 0], left1: [1, 0], right1: [1, 1] },
        gap: [80, 64],
      },
      page: { legend: false },
    };

    const input = toDrawing(source);
    const built = buildScene(input, { runtime });
    expect(built.diagnostics.filter(d => d.severity === 'error')).toEqual([]);
    // Nothing sits above rightCol in column 1, so leftCol's internal row gap stays at 64.
    expect(built.layout.grid!.rowGaps).toEqual([64]);
    expect(inspectPresentation(input, snapshot(built)).valid).toBe(true);
  });

  it('clears attached below-notes inside a continuing parent area before a child area on the next row', () => {
    const source: DiagramSource = {
      schemaVersion: 1,
      id: 'parent-below-note-before-child',
      title: 'Parent below-note above child area',
      question: 'Does a child area clear an attached below-note belonging to its continuing parent?',
      profile: 'editorial-v5',
      nodes: [
        { id: 'p0', kind: 'component', label: 'Parent entry' },
        { id: 'c1', kind: 'component', label: 'Child worker' },
      ],
      relations: [],
      areas: [
        { id: 'outer', title: 'Outer boundary', style: 'outline', nodes: ['p0'] },
        { id: 'inner', title: 'Inner stage', parent: 'outer', style: 'tinted', nodes: ['c1'] },
      ],
      layout: {
        mode: 'grid',
        cells: { p0: [0, 0], c1: [1, 0] },
        gap: [64, 64],
      },
      page: {
        legend: false,
        notes: [
          {
            id: 'outerNote',
            text: 'Parent note placed below Parent entry inside Outer boundary.',
            below: 'p0',
            area: 'outer',
          },
        ],
      },
    };

    const input = toDrawing(source);
    const built = buildScene(input, { runtime });
    expect(built.diagnostics.filter(d => d.severity === 'error')).toEqual([]);

    const model = drawingModel(input);
    const noteEl = built.elements.find(e => e.id === 'lm:page:parent-below-note-before-child:note:outerNote')!;
    const innerShape = built.elements.find(e => e.id === areaElementId(model, 'inner', 'shape'))!;
    expect(innerShape.y - (noteEl.y + noteEl.height!)).toBeCloseTo(36, 4);

    const saved = snapshot(built);
    const hydrated = hydrateSnapshot(saved);
    expect(inspectPresentation(input, saved).valid).toBe(true);
    expect(inspectAreaLayout(model, hydrated, { checkNoteBoundaries: true })).toEqual([]);
    expect(inspectPageLayout(model, hydrated)).toEqual([]);
  });

  it('keeps explicit generous gaps unchanged and handles attached cell notes and narrow minWidth areas', () => {
    const generous: DiagramSource = {
      schemaVersion: 1,
      id: 'generous-explicit-gap',
      title: 'Generous gap',
      question: 'Does a generous explicit vertical gap stay unchanged?',
      profile: 'editorial-v5',
      nodes: [
        { id: 'top', kind: 'component', label: 'Top' },
        { id: 'bot', kind: 'component', label: 'Bottom' },
      ],
      relations: [],
      areas: [{ id: 'lower', title: 'Lower zone', style: 'outline', nodes: ['bot'] }],
      layout: {
        mode: 'grid',
        cells: { top: [0, 0], bot: [1, 0] },
        gap: [120, 220],
      },
      page: { legend: false },
    };
    const generousBuilt = buildScene(toDrawing(generous), { runtime });
    expect(generousBuilt.layout.grid!.rowGaps).toEqual([220]);

    // Attached cell notes inside an area expand the area's horizontal/vertical span cleanly.
    const cellNoteArea: DiagramSource = {
      schemaVersion: 1,
      id: 'attached-cell-note-area',
      title: 'Attached cell note',
      question: 'Does an area containing a spanning cell note clear the next area?',
      profile: 'editorial-v5',
      nodes: [
        { id: 'a', kind: 'component', label: 'Alpha' },
        { id: 'b', kind: 'component', label: 'Beta' },
        { id: 'c', kind: 'component', label: 'Gamma' },
      ],
      relations: [],
      areas: [
        { id: 'upper', title: 'Upper zone', style: 'outline', nodes: ['a', 'b'] },
        { id: 'lower', title: 'Lower zone', style: 'outline', nodes: ['c'] },
      ],
      layout: {
        mode: 'grid',
        cells: { a: [0, 0], b: [0, 1], c: [2, 0] },
        gap: [64, 64],
      },
      page: {
        legend: false,
        notes: [{ id: 'spanNote', text: 'Attached spanning cell note inside upper zone.', cell: [1, 0, 2], area: 'upper' }],
      },
    };
    const cellNoteInput = toDrawing(cellNoteArea);
    const cellNoteBuilt = buildScene(cellNoteInput, { runtime });
    expect(cellNoteBuilt.diagnostics.filter(d => d.severity === 'error')).toEqual([]);
    const cellNoteModel = drawingModel(cellNoteInput);
    const upperShape = cellNoteBuilt.elements.find(e => e.id === areaElementId(cellNoteModel, 'upper', 'shape'))!;
    const lowerShape = cellNoteBuilt.elements.find(e => e.id === areaElementId(cellNoteModel, 'lower', 'shape'))!;
    expect(lowerShape.y - (upperShape.y + upperShape.height!)).toBeCloseTo(36, 4);
    expect(inspectPresentation(cellNoteInput, snapshot(cellNoteBuilt)).valid).toBe(true);
    expect(inspectAreaLayout(cellNoteModel, hydrateSnapshot(snapshot(cellNoteBuilt)), { checkNoteBoundaries: true })).toEqual([]);

    // Narrow single-column area hits the 208px minWidth floor and still separates from column 1 by 24px.
    const narrowSizes = new Map([
      ['narrow', { width: 100, height: 80 }],
      ['neighbor', { width: 120, height: 80 }],
    ]);
    const narrowGrid = resolveGridLayout(
      {
        edges: [],
        presentationProfile: 'editorial-v5',
        layout: {
          grid: { cells: { narrow: [0, 0], neighbor: [0, 1] }, gap: [48, 64] },
          areas: [{ id: 'tiny', title: 'Tiny', nodeIds: ['narrow'] }],
        },
      } as any,
      narrowSizes,
    );
    // narrow.x = 80, area.left = 56, area.width = 208 -> area.right = 264; neighbor.x >= 264 + 24 = 288 -> colGap = 288 - 180 = 108.
    expect(narrowGrid.columnGaps[0]).toBeCloseTo(108, 4);
    expect(narrowGrid.positions.neighbor.x - (80 - 24 + 208)).toBeCloseTo(24, 4);

    // Tall/short horizontal neighbour with rowOffset > 0 inside an entering area.
    const offsetSizes = new Map([
      ['top', { width: 200, height: 100 }],
      ['tall', { width: 200, height: 1000 }],
      ['short', { width: 200, height: 100 }],
    ]);
    const offsetGrid = resolveGridLayout(
      {
        edges: [{ id: 'e', from: 'tall', to: 'short', displayText: '' }],
        presentationProfile: 'editorial-v5',
        layout: {
          grid: { cells: { top: [0, 1], tall: [1, 0], short: [1, 1] }, gap: [64, 64] },
          areas: [{ id: 'shortZone', title: 'Short zone', nodeIds: ['short'] }],
        },
      } as any,
      offsetSizes,
    );
    // short gets rowOffset = 1000*0.1 - 100*0.9 = 10, so short.y = rowTops[1] + 10.
    // shortZone.top = short.y - (22.5 + 40) = rowTops[1] - 52.5; top.bottom = 180 -> rowTops[1] >= 180 + 36 + 52.5 = 268.5.
    expect(offsetGrid.positions.short.y - offsetGrid.rows[1].y).toBeCloseTo(10, 4);
    expect(offsetGrid.positions.short.y - 62.5 - (offsetGrid.positions.top.y + 100)).toBeCloseTo(36, 4);
  });

  it('retains cold compatibility for pre-widening and origin/dev saved grid pages with areas while rejecting mixed layouts', () => {
    const source: DiagramSource = {
      schemaVersion: 1,
      id: 'legacy-grid-area-compat',
      title: 'Legacy grid areas',
      question: 'Are pre-widening saved scenes with areas and footers still cold-admitted?',
      profile: 'c4-reference-v1',
      nodes: [
        { id: 'desk', kind: 'component', label: 'Desk' },
        { id: 'shelf', kind: 'component', label: 'Shelf' },
        { id: 'archive', kind: 'component', label: 'Archive' },
      ],
      relations: [
        { id: 'dispatch', from: 'desk', to: 'shelf', shape: 'orthogonal', label: 'archival\nbook dispatch' },
      ],
      areas: [
        { id: 'first', title: 'First zone', style: 'dashed', nodes: ['desk', 'shelf'] },
        { id: 'second', title: 'Second zone', style: 'dashed', nodes: ['archive'] },
      ],
      layout: {
        mode: 'grid',
        routing: 'orthogonal',
        cells: { desk: [0, 0], shelf: [0, 1], archive: [1, 1] },
        gap: [96, 64],
      },
      page: {
        legend: false,
        footer: 'Footer whose vertical offset from title depends on rowGaps.',
        notes: [{ id: 'span', text: 'Spanning note whose width depends on columnGaps.', cell: [1, 0, 1] }],
      },
    };

    const input = toDrawing(source);
    const fresh = buildScene(input, { runtime });
    const freshSaved = snapshot(fresh);
    expect(inspectPresentation(input, freshSaved).valid).toBe(true);

    const model = drawingModel(input);
    const sizes = new Map([...fresh.layout.boxes].map(([id, box]) => [id, { width: box.width, height: box.height }]));
    const rebuildPageWith = (options: { widenBoundaries: boolean; widenAreas: boolean }) => {
      const grid = resolveGridLayout(model, sizes, options);
      const boxes = new Map(model.nodes.map(node => [node.id, { ...sizes.get(node.id)!, ...grid.positions[node.id] }]));
      const layer = createPageLayer(model, { boxes, edgeRoutes: new Map(), grid });
      const byId = new Map([...layer.areaElements, ...layer.pageElements].map(el => [el.id, el]));
      const saved = structuredClone(freshSaved);
      for (const el of saved.elements) {
        const replacement = byId.get(el.id);
        if (replacement) {
          el.x = replacement.x;
          el.y = replacement.y;
          el.width = replacement.width;
          el.height = replacement.height;
          if (replacement.groupGeometry) saved.geometry.groupGeometry[el.id] = { ...replacement.groupGeometry };
        }
      }
      return { saved, grid };
    };

    // 1) origin/dev layout: relation-label columnGaps widening ON, area widening OFF.
    const originDev = rebuildPageWith({ widenBoundaries: true, widenAreas: false });
    expect(originDev.grid.columnGaps[0]).toBeGreaterThan(96);
    expect(originDev.grid.rowGaps[0]).toBe(64);
    expect(fresh.layout.grid!.rowGaps[0]).toBeGreaterThan(64);
    expect(
      inspectPresentation(input, originDev.saved).diagnostics.filter(d => d.code === 'PAGE_PART_POSITION_CHANGED'),
    ).toEqual([]);

    // 2) Oldest pre-widening layout: both relation-label widening and area widening OFF.
    const oldest = rebuildPageWith({ widenBoundaries: false, widenAreas: false });
    expect(oldest.grid.columnGaps[0]).toBe(96);
    expect(oldest.grid.rowGaps[0]).toBe(64);
    expect(
      inspectPresentation(input, oldest.saved).diagnostics.filter(d => d.code === 'PAGE_PART_POSITION_CHANGED'),
    ).toEqual([]);

    // 3) Mixed layout (fresh footer combined with legacy area/note layout) must be refused.
    const mixed = structuredClone(originDev.saved);
    const freshFooter = freshSaved.elements.find(e => e.id.endsWith(':role:footer'))!;
    const mixedFooter = mixed.elements.find(e => e.id.endsWith(':role:footer'))!;
    expect(freshFooter.y).not.toBeCloseTo(mixedFooter.y, 1);
    mixedFooter.y = freshFooter.y;
    mixed.geometry.groupGeometry[mixedFooter.id] = { ...freshSaved.geometry.groupGeometry[freshFooter.id] };
    expect(
      inspectPresentation(input, mixed).diagnostics.some(d => d.code === 'PAGE_PART_POSITION_CHANGED'),
    ).toBe(true);

    // 4) Single-part tamper still fails.
    const tampered = structuredClone(freshSaved);
    tampered.elements.find(e => e.id.endsWith(':role:question'))!.y += 2;
    expect(inspectPresentation(input, tampered).diagnostics.some(d => d.code === 'PAGE_PART_POSITION_CHANGED')).toBe(true);
  });

  it('handles single-track grids, non-diagram profiles, bottom-up depth limits, and cyclic area refs cleanly in resolveGridLayout', () => {
    const sizes = new Map([
      ['a', { width: 200, height: 100 }],
      ['b', { width: 200, height: 100 }],
    ]);

    const single = resolveGridLayout(
      { edges: [], layout: { grid: { cells: { a: [0, 0] } } } } as any,
      sizes,
    );
    expect(single.columnGaps).toEqual([]);
    expect(single.rowGaps).toEqual([]);

    // Non-diagram profile uses sharedAreaGeometries metrics (24px title + 28 + 24 = 82px top inset + 36 clearance)
    // and wraps multi-line titles at the solved width.
    const nonDiagram = resolveGridLayout(
      {
        edges: [],
        layout: {
          grid: { cells: { a: [0, 0], b: [1, 0] }, gap: [48, 64] },
          areas: [{ id: 'z', title: 'Zone', nodeIds: ['b'] }],
        },
      } as any,
      sizes,
    );
    expect(nonDiagram.rowGaps[0]).toBeCloseTo(30 + 28 + 24 + 36, 4);

    const nonDiagramWrapped = resolveGridLayout(
      {
        edges: [],
        layout: {
          grid: { cells: { a: [0, 0], b: [1, 0] }, gap: [48, 64] },
          areas: [{ id: 'z', title: 'Long non diagram area title that wraps across lines', nodeIds: ['b'] }],
        },
      } as any,
      sizes,
    );
    expect(nonDiagramWrapped.rowGaps[0]).toBeGreaterThan(nonDiagram.rowGaps[0]);

    // Bottom-up area chain exceeding LIMITS.areaDepth is refused even when leaves appear before parents.
    const bottomUpTooDeep = Array.from({ length: DRAW_RESOURCE_LIMITS.areaDepth + 1 }, (_, index) => ({
      id: `g${index}`,
      title: 'G',
      nodeIds: index === 0 ? ['a'] : [],
      ...(index < DRAW_RESOURCE_LIMITS.areaDepth ? { parentId: `g${index + 1}` } : {}),
    }));
    expect(() =>
      resolveGridLayout(
        {
          edges: [],
          presentationProfile: 'editorial-v5',
          layout: {
            grid: { cells: { a: [0, 0], b: [1, 0] } },
            areas: bottomUpTooDeep,
          },
        } as any,
        sizes,
      ),
    ).toThrow(LayoutResourceError);

    // Cyclic parentId is refused with LayoutResourceError instead of overflowing the stack.
    expect(() =>
      resolveGridLayout(
        {
          edges: [],
          presentationProfile: 'editorial-v5',
          layout: {
            grid: { cells: { a: [0, 0], b: [1, 0] } },
            areas: [
              { id: 'x', title: 'X', nodeIds: ['a'], parentId: 'y' },
              { id: 'y', title: 'Y', nodeIds: ['b'], parentId: 'x' },
            ],
          },
        } as any,
        sizes,
      ),
    ).toThrow(LayoutResourceError);
  });
});
