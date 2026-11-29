import assert from 'node:assert/strict';
import {toDrawing} from '@locus-forge/locus-draw/source';
import {buildScene, DrawSceneError, rasterDimensions, RasterLimitError} from '@locus-forge/locus-draw/scene';
const base = toDrawing({schemaVersion: 1, id: 'bounded', title: 'Bounded', question: 'What is drawn?', profile: 'c4-reference-v1',
  nodes: [{id: 'a', label: 'A'}, {id: 'b', label: 'B'}],
  relations: [{id: 'e', from: 'a', to: 'b', label: 'uses', ports: {from: {side: 'right'}, to: {side: 'left'}}}],
  layout: {mode: 'explicit', positions: {a: {x: 0, y: 0}, b: {x: 700, y: 0}}}, page: {legend: false}});
const results = [];
for (const [name, mutate, code, path] of [
  ['finite enormous coordinate', value => {value.layout.positions.b.x = Number.MAX_VALUE;}, 'INVALID_DRAW_INPUT', '/layout/positions/b/x'],
  ['finite long sampled route', value => {value.layout.positions.b.x = 1_000_000;}, 'LAYOUT_RESOURCE_LIMIT', '/layout/labels/e'],
  ['safe integer enormous grid index', value => {value.layout.grid = {cells: {a: [Number.MAX_SAFE_INTEGER, 0], b: [0, 1]}, gap: [1, 1]};}, 'INVALID_DRAW_INPUT', '/layout/grid/cells/a/0'],
]) {
  const value = structuredClone(base); mutate(value); const original = structuredClone(value);
  assert.throws(() => buildScene(value), error => error instanceof DrawSceneError && error.diagnostics.some(item => item.code === code && item.path === path));
  assert.deepEqual(value, original); results.push({name, code, path});
}
const sparse = structuredClone(base); sparse.nodes = new Array(1_000_000_000);
assert.throws(() => buildScene(sparse), error => error instanceof DrawSceneError && error.code === 'LAYOUT_RESOURCE_LIMIT');
assert.equal(sparse.nodes.length, 1_000_000_000); results.push({name: 'sparse huge length', code: 'LAYOUT_RESOURCE_LIMIT'});
const relative = buildScene(base), shifted = structuredClone(base);
for (const point of Object.values(shifted.layout.positions)) {point.x += 1_000_000; point.y -= 1_000_000;}
const moved = buildScene(shifted);
for (const [id, box] of relative.layout.boxes) {
  assert.equal(moved.layout.boxes.get(id).x - 1_000_000, box.x);
  assert.equal(moved.layout.boxes.get(id).y + 1_000_000, box.y);
}
assert.deepEqual(moved.elements.filter(e => e.type === 'text').map(e => e.text), relative.elements.filter(e => e.type === 'text').map(e => e.text));
assert.deepEqual(rasterDimensions(4096, 4096), {width: 4096, height: 4096, scale: 1});
assert.throws(() => rasterDimensions(4096, 4097), RasterLimitError);
console.log(JSON.stringify({node: process.version, heapLimitMB: 64, results, translatedCompact: true, rasterCallback: true, nonmutation: true}));
