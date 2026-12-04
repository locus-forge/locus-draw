import { describe, expect, test } from 'vitest';
import { readingTreeProblem } from '../../src/source/readingTree.js';
import { compactTreeCaption, compactTreeCard, layoutCompactTree } from '../../src/geometry/compactTree.js';

const ids = ['root', 'top', 'middle', 'bottom', 'a', 'b', 'c', 'deep'];
const nodes = ids.map((id, i) => ({id, width: 200, height: 72 + i * 3}));
const edges = [['root','top'], ['root','middle'], ['root','bottom'], ['middle','a'], ['middle','b'], ['middle','c'], ['a','deep']]
  .map(([from, to]) => ({ id: from + '-' + to, from, to, caption: {width: 64, height: 18} }));
const tree = {rootId: 'root', edgeIds: edges.map(e => e.id)};
describe('compact reading trees', () => {
  test('requires a single declared connected ownership tree', () => {
    expect(readingTreeProblem(tree, ids, edges)).toBeNull();
    for (const modified of [
      [...edges, {id: 'extra', from: 'top', to: 'a'}],
      edges.map(e => e.to === 'middle' ? {...e, from: 'a'} : e),
      edges.map(e => e.to === 'middle' ? {...e, to: 'deep'} : e),
      edges.slice(1),
    ]) expect(readingTreeProblem({...tree, edgeIds: modified.map(e => e.id)}, ids, modified)).toBeTruthy();
  });
  test('keeps anchors in world space and packs both neighboring groups', () => {
    const full = layoutCompactTree('root', nodes, edges, new Set());
    const pins = new Map(['root', 'middle'].map(id => [id, full.boxes.get(id)!]));
    const next = layoutCompactTree('root', nodes, edges, new Set(['middle']), pins);
    expect([...next.boxes.keys()]).toEqual(['root', 'top', 'middle', 'bottom']);
    expect(next.boxes.get('root')).toEqual(full.boxes.get('root'));
    expect(next.boxes.get('middle')).toEqual(full.boxes.get('middle'));
    expect(next.boxes.get('top')!.y).toBeGreaterThan(full.boxes.get('top')!.y);
    expect(next.boxes.get('bottom')!.y).toBeLessThan(full.boxes.get('bottom')!.y);
    expect(next.routes.size).toBe(3);
    const fork = new Map(['root','middle','top'].map(id => [id, full.boxes.get(id)!]));
    expect(() => layoutCompactTree('root', nodes, edges, new Set(), fork)).toThrow(/visible path/);
    expect(() => layoutCompactTree('root', nodes, edges, new Set(['root']), pins)).toThrow(/visible path/);
    const wrongColumn = new Map(pins);
    wrongColumn.set('middle', { ...full.boxes.get('middle')!, x: -100 });
    expect(() => layoutCompactTree('root', nodes, edges, new Set(), wrongColumn)).toThrow(/horizontal position/);
  });
  test('fits each original text run and retains a long outcome on a separate row', () => {
    const slot = (role: string, text: string, fontSize: number) => ({role, text, fontSize, fontFamily: 2, lineHeight: 1.25});
    const title = slot('name', 'Plants', 20);
    const small = compactTreeCard([slot('tag','GARDEN',12), title, slot('technology','[Ready]',14)],320);
    expect(small.width).toBe(320);
    const mediumTitle = 'Choose a planting schedule';
    const medium = compactTreeCard([slot('name', mediumTitle, 20), slot('technology', '[Waiting for rain]', 14)], 320);
    expect(medium.parts.get('name')!.text).toBe(mediumTitle);
    expect(medium.parts.get('technology')!.y).toBeGreaterThan(medium.parts.get('name')!.y);
    expect(small.parts.get('technology')!.x).toBeGreaterThan(small.parts.get('name')!.x + small.parts.get('name')!.width);
    expect(small.parts.get('name')!.y).toBeLessThan(small.parts.get('tag')!.y);
    const long = compactTreeCard([slot('name','An unusually long garden planting and watering schedule',20),
      slot('technology','[Waiting for suitable weather and enough daylight]',14)],320);
    const heading = long.parts.get('name')!, status = long.parts.get('technology')!;
    expect(status.y).toBeGreaterThanOrEqual(heading.y + heading.height);
    expect(status.text.replaceAll('\n',' ')).toBe('[Waiting for suitable weather and enough daylight]');
    expect(long.height).toBeGreaterThanOrEqual(status.y + status.height);
    expect(() => compactTreeCard([title], 8)).toThrow(/width/);
    expect(() => compactTreeCard([title], 13)).toThrow(/glyph/);
    expect(() => compactTreeCard([{...title, fontSize: Infinity}],320)).toThrow(/finite/);
    const caption = compactTreeCaption(slot('label', 'Check synchronization', 14));
    expect(caption.text.split('\n')).toContain('synchronization');
  });
});
