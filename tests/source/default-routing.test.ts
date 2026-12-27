import { it, expect, vi } from 'vitest';
import {
  buildWithDefaultRouting, canRetryDefaultRouting, DrawSourceError, parseDiagramSourceText, toDrawing,
  validateDiagramSource, type DiagramSource, type SourceDiagnostic,
} from '../../src/source/index.js';
import { buildScene } from '../../src/scene/index.js';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';
const runtime = await createLayoutRuntime();

const defaultSource = () => ({
  schemaVersion: 1, id: 'default-routing', profile: 'c4-reference-v1', title: 'Delivery', question: 'Who receives?',
  nodes: [{ id: 'sender', label: 'Sender' }, { id: 'receiver', label: 'Receiver' }],
  relations: [{ id: 'parcel', from: 'sender', to: 'receiver', label: 'sends' }],
  layout: { mode: 'explicit', positions: { sender: { x: 0, y: 0 }, receiver: { x: 700, y: 300 } } },
  page: { legend: false },
} satisfies DiagramSource);

it('builds JavaScript and deserialized data as curves without materializing a source setting', () => {
  const source = defaultSource();
  for (const value of [source, parseDiagramSourceText(JSON.stringify(source))]) {
    expect(value.layout).not.toHaveProperty('routing');
    const input = toDrawing(value);
    expect(input.layout.presentation!.routing).toBe('curved');
    const built = buildScene(input, { runtime });
    expect(built.elements.find(e => e.id === 'lm:edge:parcel:arrow')!.roundness).toEqual({ type: 2 });
  }
});

it('admits diagonal source waypoints as default curves', () => {
  const value: any = defaultSource();
  value.relations[0].ports = { from: { side: 'right' }, to: { side: 'left' } };
  value.relations[0].route = { waypoints: [{ x: 450, y: 100 }, { x: 550, y: 200 }] };
  expect(() => toDrawing(value)).not.toThrow();
});

const loopSource = () => ({
  schemaVersion: 1, id: 'looped-parcel', title: 'Delivery', question: 'Can the parcel leave?', profile: 'c4-reference-v1',
  nodes: [{ id: 'sender', label: 'Sender' }, { id: 'receiver', label: 'Receiver' }, { id: 'obstacle', label: 'Obstacle' }],
  relations: [{ id: 'parcel-transfer', from: 'sender', to: 'receiver', label: 'carries parcels',
    ports: { from: { side: 'right' }, to: { side: 'right' } }, route: { waypoints: [{ x: 1050, y: 100 }, { x: 1050, y: 700 }] } }],
  layout: { mode: 'explicit', positions: { sender: { x: 0, y: 0 }, receiver: { x: 700, y: 600 }, obstacle: { x: 1100, y: 160 } } },
  page: { legend: false },
} satisfies DiagramSource);

function buildAttempt(source: DiagramSource) {
  const result = buildScene(toDrawing(source), { runtime });
  if (result.diagnostics.some(item => item.severity === 'error')) throw new DrawSourceError(result.diagnostics);
  return result;
}

const parcelCards = (names: Record<string, string>) => Object.entries(names).map(([id, label]) => ({ id, label, kind: 'component' as const }));

// r5 is explicitly curved; the curve of r3, which only inherits the default, blocks it.
const blockedExplicitCurve = () => ({
  schemaVersion: 1, id: 'parcel-flow', title: 'Parcel flow', question: 'Which stage receives a parcel?', profile: 'c4-reference-v1',
  nodes: parcelCards({ n0: 'Sender', n1: 'Receiver', n2: 'Sorting', n4: 'Courier', n5: 'Ledger', n6: 'Scanner', n7: 'Archive' }),
  relations: [{ id: 'r0', from: 'n4', to: 'n7', label: 'returns the receipt' }, { id: 'r1', from: 'n4', to: 'n2', label: 'returns the receipt' },
    { id: 'r3', from: 'n1', to: 'n6', label: 'confirms the route' }, { id: 'r5', from: 'n1', to: 'n2', label: 'forwards the invoice', shape: 'curved' }],
  layout: { mode: 'grid', cells: { n0: [2, 0], n1: [2, 1], n2: [0, 0], n4: [1, 1], n5: [1, 2], n6: [1, 0], n7: [1, 3] }, gap: [120, 90] },
  page: { legend: false },
} satisfies DiagramSource);

// The curve of r2 doubles back; the rounded r2 has no free label slot instead.
const differentRefusals = () => ({
  schemaVersion: 1, id: 'parcel-flow', title: 'Parcel flow', question: 'Which stage receives a parcel?', profile: 'c4-reference-v1',
  nodes: parcelCards({ n0: 'Sender', n1: 'Receiver', n2: 'Sorting', n3: 'Depot', n4: 'Courier', n5: 'Ledger' }),
  relations: [{ id: 'r0', from: 'n1', to: 'n3', label: 'sends the manifest' }, { id: 'r2', from: 'n0', to: 'n4', label: 'requests a pickup' },
    { id: 'r4', from: 'n5', to: 'n2', label: 'sends the manifest' }],
  layout: { mode: 'grid', cells: { n0: [1, 1], n1: [0, 0], n2: [1, 0], n3: [1, 2], n4: [0, 1], n5: [0, 2] }, gap: [48, 40] },
  page: { legend: false },
} satisfies DiagramSource);

it('retries a real curve refusal and returns a warning without changing the input', async () => {
  const source = loopSource(), original = structuredClone(source), attempts = vi.fn(buildAttempt);
  const { diagnostics } = await buildWithDefaultRouting(source, attempts);
  expect(attempts).toHaveBeenCalledTimes(2);
  expect(attempts.mock.calls[0][0].layout).not.toHaveProperty('routing');
  expect(attempts.mock.calls[1][0].layout.routing).toBe('rounded');
  expect(diagnostics).toEqual([expect.objectContaining({ code: 'DEFAULT_ROUTING_FALLBACK', severity: 'warning', path: '/relations/parcel-transfer' })]);
  expect(diagnostics[0].message).toMatch(/CURVE_UNREADABLE.*parcel-transfer/);
  expect(diagnostics[0].message).toContain('rounded');
  expect(source).toEqual(original);
});

it('explicit curved refuses once with the unchanged reason', async () => {
  const attempts = vi.fn(buildAttempt), source = loopSource();
  await expect(buildWithDefaultRouting({ ...source, layout: { ...source.layout, routing: 'curved' } }, attempts)).rejects.toMatchObject({ diagnostics: [{ code: 'CURVE_UNREADABLE' }] });
  expect(attempts).toHaveBeenCalledTimes(1);
});

it('retains explicit relation shapes while changing only the default', async () => {
  const source: any = loopSource();
  source.nodes.push({ id: 'a', label: 'A' }, { id: 'b', label: 'B' });
  source.layout.positions.a = { x: 0, y: 1100 }; source.layout.positions.b = { x: 700, y: 1200 };
  source.relations.push({ id: 'explicit-curve', from: 'a', to: 'b', shape: 'curved' });
  const parsed = validateDiagramSource(source);
  const { result, diagnostics } = await buildWithDefaultRouting(parsed, buildAttempt);
  expect(diagnostics[0].code).toBe('DEFAULT_ROUTING_FALLBACK');
  expect(result.elements.find((e: any) => e.id === 'lm:edge:explicit-curve:arrow')!.roundness).toEqual({ type: 2 });
  expect(result.elements.find((e: any) => e.id === 'lm:edge:parcel-transfer:arrow')!.roundness ?? null).toBeNull();
});

it('reports the same refusal of both shapes once, as the original error', async () => {
  const source: any = loopSource();
  source.nodes = source.nodes.slice(0, 2); source.layout.positions.receiver = { x: 50, y: 0 };
  delete source.relations[0].route; delete source.layout.positions.obstacle;
  const attempts = vi.fn(buildAttempt);
  const error: any = await buildWithDefaultRouting(source, attempts).catch(error => error);
  expect(attempts).toHaveBeenCalledTimes(2);
  expect(error.diagnostics).toEqual([expect.objectContaining({ code: 'DECLARED_ROUTE_OBSTRUCTED', path: '/relations/parcel-transfer' })]);
  expect(error.message).not.toMatch(/attempt:/);
  expect(error.diagnostics[0].message).not.toMatch(/attempt:/);
});

it('keeps both prefixed reasons when the real attempts refuse differently', async () => {
  const attempts = vi.fn(buildAttempt);
  const error: any = await buildWithDefaultRouting(differentRefusals(), attempts).catch(error => error);
  expect(attempts).toHaveBeenCalledTimes(2);
  expect(error.diagnostics.filter((item: any) => item.severity !== 'warning')).toEqual([
    expect.objectContaining({ code: 'CURVE_UNREADABLE', path: '/relations/r2', message: expect.stringMatching(/^Default curved attempt: /) }),
    expect.objectContaining({ code: 'LABEL_NO_SLOT', path: '/relations/r2', message: expect.stringMatching(/^Rounded fallback attempt: /) }),
  ]);
});

it('retries an explicit curve blocked by a relation that inherits the default', async () => {
  const attempts = vi.fn(buildAttempt), source = blockedExplicitCurve();
  const { result: scene, diagnostics } = await buildWithDefaultRouting(source, attempts);
  expect(attempts).toHaveBeenCalledTimes(2);
  expect(diagnostics.filter((item: any) => item.code === 'DEFAULT_ROUTING_FALLBACK')).toEqual([
    expect.objectContaining({ severity: 'warning', path: '/relations/r5', message: expect.stringMatching(/CURVE_UNREADABLE.*"r3"/) }),
  ]);
  const arrow = (id: string) => scene.elements.find((element: any) => element.id === `lm:edge:${id}:arrow`);
  expect(arrow('r5')!.roundness).toEqual({ type: 2 });
  expect(arrow('r3')!.roundness ?? null).toBeNull();
});

it('reports a mixed source once when the explicit curve refuses under both defaults', async () => {
  const source: any = loopSource();
  source.relations[0].shape = 'curved';
  source.nodes.push({ id: 'a', label: 'A' }, { id: 'b', label: 'B' });
  source.layout.positions.a = { x: 0, y: 1100 }; source.layout.positions.b = { x: 700, y: 1200 };
  source.relations.push({ id: 'inherited', from: 'a', to: 'b' });
  const attempts = vi.fn(buildAttempt);
  const error: any = await buildWithDefaultRouting(source, attempts).catch(error => error);
  expect(attempts).toHaveBeenCalledTimes(2);
  expect(error.diagnostics).toEqual([expect.objectContaining({ code: 'CURVE_UNREADABLE', path: '/relations/parcel-transfer' })]);
  expect(error.diagnostics[0].message).not.toMatch(/attempt:/);
});

const layoutWarning: SourceDiagnostic = { code: 'LAYOUT_DIRECTION_IGNORED', severity: 'warning', path: '/layout/direction', message: 'Direction is ignored.' };
const curveRefusal: SourceDiagnostic = { code: 'CURVE_UNREADABLE', severity: 'error', path: '/relations/parcel-transfer', message: 'Curve is unreadable.' };

it('ignores warning rows of a refused build when classifying and reporting it', async () => {
  const source = loopSource();
  const attempts = vi.fn().mockRejectedValueOnce(new DrawSourceError([layoutWarning, curveRefusal])).mockResolvedValueOnce('ok');
  const { result, diagnostics } = await buildWithDefaultRouting(source, attempts);
  expect(attempts).toHaveBeenCalledTimes(2);
  expect(result).toBe('ok');
  expect(diagnostics).toEqual([expect.objectContaining({ code: 'DEFAULT_ROUTING_FALLBACK', severity: 'warning', path: curveRefusal.path })]);
  expect(canRetryDefaultRouting(source, new DrawSourceError([layoutWarning]))).toBe(false);
});

it('compares only refusal reasons and preserves the original error when they match', async () => {
  const original = new DrawSourceError([layoutWarning, curveRefusal]);
  const attempts = vi.fn().mockRejectedValueOnce(original).mockRejectedValueOnce(new DrawSourceError([curveRefusal]));
  await expect(buildWithDefaultRouting(loopSource(), attempts)).rejects.toBe(original);
  expect(attempts).toHaveBeenCalledTimes(2);
});

it('keeps both reasons when a rounded retry times out', async () => {
  const timeout = new DrawSourceError([{ code: 'BROWSER_TIMEOUT', path: '/browser', message: 'Deadline expired.' }]);
  const attempts = vi.fn().mockRejectedValueOnce(new DrawSourceError([curveRefusal])).mockRejectedValueOnce(timeout);
  await expect(buildWithDefaultRouting(loopSource(), attempts)).rejects.toMatchObject({ diagnostics: [
    { code: 'CURVE_UNREADABLE', message: expect.stringMatching(/^Default curved attempt: /) },
    { code: 'BROWSER_TIMEOUT', message: expect.stringMatching(/^Rounded fallback attempt: /) },
  ] });
});

it('retries only failures that a different route shape could resolve', () => {
  const source: any = loopSource();
  const failure = (code: string, path: string) => ({ diagnostics: [{ code, path, message: 'reason' }] });
  for (const code of ['CURVE_UNREADABLE', 'DECLARED_ROUTE_OBSTRUCTED', 'LAYOUT_RESOURCE_LIMIT'])
    expect(canRetryDefaultRouting(source, failure(code, code === 'LAYOUT_RESOURCE_LIMIT' ? '/layout/labels/parcel-transfer' : '/relations/parcel-transfer'))).toBe(true);
  for (const code of ['BROWSER_TIMEOUT', 'LAYOUT_RUNTIME_INITIALIZATION_FAILED', 'UNSUPPORTED_ROUTE_GEOMETRY', 'INVALID_VALUE', 'PLACEMENT_FAILED'])
    expect(canRetryDefaultRouting(source, failure(code, '/relations/parcel-transfer'))).toBe(false);
  expect(canRetryDefaultRouting(source, failure('LAYOUT_RESOURCE_LIMIT', '/scene'))).toBe(false);
  expect(canRetryDefaultRouting(source, failure('LAYOUT_RESOURCE_LIMIT', '/layout/labels'))).toBe(true);
  expect(canRetryDefaultRouting(source, failure('RASTER_LIMIT', '/export/png'))).toBe(true);
  expect(canRetryDefaultRouting(source, failure('MEASUREMENT_COMPLETE', '/check/MEASUREMENT_COMPLETE'))).toBe(true);
  for (const code of ['FIT_ZOOM_MIN', 'RENDERED_TEXT_MIN'])
    expect(canRetryDefaultRouting(source, failure(code, `/check/${code}`))).toBe(true);
  expect(canRetryDefaultRouting(source, failure('CARD_TEXT_OVERFLOW', '/check/CARD_TEXT_OVERFLOW'))).toBe(false);
  expect(canRetryDefaultRouting(source, { diagnostics: [
    { code: 'FIT_ZOOM_MIN', path: '/check/FIT_ZOOM_MIN', message: 'scale' },
    { code: 'CARD_TEXT_OVERFLOW', path: '/check/CARD_TEXT_OVERFLOW', message: 'card' },
  ] })).toBe(false);
  expect(canRetryDefaultRouting(source, { diagnostics: [
    { code: 'CURVE_UNREADABLE', path: '/relations/parcel-transfer', message: 'curve' },
    { code: 'BROWSER_TIMEOUT', path: '/browser', message: 'deadline' },
  ] })).toBe(false);
  source.relations[0].shape = 'straight';
  expect(canRetryDefaultRouting(source, failure('DECLARED_ROUTE_OBSTRUCTED', '/relations/parcel-transfer'))).toBe(false);
});
