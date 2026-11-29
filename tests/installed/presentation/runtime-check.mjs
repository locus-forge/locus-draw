import assert from 'node:assert/strict';
import { toDrawing } from '@locus-forge/locus-draw/source';
import { buildScene } from '@locus-forge/locus-draw/scene';
import { createLayoutRuntime } from '@locus-forge/locus-draw/graph-layout/engines';

// Run with an actual supported Node executable; the output records that runtime.
const source = {
  schemaVersion: 1, id: 'runtime-check', title: 'Dispatch', question: 'Who receives it?',
  profile: 'c4-reference-v1', nodes: [{ id: 'sender', label: 'Sender' }, { id: 'receiver', label: 'Receiver' }],
  relations: [{ id: 'dispatch', from: 'sender', to: 'receiver', label: 'sends' }],
  layout: { mode: 'auto', direction: 'LR' }, page: { legend: false },
};
const built = buildScene(toDrawing(source), { runtime: await createLayoutRuntime() });
const title = built.elements.find(element => element.id === 'lm:page:runtime-check:role:title');
assert.ok(title && Number.isFinite(title.width) && title.width > 0);
assert.ok(built.layout.boxes.get('receiver').x > built.layout.boxes.get('sender').x);
assert.ok(built.elements.every(element => Number.isFinite(element.x) && Number.isFinite(element.y)));
assert.ok(built.diagnostics.every(diagnostic => diagnostic.severity !== 'error'));
console.log(JSON.stringify({ node: process.version, iteratorMap: typeof new Map().keys().map,
  elements: built.elements.length, titleWidth: title.width, boxes: [...built.layout.boxes],
  routes: [...built.layout.edgeRoutes].map(([id, route]) => [id, route.points]), diagnostics: built.diagnostics }));
