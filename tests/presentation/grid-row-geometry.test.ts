import {beforeAll, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import {parsePlantumlSource, buildWithDefaultRouting, toDrawing} from '../../src/source/index.js';
import {buildScene} from '../../src/scene/index.js';
import {drawingModel} from '../../src/scene/input.js';
import {createLayoutRuntime} from '../../src/graph-layout/engines-node.js';
import {inspectPresentation} from '../../src/geometry/index.js';
import {validLabelAnchor} from '../../src/geometry/catalog.js';
import {resolveGridLayout} from '../../src/presentation/gridLayout.js';
import {relationLabelMetrics} from '../../src/presentation/relationLabels.js';
const fixture = JSON.parse(readFileSync(new URL('../fixtures/grid-row/library.json', import.meta.url), 'utf8'));
let runtime: Awaited<ReturnType<typeof createLayoutRuntime>>;
beforeAll(async () => {runtime = await createLayoutRuntime();});
const build = (source: any) => buildScene(toDrawing(source), {runtime});
const arrow = (scene: any) => scene.elements.find((e: any) => e.id === 'lm:edge:dispatch:arrow');
const gap = (scene: any, a: string, b: string) => {
  const boxes = scene.layout.boxes; return boxes.get(b).x - boxes.get(a).x - boxes.get(a).width;
};
it('keeps the final authored multiline neighbour arrow straight and inspectable', () => {
  const scene = build(fixture), a = arrow(scene);
  expect(a.points).toHaveLength(2);
  expect(a.points[0][1]).toBe(a.points[1][1]);
  const boxes = scene.layout.boxes, left = boxes.get('desk'), right = boxes.get('shelf');
  expect(left.height).not.toBe(right.height);
  expect(left.y).toBe(right.y);
  expect(left.y).toBe(scene.layout.grid!.rows[0].y);
  expect(validLabelAnchor(scene.geometry.labelAnchors[a.id])).toBe(true);
  for (const part of scene.elements.filter((e: any) => e.id.endsWith(':label') || e.id.endsWith(':label-mask'))) {
    for (const card of boxes.values()) expect(part.x < card.x + card.width && part.x + part.width > card.x && part.y < card.y + card.height && part.y + part.height > card.y).toBe(false);
  }
  const snapshot = {geometry: scene.geometry, elements: scene.elements.map((item: any) => {
    const {start,end,...element} = item;
    return {angle:0,isDeleted:false,groupIds:[],boundElements:[],...element,
      ...(start ? {startBinding:{elementId:start.id,focus:0,gap:0},endBinding:{elementId:end.id,focus:0,gap:0}} : {})};
  })};
  expect(inspectPresentation(toDrawing(fixture), JSON.parse(JSON.stringify(snapshot))).diagnostics).toEqual([]);
  expect(scene.diagnostics.filter(d => d.severity === 'error')).toEqual([]);
});
it('expands exactly one boundary and includes it in a spanning note', () => {
  const baseline = structuredClone(fixture); baseline.relations[0].label = 'books';
  const before = build(baseline), after = build(fixture);
  const model = drawingModel(toDrawing(fixture)), metrics = relationLabelMetrics(model, model.edges[0])!;
  const shortage = metrics.width + 8 - 96;
  expect(shortage).toBeGreaterThan(0); expect(shortage).toBeLessThanOrEqual(64);
  expect(gap(after,'desk','shelf') - gap(before,'desk','shelf')).toBeCloseTo(shortage, 6);
  expect(gap(after,'shelf','catalogue')).toBeCloseTo(gap(before,'shelf','catalogue'), 6);
  const grid = after.layout.grid!;
  expect(grid.gap).toEqual([96,72]);
  expect(grid.columnGaps).toEqual([96 + shortage, 96]);
  expect(grid.rowGaps).toEqual([72]);
  expect(grid.rows[1].y - grid.rows[0].y - grid.rows[0].height).toBe(72);
  for (const id of Object.keys(fixture.layout.cells)) {
    const column = fixture.layout.cells[id as keyof typeof fixture.layout.cells][1];
    const box = after.layout.boxes.get(id)!;
    expect(box.x + box.width / 2).toBe(grid.columns[column].x + grid.columns[column].width / 2);
  }
  const note = grid.noteCells.get('span');
  expect(note.width).toBeCloseTo(grid.columns[1].x + grid.columns[1].width - grid.columns[0].x, 6);
});
it('wraps a portable caption without expanding and detours beyond the explicit 64-unit limit', () => {
  const source = structuredClone(fixture); source.relations[0].label = 'book dispatch to shelf';
  const wrapped = build(source);
  expect(arrow(wrapped).points).toHaveLength(2); expect(gap(wrapped,'desk','shelf')).toBe(96);
  source.relations[0].label = 'UnbreakableIdentifierWithManyCharacters\nmanual';
  const wide = build(source);
  expect(arrow(wide).points.length).toBeGreaterThan(2); expect(gap(wide,'desk','shelf')).toBe(96);
});
it('preserves undeclared global growth beyond 64 units for an indivisible caption', () => {
  const source = structuredClone(fixture); delete source.layout.gap;
  source.relations[0].label = 'UnbreakableCaption';
  const scene = build(source);
  expect(gap(scene,'desk','shelf') - 72).toBeGreaterThan(64);
  expect(arrow(scene).points).toHaveLength(2);
});

const readingClub = readFileSync(new URL('../fixtures/grid-row/reading-club.puml', import.meta.url), 'utf8');
const publicScene = async (text: string) => {
  const {result, diagnostics} = await buildWithDefaultRouting(parsePlantumlSource(text).source,
    source => buildScene(toDrawing(source), {runtime}));
  expect(diagnostics).toEqual([]);
  return result;
};
const horizontalArrows = (scene: any) => {
  const arrows = scene.elements.filter((e: any) => e.type === 'arrow');
  expect(arrows.length).toBeGreaterThan(0);
  for (const arrow of arrows) {
    expect(arrow.points).toHaveLength(2);
    expect(arrow.points[0][1]).toBe(arrow.points[1][1]);
  }
};
it('keeps a public reading-club row above 5:1 straight without moving overlapping bands', async () => {
  const scene = await publicScene(readingClub);
  const tall = scene.layout.boxes.get('notes')!, short = scene.layout.boxes.get('discussion')!;
  expect(tall.height / short.height).toBeGreaterThan(5);
  expect(tall.height * 0.1).toBeLessThan(short.height * 0.9);
  expect(short.y).toBe(tall.y);
  horizontalArrows(scene);
});
it('minimally shifts the shared short neighbour once for a public three-card row', async () => {
  const description = Array(60).fill('p1').join('\\n');
  const extra = `Component(index, "Book index", "Ready", "${description}")
LM_Cell(index, 0, 2)
Rel(discussion, index, "then")`;
  const text = readingClub.replace('@enduml', `${extra}\n@enduml`);
  const scene = await publicScene(text);
  const tall = scene.layout.boxes.get('index')!, short = scene.layout.boxes.get('discussion')!;
  expect(tall.height / short.height).toBeGreaterThan(9);
  expect(short.y - tall.y).toBeCloseTo(tall.height * 0.1 - short.height * 0.9, 6);
  horizontalArrows(scene);
  const reversed = text.replace('Rel(notes, discussion, "next")', '').replace('Rel(discussion, index, "then")',
    'Rel(discussion, index, "then")\nRel(notes, discussion, "next")');
  const again = await publicScene(reversed);
  for (const [id, box] of scene.layout.boxes) expect(again.layout.boxes.get(id)!.y).toBe(box.y);
  horizontalArrows(again);
});

it.each(['unlinked', 'ports', 'waypoints'])('retains top alignment for %s tall/short neighbours', kind => {
  const model = drawingModel(toDrawing(parsePlantumlSource(readingClub).source));
  const edge = model.edges[0];
  if (kind === 'unlinked') model.edges = [];
  if (kind === 'ports') model.layout.presentation!.relations[edge.id].ports = {from:{side:'right',at:0.5}};
  if (kind === 'waypoints') model.layout.routes = {[edge.id]:{sourceSide:'right',targetSide:'left',waypoints:[{x:900,y:300}]}};
  const grid = resolveGridLayout(model, new Map([['notes',{width:800,height:1142.5}],['discussion',{width:800,height:120}]]));
  expect(grid.positions.notes.y).toBe(grid.positions.discussion.y);
  expect(grid.positions.notes.y).toBe(grid.rows[0].y);
});

it('preserves the explicit straight diagonal slot for a long indivisible public-source caption', () => {
  const source = structuredClone(parsePlantumlSource(readingClub).source);
  source.layout = {mode:'explicit', positions:{notes:{x:80,y:80},discussion:{x:976,y:80}}};
  source.relations[0].shape = 'straight';
  source.relations[0].label = 'ABCDEFGHIJKLMNOPQRST';
  const scene = build(source), a = scene.elements.find(e => e.type === 'arrow')!;
  expect(scene.layout.boxes.get('notes')!.height).toBe(635);
  expect(scene.layout.boxes.get('discussion')!.height).toBe(120);
  expect(a.points).toHaveLength(2);
  expect(a.points[0][1]).not.toBe(a.points[1][1]);
  expect(scene.diagnostics).toEqual([]);
});
