import { describe, expect, test } from 'vitest';
import { readingTreeProblem } from '../../src/source/readingTree.js';
import { compactTreeCaption, compactTreeCard, layoutCompactTree } from '../../src/geometry/compactTree.js';
import {
  TREE_PORT_CURVE_SAMPLES,
  TREE_PORT_OFFSET,
  treePort,
  treePortPath,
  treePortRoute,
  verticalTreePort,
  verticalTreePortPath,
  verticalTreePortRoute,
} from '../../src/geometry/treePort.js';
import * as geometryApi from '../../src/geometry/api.js';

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
  test('starts every child edge at one port beyond its parent', () => {
    const plain = edges.map(({caption: _, ...edge}) => edge);
    for (const branches of [plain, edges]) {
      const {boxes, routes} = layoutCompactTree('root', nodes, branches, new Set(['a']));
      expect(routes.has('a-deep')).toBe(false);
      for (const edge of branches) {
        const route = routes.get(edge.id);
        if (!route) continue;
        const parent = boxes.get(edge.from)!, child = boxes.get(edge.to)!;
        const port = treePort(parent), midY = child.y + child.height / 2;
        expect(port).toEqual({x: parent.x + parent.width + TREE_PORT_OFFSET, y: parent.y + parent.height / 2});
        expect(route.points.slice(0, 2)).toEqual([[parent.x + parent.width, port.y], [port.x, port.y]]);
        expect(route.points.at(-1)).toEqual([child.x, midY]);
        expect(route.points.length).toBeGreaterThanOrEqual(2 + TREE_PORT_CURVE_SAMPLES);
        for (let i = 1; i < route.points.length; i++) expect(route.points[i][0]).toBeGreaterThan(route.points[i - 1][0]);
        if (!route.caption) continue;
        // The caption clears the round port button and the curve that leads to it.
        const caption = (edge as typeof edges[number]).caption;
        expect(route.caption.x).toBeGreaterThan(port.x + 10);
        const beneath = route.points.filter(([x]) => x >= route.caption!.x && x <= route.caption!.x + caption.width);
        expect(beneath.every(([, y]) => y === midY)).toBe(true);
        expect(route.caption.y + caption.height).toBeLessThan(midY);
      }
    }
  });
  test('describes the shared port path with horizontal end tangents', () => {
    const parent = {x: 0, y: 0, width: 100, height: 40}, child = {x: 200, y: 100, width: 80, height: 30};
    const path = treePortPath(parent, child);
    expect(path).toEqual({
      start: {x: 100, y: 20}, port: {x: 118, y: 20}, control1: {x: 159, y: 20}, control2: {x: 159, y: 115},
      curveEnd: {x: 200, y: 115}, end: {x: 200, y: 115},
    });
    expect(treePortRoute(parent, child, {samples: 2})).toEqual([[100, 20], [118, 20], [159, 67.5], [200, 115]]);
    expect(treePortRoute(parent, child, {samples: 1, leadIn: 30})).toEqual([[100, 20], [118, 20], [170, 115], [200, 115]]);
    expect(() => treePort({...parent, width: 0})).toThrow(/positive/);
    expect(() => treePortRoute(parent, child, {samples: 0})).toThrow(/samples/);
    expect(() => treePortPath(parent, child, -1)).toThrow(/lead-in/);
  });
  test('describes the vertical port path with vertical end tangents and exports it from geometry API', () => {
    const parent = {x: 100, y: 0, width: 100, height: 40}, child = {x: 0, y: 120, width: 80, height: 30};
    expect(verticalTreePort(parent)).toEqual({x: 150, y: 40 + TREE_PORT_OFFSET});
    const path = verticalTreePortPath(parent, child);
    expect(path).toEqual({
      start: {x: 150, y: 40}, port: {x: 150, y: 58}, control1: {x: 150, y: 89}, control2: {x: 40, y: 89},
      curveEnd: {x: 40, y: 120}, end: {x: 40, y: 120},
    });
    expect(verticalTreePortRoute(parent, child, {samples: 2})).toEqual([[150, 40], [150, 58], [95, 89], [40, 120]]);
    expect(verticalTreePortRoute(parent, child, {samples: 1, leadIn: 20})).toEqual([[150, 40], [150, 58], [40, 100], [40, 120]]);
    const fullRoute = verticalTreePortRoute(parent, child);
    expect(fullRoute).toHaveLength(2 + TREE_PORT_CURVE_SAMPLES);
    for (let i = 1; i < fullRoute.length; i++) expect(fullRoute[i][1]).toBeGreaterThan(fullRoute[i - 1][1]);
    expect(() => verticalTreePort({...parent, height: 0})).toThrow(/positive/);
    expect(() => verticalTreePortRoute(parent, child, {samples: 0})).toThrow(/samples/);
    expect(() => verticalTreePortPath(parent, child, -1)).toThrow(/lead-in/);
    expect(geometryApi.verticalTreePort).toBe(verticalTreePort);
    expect(geometryApi.verticalTreePortPath).toBe(verticalTreePortPath);
    expect(geometryApi.verticalTreePortRoute).toBe(verticalTreePortRoute);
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
