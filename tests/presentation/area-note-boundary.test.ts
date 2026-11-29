import { it, expect } from 'vitest';
import { toDrawing } from '../../src/source/index.js';
import { buildScene, hydrateSnapshot } from '../../src/scene/index.js';
import { drawingModel } from '../../src/scene/input.js';
import { areaElementId, inspectAreaLayout } from '../../src/presentation/areas.js';
import { snapshot } from '../geometry/helpers.js';

function prepared(area = false) {
  const source = { schemaVersion: 1, id: 'parcel-notes', title: 'Parcel notes', question: 'Where?', profile: 'c4-reference-v1',
    nodes: [{ id: 'files', label: 'Files' }], relations: [],
    layout: { mode: 'explicit', positions: { files: { x: 100, y: 200 } } },
    areas: [{ id: 'storage', title: 'Storage', nodes: ['files'], notes: [{ id: 'policy', text: 'Keep a receipt.' }] }],
    page: { legend: false, notes: [{ id: 'guard', text: 'Check receipt.', below: 'files', ...(area ? { area: 'storage' } : {}) }] } };
  const input = toDrawing(source as any), model = drawingModel(input);
  return { model, elements: hydrateSnapshot(snapshot(buildScene(input))) };
}
const inspect = ({ model, elements }: ReturnType<typeof prepared>) => inspectAreaLayout(model, elements, { checkNoteBoundaries: true })
  .filter((row: any) => row.code === 'AREA_NOTE_BOUNDARY');
const note = (fixture: ReturnType<typeof prepared>) => fixture.elements.find((e: any) => e.part?.role === 'note')!;
const area = (fixture: ReturnType<typeof prepared>) => fixture.elements.find((e: any) => e.id === areaElementId(fixture.model, 'storage', 'shape'))!;

it('detects a below note without inferring membership and does not mutate the scene', () => {
  const fixture = prepared(), before = structuredClone(fixture);
  expect(inspect(fixture)).toHaveLength(1);
  expect(inspect(fixture)[0].ids).toEqual(['storage', note(fixture).id]);
  expect(fixture).toEqual(before);
  expect(inspectAreaLayout(fixture.model, fixture.elements).some((row: any) => row.code === 'AREA_NOTE_BOUNDARY')).toBe(false);
});
it('accepts explicitly attached notes and expands the existing boundary', () => {
  const detached = prepared(), attached = prepared(true);
  expect(area(attached).y + area(attached).height).toBeGreaterThan(area(detached).y + area(detached).height);
  expect(inspect(attached)).toEqual([]);
});
for (const align of ['left', 'center', 'right']) it(`measures ${align}-aligned note text instead of its empty allocation`, () => {
  const fixture = prepared(), text = note(fixture), shape = area(fixture);
  Object.assign(text, { x: shape.x - 20, y: shape.y + shape.height + 20, width: 1000, text: 'X', textAlign: align });
  // A vertical boundary crosses the allocation, away from the aligned text.
  shape.height += 100;
  shape.width = 400;
  expect(inspect(fixture)).toEqual([]);
  text.x = (align === 'left' ? shape.x : shape.x + shape.width) - (align === 'center' ? 500 : align === 'right' ? 1000 : 0) - (align === 'right' ? -3 : 3);
  expect(inspect(fixture)).toHaveLength(1);
});
it('checks area-note text against every area, without treating its membership as an exemption', () => {
  const fixture = prepared(true), text = fixture.elements.find((e: any) => e.part?.role === 'area-note')!, shape = area(fixture);
  fixture.model.layout.areas.push({ id: 'foreign', title: 'Foreign', nodeIds: [] });
  fixture.elements.push({ ...shape, id: areaElementId(fixture.model, 'foreign', 'shape'),
    x: text.x - 10, y: text.y - 10, width: 1000, height: 10 + text.height / 2 });
  expect(inspect(fixture)[0].ids).toEqual(['foreign', text.id]);
});
it('ignores deleted notes and notes entirely outside the contour', () => {
  const fixture = prepared();
  note(fixture).isDeleted = true;
  expect(inspect(fixture)).toEqual([]);
  note(fixture).isDeleted = false;
  note(fixture).y += 100;
  expect(inspect(fixture)).toEqual([]);
});

for (const textAlign of ['left', 'center', 'right']) it(`checks each painted ${textAlign} line, including native wrapping and blank lines`, () => {
  const fixture = prepared(), text = note(fixture), shape = area(fixture);
  // The saved text is already wrapped; originalText must not be remeasured.
  Object.assign(text, { x: 80, y: 80, width: 400, height: 60, fontSize: 16, fontFamily: 3,
    text: 'MMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMMM\nOK\n', originalText: 'Unwrapped source', textAlign });
  const cornerX = textAlign === 'right' ? 120 : 350;
  Object.assign(shape, { x: cornerX, y: 105, width: 10, height: 5 });
  const before = structuredClone(fixture);
  expect(inspect(fixture)).toEqual([]);
  expect(fixture).toEqual(before);
  shape.y = 85;
  expect(inspect(fixture)).toHaveLength(1);
  shape.y = 125;
  expect(inspect(fixture)).toEqual([]);
});
