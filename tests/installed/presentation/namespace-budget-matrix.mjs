import assert from 'node:assert/strict';

export function namespaceFixture() {
  return {
    id: 'namespace-budget', title: 'Budget', description: '',
    profile: 'c4-reference-v1', presentationProfile: 'c4-reference-v1',
    template: 'c4-reference-v1',
    nodes: [
      {id: 'a', label: 'A', kind: 'component', status: 'current',
        technical: {type: 'Component', responsibility: '', language: 'en'}},
      {id: 'b', label: 'B', kind: 'component', status: 'current',
        technical: {type: 'Component', responsibility: '', language: 'en'}},
    ],
    edges: [{id: 'edge', from: 'a', to: 'b', label: 'uses', kind: 'flow', status: 'current',
      displayText: 'uses', authoredText: 'uses'}],
    layout: {
      family: 'semantic', mode: 'explicit', direction: 'LR',
      hints: [{row: ['a', 'b']}],
      positions: {a: {x: 0, y: 0}, b: {x: 700, y: 0}},
      routes: {edge: {sourceSide: 'right', targetSide: 'left'}},
      presentation: {
        nodeSizes: {a: 'normal', b: 'normal'}, routing: 'orthogonal',
        relations: {edge: {display: true, line: 'solid', colour: 'default',
          labelPosition: 'auto', ports: {from: {side: 'right', at: .5}, to: {side: 'left', at: .5}}}},
      },
    },
    page: {title: 'Budget', question: 'What stays?', notes: [], legend: false},
  };
}

const forgedBudget = () => {
  const calls = {list: 0, text: 0, charge: 0};
  return {calls, value: {purpose: 'build',
    list() {calls.list++;}, text() {calls.text++;}, charge() {calls.charge++;}}};
};
const watched = value => {
  let reads = 0;
  return {value: new Proxy(value, {get() {reads++; throw new Error('GUARDED_READ');}}), reads: () => reads};
};
const watchedPoints = () => {
  let reads = 0;
  const value = new Array(2);
  for (const index of [0, 1]) Object.defineProperty(value, index, {
    get() {reads++; throw new Error('GUARDED_POINT_READ');},
  });
  return {value, reads: () => reads};
};

/** The complete fourteen-row published scene/geometry forwarding inventory. */
export function verifyNamespaceBudgetMatrix({presentation, geometry}) {
  const model = namespaceFixture();
  const sizes = new Map([['a', {width: 300, height: 120}], ['b', {width: 300, height: 120}]]);
  const layout = presentation.layoutModel(model, undefined, {
    legacy: false, template: presentation.savedCardTemplate('c4-reference-v1'),
  });
  const route = layout.edgeRoutes.get('edge');
  const points = geometry.diagramRoute(model, model.edges[0], route, layout.boxes, []);
  const routes = new Map([['edge', points]]);
  const layer = geometry.pageGeometry.createPageLayer(model, layout);
  const pageElements = [...layer.areaElements, ...layer.pageElements];

  const ordinary = [
    ['resolveGridLayout', () => {
      const grid = structuredClone(model); grid.layout.mode = 'grid';
      grid.layout.grid = {cells: {a: [0, 0], b: [0, 1]}, gap: [48, 64]};
      return presentation.resolveGridLayout(grid, sizes).positions.a.x;
    }],
    ['layoutModel', () => presentation.layoutModel(model, undefined, {
      legacy: false, template: presentation.savedCardTemplate('c4-reference-v1')}).boxes.size],
    ['diagramRoute', () => geometry.diagramRoute(model, model.edges[0], route, layout.boxes, []).length],
    ['relationLabelGeometry', () => Boolean(geometry.relationLabelGeometry(
      model, model.edges[0], points, layout.boxes, [], routes, []))],
    ['selectRelationPair', () => geometry.selectRelationPair(
      model, model.edges[0], route, points, layout.boxes, [], routes, [])],
    ['createPageLayer', () => geometry.pageGeometry.createPageLayer(model, layout).pageElements.length],
    ['inspectPageScene', () => geometry.pageGeometry.inspectPageScene(
      model, pageElements, () => {}, {baselineElements: pageElements}).size],
    ['toLayoutRequest', () => presentation.toLayoutRequest(model, sizes).nodes.length],
    ['autoLayout', () => presentation.autoLayout(model, sizes, undefined).boxes.size],
    ['anchoredLabelBox', () => geometry.anchoredLabelBox(
      points, 20, 10, {at: .5, side: 'above', gap: 8}).width],
    ['compileLayoutHints', () => presentation.compileLayoutHints(model).valid],
    ['validateLayoutHints', () => presentation.validateLayoutHints({
      hints: model.layout.hints, nodeIds: model.nodes.map(node => node.id),
      family: model.layout.family, direction: model.layout.direction, report() {},
    }).valid],
    ['pointAt', () => geometry.pointAt(points, .5)[0]],
    ['distanceBoxToPolyline', () => geometry.distanceBoxToPolyline(
      {x: 0, y: 0, width: 10, height: 10}, points)],
  ];
  const ordinaryRows = ordinary.map(([name, run]) => {
    run(); return {name, accepted: true};
  });

  const forgedRows = [];
  const check = (name, run, watch) => {
    const fake = forgedBudget();
    assert.throws(() => run(fake.value), error =>
      error instanceof TypeError && error.message === 'A library-owned work budget capability is required.', name);
    assert.deepEqual(fake.calls, {list: 0, text: 0, charge: 0}, name);
    assert.equal(watch.reads(), 0, name);
    forgedRows.push({name, error: 'TypeError', forgedCalls: 0, guardedReads: 0});
  };
  {
    const watch = watched(namespaceFixture());
    check('resolveGridLayout', budget => presentation.resolveGridLayout(watch.value, sizes, {budget}), watch);
  }
  {
    const watch = watched(namespaceFixture());
    check('layoutModel', budget => presentation.layoutModel(watch.value, undefined, {legacy: false, budget}), watch);
  }
  {
    const watch = watched({points});
    check('diagramRoute', budget => geometry.diagramRoute(model, model.edges[0], watch.value, layout.boxes, [], budget), watch);
  }
  {
    const watch = watched(model.edges[0]);
    check('relationLabelGeometry', budget => geometry.relationLabelGeometry(
      model, watch.value, points, layout.boxes, [], routes, [], budget), watch);
  }
  {
    const watch = watched(model.edges[0]);
    check('selectRelationPair', budget => geometry.selectRelationPair(
      model, watch.value, route, points, layout.boxes, [], routes, [], budget), watch);
  }
  {
    const watch = watched(model);
    check('createPageLayer', budget => geometry.pageGeometry.createPageLayer(watch.value, layout, {budget}), watch);
  }
  {
    const watch = watched(model);
    check('inspectPageScene', budget => geometry.pageGeometry.inspectPageScene(
      watch.value, pageElements, () => {}, {baselineElements: pageElements, budget}), watch);
  }
  {
    const watch = watched(model);
    check('toLayoutRequest', budget => presentation.toLayoutRequest(watch.value, sizes, budget), watch);
  }
  {
    const watch = watched(model);
    check('autoLayout', budget => presentation.autoLayout(watch.value, sizes, undefined, budget), watch);
  }
  {
    const watch = watchedPoints();
    check('anchoredLabelBox', budget => geometry.anchoredLabelBox(
      watch.value, 20, 10, {at: .5, side: 'above', gap: 8}, {budget}), watch);
  }
  {
    const watch = watched(model);
    check('compileLayoutHints', budget => presentation.compileLayoutHints(watch.value, budget), watch);
  }
  {
    const watch = watched(model.nodes.map(node => node.id));
    check('validateLayoutHints', budget => presentation.validateLayoutHints({
      hints: model.layout.hints, nodeIds: watch.value,
      family: model.layout.family, direction: model.layout.direction, report() {}, budget,
    }), watch);
  }
  for (const name of ['pointAt', 'distanceBoxToPolyline']) {
    const watch = watchedPoints();
    check(name, budget => name === 'pointAt'
      ? geometry.pointAt(watch.value, .5, {budget})
      : geometry.distanceBoxToPolyline({x: 0, y: 0, width: 1, height: 1}, watch.value, {budget}), watch);
  }
  assert.deepEqual(forgedRows.map(row => row.name), ordinaryRows.map(row => row.name));
  return {ordinaryRows, forgedRows};
}
