import {describe, it, expect} from 'vitest';
import {toDrawing} from '../../src/source/index.js';
import {buildScene, DrawSceneError} from '../../src/scene/index.js';
import {createWorkBudget, DRAW_RESOURCE_LIMITS as L, LayoutResourceError} from '../../src/limits.js';
import {compileLayoutHints, validateLayoutHints} from '../../src/presentation/layoutHints.js';
import {toLayoutRequest, autoLayout} from '../../src/presentation/autoLayout/shared.js';
import {createPageLayer, inspectPageScene} from '../../src/presentation/page.js';
import {inspectC4Layout} from '../../src/presentation/layoutMetrics.js';
import {inspectPresentation, inspectRepairDirection, reconcilePresentation} from '../../src/geometry/index.js';

const fitPolicy = {viewport: {width: 1000, height: 1000}, minZoom: .1, maxZoom: 30, paddingFraction: .94, maxSideDrop: .2};
function input() {
  const result = toDrawing({schemaVersion: 1, id: 'resource-r2', title: 'Resource', question: 'What stays?', profile: 'c4-reference-v1',
    nodes: [{id: 'a', label: 'A'}, {id: 'b', label: 'B'}], layout: {mode: 'explicit', positions: {a: {x: 0, y: 0}, b: {x: 700, y: 0}}}, page: {legend: false}});
  result.layout.routes = {}; result.layout.hints = [{row: ['a', 'b']}];
  return result;
}
function model() {const value = input(); return {...value, template: value.profile, presentationProfile: value.profile};}
function almostSpent(purpose: 'build'|'inspection' = 'build') {
  const budget = createWorkBudget(purpose);
  // The pair reservation spends the last two comparisons. Constraint compilation
  // must then fail using this same budget, not silently create a replacement.
  budget.charge('comparisons', L.comparisons - 2, '/test'); return budget;
}
function snapshot(value = input()) {
  const build = buildScene(value);
  return {geometry: build.geometry, elements: build.elements.map(element => ({angle: 0, isDeleted: false, groupIds: [], boundElements: [], ...element}))};
}
function annotation(length: number, id = 'free-note') {
  return {id, type: 'text', text: 'a'.repeat(length), originalText: 'a'.repeat(length),
    x: 0, y: 40000, width: 500000, height: 20, angle: 0, groupIds: [], containerId: null,
    boundElements: null, startBinding: null, endBinding: null, isDeleted: false,
    fontSize: 14, fontFamily: 2, lineHeight: 1.25};
}
describe('one budget through hint compilation', () => {
  it('preserves ordinary alignment/forms and conflict diagnostics', () => {
    const value = model(), original = structuredClone(value), result = compileLayoutHints(value);
    expect(result.valid).toBe(true);
    expect(result.alignments).toEqual([{axis: 'row', ids: ['a', 'b'], index: 0, sourceIndices: [0]}]);
    expect(result.forms).toEqual([{type: 'row', ids: ['a', 'b'], index: 0}]);
    expect(value).toEqual(original);
    const conflicted = input(); conflicted.layout.hints = [{node: 'a', place: 'top'}, {node: 'a', place: 'bottom'}];
    let error: any; try {buildScene(conflicted);} catch (e) {error = e;}
    expect(error.name).toBe('AutoLayoutError');
    expect(error.diagnostics).toContainEqual(expect.objectContaining({code: 'HINT_CONFLICT', path: '/layout/hints/1'}));
  });
  it('passes the nearly spent budget to the constraint compiler on normal and invalid-hint paths', () => {
    expect(() => compileLayoutHints(model(), almostSpent())).toThrow(LayoutResourceError);
    const budget = createWorkBudget(); budget.charge('values', L.values - 3, '/test');
    const diagnostics: any[] = [];
    expect(() => validateLayoutHints({nodeIds: ['a', 'b'], hints: null, family: 'semantic', budget,
      report: (...args: any[]) => diagnostics.push(args)})).toThrow(LayoutResourceError);
    expect(diagnostics[0][0]).toBe('INVALID_HINT');
  });
  it('uses the passed budget in actual auto-layout and page calls before any runtime', () => {
    const value = model(), sizes = new Map([['a', {width: 300, height: 100}], ['b', {width: 300, height: 100}]]);
    expect(() => toLayoutRequest(value, sizes, almostSpent())).toThrow(LayoutResourceError);
    delete value.layout.positions;
    let runtimeCalls = 0;
    const runtime: any = {graphviz: {layout() {runtimeCalls++; throw new Error('unexpected runtime');}}, Avoid: {}};
    expect(() => autoLayout(value, sizes, runtime, almostSpent())).toThrow(LayoutResourceError);
    expect(runtimeCalls).toBe(0);
    value.layout.mode = 'auto';
    const boxes = new Map([...sizes].map(([id, size]) => [id, {x: id === 'a' ? 0 : 700, y: 0, ...size}]));
    expect(() => createPageLayer(value, {boxes, edgeRoutes: new Map()}, {budget: almostSpent()})).toThrow(LayoutResourceError);
  });
  it('keeps the inspection budget in page and C4-metrics compilation', () => {
    const value = model(); value.layout.mode = 'auto';
    const built = snapshot(input());
    expect(() => inspectPageScene(value, built.elements, () => {}, {budget: almostSpent('inspection')})).toThrow(LayoutResourceError);
    const result = inspectC4Layout(value, [], {fitPolicy, budget: almostSpent('inspection')});
    expect(result).toMatchObject({complete: false, limited: true});
    expect(result.diagnostics[0]).toMatchObject({code: 'LAYOUT_RESOURCE_LIMIT', path: '/layout/hints'});
  });
  it('reserves pair keys and references before a Set receives a pair', () => {
    const value = model(), budget = createWorkBudget();
    // Two IDs, one hint and its two members consume five values; only one remains
    // and the pair needs both a key and a Set reference.
    budget.charge('values', L.values - 6, '/test');
    expect(() => compileLayoutHints(value, budget)).toThrow(LayoutResourceError);
  });
  it('retains the inspection budget while checking protected fixed-grid geometry', () => {
    const value = input();
    value.layout.mode = 'grid';
    value.layout.grid = {cells: {a: [0, 0], b: [0, 1]}, gap: [48, 64]};
    const saved = snapshot(value);
    const admitted = {...value, template: value.profile, presentationProfile: value.profile};
    const budget = createWorkBudget('inspection');
    budget.charge('values', L.values, '/test');
    let failure: any;
    try {inspectPageScene(admitted, saved.elements, () => {}, {budget});} catch (error) {failure = error;}
    expect(failure).toBeInstanceOf(LayoutResourceError);
    expect(failure.diagnostics[0].path).toBe('/layout/grid/cells');
  });
  it('preserves foreign callback errors', () => {
    const failure = new Error('foreign report'); let caught;
    try {validateLayoutHints({nodeIds: ['a'], hints: null, family: 'semantic', report() {throw failure;}});} catch (error) {caught = error;}
    expect(caught).toBe(failure);
  });
});
describe('inspection text and direction preflight', () => {
  it('admits supported saved free text beyond the fresh-build field limit without mutation', () => {
    for (const length of [65537, 100000]) {
      const value = input(), saved: any = snapshot(value); saved.elements.push(annotation(length));
      const original = structuredClone(saved), result = inspectPresentation(value, saved);
      expect(result.valid, JSON.stringify(result.diagnostics)).toBe(true);
      expect(saved).toEqual(original);
    }
    const fresh = input(); fresh.description = 'a'.repeat(65537);
    expect(() => buildScene(fresh)).toThrow(DrawSceneError);
  });
  it('keeps real aggregate inspection exhaustion incomplete and makes the direction preflight refuse repair', () => {
    const value = input(), previous: any = snapshot(value), current: any = {...previous, elements: [...previous.elements]};
    const text = annotation(100000);
    for (let i = 0; i < 41; i++) current.elements.push({...text, id: `free-${i}`});
    const result = inspectPresentation(value, current);
    expect(result).toMatchObject({valid: false, complete: false, limited: true});
    expect(result.diagnostics[0].code).toBe('LAYOUT_RESOURCE_LIMIT');
    expect(result.verifiedGeometry).toBeUndefined(); expect(result.saveGeometry).toBeUndefined();
    expect(inspectRepairDirection(value, previous, current)).toBe(false);
    expect(reconcilePresentation(value, previous, current)).toMatchObject({status: 'refused', patches: [], limited: true});
    expect(current.elements.at(-1).text.length).toBe(100000);
  });
  it('does not swallow foreign exceptions that merely use the resource code', () => {
    const value = input(), saved = snapshot(value), failure = Object.assign(new Error('foreign getter'), {code: 'LAYOUT_RESOURCE_LIMIT'});
    const broken = Object.defineProperty({...saved}, 'elements', {get() {throw failure;}});
    let caught; try {inspectRepairDirection(value, saved, broken);} catch (error) {caught = error;}
    expect(caught).toBe(failure);
  });
});
