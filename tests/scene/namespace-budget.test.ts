import {describe, expect, it} from 'vitest';
import {presentation} from '../../src/scene/index.js';
import * as geometry from '../../src/geometry/index.js';
import {createWorkBudget, DRAW_RESOURCE_LIMITS as LIMITS, LayoutResourceError} from '../../src/limits.js';
import {namespaceFixture, verifyNamespaceBudgetMatrix} from '../installed/presentation/namespace-budget-matrix.mjs';

const spent = (purpose: 'build' | 'inspection' = 'build') => {
  const budget = createWorkBudget(purpose);
  budget.charge('values', LIMITS.values, '/test');
  budget.charge('textUnits', LIMITS.textUnits, '/test');
  budget.charge('candidates', LIMITS.candidates, '/test');
  budget.charge('comparisons', LIMITS.comparisons, '/test');
  return budget;
};

describe('published namespace budget matrix', () => {
  it('covers all fourteen ordinary and forged facade calls', () => {
    const result = verifyNamespaceBudgetMatrix({presentation, geometry});
    expect(result.ordinaryRows).toHaveLength(14);
    expect(result.forgedRows).toHaveLength(14);
    expect(result.forgedRows.every(row => row.forgedCalls === 0 && row.guardedReads === 0)).toBe(true);
  });

  it('forwards a genuine remaining balance through every runtime/type-only entry', () => {
    const model = namespaceFixture();
    const sizes = new Map([['a', {width: 300, height: 120}], ['b', {width: 300, height: 120}]]);
    const layout = presentation.layoutModel(model);
    const route = layout.edgeRoutes.get('edge'), points = geometry.diagramRoute(
      model, model.edges[0], route, layout.boxes, []);
    const routes = new Map([['edge', points]]);
    const layer = geometry.pageGeometry.createPageLayer(model, layout);
    const elements = [...layer.areaElements, ...layer.pageElements];
    const auto = structuredClone(model); auto.layout.mode = 'auto';
    const grid = structuredClone(model); grid.layout.mode = 'grid';
    grid.layout.grid = {cells: {a: [0, 0], b: [0, 1]}, gap: [48, 64]};
    const cases: [string, () => unknown][] = [
      ['resolveGridLayout', () => presentation.resolveGridLayout(grid, sizes, {budget: spent()} as any)],
      ['layoutModel', () => presentation.layoutModel(grid, undefined, {budget: spent()} as any)],
      ['diagramRoute', () => (geometry.diagramRoute as any)(model, model.edges[0], route, layout.boxes, [], spent())],
      ['relationLabelGeometry', () => (geometry.relationLabelGeometry as any)(model, model.edges[0], points, layout.boxes, [], routes, [], spent())],
      ['selectRelationPair', () => (geometry.selectRelationPair as any)(model, model.edges[0], route, points, layout.boxes, [], routes, [], spent())],
      ['createPageLayer', () => (geometry.pageGeometry.createPageLayer as any)(auto, layout, {budget: spent()})],
      ['inspectPageScene', () => (geometry.pageGeometry.inspectPageScene as any)(
        auto, elements, () => {}, {baselineElements: elements, budget: spent('inspection')})],
      ['toLayoutRequest', () => (presentation.toLayoutRequest as any)(model, sizes, spent())],
      ['autoLayout', () => (presentation.autoLayout as any)(model, sizes, undefined, spent())],
      ['anchoredLabelBox', () => (geometry.anchoredLabelBox as any)(
        points, 20, 10, {at: .5, side: 'above', gap: 8}, {budget: spent('inspection')})],
    ];
    for (const [name, run] of cases) expect(run, name).toThrow(LayoutResourceError);
  });

  it('rejects copied and proxied authority at the two observed namespace bypasses', () => {
    const model = namespaceFixture();
    const sizes = new Map([['a', {width: 300, height: 120}], ['b', {width: 300, height: 120}]]);
    const layout = presentation.layoutModel(model), route = layout.edgeRoutes.get('edge');
    const genuine = createWorkBudget(), copied = {...genuine}, proxied = new Proxy(genuine, {});
    for (const candidate of [copied, proxied]) {
      expect(() => presentation.resolveGridLayout(model, sizes, {budget: candidate} as any)).toThrow(TypeError);
      expect(() => (geometry.diagramRoute as any)(model, model.edges[0], route, layout.boxes, [], candidate)).toThrow(TypeError);
    }
  });
});
