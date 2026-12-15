import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePlantumlSource } from '../../src/source/index.js';

const maps = new URL('../../docs/system-design/source-to-scene/resources/maps/', import.meta.url);
const read = (file: string) => readFileSync(new URL(file, maps), 'utf8');

// A main-path hint can name valid nodes even when the visible arrows skip one.
function routes(file: string, main: string) {
  const { nodes, relations = [], mainPath } = parsePlantumlSource(read(file)).source;
  const entries = nodes.filter(node => !relations.some(edge => edge.to === node.id));
  expect(entries.map(node => node.id)).toEqual([main.split(' ')[0]]);
  expect(mainPath).toEqual(main.split(' '));

  const visited = new Set<string>();
  function follow(id: string, prefix: string[]): string[] {
    if (prefix.includes(id)) throw new Error(`Unexpected loop in ${file} through ${id}`);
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
  it('keeps the user and agent on both ends of one CLI exchange', () => {
    const { messages } = JSON.parse(read('overview.data.json'));
    expect(messages.map(({ from, to, reply = false }: { from: string; to: string; reply?: boolean }) =>
      [from, to, reply])).toEqual([
      ['user', 'agent', false], ['agent', 'cli', false],
      ['cli', 'plantuml', false], ['plantuml', 'cli', true],
      ['cli', 'browser', false], ['browser', 'cli', true],
      ['cli', 'agent', true], ['agent', 'user', true],
    ]);
  });

  it('applies optional placement after layout and checks both paths before delivery', () => {
    expect(routes('plantuml.puml', 'start input layout check save')).toEqual([
      'start other',
      'start input layout refuse',
      'start input layout check stop',
      'start input layout check save',
      'start input layout move check stop',
      'start input layout move check save',
    ].sort());
  });

  it('separates direct writes and startup fallback from a failed render', () => {
    expect(routes('scene.puml', 'compose script select browser save')).toEqual([
      'compose other',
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
