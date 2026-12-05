import { readFile } from 'node:fs/promises';
import { afterEach, expect, it, vi } from 'vitest';
import { parsePlantumlSource, parseDiagramSourceText, printPlantumlSource, toDrawing } from '../../src/source/index.js';
import { buildScene } from '../../src/scene/index.js';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';
import { DrawSceneError, relationRouteRepair } from '../../src/presentation/errors.js';
import { buildSceneSkeleton } from '../../src/presentation/skeleton.js';
import { drawingModel } from '../../src/scene/input.js';
import { createWorkBudget, resourceLimit } from '../../src/limits.js';

// Raises a chosen refusal inside the real buildScene, independent of today's geometry.
const skeleton = vi.hoisted(() => ({ fail: undefined as undefined | (() => never) }));
vi.mock('../../src/presentation/skeleton.js', async importOriginal => {
  const actual = await importOriginal<typeof import('../../src/presentation/skeleton.js')>();
  return { ...actual, buildSceneSkeleton: (...args: Parameters<typeof actual.buildSceneSkeleton>) => {
    skeleton.fail?.();
    return actual.buildSceneSkeleton(...args);
  } };
});
afterEach(() => { skeleton.fail = undefined; });

const text = await readFile(new URL('../fixtures/geometry/curved-grid.puml', import.meta.url), 'utf8');
const runtime = await createLayoutRuntime();
const build = (source: any) => buildScene(toDrawing(source), { runtime });
const arrows = (scene: any) => scene.elements.filter((e: any) => e.type === 'arrow' && e.id.startsWith('lm:edge:'));
function refusal(source: any) {
  try { build(source); } catch (error: any) { return error.diagnostics[0]; }
  throw new Error('Expected the build to refuse.');
}
// Geometry regressions belong to pair-search.test.ts. Inject only the diagnostic boundary here.
function routeRefusal(source: any, id: string) {
  skeleton.fail = () => {throw new DrawSceneError('Route refused.', [{code:'DECLARED_ROUTE_OBSTRUCTED',path:`/relations/${id}`,message:relationRouteRepair(id)}]);};
  try {return refusal(source);} finally {skeleton.fail = undefined;}
}
function budgetRefusal(source: any, id: string) {
  skeleton.fail = () => resourceLimit(`/layout/labels/${id}`, 'The operation exhausted its candidates budget (131072).');
  try {return refusal(source);} finally {skeleton.fail = undefined;}
}
/** The per-relation repair exactly as an author would copy it from the message. */
const shapeRepair = (message: string) => /LM_Shape\("[^"]+", rounded\)/u.exec(message)?.[0] ?? '';
const puml = (body: string) => `@startuml route
!include <C4/C4_Component>
!include locus-map.puml
LM_Question("Can the parcel leave?")
LM_Profile("c4-reference-v1")
LM_Language("en")
title Route
${body}
@enduml
`;
const pair = (body = '') => puml(`System(sender, "Sender")
System(receiver, "Receiver")
Rel(sender, receiver, "sends")
LM_Cell(sender, 0, 0)
LM_Cell(receiver, 0, 1)
LM_GridGap(24, 24)
LM_Ports("sender-receiver", bottom, top)
${body}`);
const row = (label: string, body = '') => puml(`System(first, "First")
System(second, "Second")
System(third, "Third")
Rel(first, second, "parcel route check sorted label delivery window branch")
Rel(first, third, "parcel route check sorted label delivery window branch")
Rel(second, third, "${label}")
LM_Cell(first, 0, 0)
LM_Cell(second, 0, 1)
LM_Cell(third, 0, 2)
LM_GridGap(64, 64)
${body}`);
const overlapping = (x: number, routing: string) => parseDiagramSourceText(JSON.stringify({
  schemaVersion: 1, id: 'overlap', title: 'Overlap', question: 'Can the parcel leave?', profile: 'c4-reference-v1',
  nodes: [{ id: 'sender', label: 'Sender' }, { id: 'receiver', label: 'Receiver' }],
  relations: [{ id: 'sender-receiver', from: 'sender', to: 'receiver', label: 'sends',
    ports: { from: { side: 'right' }, to: { side: 'left' } } }],
  layout: { mode: 'explicit', routing, positions: { sender: { x: 0, y: 0 }, receiver: { x, y: 0 } } },
  page: { legend: false },
}));
const straightRow = parseDiagramSourceText(JSON.stringify({
  schemaVersion: 1, id: 'straight-row', title: 'Straight row', question: 'Can the parcel leave?', profile: 'c4-reference-v1',
  nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C' }],
  relations: [{ id: 'a-b', from: 'a', to: 'b', label: 'first' }, { id: 'b-c', from: 'b', to: 'c', label: 'second' },
    { id: 'a-c', from: 'a', to: 'c', label: 'third' }],
  layout: { mode: 'explicit', routing: 'straight', positions: { a: { x: 0, y: 0 }, b: { x: 500, y: 0 }, c: { x: 1000, y: 0 } } },
  page: { legend: false },
}));

// Declared waypoints pin the route between two cards too close for its long label.
const corridor = (change: (value: any) => void = () => {}) => {
  const value = {
    schemaVersion: 1, id: 'corridor', title: 'Corridor', question: 'Where does the label go?', profile: 'c4-reference-v1',
    nodes: ['sender', 'receiver', 'north', 'south'].map(id => ({ id, label: id })),
    relations: [{ id: 'parcel', from: 'sender', to: 'receiver', label: 'carries every sorted parcel through the narrow corridor',
      ports: { from: { side: 'right' }, to: { side: 'left' } }, route: { waypoints: [{ x: 320, y: 0 }, { x: 500, y: 0 }] } as any }],
    layout: { mode: 'explicit', routing: 'curved',
      positions: { sender: { x: 0, y: -60 }, receiver: { x: 560, y: -60 }, north: { x: 280, y: -142 }, south: { x: 280, y: 30 } } },
    page: { legend: false },
  };
  change(value);
  return parseDiagramSourceText(JSON.stringify(value));
};
// Found by random search, then minimised. Retrying n00-n01 pushes the earlier n00-n02
// label into its slot, and n00-n01 has already used the one retry the final pass allows.
const contested = (change: (value: any) => void = () => {}) => {
  const value = {
    schemaVersion: 1, id: 'row', title: 'Row', question: 'Where do the labels go across the entire row of connected cards when the top band is occupied by heading copy?', profile: 'c4-reference-v1',
    nodes: ['n00', 'n01', 'n02'].map(id => ({ id, label: id })),
    relations: [
      { id: 'n02-n00', from: 'n02', to: 'n00', label: 'delivery', shape: 'orthogonal', ports: { from: { side: 'right' }, to: { side: 'left' } } },
      { id: 'n00-n02', from: 'n00', to: 'n02', label: 'check check route gate delivery delivery' },
      { id: 'n02-n01', from: 'n02', to: 'n01', label: 'branch route branch carries label check' },
      { id: 'n01-n02', from: 'n01', to: 'n02', label: 'carries' },
      { id: 'n00-n01', from: 'n00', to: 'n01', label: 'label gate route sorted gate' },
      { id: 'n01-n00', from: 'n01', to: 'n00', label: 'check' },
    ] as any[],
    layout: { mode: 'explicit', routing: 'curved', positions: { n00: { x: 0, y: 0 }, n01: { x: 308, y: 0 }, n02: { x: 616, y: 0 } } as any },
    page: { legend: false },
  };
  change(value);
  return parseDiagramSourceText(JSON.stringify(value));
};
const errors = (scene: any) => scene.diagnostics.filter((d: any) => d.severity === 'error').map((d: any) => [d.code, d.path]);

it.each([
  ['DECLARED_ROUTE_OBSTRUCTED', text, 'flow10'],
  ['LAYOUT_RESOURCE_LIMIT', text.replace('LM_GridGap(96, 80)', 'LM_GridGap(200, 140)'), 'flow6'],
])('%s preserves the relation through the refusal boundary and supplies a working whole-grid repair in both source formats', async (code, input, id) => {
  const source = parsePlantumlSource(input).source;
  const diagnostic = code === 'DECLARED_ROUTE_OBSTRUCTED' ? routeRefusal(source,id) : budgetRefusal(source,id);
  expect(diagnostic?.code).toBe(code);
  expect(diagnostic.message).toContain(id);
  expect(diagnostic.message).toContain('LM_LineShape(rounded)');
  expect(shapeRepair(diagnostic.message)).toBe(`LM_Shape("${id}", rounded)`);
  expect(diagnostic.message).toContain('"routing":"rounded"');
  expect(diagnostic.message).toContain(`"id":"${id}","shape":"rounded"`);
  // Apply the first suggestion exactly, without relaxing checks or changing the gap.
  const repairedPuml = parsePlantumlSource(input.replace('@enduml', 'LM_LineShape(rounded)\n@enduml')).source;
  const json = parseDiagramSourceText(JSON.stringify({ ...source, layout: { ...source.layout, routing: 'rounded' } }));
  for (const repaired of [repairedPuml, json]) {
    const scene = build(repaired);
    expect(arrows(scene)).toHaveLength(14);
    expect(scene.diagnostics.some((d: any) => d.severity === 'error')).toBe(false);
  }
});

it('does not offer label wrapping when the wrapped dense grid still has an unreadable curve at flow7', async () => {
  const source = parsePlantumlSource(text).source;
  for (const relation of source.relations!) relation.label = relation.label?.replaceAll(' ', '\n');
  const diagnostic = refusal(source);
  expect(diagnostic).toMatchObject({ code: 'CURVE_UNREADABLE', path: '/relations/flow7' });
  expect(diagnostic.message).toContain('Rendered curve');
  expect(diagnostic.message).not.toContain('\\n');
});

it('applies the boundary repair to an isolated curve with the named per-relation override in both formats', async () => {
  const isolated = text.replace('@enduml', 'LM_LineShape(rounded)\nLM_Shape(flow10, curved)\n@enduml');
  const source = parsePlantumlSource(isolated).source;
  const diagnostic = routeRefusal(source,'flow10');
  expect(diagnostic.code).toBe('DECLARED_ROUTE_OBSTRUCTED');
  expect(diagnostic.message).toContain(`add LM_Shape("flow10", rounded), or put it in place of that relation's existing LM_Shape`);
  expect(diagnostic.message).toContain('merge {"id":"flow10","shape":"rounded"} into the existing relation object with that id, keeping its from and to');
  const repairedPuml = parsePlantumlSource(isolated.replace('LM_Shape(flow10, curved)', shapeRepair(diagnostic.message))).source;
  const json = parseDiagramSourceText(JSON.stringify({ ...source,
    relations: source.relations!.map(relation => relation.id === 'flow10' ? { ...relation, shape: 'rounded' } : relation),
  }));
  for (const repaired of [repairedPuml, json]) expect(arrows(build(repaired))).toHaveLength(14);
});

it('prints a per-relation repair that parses verbatim for a Rel ID with a hyphen', async () => {
  const diagnostic = routeRefusal(parsePlantumlSource(pair()).source,'sender-receiver');
  expect(diagnostic).toMatchObject({ code: 'DECLARED_ROUTE_OBSTRUCTED', path: '/relations/sender-receiver' });
  expect(arrows(build(parsePlantumlSource(pair(shapeRepair(diagnostic.message))).source))).toHaveLength(1);
});

it('asks to replace every competing shape statement, because adding to them is refused or changes nothing', async () => {
  const competing = text.replace('@enduml', 'skinparam linetype polyline\nLM_LineShape(curved)\nLM_Shape(flow10, curved)\n@enduml');
  const diagnostic = routeRefusal(parsePlantumlSource(competing).source,'flow10');
  expect(diagnostic.code).toBe('DECLARED_ROUTE_OBSTRUCTED');
  expect(diagnostic.message).toContain('LM_LineShape(rounded), replacing any other linetype, LM_LineShape and LM_Shape');
  const replaced = competing.replace('skinparam linetype polyline\n', '')
    .replace('LM_LineShape(curved)', 'LM_LineShape(rounded)').replace('LM_Shape(flow10, curved)\n', '');
  expect(arrows(build(parsePlantumlSource(replaced).source))).toHaveLength(14);
});

it('leads with moving the cards, the only repair for an overlap, and never sends an orthogonal relation to orthogonal first', async () => {
  const diagnostic = refusal(overlapping(50, 'orthogonal'));
  expect(diagnostic.code).toBe('DECLARED_ROUTE_OBSTRUCTED');
  expect(diagnostic.message).toMatch(/^Relation "sender-receiver" has no clear route\. If its cards overlap, or it is already rounded or orthogonal, move the cards/u);
  expect(arrows(build(overlapping(500, 'orthogonal')))).toHaveLength(1);
});

it('sends a straight relation blocked by another card to the shape repair, applied verbatim in both formats', async () => {
  const diagnostic = refusal(straightRow);
  expect(diagnostic).toMatchObject({ code: 'DECLARED_ROUTE_OBSTRUCTED', path: '/relations/a-c' });
  expect(diagnostic.message).not.toContain('or straight');
  const repair = JSON.parse(/\{"id":"a-c","shape":"rounded"\}/u.exec(diagnostic.message)?.[0] ?? '{}');
  const json = { ...straightRow, relations: straightRow.relations!.map(relation => relation.id === repair.id ? { ...relation, ...repair } : relation) };
  const repairedPuml = parsePlantumlSource(printPlantumlSource(straightRow).replace('@enduml', `${shapeRepair(diagnostic.message)}\n@enduml`)).source;
  for (const repaired of [json, repairedPuml]) expect(arrows(build(repaired))).toHaveLength(3);
});

it('offers keeping curves on an exhausted search only as a conditional repair, each part working on a neutral row', async () => {
  const label = 'parcel route check sorted label delivery window branch';
  const diagnostic = budgetRefusal(parsePlantumlSource(row(label)).source,'second-third');
  expect(diagnostic).toMatchObject({ code: 'LAYOUT_RESOURCE_LIMIT', path: '/layout/labels/second-third' });
  expect(diagnostic.message).toContain('To keep the other curves, try changing this relation');
  expect(diagnostic.message).toContain('\\n');
  const wrapped = row(label.replace('label delivery', 'label\\ndelivery'));
  for (const repaired of [row(label, shapeRepair(diagnostic.message)), wrapped])
    expect(arrows(build(parsePlantumlSource(repaired).source))).toHaveLength(3);
});

it.each([
  'skinparam linetype ortho',
  'LM_LineShape(rounded)',
  ['first-second', 'first-third', 'second-third'].map(id => `LM_Shape("${id}", orthogonal)`).join('\n'),
])('offers label and budget guidance when all effective routes are non-curved (%s)', routing => {
  const source = parsePlantumlSource(row('parcel route', routing)).source;
  const diagnostic = budgetRefusal(source, 'second-third');
  expect(diagnostic).toMatchObject({ code: 'LAYOUT_RESOURCE_LIMIT', path: '/layout/labels/second-third' });
  expect(diagnostic.message).toContain('Try shortening long labels');
  expect(diagnostic.message).toContain('split it into smaller views');
  expect(diagnostic.message).not.toMatch(/curv|rounded|orthogonal|LM_Shape/u);
});

it('offers a diagram-wide route change when another route is curved, without retargeting an orthogonal relation', () => {
  const source = parsePlantumlSource(row('parcel route', 'LM_Shape("second-third", orthogonal)')).source;
  const diagnostic = budgetRefusal(source, 'second-third');
  expect(diagnostic.message).toContain('LM_LineShape(rounded)');
  expect(shapeRepair(diagnostic.message)).toBe('');
  expect(diagnostic.message).toContain('Try shortening long labels');
});

it.each([false, true])('only offers edits to visible labels (all hidden: %s)', allHidden => {
  const source = structuredClone(parsePlantumlSource(row('parcel route')).source);
  for (const relation of source.relations ?? []) {
    if (allHidden || relation.id === 'second-third') relation.displayLabel = false;
  }
  const { message } = budgetRefusal(source, 'second-third');
  expect(shapeRepair(message)).toBe('LM_Shape("second-third", rounded)');
  expect(message).not.toContain('\\n');
  expect(message.includes('Try shortening long labels')).toBe(!allHidden);
});

it.each([
  'Derived geometry exceeds the finite scene domain (±33554432).',
  'Derived route length must be finite.',
  'A build collection is limited to 16384 entries.',
])('adds no search repair to the unrelated refusal: %s', message => {
  skeleton.fail = () => resourceLimit('/layout/labels/sender-receiver', message);
  expect(refusal(overlapping(500, 'orthogonal'))).toMatchObject({ code: 'LAYOUT_RESOURCE_LIMIT', message });
});

it('refuses a final curved label with no slot on declared waypoints, and both leading repairs build', () => {
  const diagnostic = refusal(corridor());
  expect(diagnostic).toMatchObject({ code: 'CURVE_UNREADABLE', path: '/relations/parcel' });
  expect(diagnostic.message).toMatch(/^Relation "parcel": No collision-free label slot remains on the final route set\./u);
  expect(diagnostic.message).toContain('Shorten that label, or remove its waypoints');
  expect(diagnostic.message).toContain('.puml: delete its LM_Route; .map.json: delete its "route"');
  expect(diagnostic.message).toContain('Rounded routing may also help, but it keeps the waypoints and can leave the label blocked (LABEL_NO_SLOT).');
  const shortened = build(corridor(value => { value.relations[0].label = 'sends'; }));
  const unpinned = build(corridor(value => { delete value.relations[0].route; }));
  for (const scene of [shortened, unpinned]) {
    expect(errors(scene)).toEqual([]);
    expect(arrows(scene)[0].roundness).toEqual({ type: 2 });
  }
});

it('promises neither outcome for orthogonal routing on declared waypoints: it can clear the blocked label or leave it', () => {
  const clearing = (routing: string) => corridor(value => {
    value.relations[0].label = 'carries sorted parcel through narrow corridor';
    value.relations[0].route.waypoints = [{ x: 649, y: 0 }, { x: 743, y: 0 }];
    value.layout.routing = routing;
    value.layout.positions = { sender: { x: 0, y: -60 }, receiver: { x: 881, y: -60 }, north: { x: 334, y: -137 }, south: { x: 334, y: 9 } };
  });
  expect(refusal(clearing('curved'))).toMatchObject({ code: 'CURVE_UNREADABLE', path: '/relations/parcel' });
  expect(errors(build(clearing('orthogonal')))).toEqual([]);
  expect(errors(build(corridor(value => { value.layout.routing = 'orthogonal'; })))).toEqual([['LABEL_NO_SLOT', '/relations/parcel']]);
});

it('refuses when a later route change takes a slot from a relation that already used its retry, and both leading repairs build', () => {
  const diagnostic = refusal(contested());
  expect(diagnostic).toMatchObject({ code: 'CURVE_UNREADABLE', path: '/relations/n00-n01' });
  expect(diagnostic.message).toMatch(/^Relation "n00-n01": No collision-free label slot remains on the final route set\./u);
  expect(diagnostic.message).toContain('Shorten that label or move the cards further apart');
  expect(diagnostic.message).not.toContain('LM_Route');
  expect(diagnostic.message).toContain('Rounded routing may also help, but it can leave a label without a slot (LABEL_NO_SLOT).');
  const shortened = build(contested(value => { value.relations[4].label = 'label gate'; }));
  const spaced = build(contested(value => { for (const position of Object.values<any>(value.layout.positions)) position.x *= 1.2; }));
  for (const scene of [shortened, spaced]) {
    expect(errors(scene)).toEqual([]);
    expect(arrows(scene)).toHaveLength(6);
  }
  // The message does not guarantee orthogonal routing: here it moves the conflict to another label.
  const orthogonal = build(contested(value => {
    value.layout.routing = 'orthogonal';
    for (const relation of value.relations) delete relation.shape;
  }));
  expect(errors(orthogonal)).toEqual([['LABEL_NO_SLOT', '/relations/n01-n02']]);
});

it.each([
  ['a fully orthogonal diagram', (value: any) => { value.layout.routing = 'orthogonal'; }],
  ['an orthogonal relation in a curved diagram', (value: any) => { value.relations[0].shape = 'orthogonal'; }],
  ['a fully rounded diagram', (value: any) => { value.layout.routing = 'rounded'; }],
])('keeps LABEL_NO_SLOT as a diagnostic rather than a refusal for %s', (_name, change) => {
  const scene = build(corridor(change));
  expect(errors(scene)).toEqual([['LABEL_NO_SLOT', '/relations/parcel']]);
  expect(scene.elements.some((element: any) => element.id === 'lm:edge:parcel:label')).toBe(true);
});

it('applies the label refusal to a fresh build only', () => {
  const budget = createWorkBudget('inspection');
  const { diagnostics } = buildSceneSkeleton(drawingModel(toDrawing(corridor()), { budget }), runtime, { budget });
  expect(diagnostics).toContainEqual(expect.objectContaining({ code: 'LABEL_NO_SLOT', path: '/relations/parcel' }));
});
