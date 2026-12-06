import { beforeAll, describe, expect, it } from 'vitest';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';
import { createWorkBudget, DRAW_RESOURCE_LIMITS, LayoutResourceError } from '../../src/limits.js';
import { inspectPresentation, inspectSceneLayout, measureRoute } from '../../src/geometry/index.js';
import { inspectAreaLayout } from '../../src/presentation/areas.js';
import { paintedTextBox } from '../../src/presentation/layoutDiagnostics.js';
import { inspectPageLayout } from '../../src/presentation/page.js';
import {
  createDetourContext,
  DETOUR_CLOSE_LENGTH_TOLERANCE,
  diagramRoute,
  selectRelationPair,
} from '../../src/presentation/relationLabels.js';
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

function areaHeaderDetourSource(options: {
  routing?: 'orthogonal' | 'rounded' | 'curved';
  verticalId?: string;
  verticalLabel?: string;
  extraNodes?: DiagramSource['nodes'];
  extraCells?: Record<string, [number, number]>;
  extraRelations?: DiagramSource['relations'];
  areaTitle?: string;
  areaNodes?: string[];
  topCell?: [number, number];
  gap?: [number, number];
  verticalPorts?: { from?: { side: 'top' | 'right' | 'bottom' | 'left'; at?: number }; to?: { side: 'top' | 'right' | 'bottom' | 'left'; at?: number } };
} = {}): DiagramSource {
  const {
    routing = 'orthogonal',
    verticalId = 'r-vertical',
    verticalLabel = 'telemetry upload bridge',
    extraNodes = [],
    extraCells = {},
    extraRelations = [],
    areaTitle = 'Protected area header spanning across core card',
    areaNodes = ['center'],
    topCell = [0, 1],
    gap = [152, 160],
    verticalPorts,
  } = options;
  return {
    schemaVersion: 1,
    id: 'smart-detour-side',
    title: 'Smart detour side selection',
    question: 'Does a detour around an area header choose the cleaner side?',
    profile: 'c4-modern-v2',
    nodes: [
      { id: 'top', kind: 'external', label: 'Remote seam', size: 'wide' },
      { id: 'center', kind: 'container', label: 'Core engine', size: 'wide' },
      ...extraNodes,
    ],
    relations: [
      {
        id: verticalId,
        from: 'center',
        to: 'top',
        label: verticalLabel,
        ...(verticalPorts ? { ports: verticalPorts } : {}),
      },
      ...extraRelations,
    ],
    areas: [
      {
        id: 'runtimeZone',
        title: areaTitle,
        style: 'outline',
        nodes: areaNodes,
      },
    ],
    layout: {
      mode: 'grid',
      routing,
      cells: {
        top: topCell,
        center: [1, 1],
        ...extraCells,
      },
      gap,
    },
    page: { legend: false },
  };
}

describe('smart left vs right detour side selection around area headers', () => {
  it.each(['orthogonal', 'rounded'] as const)(
    'routes around the unoccupied right side when the left port is occupied (%s)',
    (routing) => {
      const input = toDrawing(areaHeaderDetourSource({
        routing,
        verticalId: 'a-vertical',
        extraNodes: [
          { id: 'left', kind: 'component', label: 'Client shell', size: 'wide' },
          { id: 'right', kind: 'component', label: 'Worker pool', size: 'wide' },
        ],
        extraCells: { left: [1, 0], right: [1, 2] },
        extraRelations: [
          // Intentionally sorted after a-vertical by ID to confirm order-independent sibling detection.
          { id: 'z-left-sibling', from: 'left', to: 'center', label: 'sync state' },
        ],
      }));
      const built = buildScene(input, { runtime });
      expect(built.diagnostics.filter(d => d.severity === 'error')).toEqual([]);

      const center = built.elements.find(e => e.id === 'lm:node:center:shape')!;
      const arrow = built.elements.find(e => e.id === 'lm:edge:a-vertical:arrow')!;
      const pts = worldPoints(arrow);
      expect(pts.length).toBeGreaterThan(2);
      // Should choose the clean right corridor instead of piling onto center's occupied left port.
      expect(Math.max(...pts.map(p => p[0]))).toBeGreaterThan(center.x + center.width!);
      expect(Math.min(...pts.map(p => p[0]))).toBeGreaterThanOrEqual(center.x + center.width! - 1);

      const saved = snapshot(built);
      const hydrated = hydrateSnapshot(saved);
      const model = drawingModel(input);
      expect(inspectPresentation(input, saved).valid).toBe(true);
      expect(inspectSceneLayout(saved).counts.edgeTextIntersections).toBe(0);
      expect(inspectSceneLayout(saved).counts.textOverlaps).toBe(0);
      expect(inspectPageLayout(model, hydrated)).toEqual([]);
      expect(inspectAreaLayout(model, hydrated).filter(w => w.code === 'EDGE_ROUTE_DETOUR')).toEqual([]);
    },
  );

  it('chooses the clean right side even when a sibling occupies the left side at a non-overlapping port fraction', () => {
    const input = toDrawing(areaHeaderDetourSource({
      routing: 'orthogonal',
      verticalId: 'a-vertical',
      extraNodes: [
        { id: 'left', kind: 'component', label: 'Client shell', size: 'wide' },
      ],
      extraCells: { left: [1, 0] },
      extraRelations: [
        {
          id: 'z-left-lower',
          from: 'left',
          to: 'center',
          ports: { from: { side: 'right', at: 0.85 }, to: { side: 'left', at: 0.85 } },
        },
      ],
    }));
    const built = buildScene(input, { runtime });
    expect(built.diagnostics.filter(d => d.severity === 'error')).toEqual([]);

    const center = built.elements.find(e => e.id === 'lm:node:center:shape')!;
    const arrow = built.elements.find(e => e.id === 'lm:edge:a-vertical:arrow')!;
    const pts = worldPoints(arrow);
    expect(Math.max(...pts.map(p => p[0]))).toBeGreaterThan(center.x + center.width!);
    expect(Math.min(...pts.map(p => p[0]))).toBeGreaterThanOrEqual(center.x + center.width! - 1);
  });

  it('chooses the clean left side when the right port is occupied instead', () => {
    const input = toDrawing(areaHeaderDetourSource({
      routing: 'orthogonal',
      verticalId: 'a-vertical',
      extraNodes: [
        { id: 'left', kind: 'component', label: 'Client shell', size: 'wide' },
        { id: 'right', kind: 'component', label: 'Worker pool', size: 'wide' },
      ],
      extraCells: { left: [1, 0], right: [1, 2] },
      extraRelations: [
        { id: 'z-right-sibling', from: 'center', to: 'right', label: 'dispatch work' },
      ],
    }));
    const built = buildScene(input, { runtime });
    expect(built.diagnostics.filter(d => d.severity === 'error')).toEqual([]);

    const center = built.elements.find(e => e.id === 'lm:node:center:shape')!;
    const arrow = built.elements.find(e => e.id === 'lm:edge:a-vertical:arrow')!;
    const pts = worldPoints(arrow);
    expect(Math.min(...pts.map(p => p[0]))).toBeLessThan(center.x);
    expect(Math.max(...pts.map(p => p[0]))).toBeLessThanOrEqual(center.x + 1);
  });

  it('avoids an adjacent corridor occupied by a sibling vertical edge label even with no shared port', () => {
    const buildCorridor = (siblingLabel?: string) => {
      const input = toDrawing(areaHeaderDetourSource({
        routing: 'orthogonal',
        verticalId: 'a-vertical',
        verticalLabel: 'primary telemetry pipeline upload',
        extraNodes: [
          { id: 'topLeft', kind: 'component', label: 'Audit sink', size: 'wide' },
          { id: 'left', kind: 'component', label: 'Audit source', size: 'wide' },
        ],
        extraCells: { topLeft: [0, 0], left: [1, 0] },
        extraRelations: [
          {
            id: 'z-corridor-label',
            from: 'left',
            to: 'topLeft',
            ...(siblingLabel ? { label: siblingLabel } : {}),
            ports: { from: { side: 'right', at: 0.2 }, to: { side: 'right', at: 0.8 } },
          },
        ],
        gap: [152, 180],
      }));
      return { input, built: buildScene(input, { runtime }) };
    };

    // Control: when the distant sibling in the left corridor is unlabeled (72px away, no shared port),
    // the default left detour stays untouched.
    const control = buildCorridor(undefined);
    const controlCenter = control.built.elements.find(e => e.id === 'lm:node:center:shape')!;
    const controlPts = worldPoints(control.built.elements.find(e => e.id === 'lm:edge:a-vertical:arrow')!);
    expect(Math.min(...controlPts.map(p => p[0]))).toBeLessThan(controlCenter.x);

    // With a wide sibling label projecting into the left corridor, the detour switches to the clean right side.
    const { input, built } = buildCorridor('audit events stream');
    expect(built.diagnostics.filter(d => d.severity === 'error')).toEqual([]);

    const center = built.elements.find(e => e.id === 'lm:node:center:shape')!;
    const arrow = built.elements.find(e => e.id === 'lm:edge:a-vertical:arrow')!;
    const pts = worldPoints(arrow);
    expect(Math.max(...pts.map(p => p[0]))).toBeGreaterThan(center.x + center.width!);
    expect(Math.min(...pts.map(p => p[0]))).toBeGreaterThanOrEqual(center.x + center.width! - 1);

    const saved = snapshot(built);
    const hydrated = hydrateSnapshot(saved);
    const model = drawingModel(input);
    expect(inspectPresentation(input, saved).valid).toBe(true);
    expect(inspectSceneLayout(saved).counts.edgeTextIntersections).toBe(0);
    expect(inspectSceneLayout(saved).counts.textOverlaps).toBe(0);
    expect(inspectPageLayout(model, hydrated)).toEqual([]);
  });

  it('prefers the clean right side over a slightly shorter congested left side within DETOUR_CLOSE_LENGTH_TOLERANCE', () => {
    // top is narrower (220px vs center 260px) and left-aligned at x=400:
    // left->left horizontal legs = 40 + 40 = 80; right->right horizontal legs = 40 + 80 = 120 (+40px longer, within 120px tolerance).
    const boxes = new Map([
      ['top', { x: 400, y: 0, width: 220, height: 100 }],
      ['center', { x: 400, y: 280, width: 260, height: 100 }],
      ['left', { x: 80, y: 280, width: 200, height: 100 }],
    ]);
    const headerObstacle = { x: 390, y: 165, width: 280, height: 42 };
    const model = drawingModel(toDrawing({
      schemaVersion: 1,
      id: 'near-equal-default-detour',
      title: 'Near-equal default detour',
      question: 'Does a clean slightly longer detour beat a congested shorter detour?',
      profile: 'c4-modern-v2',
      nodes: [
        { id: 'top', label: 'Top' },
        { id: 'center', label: 'Center' },
        { id: 'left', label: 'Left' },
      ],
      relations: [
        { id: 'r-main', from: 'center', to: 'top' },
        { id: 'r-left', from: 'left', to: 'center', label: 'sync' },
      ],
      layout: {
        mode: 'explicit',
        routing: 'orthogonal',
        positions: { top: { x: 400, y: 0 }, center: { x: 400, y: 280 }, left: { x: 80, y: 280 } },
      },
      page: { legend: false },
    }));
    const mainEdge = model.edges.find(e => e.id === 'r-main')!;
    const mainRoute = { sourceSide: 'top' as const, targetSide: 'bottom' as const, points: [[530, 280], [510, 100]] };

    // Control without congestion: shorter left->left wins.
    const cleanRoute = diagramRoute(model, mainEdge, mainRoute, boxes, [headerObstacle]);
    expect(Math.min(...cleanRoute.map(p => p[0]))).toBeLessThan(400);

    // With left port + corridor occupied by r-left: clean right->right (only +40px longer) wins.
    const budget = createWorkBudget();
    const initialRoutes = new Map([
      ['r-main', mainRoute],
      ['r-left', { sourceSide: 'right' as const, targetSide: 'left' as const, points: [[280, 330], [400, 330]] }],
    ]);
    const context = createDetourContext(model, model.edges, initialRoutes, new Map(), boxes, budget);
    const smartRoute = diagramRoute(model, mainEdge, mainRoute, boxes, [headerObstacle], budget, context);
    expect(Math.max(...smartRoute.map(p => p[0]))).toBeGreaterThan(660);
    expect(Math.min(...smartRoute.map(p => p[0]))).toBeGreaterThanOrEqual(620);
  });

  it('selects the cleaner side on near-equal left vs right local header detours for declared ports and curved routing', () => {
    const boxes = new Map([
      ['top', { x: 400, y: 0, width: 260, height: 100 }],
      ['center', { x: 400, y: 280, width: 260, height: 100 }],
      ['leftTop', { x: 120, y: 0, width: 180, height: 100 }],
      ['leftBottom', { x: 120, y: 280, width: 180, height: 100 }],
    ]);
    // Area header centered slightly left of center's centerline (530):
    // leftEdge = 378 (excursion 2*152 = 304), rightEdge = 694 (excursion 2*164 = 328 -> 24px longer).
    const headerObstacle = { x: 390, y: 165, width: 292, height: 42 };
    for (const routing of ['orthogonal', 'curved'] as const) {
      const model = drawingModel(toDrawing({
        schemaVersion: 1,
        id: `local-detour-${routing}`,
        title: 'Local header detour',
        question: 'Does a near-equal local detour pick the cleaner side?',
        profile: 'c4-modern-v2',
        nodes: [
          { id: 'top', label: 'Top' },
          { id: 'center', label: 'Center' },
          { id: 'leftTop', label: 'Left Top' },
          { id: 'leftBottom', label: 'Left Bottom' },
        ],
        relations: [
          {
            id: 'r-main',
            from: 'center',
            to: 'top',
            ports: { from: { side: 'top', at: 0.5 }, to: { side: 'bottom', at: 0.5 } },
          },
          {
            id: 'r-left-corridor',
            from: 'leftBottom',
            to: 'leftTop',
            label: 'corridor audit stream',
          },
        ],
        layout: {
          mode: 'explicit',
          routing,
          positions: {
            top: { x: 400, y: 0 },
            center: { x: 400, y: 280 },
            leftTop: { x: 120, y: 0 },
            leftBottom: { x: 120, y: 280 },
          },
        },
        page: { legend: false },
      }));
      const mainEdge = model.edges.find(e => e.id === 'r-main')!;
      const initialRoutes = new Map([
        ['r-main', { sourceSide: 'top' as const, targetSide: 'bottom' as const, points: [[530, 280], [530, 100]] }],
        // Sibling vertical route running at x=366 right beside leftEdge=378 with a label spanning across leftEdge.
        ['r-left-corridor', {
          sourceSide: 'right' as const,
          targetSide: 'right' as const,
          points: [[300, 330], [366, 330], [366, 50], [300, 50]],
        }],
      ]);
      const budget = createWorkBudget();
      const context = createDetourContext(model, model.edges, initialRoutes, new Map(), boxes, budget);
      // Control without congestion context: the slightly shorter left local detour wins.
      const cleanRouted = diagramRoute(model, mainEdge, initialRoutes.get('r-main')!, boxes, [headerObstacle]);
      expect(Math.min(...cleanRouted.map(p => p[0]))).toBeLessThan(headerObstacle.x);

      const routed = diagramRoute(model, mainEdge, initialRoutes.get('r-main')!, boxes, [headerObstacle], budget, context);
      // Explicit top/bottom ports stay exact.
      expect(routed[0]).toEqual([530, 280]);
      expect(routed.at(-1)).toEqual([530, 100]);
      // Detour goes right around the header (x ~ 694) instead of crowding the left corridor (x ~ 378).
      expect(Math.max(...routed.map(p => p[0]))).toBeGreaterThan(headerObstacle.x + headerObstacle.width);
      expect(Math.min(...routed.map(p => p[0]))).toBeGreaterThanOrEqual(530);
    }
  });

  it('keeps Stage 1 and Stage 2 consistent for curved routing in full buildScene builds', () => {
    const input = toDrawing(areaHeaderDetourSource({
      routing: 'curved',
      verticalId: 'a-vertical',
      extraNodes: [
        { id: 'left', kind: 'component', label: 'Client shell', size: 'wide' },
        { id: 'right', kind: 'component', label: 'Worker pool', size: 'wide' },
      ],
      extraCells: { left: [1, 0], right: [1, 2] },
      extraRelations: [
        // Occupies center's right port so a curved detour should avoid the right side and use the clean left side.
        { id: 'z-right-sibling', from: 'center', to: 'right', label: 'dispatch work' },
      ],
    }));
    const built = buildScene(input, { runtime });
    expect(built.diagnostics.filter(d => d.severity === 'error')).toEqual([]);

    const center = built.elements.find(e => e.id === 'lm:node:center:shape')!;
    const arrow = built.elements.find(e => e.id === 'lm:edge:a-vertical:arrow')!;
    const pts = worldPoints(arrow);
    expect(Math.min(...pts.map(p => p[0]))).toBeLessThan(center.x);
    expect(Math.max(...pts.map(p => p[0]))).toBeLessThanOrEqual(center.x + center.width! / 2 + 1);

    const saved = snapshot(built);
    const hydrated = hydrateSnapshot(saved);
    const model = drawingModel(input);
    expect(inspectPresentation(input, saved).valid).toBe(true);
    expect(inspectSceneLayout(saved).counts.edgeTextIntersections).toBe(0);
    expect(inspectPageLayout(model, hydrated)).toEqual([]);
  });

  it('penalizes 5px-spaced parallel corridors monotonically in Stage 2 selectRelationPair', () => {
    // top is slightly narrower than center (left->left is 20px shorter than right->right).
    // A sibling vertical segment runs 5px away from left->left (4 < d <= 6), outside pairScore's 4px contact clearance.
    const boxes = new Map([
      ['top', { x: 400, y: 0, width: 240, height: 100 }],
      ['center', { x: 400, y: 280, width: 260, height: 100 }],
      ['leftTop', { x: 80, y: 0, width: 180, height: 100 }],
      ['leftBottom', { x: 80, y: 280, width: 180, height: 100 }],
    ]);
    const headerObstacle = { x: 390, y: 165, width: 280, height: 42 };
    const model = drawingModel(toDrawing({
      schemaVersion: 1,
      id: 'stage2-parallel-5px',
      title: 'Stage 2 5px parallel corridor',
      question: 'Does Stage 2 avoid reverting onto a 5px-spaced parallel sibling?',
      profile: 'c4-modern-v2',
      nodes: [
        { id: 'top', label: 'Top' },
        { id: 'center', label: 'Center' },
        { id: 'leftTop', label: 'Left Top' },
        { id: 'leftBottom', label: 'Left Bottom' },
      ],
      relations: [
        { id: 'r-main', from: 'center', to: 'top' },
        { id: 'r-parallel', from: 'leftBottom', to: 'leftTop' },
      ],
      layout: {
        mode: 'explicit',
        routing: 'orthogonal',
        positions: {
          top: { x: 400, y: 0 },
          center: { x: 400, y: 280 },
          leftTop: { x: 80, y: 0 },
          leftBottom: { x: 80, y: 280 },
        },
      },
      page: { legend: false },
    }));
    const mainEdge = model.edges.find(e => e.id === 'r-main')!;
    const mainRoute = { sourceSide: 'top' as const, targetSide: 'bottom' as const, points: [[530, 280], [520, 100]] };
    // left->left runs at x = 360; sibling runs parallel at x = 355 (exactly 5px apart!).
    const parallelPts = [[260, 330], [355, 330], [355, 50], [260, 50]];
    const initialRoutes = new Map([
      ['r-main', mainRoute],
      ['r-parallel', { sourceSide: 'right' as const, targetSide: 'right' as const, points: parallelPts }],
    ]);
    const budget = createWorkBudget();
    const context = createDetourContext(model, model.edges, initialRoutes, new Map(), boxes, budget);
    const stage1 = diagramRoute(model, mainEdge, mainRoute, boxes, [headerObstacle], budget, context);
    // Stage 1 picks clean right->right (x = 700, 20px longer than left->left at x = 360).
    expect(Math.max(...stage1.map(p => p[0]))).toBeGreaterThan(660);

    const obstacles = new Map<string, { x: number; y: number; width: number; height: number }>([
      ...boxes,
      ['header', headerObstacle],
    ]);
    const routes = new Map([['r-main', stage1], ['r-parallel', parallelPts]]);
    const stage2 = selectRelationPair(
      model, mainEdge, mainRoute, stage1, obstacles, [], routes, [], budget, {}, { context },
    );
    // Stage 2 must preserve right->right instead of reverting to the 5px-spaced left->left corridor.
    expect(Math.max(...stage2.points.map(p => p[0]))).toBeGreaterThan(660);
    expect(Math.min(...stage2.points.map(p => p[0]))).toBeGreaterThanOrEqual(640);
  });

  it('preserves clean side selection end-to-end across Stage 1 and Stage 2 with asymmetric card widths, negative coordinates, and self-loops', () => {
    const input = toDrawing({
      schemaVersion: 1,
      id: 'asymmetric-end-to-end',
      title: 'Asymmetric end to end',
      question: 'Does full buildScene preserve clean detours for asymmetric cards and negative coordinates?',
      profile: 'c4-modern-v2',
      nodes: [
        { id: 'top', kind: 'external', label: 'Top', size: 'normal' },
        { id: 'center', kind: 'container', label: 'Core engine', size: 'wide' },
        { id: 'left', kind: 'component', label: 'Left shell', size: 'normal' },
      ],
      relations: [
        { id: 'a-vertical', from: 'center', to: 'top', label: 'sync bridge' },
        {
          id: 'z-left-lower',
          from: 'left',
          to: 'center',
          ports: { from: { side: 'right', at: 0.85 }, to: { side: 'left', at: 0.85 } },
        },
      ],
      areas: [
        {
          id: 'zone',
          title: 'Protected area header spanning across core card',
          style: 'outline',
          nodes: ['center'],
        },
      ],
      layout: {
        mode: 'explicit',
        routing: 'orthogonal',
        positions: {
          // Negative coordinates; top is narrower (264px vs 360px) and offset by +30px so left->left
          // is 36px shorter than right->right (within single-port-occupancy penalty of 40px).
          top: { x: -370, y: -320 },
          center: { x: -400, y: -40 },
          left: { x: -820, y: -40 },
        },
      },
      page: { legend: false },
    });
    const built = buildScene(input, { runtime });
    expect(built.diagnostics.filter(d => d.severity === 'error')).toEqual([]);

    const center = built.elements.find(e => e.id === 'lm:node:center:shape')!;
    const top = built.elements.find(e => e.id === 'lm:node:top:shape')!;
    const arrow = built.elements.find(e => e.id === 'lm:edge:a-vertical:arrow')!;
    const pts = worldPoints(arrow);
    expect(Math.max(...pts.map(p => p[0]))).toBeGreaterThan(center.x + center.width!);
    expect(Math.min(...pts.map(p => p[0]))).toBeGreaterThanOrEqual(top.x + top.width! - 1);

    // Self-loop sibling in DetourContext at negative coordinates neither crashes nor corrupts port accounting.
    const selfModel = drawingModel(toDrawing({
      schemaVersion: 1,
      id: 'self-loop-detour',
      title: 'Self loop detour',
      question: 'Does a self-loop sibling behave cleanly in DetourContext?',
      profile: 'c4-modern-v2',
      nodes: [{ id: 'top', label: 'Top' }, { id: 'center', label: 'Center' }],
      relations: [
        { id: 'r-main', from: 'center', to: 'top' },
        { id: 'r-self', from: 'center', to: 'center' },
      ],
      layout: { mode: 'explicit', routing: 'orthogonal', positions: { top: { x: -400, y: -320 }, center: { x: -400, y: -40 } } },
      page: { legend: false },
    }));
    const selfBoxes = new Map([
      ['top', { x: -400, y: -320, width: 260, height: 100 }],
      ['center', { x: -400, y: -40, width: 260, height: 100 }],
    ]);
    const selfRoutes = new Map([
      ['r-main', { sourceSide: 'top' as const, targetSide: 'bottom' as const, points: [[-270, -40], [-270, -220]] }],
      ['r-self', { sourceSide: 'left' as const, targetSide: 'left' as const, points: [[-400, -10], [-440, -10], [-440, 30], [-400, 30]] }],
    ]);
    const selfBudget = createWorkBudget();
    const selfCtx = createDetourContext(selfModel, selfModel.edges, selfRoutes, new Map(), selfBoxes, selfBudget);
    const selfRouted = diagramRoute(
      selfModel, selfModel.edges[0], selfRoutes.get('r-main')!, selfBoxes, [{ x: -420, y: -150, width: 300, height: 40 }], selfBudget, selfCtx,
    );
    // Self-loop occupies center's left side -> main edge cleanly picks center's right side.
    expect(Math.max(...selfRouted.map(p => p[0]))).toBeGreaterThan(-140);
  });

  it('still picks a clearly shorter detour when the length difference exceeds DETOUR_CLOSE_LENGTH_TOLERANCE', () => {
    const boxes = new Map([
      ['top', { x: 400, y: 0, width: 260, height: 100 }],
      ['center', { x: 400, y: 280, width: 260, height: 100 }],
      ['leftTop', { x: 80, y: 0, width: 180, height: 100 }],
      ['leftBottom', { x: 80, y: 280, width: 180, height: 100 }],
    ]);
    // Heavily asymmetric header spanning far to the right:
    // leftEdge = 468 (excursion 2*62 = 124), rightEdge = 912 (excursion 2*382 = 764 -> 640px longer >> tolerance).
    const asymmetricHeader = { x: 480, y: 165, width: 420, height: 42 };
    expect(764 - 124).toBeGreaterThan(DETOUR_CLOSE_LENGTH_TOLERANCE);

    const model = drawingModel(toDrawing({
      schemaVersion: 1,
      id: 'asymmetric-header',
      title: 'Asymmetric header',
      question: 'Does a clearly shorter detour still win?',
      profile: 'c4-modern-v2',
      nodes: [
        { id: 'top', label: 'Top' },
        { id: 'center', label: 'Center' },
        { id: 'leftTop', label: 'Left Top' },
        { id: 'leftBottom', label: 'Left Bottom' },
      ],
      relations: [
        {
          id: 'r-main',
          from: 'center',
          to: 'top',
          ports: { from: { side: 'top', at: 0.5 }, to: { side: 'bottom', at: 0.5 } },
        },
        {
          id: 'r-left-corridor',
          from: 'leftBottom',
          to: 'leftTop',
          label: 'busy left corridor label',
        },
      ],
      layout: {
        mode: 'explicit',
        routing: 'orthogonal',
        positions: {
          top: { x: 400, y: 0 },
          center: { x: 400, y: 280 },
          leftTop: { x: 80, y: 0 },
          leftBottom: { x: 80, y: 280 },
        },
      },
      page: { legend: false },
    }));
    const mainEdge = model.edges.find(e => e.id === 'r-main')!;
    const initialRoutes = new Map([
      ['r-main', { sourceSide: 'top' as const, targetSide: 'bottom' as const, points: [[530, 280], [530, 100]] }],
      ['r-left-corridor', {
        sourceSide: 'right' as const,
        targetSide: 'right' as const,
        points: [[260, 330], [468, 330], [468, 50], [260, 50]],
      }],
    ]);
    const budget = createWorkBudget();
    const context = createDetourContext(model, model.edges, initialRoutes, new Map(), boxes, budget);
    const routed = diagramRoute(model, mainEdge, initialRoutes.get('r-main')!, boxes, [asymmetricHeader], budget, context);
    // Left detour is 640px shorter than right detour -> must still take the short left detour.
    expect(Math.min(...routed.map(p => p[0]))).toBeLessThan(asymmetricHeader.x);
    expect(Math.max(...routed.map(p => p[0]))).toBeLessThanOrEqual(530);
    expect(measureRoute({ x: 0, y: 0, points: routed, angle: 0, roughness: 0, roundness: null }).length).toBeLessThan(400);
  });

  it('still picks the clearly shorter left side in defaultTextClearRoute when target is well to the left', () => {
    const input = toDrawing(areaHeaderDetourSource({
      routing: 'orthogonal',
      verticalId: 'r-diag',
      topCell: [0, 0],
      extraNodes: [
        { id: 'left', kind: 'component', label: 'Client shell', size: 'wide' },
      ],
      extraCells: { left: [1, 0] },
      extraRelations: [
        { id: 'r-left-sibling', from: 'left', to: 'center', label: 'sync state' },
      ],
    }));
    const built = buildScene(input, { runtime });
    expect(built.diagnostics.filter(d => d.severity === 'error')).toEqual([]);

    const center = built.elements.find(e => e.id === 'lm:node:center:shape')!;
    const arrow = built.elements.find(e => e.id === 'lm:edge:r-diag:arrow')!;
    const pts = worldPoints(arrow);
    // Target is directly in column 0 to the left; routing all the way around center's right edge would be far longer.
    expect(Math.max(...pts.map(p => p[0]))).toBeLessThanOrEqual(center.x + center.width! / 2 + 1);
  });

  it('is deterministic across repeated builds and relation input permutations, and enforces work-budget authority', () => {
    const baseSource = areaHeaderDetourSource({
      routing: 'orthogonal',
      verticalId: 'r-vertical',
      extraNodes: [
        { id: 'left', kind: 'component', label: 'Client shell', size: 'wide' },
        { id: 'right', kind: 'component', label: 'Worker pool', size: 'wide' },
      ],
      extraCells: { left: [1, 0], right: [1, 2] },
      extraRelations: [
        { id: 'r-left-sibling', from: 'left', to: 'center', label: 'sync state' },
      ],
    });
    const reversedSource: DiagramSource = {
      ...baseSource,
      relations: [...baseSource.relations].reverse(),
    };
    const run1 = buildScene(toDrawing(baseSource), { runtime });
    const run2 = buildScene(toDrawing(reversedSource), { runtime });
    const arrow1 = run1.elements.find(e => e.id === 'lm:edge:r-vertical:arrow')!;
    const arrow2 = run2.elements.find(e => e.id === 'lm:edge:r-vertical:arrow')!;
    expect(worldPoints(arrow1)).toEqual(worldPoints(arrow2));
    expect(arrow1.labelAnchor).toEqual(arrow2.labelAnchor);

    const heading = run1.elements.find(e => e.id === 'lm:area:smart-detour-side:runtimeZone:title')!;
    const painted = paintedTextBox(heading as any, createWorkBudget('inspection'))!;
    expect(measureRoute(arrow1 as any).touchesBox(painted, 4)).toBe(false);

    // Budget authority & limit enforcement for internal detour context.
    const model = drawingModel(toDrawing(baseSource));
    const boxes = new Map([
      ['top', { x: 400, y: 0, width: 260, height: 100 }],
      ['center', { x: 400, y: 280, width: 260, height: 100 }],
      ['left', { x: 0, y: 280, width: 260, height: 100 }],
    ]);
    const route = { sourceSide: 'top' as const, targetSide: 'bottom' as const, points: [[530, 280], [530, 100]] };
    const validBudget = createWorkBudget();
    const ctx = createDetourContext(model, model.edges, new Map([['r-vertical', route]]), new Map(), boxes, validBudget);
    expect(() => diagramRoute(model, model.edges[0], route, boxes, [{ x: 380, y: 165, width: 300, height: 40 }], undefined, ctx)).toThrow(TypeError);
    expect(() => selectRelationPair(model, model.edges[0], route, route.points, boxes, [], new Map(), [], undefined, {}, { context: ctx })).toThrow(TypeError);

    const exhausted = createWorkBudget();
    exhausted.charge('comparisons', DRAW_RESOURCE_LIMITS.comparisons - 1, '/test');
    expect(() => createDetourContext(model, model.edges, new Map([['r-vertical', route]]), new Map(), boxes, exhausted)).toThrow(LayoutResourceError);
  });
});
