import assert from 'node:assert/strict';
import {buildScene, DrawSceneError} from '@locus-forge/locus-draw/scene';
const count = 1500;
const ids = Array.from({length: count}, (_, i) => `node-${i}`);
const input = {id: 'bounded-hints', title: 'Hints', profile: 'c4-reference-v1',
  nodes: ids.map(id => ({id, label: 'Node', kind: 'component', status: 'current', technical: {type: 'Component'}})), edges: [],
  layout: {family: 'semantic', mode: 'explicit', hints: [{row: ids}], positions: Object.fromEntries(ids.map((id, i) => [id, {x: i * 500, y: 0}])), routes: {}}};
const original = structuredClone(input);
let pairAdds = 0, runtimeCalls = 0, error;
const NativeSet = globalThis.Set;
// A regression cannot allocate the former large Set: the first pair itself fails.
globalThis.Set = class GuardedSet extends NativeSet {
  add(value) {
    if (typeof value === 'string' && value.includes('\0')) {pairAdds++; throw new Error('pair allocated before resource refusal');}
    return super.add(value);
  }
};
try {buildScene(input, {runtime: {graphviz: {layout() {runtimeCalls++; throw new Error('unexpected runtime');}}, Avoid: {}}});}
catch (caught) {error = caught;}
finally {globalThis.Set = NativeSet;}
assert.ok(error instanceof DrawSceneError, error?.stack);
assert.ok(error.diagnostics.some(d => d.code === 'LAYOUT_RESOURCE_LIMIT' && d.path === '/layout/hints/0'));
assert.equal(pairAdds, 0); assert.equal(runtimeCalls, 0);
assert.deepEqual(input, original);
assert.equal(input.nodes.length, count); assert.equal(input.layout.hints[0].row, ids);
console.log(JSON.stringify({node: process.version, nodes: count, plannedPairs: count * (count - 1) / 2,
  pairAdds, runtimeCalls, code: error.diagnostics[0].code, path: error.diagnostics[0].path, nonmutation: true}));
