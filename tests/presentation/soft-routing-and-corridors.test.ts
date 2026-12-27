import { beforeAll, describe, expect, it } from 'vitest';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';
import { buildScene, hydrateSnapshot } from '../../src/scene/index.js';
import { drawingModel } from '../../src/scene/input.js';
import {
  buildWithDefaultRouting,
  effectiveRelationShape,
  toDrawing,
  type DiagramSource,
} from '../../src/source/index.js';
import { diagramRouting } from '../../src/presentation/profiles.js';
import {
  ADJACENT_DETOUR_WARN_RATIO,
  ROUTE_DETOUR_WARN_RATIO,
  TIGHT_CORRIDOR_MIN_SUBSPAN,
  inspectAreaLayout,
} from '../../src/presentation/areas.js';
import { selectRelationPair } from '../../src/presentation/relationLabels.js';

let runtime: Awaited<ReturnType<typeof createLayoutRuntime>>;
beforeAll(async () => {
  runtime = await createLayoutRuntime();
});

function corridorStorySource(gap: [number, number], routing?: 'curved' | 'rounded' | 'orthogonal'): DiagramSource {
  return {
    schemaVersion: 1,
    id: 'corridor-story',
    title: 'Corridor routing with decision target',
    question: 'Does a direct horizontal relation stay direct beside transit edges?',
    profile: 'editorial-v4',
    nodes: [
      { id: 'top_left', kind: 'component', label: 'Upper left stage', body: 'Multi-horizon baseline comparison across daily bars and hourly aggregates.', size: 'extra-wide' },
      { id: 'mid_left', kind: 'component', label: 'Kronos models (Mini / Base)', body: 'Pretrained time-series models evaluated on daily equity candles.', size: 'extra-wide' },
      { id: 'bot_left', kind: 'component', label: 'Lower left stage', body: 'News impact check over one to ten trading days after publication.', size: 'extra-wide' },
      { id: 'top_right', kind: 'component', label: 'Daily forecast h1', body: 'Regularized linear models tested across the main equity universe.', size: 'extra-wide' },
      { id: 'mid_right', kind: 'component', label: 'Kronos verdict', body: 'Error exceeded the zero baseline and daily account trailed the mean.', size: 'extra-wide' },
      { id: 'bot_right', kind: 'component', label: 'Account checks', body: 'Net return after costs remains negative across all three candidates.', size: 'extra-wide' },
      { id: 'verdict', kind: 'decision', label: 'Final verdict', body: 'Accuracy improves, but net profit after costs is not proven.' },
    ],
    relations: [
      { id: 'r_top', from: 'top_left', to: 'top_right', label: 'strict h1 (140 stocks)' },
      { id: 'r_down', from: 'top_left', to: 'mid_left', label: 'ready series' },
      { id: 'r_mid', from: 'mid_left', to: 'mid_right', label: '256 bars D1' },
      { id: 'r_transit_up', from: 'bot_left', to: 'top_right', label: 'check news in h1' },
      { id: 'r_transit_down', from: 'top_right', to: 'bot_right', label: 'account check' },
      { id: 'r_mid_end', from: 'mid_right', to: 'verdict', label: 'branch closed' },
      { id: 'r_bot_end', from: 'bot_right', to: 'verdict', label: 'main gap' },
    ],
    layout: {
      mode: 'grid',
      cells: {
        top_left: [0, 0],
        mid_left: [1, 0],
        bot_left: [2, 0],
        top_right: [0, 1],
        mid_right: [1, 1],
        bot_right: [2, 1],
        verdict: [1, 2],
      },
      gap,
      ...(routing ? { routing } : {}),
    },
    page: { legend: false },
  };
}

describe('soft routing defaults and fallback', () => {
  it('defaults effectiveRelationShape and diagramRouting to curved instead of orthogonal', () => {
    expect(effectiveRelationShape(undefined)).toBe('curved');
    expect(effectiveRelationShape({})).toBe('curved');
    expect(effectiveRelationShape({ shape: 'orthogonal' })).toBe('orthogonal');
    expect(effectiveRelationShape({}, 'rounded')).toBe('rounded');
    expect(diagramRouting({})).toBe('curved');
    expect(diagramRouting({ layout: {} })).toBe('curved');
    expect(diagramRouting({ layout: { presentation: { nodeSizes: {}, relations: {}, routing: 'orthogonal' } } })).toBe('orthogonal');
  });

  it('falls back from default curved routing to soft rounded routing (not orthogonal)', async () => {
    const source: DiagramSource = {
      schemaVersion: 1,
      id: 'fallback-check',
      title: 'Fallback check',
      question: 'Which fallback shape runs?',
      profile: 'editorial-v4',
      nodes: [
        { id: 'a', kind: 'component', label: 'Alpha' },
        { id: 'b', kind: 'component', label: 'Beta' },
      ],
      relations: [{ id: 'a-b', from: 'a', to: 'b', label: 'links' }],
      layout: { mode: 'explicit', positions: { a: { x: 0, y: 0 }, b: { x: 420, y: 0 } } },
      page: { legend: false },
    };
    const seen: Array<string | undefined> = [];
    const { diagnostics } = await buildWithDefaultRouting(source, (attempt) => {
      seen.push(attempt.layout.routing);
      if (attempt.layout.routing === undefined) {
        throw Object.assign(new Error('Curve unreadable.'), {
          diagnostics: [{ code: 'CURVE_UNREADABLE', path: '/relations/a-b', message: 'Curve unreadable.' }],
        });
      }
      return 'ok';
    });
    expect(seen).toEqual([undefined, 'rounded']);
    expect(diagnostics).toEqual([
      expect.objectContaining({
        code: 'DEFAULT_ROUTING_FALLBACK',
        severity: 'warning',
        message: expect.stringContaining('rounded default routing'),
      }),
    ]);
    expect(diagnostics[0].message).toContain('layout.routing="rounded"');
  });
});

describe('curved decision nodes and corridor routing', () => {
  it.each(['editorial-v4', 'editorial-v3', 'c4-modern-v1'] as const)(
    'builds default curved routing cleanly into decision nodes on %s',
    (profile) => {
      const source = corridorStorySource([188, 60]);
      source.profile = profile;
      if (profile === 'c4-modern-v1') {
        for (const node of source.nodes) delete node.size;
      }
      const input = toDrawing(source);
      expect(input.layout.presentation!.routing).toBe('curved');
      const scene = buildScene(input, { runtime });
      expect(scene.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
      const toDecision = scene.elements.find((e) => e.id === 'lm:edge:r_mid_end:arrow')!;
      expect(toDecision.roundness).toEqual({ type: 2 });
      expect(toDecision.points).toHaveLength(2);
    },
  );

  it.each([undefined, 'rounded', 'orthogonal'] as const)(
    'keeps the adjacent horizontal relation direct in a roomy corridor with transit edges (routing=%s)',
    (routing) => {
      const input = toDrawing(corridorStorySource([188, 60], routing));
      const scene = buildScene(input, { runtime });
      expect(scene.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);

      const arrow = scene.elements.find((e) => e.id === 'lm:edge:r_mid:arrow')!;
      expect(arrow.points).toHaveLength(2);
      expect(arrow.points[1][1]).toBe(0);

      const hydrated = hydrateSnapshot({ elements: scene.elements, geometry: scene.geometry });
      const warnings = inspectAreaLayout(drawingModel(input), hydrated);
      expect(warnings.filter((w: any) => w.ids?.includes('r_mid'))).toEqual([]);
    },
  );

  it.each([undefined, 'rounded', 'orthogonal'] as const)(
    'wraps labels into free sub-corridors instead of U-detouring on a tight transit corridor (routing=%s)',
    (routing) => {
      const input = toDrawing(corridorStorySource([120, 44], routing));
      const scene = buildScene(input, { runtime });
      expect(scene.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);

      const arrow = scene.elements.find((e) => e.id === 'lm:edge:r_mid:arrow')!;
      const label = scene.elements.find((e) => e.id === 'lm:edge:r_mid:label')!;
      expect(arrow.points).toHaveLength(2);
      expect(arrow.points[1][1]).toBe(0);
      expect(label.text).toContain('\n');

      const hydrated = hydrateSnapshot({ elements: scene.elements, geometry: scene.geometry });
      const warnings = inspectAreaLayout(drawingModel(input), hydrated);
      expect(warnings.some((w: any) => w.code === 'ADJACENT_EDGE_DETOUR' && w.ids.includes('r_mid'))).toBe(false);
      expect(warnings.some((w: any) => w.code === 'TIGHT_CORRIDOR' && w.ids.includes('r_mid'))).toBe(true);
    },
  );

  it('penalizes abandoning facing sides for adjacent cards in selectRelationPair', () => {
    const edge = { id: 'adj', from: 'left', to: 'right', displayText: '' };
    const model = {
      presentationProfile: 'editorial-v4' as const,
      edges: [edge],
      layout: { presentation: { nodeSizes: {}, relations: {}, routing: 'rounded' as const } },
    };
    const boxes = new Map([
      ['left', { x: 0, y: 0, width: 200, height: 120 }],
      ['right', { x: 320, y: 0, width: 200, height: 120 }],
    ]);
    // Feed a bottom->bottom initial route; selector should still pick the facing right->left corridor.
    const bottomLoop = [[100, 120], [100, 160], [420, 160], [420, 120]];
    const selected = selectRelationPair(
      model,
      edge,
      { sourceSide: 'bottom', targetSide: 'bottom' },
      bottomLoop,
      boxes,
      [],
      new Map(),
      [],
    );
    expect(selected.points).toHaveLength(2);
    expect(selected.points[0][0]).toBe(200);
    expect(selected.points[1][0]).toBe(320);
  });
});

describe('inspectAreaLayout detour and tight-corridor diagnostics', () => {
  it('measures EDGE_ROUTE_DETOUR from card boundaries and reports ADJACENT_EDGE_DETOUR and TIGHT_CORRIDOR', () => {
    const source = corridorStorySource([108, 44], 'orthogonal');
    const input = toDrawing(source);
    const scene = buildScene(input, { runtime });
    const model = drawingModel(input);
    const hydrated = hydrateSnapshot({ elements: scene.elements, geometry: scene.geometry });

    // Simulate a build-4 style bottom->bottom detour on r_mid (cards 108px apart, loop > 500px).
    const leftCard = hydrated.find((e) => e.id === 'lm:node:mid_left:shape')!;
    const rightCard = hydrated.find((e) => e.id === 'lm:node:mid_right:shape')!;
    const midArrow = hydrated.find((e) => e.id === 'lm:edge:r_mid:arrow')!;
    const midLabel = hydrated.find((e) => e.id === 'lm:edge:r_mid:label')!;
    const sx = leftCard.x + leftCard.width! / 2;
    const sy = leftCard.y + leftCard.height!;
    const tx = rightCard.x + rightCard.width! / 2;
    const ty = rightCard.y + rightCard.height!;
    midArrow.x = sx;
    midArrow.y = sy;
    midArrow.points = [
      [0, 0],
      [0, 40],
      [tx - sx, 40],
      [tx - sx, ty - sy],
    ];
    midLabel.x = (sx + tx) / 2 - midLabel.width! / 2;
    midLabel.y = sy + 44;

    const warnings = inspectAreaLayout(model, hydrated);
    const detour = warnings.find((w: any) => w.code === 'EDGE_ROUTE_DETOUR' && w.ids.includes('r_mid'));
    const adjacent = warnings.find((w: any) => w.code === 'ADJACENT_EDGE_DETOUR' && w.ids.includes('r_mid'));
    const corridor = warnings.find((w: any) => w.code === 'TIGHT_CORRIDOR' && w.ids.includes('r_mid'));

    expect(detour).toBeDefined();
    expect(detour.limit).toBe(ROUTE_DETOUR_WARN_RATIO);
    expect(detour.value).toBeGreaterThan(ROUTE_DETOUR_WARN_RATIO);

    expect(adjacent).toBeDefined();
    expect(adjacent.limit).toBe(ADJACENT_DETOUR_WARN_RATIO);
    expect(adjacent.message).toContain('abandoned its facing right/left sides');

    expect(corridor).toBeDefined();
    expect(corridor.limit.minSubSpan).toBeGreaterThanOrEqual(TIGHT_CORRIDOR_MIN_SUBSPAN);
  });

  it('does not raise TIGHT_CORRIDOR for sibling fan-out edges sharing an endpoint', () => {
    const source: DiagramSource = {
      schemaVersion: 1,
      id: 'fan-out',
      title: 'Fan out',
      question: 'Does a clean fan-out avoid false corridor warnings?',
      profile: 'editorial-v4',
      nodes: [
        { id: 'root', kind: 'component', label: 'Start', size: 'extra-wide' },
        { id: 'top', kind: 'component', label: 'Branch A', size: 'extra-wide' },
        { id: 'mid', kind: 'component', label: 'Branch B', size: 'extra-wide' },
        { id: 'bot', kind: 'component', label: 'Branch C', size: 'extra-wide' },
      ],
      relations: [
        { id: 'r1', from: 'root', to: 'top', label: 'branch A' },
        { id: 'r2', from: 'root', to: 'mid', label: 'branch B' },
        { id: 'r3', from: 'root', to: 'bot', label: 'branch C' },
      ],
      layout: {
        mode: 'grid',
        cells: { root: [1, 0], top: [0, 1], mid: [1, 1], bot: [2, 1] },
        gap: [188, 60],
        routing: 'rounded',
      },
      page: { legend: false },
    };
    const input = toDrawing(source);
    const scene = buildScene(input, { runtime });
    const hydrated = hydrateSnapshot({ elements: scene.elements, geometry: scene.geometry });
    const warnings = inspectAreaLayout(drawingModel(input), hydrated);
    expect(warnings).toEqual([]);
  });
});
