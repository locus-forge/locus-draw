import { beforeAll, expect, it } from 'vitest';
import { toDrawing } from '../../src/source/index.js';
import { buildScene } from '../../src/scene/index.js';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';
import { measureRoute, inspectPresentation } from '../../src/geometry/index.js';
import type { DiagramSource } from '../../src/source/types.js';
import { relationLabelMetrics } from '../../src/presentation/relationLabels.js';
import { drawingModel } from '../../src/scene/input.js';

let runtime: Awaited<ReturnType<typeof createLayoutRuntime>>;
beforeAll(async () => { runtime = await createLayoutRuntime(); });
const long = 'snapshot; authorized request', other = 'events and confirmations';
function pair(shape = 'orthogonal', labels = [long], gap: number | undefined = 128, vertical = false): DiagramSource {
  return {
    schemaVersion: 1, language: 'en', id: 'parcel-pair', title: 'Parcel dispatch', question: 'Where does the parcel go?', profile: 'c4-reference-v1',
    nodes: [{ id: 'left', label: 'Orders', technology: 'OrderService', body: 'Accepts requests and tracks their status.' },
      { id: 'right', label: 'Warehouse', technology: 'StockAdapter', body: 'Reserves stock and confirms shipment.' }],
    relations: labels.map((label, i) => ({ id: `flow${i}`, from: i ? 'right' : 'left', to: i ? 'left' : 'right', label,
      ...(shape === 'straight' && labels.length > 1 ? {ports: {
        from: {side: i ? 'left' : 'right', at: i ? 0.7 : 0.3},
        to: {side: i ? 'right' : 'left', at: i ? 0.7 : 0.3},
      } as any} : {}),
    })),
    layout: { mode: 'grid', routing: shape as any, cells: { left: [0, 0], right: vertical ? [1, 0] : [0, 1] },
      ...(gap === undefined ? {} : { gap: [gap, gap] }) }, page: { legend: false },
  };
}
const build = (source: DiagramSource) => buildScene(toDrawing(source), { runtime });
function assertDirect(scene: ReturnType<typeof build>, length: number, labels: string[]) {
  const arrows = scene.elements.filter(e => e.type === 'arrow' && e.id.startsWith('lm:edge:'));
  expect(arrows).toHaveLength(labels.length);
  for (const arrow of arrows) expect(measureRoute({ angle: 0, roughness: 0, ...arrow } as any).length).toBeCloseTo(length, 4);
  const cards = scene.elements.filter(e => e.id.startsWith('lm:node:') && e.id.endsWith(':shape'));
  scene.elements.filter(e => e.id.endsWith(':label')).forEach((label: any, i) => {
    expect(label.text.replaceAll('\n', ' ')).toBe(labels[i].replaceAll('\n', ' '));
    expect(label.text.split('\n').length).toBeLessThanOrEqual(3);
    expect(label.originalText).toBe(label.text);
    for (const card of cards as any[]) expect(label.x < card.x + card.width + 4 && label.x + label.width + 4 > card.x
      && label.y < card.y + card.height + 4 && label.y + label.height + 4 > card.y).toBe(false);
  });
  expect(scene.diagnostics.filter(d => d.severity === 'error')).toEqual([]);
}

it.each(['orthogonal', 'rounded', 'curved', 'straight'])('wraps before detouring a real %s scene, including opposite relations', shape => {
  for (const labels of [[long], [long, other]]) {
    const source = pair(shape, labels), original = structuredClone(source);
    const scene = build(source);
    assertDirect(scene, 128, labels);
    expect(scene.elements.filter((e: any) => e.id.endsWith(':label')).some((e: any) => e.text.includes('\n'))).toBe(true);
    expect(source).toEqual(original);
    expect(toDrawing(source).edges[0].authoredText).toBe(long);
  }
});

it.each(['orthogonal', 'curved'])('retains short, manual and wide %s labels from the problem table', shape => {
  for (const [labels, gap] of [ [['request'], 128], [['snapshot;\nauthorized\nrequest', 'events and\nconfirmations'], 128], [[long, other], 240]] as const) {
    const scene = build(pair(shape, [...labels], gap)); assertDirect(scene, gap, [...labels]);
    expect(scene.elements.filter((e: any) => e.id.endsWith(':label')).map((e: any) => e.text)).toEqual(labels);
  }
});

it.each(['c4-reference-v1', 'editorial-v2'] as const)('keeps a vertical %s label beside the route without increasing its height', profile => {
  const source = pair('orthogonal', [long], 128, true); source.profile = profile;
  if (profile === 'editorial-v2') source.accent = 'left';
  const scene = build(source);
  assertDirect(scene, 128, [long]);
  expect(scene.elements.find((e: any) => e.id.endsWith(':label'))?.text).toBe(long);
});

it('grows only an undeclared gap after three lines cannot fit', () => {
  const text = 'alpha beta gamma delta epsilon zeta eta theta';
  const source = pair('orthogonal', [text]); delete (source.layout as any).gap;
  const input = toDrawing(source), scene = buildScene(input, { runtime });
  const gap = (scene.layout as any).grid.gap[0];
  expect(gap).toBeGreaterThan(72);
  assertDirect(scene, gap, [text]);
  expect(source.layout).not.toHaveProperty('gap');
  const fixed = build(pair('orthogonal', [text], 72));
  expect((fixed.layout as any).grid.gap).toEqual([72, 72]);
  expect(measureRoute({ angle: 0, roughness: 0, ...fixed.elements.find(e => e.type === 'arrow') } as any).length).toBeGreaterThan(72);
});

it('does not split a word or overwrite an authored newline to fit a fixed gap', () => {
  for (const text of ['UnbreakableIdentifierWithManyCharacters', 'UnbreakableIdentifierWithManyCharacters\nmanual']) {
    const scene = build(pair('orthogonal', [text]));
    expect(scene.elements.find((e: any) => e.id.endsWith(':label'))?.text).toBe(text);
  }
});

it.each(['c4-reference-v1', 'editorial-v2'] as const)('keeps the %s obstacle detour instead of passing through the intervening card', profile => {
  const source = pair('orthogonal', [long]);
  source.profile = profile;
  if (profile === 'editorial-v2') source.accent = 'left';
  source.nodes.push({ id: 'middle', label: 'Obstacle' });
  (source.layout as any).cells.middle = [0, 1]; (source.layout as any).cells.right = [0, 2];
  const scene = build(source), arrow: any = scene.elements.find(e => e.type === 'arrow');
  expect(arrow.points.length).toBeGreaterThan(2);
  const middle: any = scene.elements.find(e => e.id === 'lm:node:middle:shape');
  expect(measureRoute({ angle: 0, roughness: 0, ...arrow }).intersectsBox(middle)).toBe(false);
  const cards = scene.elements.filter(e => e.id.startsWith('lm:node:') && e.id.endsWith(':shape'));
  for (const part of scene.elements.filter(e => e.id.endsWith(':label') || e.id.endsWith(':label-mask'))) {
    for (const card of cards) expect(part.x < card.x + card.width && part.x + part.width > card.x
      && part.y < card.y + card.height && part.y + part.height > card.y).toBe(false);
  }
  expect(scene.diagnostics.filter(d => d.severity === 'error')).toEqual([]);
});

it('admits only whole-word display wrapping, preserving its metrics across move and Undo', async () => {
  const {reconcilePresentation} = await import('../../src/geometry/index.js');
  const input = toDrawing(pair('orthogonal', [long]));
  const scene = buildScene(input, {runtime});
  // Only native bookkeeping is supplied here; every card, label and route comes from buildScene.
  const previous: any = {geometry: structuredClone(scene.geometry), elements: scene.elements.map((item: any) => {
    const {start,end,...element} = item;
    return {angle:0,isDeleted:false,groupIds:[],boundElements:[],...element,
      ...(start ? {startBinding:{elementId:start.id,focus:0,gap:0},endBinding:{elementId:end.id,focus:0,gap:0}} : {})};
  })};
  expect(inspectPresentation(input,previous).diagnostics).toEqual([]);
  const moved = structuredClone(previous);
  for(const element of moved.elements)if(element.groupIds.includes('lm:node-group:right'))element.x += 60;
  const repair = reconcilePresentation(input,previous,moved);
  expect(repair.status).toBe('repaired');
  const patches = new Map(repair.patches.map(p=>[p.elementId,p.changes]));
  const repaired = {geometry:repair.geometry,elements:moved.elements.map((e: any)=>({...e,...patches.get(e.id)}))};
  expect(inspectPresentation(input,repaired).diagnostics).toEqual([]);
  const label = (snapshot: any) => snapshot.elements.find((e: any)=>e.id.endsWith(':label'));
  expect(label(repaired).text).toBe(label(previous).text);
  expect(label(repaired).originalText).toBe(label(previous).originalText);
  expect(inspectPresentation(input,JSON.parse(JSON.stringify(repaired))).valid).toBe(true);
  expect(reconcilePresentation(input,repaired,previous).status).not.toBe('refused');
  expect(inspectPresentation(input,previous).valid).toBe(true);
  for(const copy of ['snap\nshot; authorized request','snapshot;\nauthorized\nrequ\nest','snapshot;\nforeign request']) {
    const forged=structuredClone(previous);Object.assign(label(forged),{text:copy,originalText:copy});
    expect(inspectPresentation(input,forged).valid).toBe(false);
  }
});

it('straightens the runtime parallel lane between cards of different heights', () => {
  const source = pair('orthogonal', [long, 'events → Account'], 160);
  source.nodes[0].body = 'Keeps the complete dispatch state and its pending reservations for every request.';
  source.nodes[1].body = '';
  assertDirect(build(source), 160, [long, 'events → Account']);
});

it('wraps editorial labels using the actual monospaced font metrics for every shape', () => {
  for(const shape of ['orthogonal','rounded','curved','straight']) {
    const source = pair(shape, [long]); source.profile='editorial-v1'; source.accent='left';
    assertDirect(build(source),128,[long]);
  }
});

it('fits an editorial-v2 whole-word caption in the authored 144-unit gap while preserving v1', () => {
  const text = 'Preauthorization inquiry';
  for (const profile of ['editorial-v1', 'editorial-v2'] as const) {
    const source = pair('orthogonal', [text], 144); source.profile = profile; source.accent = 'left';
    const original = structuredClone(source), input = toDrawing(source), scene = buildScene(input, {runtime});
    const arrow: any = scene.elements.find(e => e.id === 'lm:edge:flow0:arrow');
    const label: any = scene.elements.find(e => e.id === 'lm:edge:flow0:label');
    expect(source).toEqual(original);
    expect(input.edges[0].authoredText).toBe(text);
    expect(input.edges[0].displayText).toBe(text);
    expect((scene.layout as any).grid.gap).toEqual([144, 144]);
    if (profile === 'editorial-v1') {
      expect(arrow.points).toHaveLength(6);
      expect(label.text).toBe(text);
      expect(label.fontSize).toBe(15); expect(label.fontFamily).toBe(3);
      expect(relationLabelMetrics(drawingModel(input), {...input.edges[0], displayText: text.split(' ')[0]}).width).toBeGreaterThan(136);
    } else {
      assertDirect(scene, 144, [text]);
      expect(arrow.points).toHaveLength(2);
      expect(arrow.points[0][1]).toBe(arrow.points[1][1]);
      expect(arrow.points[1][0]).toBeGreaterThan(arrow.points[0][0]);
      expect(label.text).toBe('Preauthorization\ninquiry');
      expect(label.fontSize).toBe(13); expect(label.fontFamily).toBe(2);
      expect(label.width).toBeLessThanOrEqual(136);
      const left: any = scene.layout.boxes.get('left'), right: any = scene.layout.boxes.get('right');
      expect(right.x - left.x - left.width).toBe(144);
      const mask: any = scene.elements.find(e => e.id === 'lm:edge:flow0:label-mask');
      for (const card of [left, right]) expect(mask.x < card.x + card.width && mask.x + mask.width > card.x
        && mask.y < card.y + card.height && mask.y + mask.height > card.y).toBe(false);
    }
    expect(scene.diagnostics.filter(d => d.severity === 'error')).toEqual([]);
  }
});

it('preserves editorial-v2 authored line breaks and reciprocal caption clearance', () => {
  for (const labels of [['Preauthorization\ninquiry'], ['Preauthorization inquiry', other]]) {
    const source = pair('orthogonal', labels, 144); source.profile = 'editorial-v2'; source.accent = 'left';
    const scene = build(source);
    assertDirect(scene, 144, labels);
    if (labels.length === 1) expect(scene.elements.find(e => e.id === 'lm:edge:flow0:label')?.text).toBe(labels[0]);
    const masks: any[] = scene.elements.filter(e => e.id.endsWith(':label-mask'));
    if (masks.length === 2) expect(masks[0].x < masks[1].x + masks[1].width && masks[0].x + masks[0].width > masks[1].x
      && masks[0].y < masks[1].y + masks[1].height && masks[0].y + masks[0].height > masks[1].y).toBe(false);
    for (const arrow of scene.elements.filter(e => e.type === 'arrow')) expect(arrow.points.every(point => point[1] === arrow.points[0][1])).toBe(true);
  }
});

it.each([['c4-reference-v1', 14], ['editorial-v1', 15], ['editorial-v2', 13]] as const)(
  'uses the effective %s caption font in automatic layout reservations', async (profile, fontSize) => {
    const {toLayoutRequest} = await import('../../src/presentation/autoLayout/shared.js');
    const source = pair('orthogonal', ['Preauthorization inquiry']); source.profile = profile;
    if (profile !== 'c4-reference-v1') source.accent = 'left';
    source.layout = {mode: 'auto', direction: 'LR', hints: [{row: ['left', 'right']}]} as any;
    const original = structuredClone(source), input = toDrawing(source), scene = buildScene(input, {runtime});
    const label: any = scene.elements.find(e => e.id === 'lm:edge:flow0:label');
    const route: any = scene.layout.edgeRoutes.get('flow0');
    const request = toLayoutRequest(drawingModel(input), scene.layout.boxes);
    expect(request.labelTypography.fontSize).toBe(fontSize);
    expect(label.fontSize).toBe(fontSize);
    expect(route.labelBox.right - route.labelBox.left).toBeGreaterThanOrEqual(label.width);
    expect(route.labelBox.bottom - route.labelBox.top).toBeGreaterThanOrEqual(label.height);
    expect(label.text.replaceAll('\n', ' ')).toBe(source.relations![0].label);
    expect(source).toEqual(original);
    expect(scene.diagnostics.filter(d => d.severity === 'error')).toEqual([]);
  });

it('grows an undeclared vertical gap for authored lines without rewrapping them', () => {
  const text='one\ntwo\nthree\nfour\nfive\nsix';
  const source=pair('orthogonal',[text],128,true);delete (source.layout as any).gap;
  const scene=build(source), gap=(scene.layout as any).grid.gap[1];
  expect(gap).toBeGreaterThan(80);
  expect(scene.elements.find((e:any)=>e.id.endsWith(':label'))?.text).toBe(text);
  expect(measureRoute({angle:0,roughness:0,...scene.elements.find(e=>e.type==='arrow')} as any).length).toBeCloseTo(gap,4);
  expect(scene.diagnostics.filter(d=>d.severity==='error')).toEqual([]);
});

it('caps implicit page growth at the existing Fit allowance and preserves the declared cap', () => {
  const source=pair('orthogonal',['UnbreakableIdentifierWithManyCharacters'],128);
  delete (source.layout as any).gap;
  for(let i=2;i<5;i++){const id=`extra${i}`;source.nodes.push({id,label:'Extra'});(source.layout as any).cells[id]=[0,i];}
  const baseline=structuredClone(source);(baseline.layout as any).gap=[72,80];
  const before=build(baseline),after=build(source);
  const width=(scene:any)=>{const columns=scene.layout.grid.columns;return columns.at(-1).x+columns.at(-1).width-columns[0].x+160;};
  expect((after.layout as any).grid.gap[0]).toBeLessThanOrEqual(240);
  expect(width(after)).toBeLessThanOrEqual(width(before)/.8+1e-5);
  expect(1898*.94/width(after)).toBeGreaterThanOrEqual(.1);
});

it('reserves wrapped dimensions after routing instead of a one-line horizontal corridor', () => {
  const source = pair('orthogonal', ['alpha beta gamma delta epsilon zeta eta theta']);
  source.layout = {mode: 'auto', direction: 'LR', hints: [{row: ['left', 'right']}]} as any;
  const scene = build(source);
  const label: any = scene.elements.find(e => e.id === 'lm:edge:flow0:label');
  const route: any = scene.layout.edgeRoutes.get('flow0');
  const left: any = scene.layout.boxes.get('left'), right: any = scene.layout.boxes.get('right');
  expect(label.text.split('\n').length).toBeGreaterThan(1);
  expect(route.labelBox.bottom - route.labelBox.top).toBeGreaterThanOrEqual(label.height);
  const unwrapped = relationLabelMetrics({presentationProfile:source.profile}, {displayText:source.relations![0].label});
  expect(right.x - left.x - left.width).toBeLessThan(unwrapped.width + 32);
});

it('reserves three native bound-text lines on a narrow vertical route, retaining authored text', async () => {
  const {autoLayout} = await import('../../src/presentation/autoLayout/shared.js');
  const text = 'returns bundle for download\n[scene matches model]';
  const model: any = {presentationProfile: 'c4-2b', nodes: [{id: 'a'}, {id: 'b'}],
    edges: [{id: 'ab', from: 'a', to: 'b', displayText: text, authoredText: text}],
    layout: {mode: 'explicit', family: 'semantic', positions: {a: {x: -100, y: -80}, b: {x: -100, y: 400}},
      routes: {ab: {sourceSide: 'bottom', targetSide: 'top'}}}};
  const original = structuredClone(model);
  const result = autoLayout(model, new Map([['a', {width: 200, height: 80}], ['b', {width: 200, height: 80}]]));
  const route: any = result.edgeRoutes.get('ab');
  expect(route.points[0]).toEqual([0, 0]); expect(route.points.at(-1)).toEqual([0, 400]);
  expect(route.labelBox.bottom - route.labelBox.top).toBe(3 * 19 * 1.25 + 6);
  expect(model).toEqual(original);
});

it('reserves the official 18px vertical bound-label capacity without losing the authored break', async () => {
  const {nativeRouteLabelSize} = await import('../../src/presentation/autoLayout/shared.js');
  const {createWorkBudget} = await import('../../src/limits.js');
  const text = 'returns bundle for download\n[scene matches model]';
  const size = nativeRouteLabelSize({edge: {id: 'download', label: text}, points: [[0, 0], [0, 400]]},
    {fontSize: 18, lineHeight: 1.25, paddingX: 12, paddingY: 6}, createWorkBudget());
  expect(size.height).toBe(3 * 18 * 1.25 + 6);
  expect(size.width).toBeGreaterThanOrEqual(11 * 18 + 12);
});
