import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import overview from '../../docs/system-design/source-to-scene/resources/maps/overview.mjs';
import workflow from '../../docs/system-design/source-to-scene/resources/maps/scene.mjs';
import { validateDiagramSource } from '../../src/source/index.js';

const maps = new URL('../../docs/system-design/source-to-scene/resources/maps/', import.meta.url);
const read = (file: string) => readFileSync(new URL(file, maps), 'utf8');

// A main-path hint can name valid nodes even when the visible arrows skip one.
function routes(main: string) {
  const { nodes, relations = [], mainPath } = validateDiagramSource(workflow);
  const entries = nodes.filter(node => !relations.some(edge => edge.to === node.id));
  expect(entries.map(node => node.id)).toEqual([main.split(' ')[0]]);
  expect(mainPath).toEqual(main.split(' '));

  const visited = new Set<string>();
  function follow(id: string, prefix: string[]): string[] {
    if (prefix.includes(id)) throw new Error(`Unexpected loop in workflow through ${id}`);
    visited.add(id);
    const path = [...prefix, id];
    const next = relations.filter(edge => edge.from === id);
    return next.length ? next.flatMap(edge => follow(edge.to, path)) : [path.join(' ')];
  }
  const paths = follow(entries[0].id, []);
  expect(visited.size).toBe(nodes.length);
  expect(paths).toContain(main);
  return paths.sort();
}

describe('From source to scene', () => {
  it('keeps the user and agent on both ends of one JavaScript export', () => {
    const { messages } = JSON.parse(read('overview.data.json'));
    expect(messages.map(({ from, to, reply = false }: { from: string; to: string; reply?: boolean }) =>
      [from, to, reply])).toEqual([
      ['user', 'agent', false],
      ['agent', 'agent', false],
      ['agent', 'script', false],
      ['script', 'draw', false],
      ['draw', 'script', true],
      ['script', 'draw', false],
      ['draw', 'browser', false],
      ['browser', 'draw', true],
      ['draw', 'script', true],
      ['script', 'agent', true],
      ['agent', 'agent', false],
      ['agent', 'user', true],
    ]);
  });

  it('numbers the rendered calls and replies and returns each self-message to its own lifeline', () => {
    const { messages } = JSON.parse(read('overview.data.json'));
    const axes = new Map(overview.nodes.filter(node => node.kind !== 'note')
      .map(node => [node.id, node.elements.find(el => el.id === node.anchorId).x]));
    expect(overview.relations).toHaveLength(messages.length);
    let bottom = 0;
    for (const [index, edge] of overview.relations.entries()) {
      const message = messages[index];
      const arrow = edge.elements.find(el => el.type === 'arrow');
      const points = arrow.points.map(([x, y]) => [arrow.x + x, arrow.y + y]);
      expect(edge.id).toBe(message.id);
      expect(edge.label).toBe(`${index + 1}. ${message.label}`);
      expect(edge.elements.filter(el => el.type === 'text').map(el => el.text))
        .toEqual([String(index + 1), message.label]);
      expect(arrow.strokeStyle).toBe(message.reply ? 'dashed' : 'solid');
      expect(points[0][0]).toBe(axes.get(message.from));
      expect(points.at(-1)[0]).toBe(axes.get(message.to));
      expect(points[0][1]).toBeGreaterThan(bottom);
      bottom = points.at(-1)[1];
      if (message.from === message.to) {
        expect(points).toHaveLength(4);
        expect(points[1][0]).toBeGreaterThan(points[0][0]);
        expect(points[2][0]).toBe(points[1][0]);
        expect(bottom).toBeGreaterThan(points[0][1]);
        expect(arrow.endArrowhead).toBeTruthy();
      }
    }
  });

  it('attaches each unnumbered note to its own action without drawing an extra message', () => {
    const notes = overview.nodes.filter(node => node.kind === 'note');
    expect(notes.map(note => note.id)).toEqual(['scene', 'outputs']);
    for (const [index, id] of ['source', 'files'].entries()) {
      const action = overview.relations.find(edge => edge.id === id);
      const arrow = action.elements.find(el => el.type === 'arrow');
      const note = notes[index];
      const leader = note.elements.find(el => el.strokeStyle === 'dotted');
      expect(note.details).toContain(action.label);
      expect(note.elements.some(el => el.type === 'arrow')).toBe(false);
      expect(leader.y).toBe(arrow.y);
      expect(leader.x).toBeGreaterThanOrEqual(arrow.x + arrow.width);
    }
  });

  it('separates direct writes and startup fallback from a failed render', () => {
    expect(routes('compose script select browser save')).toEqual([
      'compose script write',
      'compose script html',
      'compose script select refuse',
      'compose script select fallback static save',
      'compose script select static save',
      'compose script select browser error',
      'compose script select browser save',
    ].sort());
  });
});
