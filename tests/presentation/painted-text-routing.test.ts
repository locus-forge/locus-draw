import { beforeAll, describe, expect, it } from 'vitest';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';
import { createWorkBudget } from '../../src/limits.js';
import { ADJACENT_DETOUR_WARN_RATIO, inspectAreaLayout } from '../../src/presentation/areas.js';
import { paintedTextBox } from '../../src/presentation/layoutDiagnostics.js';
import { inspectPageLayout } from '../../src/presentation/page.js';
import { inspectPresentation, inspectSceneLayout, measureRoute } from '../../src/geometry/index.js';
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

function multiColumnGridSource(options: {
  profile?: DiagramSource['profile'];
  relationShape?: 'orthogonal' | 'straight' | 'curved';
  from?: string;
  to?: string;
  ports?: { from: { side: 'top' | 'right' | 'bottom' | 'left'; at?: number }; to: { side: 'top' | 'right' | 'bottom' | 'left'; at?: number } };
  labelPosition?: { at: number; side: 'above' | 'below' | 'left' | 'right'; gap?: number };
  topCell?: [number, number];
  areaTitle?: string;
  areaSubtitle?: string;
} = {}): DiagramSource {
  const {
    profile = 'c4-modern-v2',
    relationShape = 'orthogonal',
    from = 'center',
    to = 'top',
    ports = { from: { side: 'top', at: 0.5 }, to: { side: 'bottom', at: 0.5 } },
    labelPosition,
    topCell = [0, 2],
    areaTitle = 'Local runtime',
    areaSubtitle = 'On-device pipeline',
  } = options;
  const wide = profile === 'c4-modern-v2' ? { size: 'wide' as const } : {};
  return {
    schemaVersion: 1,
    id: 'painted-text-grid',
    title: 'System overview',
    question: 'Do routes clear painted text without detouring around empty whitespace?',
    profile,
    nodes: [
      { id: 'farLeft', kind: 'component', label: 'External client', ...wide },
      { id: 'left', kind: 'container', label: 'Client shell', ...wide },
      { id: 'center', kind: 'container', label: 'Core engine', ...wide },
      { id: 'right', kind: 'container', label: 'Worker pool', ...wide },
      { id: 'bottom', kind: 'store', label: 'Local store', ...wide },
      { id: 'top', kind: 'external', label: 'Remote seam', ...wide },
    ],
    relations: [
      {
        id: 'r-vertical',
        from,
        to,
        shape: relationShape,
        ports,
        label: 'sync bridge',
        ...(labelPosition ? { labelPosition } : {}),
      },
    ],
    areas: [
      {
        id: 'runtimeZone',
        title: areaTitle,
        subtitle: areaSubtitle,
        style: profile === 'c4-reference-v1' ? 'dashed' : 'outline',
        nodes: ['left', 'center', 'right', 'bottom'],
      },
    ],
    layout: {
      mode: 'grid',
      cells: {
        top: topCell,
        farLeft: [1, 0],
        left: [1, 1],
        center: [1, 2],
        right: [1, 3],
        bottom: [2, 2],
      },
      gap: [152, 180],
    },
    page: { legend: false },
  };
}

describe('painted text obstacle bounds in grid corridors', () => {
  it.each(['orthogonal', 'straight', 'curved'] as const)(
    'routes directly across empty area title/subtitle whitespace for %s shape',
    (shape) => {
      const input = toDrawing(multiColumnGridSource({
        relationShape: shape,
        labelPosition: { at: 0.25, side: 'right', gap: 10 },
      }));
      const built = buildScene(input, { runtime });
      expect(built.diagnostics.filter(d => d.severity === 'error')).toEqual([]);

      const saved = snapshot(built);
      const hydrated = hydrateSnapshot(saved);
      const model = drawingModel(input);

      const areaShape = built.elements.find(e => e.id === 'lm:area:painted-text-grid:runtimeZone:shape')!;
      const areaTitle = built.elements.find(e => e.id === 'lm:area:painted-text-grid:runtimeZone:title')!;
      const areaSubtitle = built.elements.find(e => e.id === 'lm:area:painted-text-grid:runtimeZone:subtitle')!;
      expect(areaTitle.width).toBeCloseTo(areaShape.width! - 48, 4);
      expect(areaSubtitle.width).toBeCloseTo(areaShape.width! - 48, 4);

      const arrow = built.elements.find(e => e.id === 'lm:edge:r-vertical:arrow')!;
      const pts = worldPoints(arrow);
      expect(pts).toHaveLength(2);
      expect(pts[0][0]).toBeCloseTo(pts[1][0], 6);
      expect(Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1])).toBeCloseTo(180, 4);

      expect(inspectPresentation(input, saved).valid).toBe(true);

      const areaWarnings = inspectAreaLayout(model, hydrated);
      expect(areaWarnings.filter(w => w.code === 'EDGE_ROUTE_DETOUR' || w.code === 'ADJACENT_EDGE_DETOUR')).toEqual([]);

      const sceneLayout = inspectSceneLayout(saved);
      expect(sceneLayout.complete).toBe(true);
      expect(sceneLayout.counts.edgeTextIntersections).toBe(0);
      expect(sceneLayout.counts.textOverlaps).toBe(0);

      expect(inspectPageLayout(model, hydrated)).toEqual([]);
    },
  );

  it('uses handwritten metrics consistently and clears centered c4-reference-v1 whitespace', () => {
    const handwrittenInput = toDrawing(multiColumnGridSource({ relationShape: 'orthogonal' }));
    const handwrittenBuilt = buildScene(handwrittenInput, { runtime, style: 'handwritten' });
    expect(handwrittenBuilt.diagnostics.filter(d => d.severity === 'error')).toEqual([]);
    const handwrittenArrow = handwrittenBuilt.elements.find(e => e.id === 'lm:edge:r-vertical:arrow')!;
    expect(worldPoints(handwrittenArrow)).toHaveLength(2);
    const handwrittenSaved = snapshot(handwrittenBuilt);
    expect(inspectPresentation(handwrittenInput, handwrittenSaved).valid).toBe(true);
    expect(inspectSceneLayout(handwrittenSaved).counts.edgeTextIntersections).toBe(0);
    expect(inspectPageLayout(drawingModel(handwrittenInput), hydrateSnapshot(handwrittenSaved))).toEqual([]);

    const centeredInput = toDrawing(multiColumnGridSource({
      profile: 'c4-reference-v1',
      relationShape: 'orthogonal',
      from: 'left',
      to: 'top',
      topCell: [0, 1],
      areaTitle: 'Core',
      areaSubtitle: 'Local',
    }));
    const centeredBuilt = buildScene(centeredInput, { runtime });
    const centeredSaved = snapshot(centeredBuilt);
    const centeredArrow = centeredBuilt.elements.find(e => e.id === 'lm:edge:r-vertical:arrow')!;
    const centeredPts = worldPoints(centeredArrow);
    expect(centeredPts).toHaveLength(2);
    expect(Math.hypot(centeredPts[1][0] - centeredPts[0][0], centeredPts[1][1] - centeredPts[0][1])).toBeCloseTo(180, 4);
    expect(inspectPresentation(centeredInput, centeredSaved).valid).toBe(true);
    expect(inspectSceneLayout(centeredSaved).counts.edgeTextIntersections).toBe(0);
    expect(inspectPageLayout(drawingModel(centeredInput), hydrateSnapshot(centeredSaved))).toEqual([]);
  });

  it.each([
    ['orthogonal', 'upward', 'left', 'top', { from: { side: 'top' as const, at: 0.5 }, to: { side: 'bottom' as const, at: 0.5 } }],
    ['orthogonal', 'downward', 'top', 'left', { from: { side: 'bottom' as const, at: 0.5 }, to: { side: 'top' as const, at: 0.5 } }],
    ['rounded', 'upward', 'left', 'top', { from: { side: 'top' as const, at: 0.5 }, to: { side: 'bottom' as const, at: 0.5 } }],
    ['curved', 'upward', 'left', 'top', { from: { side: 'top' as const, at: 0.5 }, to: { side: 'bottom' as const, at: 0.5 } }],
  ])(
    'takes a tight local %s detour (%s) around painted area title + subtitle instead of jumping to the outer perimeter',
    (shape, _dir, from, to, ports) => {
      const input = toDrawing(multiColumnGridSource({
        relationShape: shape,
        from,
        to,
        ports,
        topCell: [0, 1],
        areaTitle: 'Local runtime processing core',
        areaSubtitle: 'On-device pipeline execution layer',
      }));
      const built = buildScene(input, { runtime });
      expect(built.diagnostics.filter(d => d.severity === 'error')).toEqual([]);

      const saved = snapshot(built);
      const hydrated = hydrateSnapshot(saved);
      const model = drawingModel(input);

      const budget = createWorkBudget('inspection');
      const titleEl = built.elements.find(e => e.id === 'lm:area:painted-text-grid:runtimeZone:title')!;
      const subtitleEl = built.elements.find(e => e.id === 'lm:area:painted-text-grid:runtimeZone:subtitle')!;
      const paintedTitle = paintedTextBox(titleEl as any, budget)!;
      const paintedSubtitle = paintedTextBox(subtitleEl as any, budget)!;
      const leftCard = built.elements.find(e => e.id === 'lm:node:left:shape')!;
      const farLeftCard = built.elements.find(e => e.id === 'lm:node:farLeft:shape')!;
      const centerCard = built.elements.find(e => e.id === 'lm:node:center:shape')!;
      const portX = leftCard.x + leftCard.width! / 2;

      // Confirm the direct centerline genuinely intersects the painted glyphs of both title and subtitle.
      expect(portX).toBeGreaterThan(paintedTitle.x);
      expect(portX).toBeLessThan(paintedTitle.x + paintedTitle.width);
      expect(portX).toBeGreaterThan(paintedSubtitle.x);
      expect(portX).toBeLessThan(paintedSubtitle.x + paintedSubtitle.width);

      const arrow = built.elements.find(e => e.id === 'lm:edge:r-vertical:arrow')!;
      const pts = worldPoints(arrow);
      expect(pts.length).toBeGreaterThan(2);
      const xs = pts.map(p => p[0]);
      // Local detour stays tight around the painted title/subtitle cluster inside the gap, never wrapping around farLeft or center.
      expect(Math.min(...xs)).toBeGreaterThan(farLeftCard.x + farLeftCard.width!);
      expect(Math.max(...xs)).toBeLessThan(centerCard.x);
      expect(measureRoute(arrow).length).toBeLessThan(600);

      expect(inspectSceneLayout(saved).counts.edgeTextIntersections).toBe(0);
      expect(inspectPageLayout(model, hydrated)).toEqual([]);
      expect(inspectPresentation(input, saved).valid).toBe(true);
    },
  );

  it('still reports edgeTextIntersections and PAGE_GRAPH_COLLISION when an arrow crosses painted text glyphs', () => {
    const input = toDrawing(multiColumnGridSource({ relationShape: 'orthogonal' }));
    const built = buildScene(input, { runtime });
    const saved = snapshot(built);
    const hydrated = hydrateSnapshot(saved);
    const model = drawingModel(input);

    const titleEl = hydrated.find(e => e.id === 'lm:area:painted-text-grid:runtimeZone:title')!;
    const arrowEl = hydrated.find(e => e.id === 'lm:edge:r-vertical:arrow')!;
    const painted = paintedTextBox(titleEl as any, createWorkBudget('inspection'))!;
    const crossX = painted.x + painted.width / 2;
    const savedArrow = saved.elements.find(e => e.id === 'lm:edge:r-vertical:arrow')!;

    for (const el of [arrowEl, savedArrow]) {
      el.x = crossX;
      el.y = painted.y + painted.height + 20;
      el.points = [[0, 0], [0, -painted.height - 40]];
      el.width = 0;
      el.height = painted.height + 40;
    }

    expect(inspectSceneLayout(saved).counts.edgeTextIntersections).toBeGreaterThan(0);
    expect(inspectPageLayout(model, hydrated)).toContainEqual({
      code: 'PAGE_GRAPH_COLLISION',
      ids: [titleEl.id, arrowEl.id],
    });
  });

  it('forwards editorial-v5 typography advances to painted-text routing and layout checks', () => {
    const v5Title = '«А»\u00A0'.repeat(15) + '№1\u00A0₽';
    const input = toDrawing({
      schemaVersion: 1,
      id: 'v5-painted-typography',
      title: 'System overview',
      question: 'Do editorial-v5 extended typography glyphs stay clear?',
      profile: 'editorial-v5',
      nodes: [
        { id: 'left', kind: 'component', label: 'Client shell' },
        { id: 'center', kind: 'component', label: 'Core engine' },
        { id: 'right', kind: 'component', label: 'Worker pool' },
        { id: 'top', kind: 'component', label: 'Remote seam' },
      ],
      relations: [
        {
          id: 'r-v5',
          from: 'center',
          to: 'top',
          shape: 'orthogonal',
          ports: { from: { side: 'top', at: 0.5 }, to: { side: 'bottom', at: 0.5 } },
        },
      ],
      areas: [
        {
          id: 'zone',
          title: v5Title,
          subtitle: '«Pipeline»\u00A0–\u00A0№2\u00A050\u00A0₽',
          style: 'outline',
          nodes: ['left', 'center', 'right'],
        },
      ],
      layout: {
        mode: 'grid',
        cells: { top: [0, 2], left: [1, 1], center: [1, 2], right: [1, 3] },
        gap: [152, 180],
      },
      page: { legend: false },
    });
    const built = buildScene(input, { runtime });
    expect(built.diagnostics.filter(d => d.severity === 'error')).toEqual([]);

    const saved = snapshot(built);
    const hydrated = hydrateSnapshot(saved);
    const model = drawingModel(input);
    const titleEl = built.elements.find(e => e.id === 'lm:area:v5-painted-typography:zone:title')!;
    const budget = createWorkBudget('inspection');
    const withoutTypography = paintedTextBox(titleEl as any, budget, { typography: false })!;
    const withTypography = paintedTextBox(titleEl as any, budget, { typography: true })!;
    expect(withTypography.width).toBeLessThan(withoutTypography.width - 50);

    // The centerline of center -> top lies in the corridor between withTypography and withoutTypography.
    const arrow = built.elements.find(e => e.id === 'lm:edge:r-v5:arrow')!;
    const pts = worldPoints(arrow);
    expect(pts).toHaveLength(2);
    expect(pts[0][0]).toBeGreaterThan(withTypography.x + withTypography.width);
    expect(pts[0][0]).toBeLessThan(withoutTypography.x + withoutTypography.width);

    expect(inspectPresentation(input, saved).valid).toBe(true);
    expect(inspectPageLayout(model, hydrated)).toEqual([]);
    expect(inspectAreaLayout(model, hydrated, { checkNoteBoundaries: true })).toEqual([]);
    const sceneLayout = inspectSceneLayout(saved);
    expect(sceneLayout.complete).toBe(true);
    expect(sceneLayout.counts.edgeTextIntersections).toBe(0);
  });
});

describe('ADJACENT_EDGE_DETOUR diagnostics with declared ports', () => {
  function detourFixture(
    ports?: { from?: { side: 'top' | 'right' | 'bottom' | 'left'; at?: number }; to?: { side: 'top' | 'right' | 'bottom' | 'left'; at?: number } },
    waypoints?: { x: number; y: number }[],
  ) {
    const source: DiagramSource = {
      schemaVersion: 1,
      id: 'adjacent-port-detour',
      title: 'Adjacent detour',
      question: 'When should facing declared ports warn on detours?',
      profile: 'editorial-v4',
      nodes: [
        { id: 'bottomCard', kind: 'component', label: 'Bottom card', size: 'extra-wide' },
        { id: 'topCard', kind: 'component', label: 'Top card', size: 'extra-wide' },
      ],
      relations: [
        {
          id: 'r-adj',
          from: 'bottomCard',
          to: 'topCard',
          shape: 'orthogonal',
          ...(ports ? { ports } : {}),
          ...(waypoints ? { route: { waypoints } } : {}),
        },
      ],
      layout: {
        mode: 'grid',
        cells: { topCard: [0, 0], bottomCard: [1, 0] },
        gap: [120, 120],
      },
      page: { legend: false },
    };
    const input = toDrawing(source);
    const built = buildScene(input, { runtime });
    const hydrated = hydrateSnapshot(snapshot(built));
    const model = drawingModel(input);
    const bottomShape = hydrated.find(e => e.id === 'lm:node:bottomCard:shape')!;
    const topShape = hydrated.find(e => e.id === 'lm:node:topCard:shape')!;
    const arrow = hydrated.find(e => e.id === 'lm:edge:r-adj:arrow')!;
    // Force a long ~560px detour (gap is 120px, so ratio > 4.5x > ADJACENT_DETOUR_WARN_RATIO).
    const sx = bottomShape.x + bottomShape.width! / 2;
    const sy = bottomShape.y;
    const tx = topShape.x + topShape.width! / 2;
    const ty = topShape.y + topShape.height!;
    arrow.x = sx;
    arrow.y = sy;
    arrow.points = [
      [0, 0],
      [0, -24],
      [220, -24],
      [220, ty - sy + 24],
      [tx - sx, ty - sy + 24],
      [tx - sx, ty - sy],
    ];
    return inspectAreaLayout(model, hydrated).filter((w: any) => w.code === 'ADJACENT_EDGE_DETOUR');
  }

  it('emits ADJACENT_EDGE_DETOUR when declared ports target facing sides without waypoints', () => {
    const bothFacing = detourFixture({ from: { side: 'top', at: 0.5 }, to: { side: 'bottom', at: 0.5 } });
    expect(bothFacing).toHaveLength(1);
    expect(bothFacing[0].limit).toBe(ADJACENT_DETOUR_WARN_RATIO);
    expect(bothFacing[0].value).toBeGreaterThan(ADJACENT_DETOUR_WARN_RATIO);

    const singleFacing = detourFixture({ from: { side: 'top', at: 0.5 } });
    expect(singleFacing).toHaveLength(1);
  });

  it('suppresses ADJACENT_EDGE_DETOUR for non-facing declared ports or explicit waypoints', () => {
    expect(detourFixture({ from: { side: 'bottom', at: 0.5 }, to: { side: 'bottom', at: 0.5 } })).toEqual([]);
    expect(detourFixture({ from: { side: 'left', at: 0.5 }, to: { side: 'bottom', at: 0.5 } })).toEqual([]);
    expect(detourFixture(
      { from: { side: 'top', at: 0.5 }, to: { side: 'bottom', at: 0.5 } },
      [{ x: 400, y: 150 }],
    )).toEqual([]);
  });
});
