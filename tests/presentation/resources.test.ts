import { describe, it, expect } from 'vitest';
import { toDrawing } from '../../src/source/index.js';
import { buildScene, DrawSceneError } from '../../src/scene/index.js';
import { DRAW_RESOURCE_LIMITS as L, LayoutResourceError, createWorkBudget, rasterDimensions, RasterLimitError } from '../../src/limits.js';
import { candidateCenterCount, placeRouteLabels, placeRouteLabelsWithBudget } from '../../src/graph-layout/labels.js';
import { resolveGridLayout } from '../../src/presentation/gridLayout.js';
import { inspectPresentation, reconcilePresentation, reconcileLabelGeometry, inspectSceneLayout, inspectC4Geometry } from '../../src/geometry/index.js';
import { diagramRoute } from '../../src/presentation/relationLabels.js';
import { pointAt, distanceBoxToPolyline } from '../../src/presentation/routeGeometry.js';
import { createSceneSkeleton } from '../../src/presentation/skeleton.js';
import { inspectC4Layout } from '../../src/presentation/layoutMetrics.js';

function input() {
  const result = toDrawing({schemaVersion: 1, id: 'resource', title: 'Resource', question: 'What draws?', profile: 'c4-reference-v1',
    nodes: [{id: 'a', label: 'A'}], layout: {mode: 'explicit', positions: {a: {x: 0, y: 0}}}, page: {legend: false}});
  result.layout.routes = {};
  return result;
}
function refused(value: any, code: string, path: string) {
  let caught: any;
  try { buildScene(value); } catch (error) {caught = error;}
  expect(caught).toBeInstanceOf(DrawSceneError);
  expect(caught.diagnostics).toEqual(expect.arrayContaining([expect.objectContaining({code, path})]));
}
describe('new build numeric and resource domains', () => {
  it('accepts bounded translated scenes and exact numeric boundaries without changing inputs', () => {
    for (const coordinate of [-L.inputCoordinate, -1_000_000, 1_000_000, L.inputCoordinate]) {
      const value = input(); value.layout.positions!.a = {x: coordinate, y: coordinate};
      const untouched = structuredClone(value), build = buildScene(value);
      expect(build.layout.boxes.get('a')!.x).toBe(coordinate);
      expect(value).toEqual(untouched);
      expect(JSON.stringify(build)).not.toMatch(/textUnits|candidates.*131072|comparisons.*8000000/);
    }
  });
  it('refuses raw coordinates, offsets, radii and grid gaps outside the input domain before runtime', () => {
    for (const n of [L.inputCoordinate + 1, -L.inputCoordinate - 1, Number.MAX_VALUE, -Number.MAX_VALUE]) {
      const value = input(); value.layout.positions!.a.x = n;
      refused(value, 'INVALID_DRAW_INPUT', '/layout/positions/a/x');
    }
    for (const n of [L.inputCoordinate + 1, Number.MAX_VALUE]) {
      const value = input(); value.layout.grid = {cells: {a: [0, 0]}, gap: [1, n]};
      refused(value, 'INVALID_DRAW_INPUT', '/layout/grid/gap/1');
      value.layout.grid.gap[1] = 1;
      value.page!.notes = [{id: 'n', text: 'Note', groupOffset: {dx: n, dy: 0}}];
      refused(value, 'INVALID_DRAW_INPUT', '/page/notes/0/groupOffset/dx');
    }
  });
  it('admits dense track boundaries and source-exceeding values, and rejects the next track before allocation', () => {
    for (const index of [64, 65, 4095]) {
      const value = input(); value.layout.mode = 'grid'; value.layout.grid = {cells: {a: [index, index]}, gap: [1, 1]};
      value.page!.notes = [{id: 'n', text: 'Note', cell: [index, 0, index + 1]}];
      expect(buildScene(value).layout.grid!.rows).toHaveLength(index + 1);
    }
    for (const index of [4096, Number.MAX_SAFE_INTEGER]) for (const axis of [0, 1]) {
      const value = input(); value.layout.grid = {cells: {a: [0, 0]}, gap: [241, 241]};
      value.layout.grid.cells.a[axis] = index;
      refused(value, 'INVALID_DRAW_INPUT', `/layout/grid/cells/a/${axis}`);
      value.layout.grid.cells.a[axis] = 0;
      value.page!.notes = [{id: 'n', text: 'Note', cell: [index, 0]}];
      refused(value, 'INVALID_DRAW_INPUT', '/page/notes/0/cell/0');
    }
  });
  it('refuses accumulated geometry from moderate allowed operands and guards the exported grid helper', () => {
    const value = input(); value.layout.mode = 'grid'; value.layout.grid = {cells: {a: [2, 0]}, gap: [1, L.inputCoordinate]};
    refused(value, 'LAYOUT_RESOURCE_LIMIT', '/layout/grid');
    const direct = input(); direct.layout.grid = {cells: {a: [Number.MAX_SAFE_INTEGER, 0]}, gap: [1, 1]};
    expect(() => resolveGridLayout(direct, new Map([['a', {width: 100, height: 100}]]))).toThrow(LayoutResourceError);
  });
  it('keeps non-spatial order numbers finite-only and validates radius bounds', () => {
    const value = input(); value.layout.nodeHints = {a: {lane: Number.MAX_VALUE, order: -Number.MAX_VALUE, rank: Number.MAX_VALUE}};
    expect(() => buildScene(value)).not.toThrow();
    value.guide = {title: '', scope: '', fillLabel: '', appearance: '', claims: '', orderHint: '', relationKeys: [], roles: [{id: 'r', label: 'R', shape: 'rectangle', fill: '#fff', stroke: '#000', ink: '#000', panel: '#fff', roundness: {type: 3, value: -1}}]};
    refused(value, 'INVALID_DRAW_INPUT', '/guide/roles/0/roundness/value');
    value.guide.roles[0].roundness!.value = L.inputCoordinate;
    expect(() => buildScene(value)).not.toThrow();
    value.guide.roles[0].roundness!.value = L.inputCoordinate + 1;
    refused(value, 'INVALID_DRAW_INPUT', '/guide/roles/0/roundness/value');
  });
  it('refuses sparse lengths and text budgets without traversing or cloning them', () => {
    const value = input(); const sparse = new Array(1_000_000_000); sparse[0] = value.nodes[0]; value.nodes = sparse;
    refused(value, 'LAYOUT_RESOURCE_LIMIT', '/nodes');
    expect(sparse.length).toBe(1_000_000_000); expect(Object.keys(sparse)).toEqual(['0']);
    const long = input(); long.nodes[0].label = 'x'.repeat(L.textFieldUnits + 1);
    refused(long, 'LAYOUT_RESOURCE_LIMIT', '/nodes/0/label');
    const many = input(), node = many.nodes[0];
    many.nodes = Array.from({length: 130}, (_, index) => ({...node, id: `n${index}`, label: 'x'.repeat(65536)}));
    let error: any; try {buildScene(many);} catch (e) {error = e;}
    expect(error).toBeInstanceOf(DrawSceneError); expect(error.code).toBe('LAYOUT_RESOURCE_LIMIT');
    const malformed = input(); malformed.nodes = Array(16384).fill(null);
    try {buildScene(malformed);} catch (e: any) {expect(e.diagnostics).toHaveLength(100);}
  });
  it('preserves solver and callback error identity', () => {
    const value = input(), solverFailure = new Error('solver sentinel');
    value.layout.mode = 'auto'; delete value.layout.positions;
    const runtime: any = {graphviz: {layout() {throw solverFailure;}, version() {return 'test';}}, Avoid: {}};
    let solverError: any;
    try {buildScene(value, {runtime});} catch (error) {solverError = error;}
    expect(solverError.name).toBe('AutoLayoutError');
    expect(solverError.code).toBe('PLACEMENT_FAILED');
    expect(solverError.cause).toBe(solverFailure);
    expect(solverError).not.toBeInstanceOf(DrawSceneError);
    const callbackFailure = new Error('callback sentinel'), ordinary = input();
    let caught;
    try {createSceneSkeleton({...ordinary, presentationProfile: ordinary.profile}, undefined,
      {onLayoutDiagnostics() {throw callbackFailure;}});} catch (error) {caught = error;}
    expect(caught).toBe(callbackFailure);
  });
  it('refuses area depth before recursive geometry work', () => {
    const value = input(); value.layout.areas = Array.from({length: 257}, (_, index) => ({id: `g${index}`, title: 'G', nodeIds: index ? [] : ['a'], ...(index < 256 ? {parentId: `g${index + 1}`} : {})}));
    refused(value, 'LAYOUT_RESOURCE_LIMIT', '/layout/areas/0/parentId');
  });
});
describe('candidate and comparison work', () => {
  it('counts samples without allocating them, including exact route limit and endpoint', () => {
    expect(candidateCenterCount([[0, 0], [10, 0]], 4).count).toBe(4);
    expect(candidateCenterCount([[0, 0], [(65536 - 1) * 4, 0]], 4).count).toBe(65536);
    expect(() => candidateCenterCount([[0, 0], [65536 * 4, 0]], 4)).toThrow(LayoutResourceError);
    for (const step of [0, -1, NaN, Infinity, Number.MIN_VALUE])
      expect(() => candidateCenterCount([[0, 0], [1, 0]], step)).toThrow(LayoutResourceError);
    expect(() => placeRouteLabels(new Map(), new Map(), new Map(), {step: 0})).toThrow(LayoutResourceError);
  });
  it('retains the original fractional-step candidate coordinates with a bounded loop', () => {
    const routes: any = new Map([['e', {edge: {id: 'e'}, points: [[0, 0], [2, 0]]}]]);
    const result = placeRouteLabels(new Map(), routes, new Map([['e', {width: .1, height: .1}]]), {step: .1});
    expect(result.centers.get('e')!.center).toEqual([0.9999999999999999, 0]);
    expect(result.centers.get('e')!.box.left).toBe(0.9499999999999998);
  });
  it('shares candidate and comparison expenditure across calls and keeps each new budget independent', () => {
    const budget = createWorkBudget(); budget.charge('candidates', L.candidates, '/test');
    expect(() => budget.charge('candidates', 1, '/test')).toThrow(LayoutResourceError);
    const next = createWorkBudget(); expect(() => next.charge('candidates', 1, '/test')).not.toThrow();
    next.charge('comparisons', L.comparisons, '/test');
    const routes: any = new Map([['e', {points: [[0, 0], [100, 0]], edge: {id: 'e'}}]]);
    expect(() => placeRouteLabelsWithBudget(new Map(), routes, new Map([['e', {width: 10, height: 10}]]), {}, next)).toThrow(LayoutResourceError);
  });
  it('returns incomplete inspection instead of a misleading no-path result when detour grid is too large', () => {
    const model: any = {nodes: Array.from({length: 40}, (_, i) => ({id: `n${i}`})), edges: [{id: 'e', from: 'n0', to: 'n1'}], layout: {family: 'semantic'}};
    const skeleton: any[] = model.nodes.map((node: any, i: number) => ({id: node.id, x: i * 30, y: i * 20, width: 10, height: 10, part: {kind: 'node', role: 'shape', subjectId: node.id}}));
    skeleton.push({x: 0, y: 0, points: [[0, 0], [30, 20]], label: {text: 'E'}, part: {kind: 'edge', role: 'arrow', subjectId: 'e'}});
    const untouched = structuredClone(skeleton);
    const result = inspectC4Layout(model, skeleton, {fitPolicy: {viewport: {width: 1000, height: 1000}, minZoom: .1, maxZoom: 30, paddingFraction: .94, maxSideDrop: .2}});
    expect(result).toMatchObject({complete: false, limited: true});
    expect(result.diagnostics[0]).toMatchObject({code: 'LAYOUT_RESOURCE_LIMIT', path: '/metrics/detour'});
    expect(skeleton).toEqual(untouched);
  });
});
it('checks exact raster callback dimensions before any canvas allocation', () => {
  expect(rasterDimensions(4096, 4096)).toEqual({width: 4096, height: 4096, scale: 1});
  expect(rasterDimensions(8192, 1)).toEqual({width: 8192, height: 1, scale: 1});
  expect(rasterDimensions(100.1, 10.2, 2)).toEqual({width: 201, height: 21, scale: 2});
  for (const [width, height] of [[4096, 4097], [8193, 1], [Infinity, 1], [1, NaN], [0, 1]])
    expect(() => rasterDimensions(width, height)).toThrow(RasterLimitError);
});

it('limits snapshot inspection before hydration, without certifying or publishing repair patches', () => {
  const value = input(), build = buildScene(value);
  const normal: any = {elements: build.elements, geometry: build.geometry};
  const huge: any = {elements: new Array(1_000_000_000), geometry: build.geometry};
  const inspection = inspectPresentation(value, huge);
  expect(inspection).toMatchObject({valid: false, complete: false, limited: true});
  expect(inspection.verifiedGeometry).toBeUndefined(); expect(inspection.saveGeometry).toBeUndefined();
  const repair = reconcilePresentation(value, normal, huge);
  expect(repair).toMatchObject({status: 'refused', patches: [], complete: false, limited: true});
  expect(repair.geometry).toBe(build.geometry);
  expect(inspectSceneLayout(huge)).toMatchObject({complete: false, limited: true});
  expect(inspectC4Geometry(value, huge, {})).toMatchObject({complete: false, limited: true});
  expect(huge.elements.length).toBe(1_000_000_000); expect(Object.keys(huge.elements)).toEqual([]);
});
it('cold geometric inspection does not spend a fresh label-sampling budget', () => {
  const snapshot: any = {elements: [{id: 'long', type: 'arrow', x: 0, y: 0, width: 1_000_000, height: 0,
    angle: 0, points: [[0, 0], [1_000_000, 0]], isDeleted: false}],
    geometry: {parts: [{elementId: 'long', kind: 'edge', subjectId: 'e', role: 'arrow'}], labelAnchors: {}, groupGeometry: {}}};
  const original = structuredClone(snapshot);
  expect(inspectSceneLayout(snapshot)).toMatchObject({complete: true, limited: false});
  expect(snapshot).toEqual(original);
  snapshot.elements[0].width = Number.MAX_VALUE;
  expect(inspectSceneLayout(snapshot)).toMatchObject({complete: false, limited: true});
});

it('counts real route distance work, including early intersection return and interpolation scans', () => {
  const one = createWorkBudget('inspection'); one.charge('comparisons', L.comparisons - 1, '/test');
  expect(distanceBoxToPolyline({x: 0, y: 0, width: 10, height: 10}, [[-1, 5], [11, 5]], {budget: one, path: '/test'})).toBe(0);
  const six = createWorkBudget('inspection'); six.charge('comparisons', L.comparisons - 6, '/test');
  expect(() => distanceBoxToPolyline({x: 0, y: 20, width: 10, height: 10}, [[0, 0], [10, 0]], {budget: six, path: '/test'})).toThrow(LayoutResourceError);
  const three = createWorkBudget('inspection'); three.charge('comparisons', L.comparisons - 3, '/test');
  expect(pointAt([[0, 0], [10, 0], [20, 0]], 0, {budget: three, path: '/test'})).toEqual([0, 0]);
});
it('refuses excessive existing rounded-point expansion before allocation rather than truncating the endpoint', () => {
  const points = Array.from({length: 60}, (_, i) => [i * 10, i % 2 ? 10 : 0]);
  const model: any = {presentationProfile: 'c4-reference-v1', layout: {presentation: {routing: 'rounded', relations: {e: {display: true, line: 'solid', colour: 'default'}}}}};
  expect(() => diagramRoute(model, {id: 'e'}, {points}, new Map())).toThrow(LayoutResourceError);
  expect(points).toHaveLength(60); expect(points.at(-1)).toEqual([590, 10]);
});
it('discards all tentative label repairs if the shared inspection comparison budget expires', () => {
  const snapshot: any = {elements: [], geometry: {parts: [], labelAnchors: {}, groupGeometry: {}}};
  for (let i = 0; i < 40; i++) {
    const subject = `e${i}`, y = i ? 0 : -1000;
    for (const [role, element] of [
      ['arrow', {type: 'arrow', x: 0, y, width: 100, height: 0, points: Array.from({length: 250}, (_, p) => [p % 2 * 100, 0])}],
      ['label', {type: 'text', x: 40, y: y - 20, width: 20, height: 10, fontSize: 14, text: 'Label'}],
      ['label-mask', {type: 'rectangle', x: 36, y: y - 24, width: 28, height: 18}],
    ] as any[]) {
      const id = `${subject}-${role}`; snapshot.elements.push({id, isDeleted: false, ...element});
      snapshot.geometry.parts.push({elementId: id, kind: 'edge', subjectId: subject, role});
      if (role === 'arrow') snapshot.geometry.labelAnchors[id] = {at: .5, side: 'above', gap: 8};
    }
  }
  const original = structuredClone(snapshot), result = reconcileLabelGeometry(null, snapshot);
  expect(result).toMatchObject({status: 'refused', complete: false, limited: true, patches: []});
  expect(result.geometry).toBe(snapshot.geometry);
  expect(result.diagnostics[0].code).toBe('LAYOUT_RESOURCE_LIMIT');
  expect(snapshot).toEqual(original);
});

it('retains C4 unsupported-edge identity for nonfinite world arithmetic', () => {
  const value = input();
  const snapshot: any = {elements: [{id: 'bad', type: 'arrow', x: Number.MAX_VALUE, y: 0,
    width: 100, height: 30, points: [[Number.MAX_VALUE, 0], [Number.MAX_VALUE, 30]], label: {text: 'E'}}],
    geometry: {parts: [{elementId: 'bad', kind: 'edge', subjectId: 'e', role: 'arrow'}], labelAnchors: {}, groupGeometry: {}}};
  value.edges = [{id: 'e', from: 'a', to: 'a', kind: 'flow', status: 'current', label: 'E', displayText: 'E', authoredText: 'E'}];
  const result = inspectC4Geometry(value, snapshot, {fitPolicy: {viewport: {width: 1000, height: 1000}, minZoom: .1, maxZoom: 30, paddingFraction: .94, maxSideDrop: .2}});
  expect(result.complete).toBe(false);
  expect(result.unsupported).toContain('edge:e:invalid');
});
