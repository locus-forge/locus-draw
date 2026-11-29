import {it,expect} from 'vitest';
import {inspectLayout} from '../../src/presentation/layoutDiagnostics.js';
import {inspectAreaLayout} from '../../src/presentation/areas.js';
import {inspectPageLayout, pageSceneParts} from '../../src/presentation/page.js';
import {drawingModel} from '../../src/scene/input.js';
import {toDrawing} from '../../src/source/index.js';
import {inspectC4Geometry, measureRoute, anchoredLabelBox, reconcilePresentation} from '../../src/geometry/index.js';
import {buildScene} from '../../src/scene/index.js';
import {snapshot} from '../geometry/helpers.js';
const points=[[0,0],[50,80],[100,0]];
const curve=(line='solid')=>({id:'curve',type:'arrow',x:0,y:0,width:100,height:80,angle:0,roughness:0,roundness:{type:2},points,strokeStyle:line,part:{kind:'edge',subjectId:'e',role:'arrow'}});
const marker={id:'profile',type:'rectangle',x:1000,y:1000,width:10,height:10,angle:0,part:{kind:'node',subjectId:'profile',role:'shape',presentation:'c4-reference-v1'}};
const text=(y:number)=>({id:'text',type:'text',x:9.25,y,width:1.5,height:1.5,angle:0,fontSize:1,text:'x'});
for(const line of ['solid','dashed','dotted'])it(`diagnoses the painted cubic rather than the control polyline (${line})`,()=>{
 const hit=inspectLayout([marker,curve(line),text(19.25)]), miss=inspectLayout([marker,curve(line),text(15.25)]);
 expect(hit.complete).toBe(true);expect(hit.counts.edgeTextIntersections).toBe(1);
 expect(miss.complete).toBe(true);expect(miss.counts.edgeTextIntersections).toBe(0);
 expect(measureRoute(curve(line)).length).toBeCloseTo(measureRoute(curve()).length,8);
});
it('checks curved page text and analytical area overshoot',()=>{
 const model=drawingModel(toDrawing({schemaVersion:1,id:'bounds',title:'Bounds',question:'Where?',profile:'c4-reference-v1',nodes:[{id:'a',label:'A'},{id:'b',label:'B'}],relations:[{id:'e',from:'a',to:'b',shape:'curved'}],layout:{mode:'explicit',positions:{a:{x:0,y:0},b:{x:1000,y:1000}}},areas:[{id:'area',title:'Area',nodes:['a','b']}],page:{legend:false}}));
 const title=[...pageSceneParts(model)].find(([,part]:any)=>part.role==='title')!;
 const pageText={...text(19.25),id:title[0],part:{kind:'page',role:'title',subjectId:'title'}};
 expect(inspectPageLayout(model,[curve(),pageText])).toContainEqual({code:'PAGE_GRAPH_COLLISION',ids:[title[0],'curve']});
 const overshoot={...curve(),id:'lm:edge:e:arrow',points:[[0,0],[50,100],[55,0],[100,0]]};
 const area={id:'lm:area:bounds:area:shape',x:-1,y:-1,width:102,height:102};
 expect(inspectAreaLayout(model,[area,overshoot]).map((item:any)=>item.code)).toContain('AREA_ROUTE_OUTSIDE');
});
it('does not rebuild historical orthogonal/rounded scenes or mutate a cold snapshot',()=>{
 for(const shape of ['orthogonal','rounded'] as const){
  const source:any={schemaVersion:1,id:'old',title:'Old',question:'Where?',profile:'c4-reference-v1',nodes:[{id:'a',label:'A'},{id:'b',label:'B'}],relations:[{id:'e',from:'a',to:'b',ports:{from:{side:'right'},to:{side:'left'}}}],layout:{mode:'explicit',routing:shape,positions:{a:{x:80,y:100},b:{x:800,y:100}}},page:{legend:false}};
  const input=toDrawing(source),saved=snapshot(buildScene(input)),before=structuredClone(saved);
  const result=reconcilePresentation(input,saved,structuredClone(saved));
  expect(result.status).toBe('unchanged');expect(result.patches).toEqual([]);expect(saved).toEqual(before);
 }
});
it('uses native length for detour metrics and does not count control corners as curve bends',()=>{
 const value:any={schemaVersion:1,id:'metrics',title:'Metrics',question:'Where?',profile:'c4-reference-v1',nodes:[{id:'a',label:'A'},{id:'b',label:'B'}],relations:[{id:'e',from:'a',to:'b',shape:'curved',ports:{from:{side:'right'},to:{side:'left'}}}],layout:{mode:'explicit',positions:{a:{x:80,y:120},b:{x:800,y:320}}},page:{legend:false}};
 // Exercise a declared non-direct curve; automatic selection can now simplify it.
 value.relations[0].route={waypoints:[{x:550,y:176},{x:550,y:376}]};
 const input=toDrawing(value),saved=snapshot(buildScene(input));
 const options={fitPolicy:{viewport:{width:1600,height:1000},minZoom:0.1,maxZoom:30,paddingFraction:0.94}};
 const curved=inspectC4Geometry(input,saved,options),polyline=structuredClone(saved);
 const main=polyline.elements.find(e=>e.type==='arrow')!;main.roundness=null;
 const straightSegments=inspectC4Geometry(input,polyline,options);
 expect(curved.complete).toBe(true);expect(straightSegments.complete).toBe(true);
 expect(curved.metrics.bendsTotal).toBe(0);expect(straightSegments.metrics.bendsTotal).toBeGreaterThan(0);
 expect(curved.metrics.detourMax).not.toBe(straightSegments.metrics.detourMax);
});

const crossingArrow = (id: string, points: number[][], curved = false) => ({
 id, type: 'arrow', x: 0, y: 0, width: 300, height: 300, angle: 0, roughness: 0,
 points, roundness: curved ? {type: 2} : null,
 part: {kind: 'edge', subjectId: id, role: 'arrow'},
});
const sharedEndpoints = new Map([['one', ['hub', 'a']], ['two', ['hub', 'b']]]);

for (const curved of [false, true]) it(`reports a distant shared-endpoint crossing only to readers (${curved ? 'curved' : 'orthogonal'})`, () => {
 const scene = [marker,
  crossingArrow('one', [[100, 0], [100, 100], [50, 100], [50, 200]], curved),
  crossingArrow('two', [[77, 0], [77, 250]]),
 ];
 const before = structuredClone(scene);
 for (const edgeEndpoints of [sharedEndpoints, new Map([['one', ['a', 'hub']], ['two', ['b', 'hub']]]),
  new Map([['one', ['hub', 'a']], ['two', ['a', 'hub']]])]) {
  const result = inspectLayout(scene, {edgeEndpoints});
  expect(result.complete).toBe(true);
  expect(result.counts.edgeCrossings).toBe(0);
  expect(result.readerCounts.sharedEndpointCrossings).toBe(1);
  expect(result.diagnostics).toContainEqual({kind: 'sharedEndpointCrossings', ids: ['one', 'two']});
 }
 const unrelated = inspectLayout(scene, {edgeEndpoints: new Map([['one', ['a', 'b']], ['two', ['c', 'd']]])});
 expect(unrelated.counts.edgeCrossings).toBe(1);
 expect(unrelated.readerCounts.sharedEndpointCrossings ?? 0).toBe(0);
 expect(scene).toEqual(before);
});

const nonCrossingRoutes = [
 ['fan', [[0, 0], [100, 50]], [[0, 0], [100, -50]]],
 ['same port', [[0, 0], [100, 0]], [[0, 0], [0, 100]]],
 ['shared run', [[0, 0], [50, 0], [50, 100]], [[0, 0], [100, 0], [100, -100]]],
 ['touch', [[0, 0], [100, 0]], [[0, 50], [50, 0], [100, 50]]],
 ['opposite directions', [[0, 0], [100, 0]], [[100, 0], [0, 0]]],
] as const;
for (const [name, one, two] of nonCrossingRoutes) it(`does not treat ${name} as a shared-endpoint crossing`, () => {
 const result = inspectLayout([marker, crossingArrow('one', one.map(p => [...p])), crossingArrow('two', two.map(p => [...p]))],
  {edgeEndpoints: name === 'opposite directions' ? new Map([['one', ['hub', 'a']], ['two', ['a', 'hub']]]) : sharedEndpoints});
 expect(result.complete).toBe(true);
 expect(result.counts.edgeCrossings).toBe(0);
 expect(result.readerCounts.sharedEndpointCrossings ?? 0).toBe(0);
 expect(result.diagnostics.some(row => row.kind === 'sharedEndpointCrossings')).toBe(false);
 if (name === 'shared run' || name === 'opposite directions') expect(result.readerCounts.sharedEdgeRuns).toBe(1);
});

const unrelatedEndpoints = new Map([['one', ['a', 'b']], ['two', ['c', 'd']]]);
const splitCrossingCases: [string, number[][], number[][], number][] = [
 ['base', [[100,0],[100,100],[50,100],[50,200]], [[77,0],[77,250]], 1],
 ['split first', [[100,0],[100,100],[77,100],[50,100],[50,200]], [[77,0],[77,250]], 1],
 ['split second', [[100,0],[100,100],[50,100],[50,200]], [[77,0],[77,100],[77,250]], 1],
 ['split both', [[100,0],[100,50],[100,100],[90,100],[77,100],[60,100],[50,100],[50,200]], [[77,0],[77,50],[77,100],[77,150],[77,250]], 1],
 ['repeated point', [[100,0],[100,100],[77,100],[77,100],[50,100],[50,200]], [[77,0],[77,100],[77,100],[77,250]], 1],
 ['bend crosses', [[0,0],[50,50],[100,30]], [[50,0],[50,100]], 1],
 ['bend returns', [[0,0],[50,50],[0,100]], [[50,0],[50,100]], 0],
 ['both bend and cross', [[0,0],[50,50],[100,30]], [[50,0],[50,50],[70,100]], 1],
 ['both bend and touch', [[0,0],[50,50],[0,100]], [[50,0],[50,50],[100,100]], 0],
 ['end joins interior', [[0,50],[50,50]], [[50,0],[50,50],[50,100]], 0],
 ['shared run then separate', [[0,0],[50,0],[50,50]], [[25,-50],[25,0],[75,0],[75,-50]], 0],
];
for (const shared of [false, true]) {
 for (const [name, one, two, expected] of splitCrossingCases) it(`classifies whole-path ${name} (${shared ? 'shared' : 'unrelated'})`, () => {
  const scene = [marker, crossingArrow('one', one), crossingArrow('two', two)];
  const before = structuredClone(scene);
  for (const reverse of [false, true]) {
   const elements = reverse ? [marker, crossingArrow('two', [...two].reverse()), crossingArrow('one', [...one].reverse())] : scene;
   const result = inspectLayout(elements, {edgeEndpoints: shared ? sharedEndpoints : unrelatedEndpoints});
   expect(result.complete).toBe(true);
   expect(result.counts.edgeCrossings).toBe(shared ? 0 : expected);
   expect(result.readerCounts.sharedEndpointCrossings).toBe(shared ? expected : 0);
  }
  expect(scene).toEqual(before);
 });
 it(`counts a native curve crossing at a measured path vertex (${shared ? 'shared' : 'unrelated'})`, () => {
  const one = [[0,0],[50,80],[100,0]];
  for (const two of [[[50,-20],[50,120]], [[50,-20],[50,80],[50,120]]]) {
   const result = inspectLayout([marker, crossingArrow('one', one, true), crossingArrow('two', two)],
    {edgeEndpoints: shared ? sharedEndpoints : unrelatedEndpoints});
   expect(result.complete).toBe(true);
   expect(result.counts.edgeCrossings).toBe(shared ? 0 : 1);
   expect(result.readerCounts.sharedEndpointCrossings).toBe(shared ? 1 : 0);
  }
 });
 for (const [name, one, two] of nonCrossingRoutes) it(`excludes whole-path ${name} (${shared ? 'shared' : 'unrelated'})`, () => {
  const result = inspectLayout([marker, crossingArrow('one', one.map(p => [...p])), crossingArrow('two', two.map(p => [...p]))],
   {edgeEndpoints: shared ? sharedEndpoints : unrelatedEndpoints});
  expect(result.counts.edgeCrossings).toBe(0);
  expect(result.readerCounts.sharedEndpointCrossings).toBe(0);
 });
}
