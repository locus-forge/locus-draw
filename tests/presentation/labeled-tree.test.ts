import { expect, it } from 'vitest';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';
import { buildScene } from '../../src/scene/index.js';
import { toDrawing } from '../../src/source/index.js';
import type { DiagramSource } from '../../src/source/types.js';
import { DRAW_RESOURCE_LIMITS } from '../../src/limits.js';

function labeledTree(mode: 'auto' | 'explicit'): DiagramSource {
  const nodes: DiagramSource['nodes'] = [{id: 'dispatch', label: 'Dispatch'}];
  const relations: DiagramSource['relations'] = [];
  const positions: Record<string, {x: number; y: number}> = {dispatch: {x: 1500, y: 0}};
  for (let lane = 0; lane < 6; lane++) {
    let parent = 'dispatch';
    for (let depth = 1; depth <= (lane < 5 ? 8 : 7); depth++) {
      const id = `station-${lane}-${depth}`;
      nodes.push({id, label: `Station ${lane + 1}.${depth}`});
      relations.push({id: `handoff-${id}`, from: parent, to: id, label: `Transfer ${lane + 1}.${depth}`});
      positions[id] = {x: lane * 600, y: depth * 360};
      parent = id;
    }
  }
  return {
    schemaVersion: 1, id: 'dispatch-tree', title: 'Dispatch tree', question: 'Where does each parcel go?',
    profile: 'c4-reference-v1', nodes, relations, page: {legend: false},
    layout: mode === 'auto'
      ? {mode, direction: 'TB', routing: 'orthogonal'}
      : {mode, positions, routing: 'orthogonal'},
  };
}

it.each(['auto', 'explicit'] as const)('places all 47 labels on an ordinary %s tree', async mode => {
  const source = labeledTree(mode);
  const scene = buildScene(toDrawing(source), {runtime: await createLayoutRuntime()});
  const labels = scene.elements.filter(element => element.id.startsWith('lm:edge:') && element.id.endsWith(':label'));
  expect(labels).toHaveLength(47);
  expect(new Map(labels.map(label => [label.id, label.text?.replaceAll('\n', ' ')]))).toEqual(
    new Map(source.relations.map(relation => [`lm:edge:${relation.id}:label`, relation.label])),
  );
  expect(scene.diagnostics.filter(diagnostic => diagnostic.severity === 'error')).toEqual([]);
});

it('reports the exhausted budget and counts only visible labels on crowded routes', async () => {
  const source: DiagramSource = {
    schemaVersion: 1, id: 'parallel-dispatch', title: 'Parallel dispatch', question: 'Which parcels share a route?',
    profile: 'c4-reference-v1', page: {legend: false},
    nodes: [{id: 'dispatch', label: 'Dispatch'}, {id: 'station', label: 'Station'}],
    relations: Array.from({length: 206}, (_, index) => ({
      id: `transfer-${index}`, from: 'dispatch', to: 'station', label: `Transfer ${index}`,
      ...(index < 6 ? {displayLabel: false} : {}),
      ports: {from: {side: 'right'}, to: {side: 'left'}},
    })),
    layout: {
      mode: 'explicit', routing: 'straight', positions: {dispatch: {x: 0, y: 0}, station: {x: 940, y: 0}},
    },
  };
  const runtime = await createLayoutRuntime();
  expect(() => buildScene(toDrawing(source), {runtime})).toThrow(expect.objectContaining({
    diagnostics: [expect.objectContaining({
      code: 'LAYOUT_RESOURCE_LIMIT',
      path: expect.stringMatching(/^\/layout\/labels\//u),
      message: expect.stringContaining(
        `candidates budget (${DRAW_RESOURCE_LIMITS.candidates}). Used ${DRAW_RESOURCE_LIMITS.candidates} units. The next step needs 1. The diagram has 200 visible relation labels across 206 relations.`,
      ),
    })],
  }));
});
