import { it, expect } from 'vitest';
import { toDrawing, parsePlantumlSource, printPlantumlSource } from '../../src/source/index.js';
import { buildScene } from '../../src/scene/index.js';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';
const runtime = await createLayoutRuntime();

const defaultSource = () => ({
  schemaVersion: 1, id: 'default-routing', profile: 'c4-reference-v1', title: 'Delivery', question: 'Who receives?',
  nodes: [{ id: 'sender', label: 'Sender' }, { id: 'receiver', label: 'Receiver' }],
  relations: [{ id: 'parcel', from: 'sender', to: 'receiver', label: 'sends' }],
  layout: { mode: 'explicit', positions: { sender: { x: 0, y: 0 }, receiver: { x: 700, y: 300 } } },
  page: { legend: false },
});

it('builds both source formats as curves without materializing a source setting', () => {
  const source = defaultSource();
  for (const value of [source, parsePlantumlSource(printPlantumlSource(source)).source]) {
    expect(value.layout).not.toHaveProperty('routing');
    const input = toDrawing(value);
    expect(input.layout.presentation.routing).toBe('curved');
    const built = buildScene(input, { runtime });
    expect(built.elements.find(e => e.id === 'lm:edge:parcel:arrow').roundness).toEqual({ type: 2 });
  }
});

it('keeps the absence of routing through compile data, printing and import', () => {
  const original = defaultSource();
  const printed = printPlantumlSource(original);
  expect(printed).not.toMatch(/linetype|LM_LineShape/);
  const compiled = JSON.parse(JSON.stringify(parsePlantumlSource(printed).source));
  expect(compiled.layout).not.toHaveProperty('routing');
  expect(parsePlantumlSource(printPlantumlSource(compiled)).source.layout).not.toHaveProperty('routing');
});

it('admits diagonal source waypoints as default curves', () => {
  const value: any = defaultSource();
  value.relations[0].ports = { from: { side: 'right' }, to: { side: 'left' } };
  value.relations[0].route = { waypoints: [{ x: 450, y: 100 }, { x: 550, y: 200 }] };
  expect(() => toDrawing(value)).not.toThrow();
});
