import {describe, expect, it} from 'vitest';
import {
  compileConstraints,
  excalidrawLabelPath,
  layoutGraph,
  placeRouteLabels,
} from '../../src/graph-layout/index.js';
import {compileConstraintsWithBudget} from '../../src/graph-layout/constraints.js';
import {excalidrawLabelPathWithBudget, placeRouteLabelsWithBudget} from '../../src/graph-layout/labels.js';
import {layoutGraphWithBudget} from '../../src/graph-layout/pipeline.js';
import {
  createWorkBudget,
  DRAW_RESOURCE_LIMITS as LIMITS,
  LayoutResourceError,
} from '../../src/limits.js';
import {distanceBoxToPolyline, pointAt} from '../../src/presentation/routeGeometry.js';
import type {GraphLayoutRequest} from '../../src/graph-layout/types.js';

const forged = () => {
  const calls = {list: 0, text: 0, charge: 0};
  return {
    calls,
    budget: {
      purpose: 'build',
      list() { calls.list++; },
      text() { calls.text++; },
      charge() { calls.charge++; },
    },
  };
};

function request(): GraphLayoutRequest {
  return {
    nodes: [{id: 'a', width: 100, height: 80, shape: 'rectangle'}],
    edges: [],
    positions: {a: {x: 0, y: 0}},
    profile: {baseNodeGap: null, wideLabelCorridors: true, alignAdjacentRows: true,
      preferContentLabels: true, routeNudge: 64},
    labelTypography: {fontSize: 18, lineHeight: 1.25, paddingX: 12, paddingY: 6},
    fit: {viewport: {width: 1000, height: 1000}, minZoom: .1, maxZoom: 30,
      paddingFraction: .94, maxSideDrop: .2},
  };
}

describe('public graph-layout operations own mandatory budgets', () => {
  it('ignores a forged layout option and refuses before runtime or node traversal', () => {
    const fake = forged(), value = request(), nodes = new Array(LIMITS.listLength + 1);
    value.nodes = nodes as any;
    let runtimeCalls = 0;
    const runtime: any = {graphviz: {layout() {runtimeCalls++; throw new Error('unexpected runtime');}}, Avoid: {}};
    expect(() => layoutGraph(value, {runtime, budget: fake.budget} as any)).toThrow(LayoutResourceError);
    expect(fake.calls).toEqual({list: 0, text: 0, charge: 0});
    expect(runtimeCalls).toBe(0);
    expect(value.nodes).toBe(nodes);
  });

  it('does not accept forged authority at exported constraint and label helpers', () => {
    const constraints = forged(), ids = new Array(LIMITS.listLength + 1);
    expect(() => (compileConstraints as any)(ids, [], constraints.budget)).toThrow(LayoutResourceError);
    expect(constraints.calls).toEqual({list: 0, text: 0, charge: 0});

    const labels = forged(), routes: any = new Map([['edge', {
      edge: {id: 'edge'}, points: [[0, 0], [LIMITS.pathCandidates * 4, 0]],
    }]]);
    expect(() => placeRouteLabels(new Map(), routes, new Map([['edge', {width: 10, height: 10}]]),
      {budget: labels.budget} as any)).toThrow(LayoutResourceError);
    expect(labels.calls).toEqual({list: 0, text: 0, charge: 0});

    const path = forged(), points = Array.from({length: LIMITS.listLength + 1}, () => [0, 0] as [number, number]);
    expect(() => (excalidrawLabelPath as any)(points, [0, 0], 17, path.budget)).toThrow(LayoutResourceError);
    expect(path.calls).toEqual({list: 0, text: 0, charge: 0});
  });

  it('rejects copied and proxied capabilities and prevents method mutation', () => {
    const genuine = createWorkBudget();
    expect(Object.isFrozen(genuine)).toBe(true);
    expect(() => {(genuine as any).charge = () => {};}).toThrow(TypeError);
    const copied = {...genuine} as any;
    expect(() => compileConstraintsWithBudget(['a'], [], copied)).toThrow(TypeError);
    expect(() => layoutGraphWithBudget(request(), {budget: copied})).toThrow(TypeError);
    expect(() => placeRouteLabelsWithBudget(new Map(), new Map(), new Map(), {}, copied)).toThrow(TypeError);
    expect(() => excalidrawLabelPathWithBudget([[0, 0], [1, 0]], [0, 0], 17, copied)).toThrow(TypeError);
    expect(() => compileConstraintsWithBudget(['a'], [], new Proxy(genuine, {}))).toThrow(TypeError);
  });

  it('forwards one genuine remaining balance instead of resetting it', () => {
    const budget = createWorkBudget();
    budget.charge('values', LIMITS.values - 1, '/test');
    expect(compileConstraintsWithBudget(['a'], [], budget).valid).toBe(true);
    expect(() => compileConstraintsWithBudget(['a'], [], budget)).toThrow(LayoutResourceError);

    const labels = createWorkBudget();
    labels.charge('candidates', LIMITS.candidates - 4, '/test');
    const routes: any = new Map([['edge', {edge: {id: 'edge'}, points: [[0, 0], [4, 0]]}]]);
    expect(placeRouteLabelsWithBudget(new Map(), routes, new Map([['edge', {width: 1, height: 1}]]), {}, labels).centers.has('edge')).toBe(true);
    expect(() => placeRouteLabelsWithBudget(new Map(), routes, new Map([['edge', {width: 1, height: 1}]]), {}, labels)).toThrow(LayoutResourceError);
  });

  it('keeps ordinary omitted-budget callers deterministic', () => {
    const value = request();
    expect(layoutGraph(value)).toEqual(layoutGraph(value));
    expect(compileConstraints(['a'], []).valid).toBe(true);
  });

  it('owns the public geometry helper budget before reading route points', () => {
    for (const helper of ['pointAt', 'distanceBoxToPolyline'] as const) {
      let reads = 0;
      const points = new Array(LIMITS.listLength + 1);
      for (const index of [0, 1]) Object.defineProperty(points, index, {
        get() {reads++; throw new Error('point read before guard');},
      });
      const run = (options?: any) => helper === 'pointAt'
        ? (pointAt as any)(points, .5, options)
        : (distanceBoxToPolyline as any)({x: 0, y: 0, width: 1, height: 1}, points, options);
      expect(() => run()).toThrow(LayoutResourceError);
      expect(reads).toBe(0);
      expect(() => run({budget: forged().budget})).toThrow(TypeError);
      expect(reads).toBe(0);
      const genuine = createWorkBudget('inspection');
      expect(() => run({budget: {...genuine}})).toThrow(TypeError);
      expect(() => run({budget: new Proxy(genuine, {})})).toThrow(TypeError);
      expect(reads).toBe(0);
    }
  });
});
