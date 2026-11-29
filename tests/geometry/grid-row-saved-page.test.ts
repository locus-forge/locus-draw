import {beforeAll, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import {toDrawing} from '../../src/source/index.js';
import {buildScene} from '../../src/scene/index.js';
import {inspectPresentation} from '../../src/geometry/index.js';
import {createLayoutRuntime} from '../../src/graph-layout/engines-node.js';
import {snapshot} from './helpers.js';

const source = JSON.parse(readFileSync(new URL('../fixtures/grid-row/library.json', import.meta.url), 'utf8'));
// Built with unmodified Draw 40fbb9a using library.json and the standard snapshot conversion.
const saved = JSON.parse(readFileSync(new URL('../fixtures/grid-row/library-40fbb9a.scene.json', import.meta.url), 'utf8'));
const input = toDrawing(source);
let runtime: Awaited<ReturnType<typeof createLayoutRuntime>>;
beforeAll(async () => {runtime = await createLayoutRuntime();});
const fresh = () => snapshot(buildScene(input, {runtime}));
const roundTrip = (scene: any) => JSON.parse(JSON.stringify(scene));

it('cold-admits the pre-widening saved page and round-trips without rebuilding', () => {
  const scene = roundTrip(saved), before = structuredClone(scene);
  expect(inspectPresentation(input, scene).diagnostics).toEqual([]);
  expect(scene).toEqual(before);
  expect(roundTrip(scene)).toEqual(saved);
  expect(inspectPresentation(input, roundTrip(scene)).diagnostics).toEqual([]);
});
it('admits the same source built with the current grid geometry', () => {
  const scene = fresh();
  expect(inspectPresentation(input, roundTrip(scene)).diagnostics).toEqual([]);
  expect(scene.elements.find(e => e.type === 'arrow')!.points).toHaveLength(2);
});
it.each(['old', 'current'])('rejects a moved protected part in the %s page', version => {
  const scene = version === 'old' ? roundTrip(saved) : fresh();
  scene.elements.find((e: any) => e.id.endsWith(':question'))!.y += 1;
  expect(inspectPresentation(input, scene).diagnostics.some(d => d.code === 'PAGE_PART_POSITION_CHANGED')).toBe(true);
});
it.each(['old', 'current'])('rejects a mixture in an otherwise %s protected page', version => {
  const scene = version === 'old' ? roundTrip(saved) : fresh();
  const other = version === 'old' ? fresh() : saved;
  const note = scene.elements.find(e => e.id.endsWith(':note:span'))!;
  Object.assign(note, other.elements.find((e: any) => e.id === note.id));
  expect(inspectPresentation(input, scene).diagnostics.some(d => d.code === 'PAGE_PART_POSITION_CHANGED')).toBe(true);
});

it.each(['old', 'current'])('rejects a displaced spanning note in the %s page', version => {
  const scene = version === 'old' ? roundTrip(saved) : fresh();
  scene.elements.find((e: any) => e.id.endsWith(':note:span'))!.x += 1;
  expect(inspectPresentation(input, scene).diagnostics.some(d => d.code === 'PAGE_PART_POSITION_CHANGED')).toBe(true);
});
