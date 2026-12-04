import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';
import { parsePlantumlSource, printPlantumlSource, toDrawing, type DiagramSource } from '../../src/source/index.js';
import { buildScene, presentation } from '../../src/scene/index.js';
import { drawingModel } from '../../src/scene/input.js';
import { measureRoute, terminalHead, headTouchesBox, strokeRadius } from '../../src/presentation/routeGeometry.js';
import { inspectPresentation, reconcilePresentation } from '../../src/geometry/index.js';
import { buildDrawing } from '../../src/standalone/node/build.js';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';
import { snapshot, moveNode, apply } from '../geometry/helpers.js';

const primary = { strokeColor: '#005E55', strokeWidth: 3.6, strokeStyle: 'solid', endArrowhead: 'triangle' } as const;
const support = { strokeColor: '#52616F', strokeWidth: 1.7, strokeStyle: 'dashed', endArrowhead: 'arrow' } as const;
const source: DiagramSource = {
  schemaVersion: 1, id: 'decision-page', title: 'Publish a report', profile: 'c4-modern-v1',
  nodes: [{id:'gate', kind:'decision', label:'Ready?'}, {id:'report', kind:'artifact', label:'Verified portable architecture document'},
    {id:'reviewer',kind:'person',label:'Reviewer'}, {id:'archive',kind:'store',label:'Archive'},
    {id:'printer',kind:'external',label:'Printer'}, {id:'engine',kind:'component',label:'Engine'}],
  relations: [
    {id:'publish', from:'gate', to:'report', label:'Checks pass', condition:'All required checks have passed',
      details:'All required checks have passed', colour:'accent', line:'solid',
      ports:{from:{side:'right',at:.18},to:{side:'left',at:.18}}},
    {id:'observe', from:'gate', to:'report', label:'Observe', colour:'muted', line:'dashed',
      ports:{from:{side:'right',at:.82},to:{side:'left',at:.82}}},
  ],
  layout:{mode:'explicit',routing:'orthogonal',positions:{gate:{x:50,y:50},report:{x:750,y:50},
    reviewer:{x:50,y:400},archive:{x:400,y:400},printer:{x:750,y:400},engine:{x:1100,y:400}}},
  areas:[{id:'review',title:'Review',nodes:['gate','report']}],
};
it('measures only the two painted wings of an open head and scales short terminal sections', () => {
  const path = {x:0, y:0, points:[[0,0],[100,0]]};
  const open = measureRoute(path, {paint:support}), filled = measureRoute(path, {paint:primary});
  expect(strokeRadius(open)).toBeCloseTo(1.1);
  expect(terminalHead(open)[1]![0]).toBeCloseTo(100-25*Math.cos(Math.PI/9));
  expect(terminalHead(filled)[1]![0]).toBeCloseTo(100-15*Math.cos(25*Math.PI/180));
  expect(headTouchesBox(open,{left:76,top:-.1,right:77,bottom:.1},0)).toBe(false);
  expect(headTouchesBox(open,{left:76,top:8,right:77,bottom:9},0)).toBe(true);
  expect(headTouchesBox(filled,{left:90,top:.2,right:90.2,bottom:.4},0)).toBe(true);
  const short = terminalHead(measureRoute({ ...path, points:[[0,0],[96,0],[100,0]] },{paint:support}));
  expect(Math.hypot(short[1]![0]-100,short[1]![1])).toBeCloseTo(2);
});

it('compiles a typed gate and uses the authored emphasis for parallel edges and guide samples', async () => {
  const input = toDrawing(parsePlantumlSource(printPlantumlSource(source)).source);
  expect(input.nodes[0].technical).not.toHaveProperty('type');
  expect(input.edges[0]).toMatchObject({displayText:'Checks pass',condition:'All required checks have passed'});
  const model=drawingModel(input), guide=presentation.nativeLegend(model);
  const build=buildScene(input,{runtime:await createLayoutRuntime()});
  for (const [id,style] of [['publish',primary],['observe',support]] as const) {
    expect(build.elements.find(e=>e.id==='lm:edge:'+id+':arrow')).toMatchObject(style);
    expect(guide.relations).toContainEqual(expect.objectContaining({stroke:style.strokeColor,arrowhead:style.endArrowhead,strokeWidth:style.strokeWidth}));
    expect(build.elements.some(e=>e.id.includes(':legend:') && e.strokeColor===style.strokeColor && e.endArrowhead===style.endArrowhead)).toBe(true);
  }
  expect(build.elements.find(e=>e.id==='lm:node:report:card-fold')?.type).toBe('line');
  expect(build.elements.find(e=>e.id==='lm:node:reviewer:icon-badge')?.type).toBe('ellipse');
  expect(build.elements.some(e=>e.backgroundColor==='#EBF2ED' && e.strokeColor==='#89A696')).toBe(true);
  const withoutLegend=toDrawing({...source,page:{legend:false}}), state=snapshot(buildScene(withoutLegend,{runtime:await createLayoutRuntime()}));
  const arrow = state.elements.find(e => e.id === 'lm:edge:observe:arrow')!;
  for (const changes of [{endArrowhead:'triangle'}, {opacity:0}, {roughness:2}]) {
    const edited = {...state, elements:state.elements.map(e => e === arrow ? {...e, ...changes} : e)};
    expect(inspectPresentation(withoutLegend,edited).diagnostics.some(d=>d.code==='EDGE_STYLE_CHANGED')).toBe(true);
  }
  arrow.points!.push(arrow.points!.at(-1)!);
  expect(inspectPresentation(withoutLegend,state).diagnostics.some(d=>d.code==='DEGENERATE_ARROWHEAD')).toBe(true);
});

it('repairs the support route after moving a card without changing its head or label', async () => {
  const input=toDrawing({...source,areas:[],page:{legend:false},nodes:[source.nodes[0],{...source.nodes[1],label:'Report'},source.nodes[2]],
    relations:[{id:'observe',from:'gate',to:'report',colour:'muted',line:'dashed',label:'Observe',shape:'orthogonal',
      ports:{from:{side:'right'},to:{side:'left'}}}],
    layout:{mode:'explicit',positions:{gate:{x:80,y:100},report:{x:1100,y:100},reviewer:{x:550,y:70}}}});
  const before=snapshot(buildScene(input,{runtime:await createLayoutRuntime()})), moved=structuredClone(before);
  moveNode(moved,'reviewer',0,400);
  const result=reconcilePresentation(input,before,moved);
  expect(result.status).toBe('repaired');
  const after=apply(moved,result);
  expect(after.elements.find(e=>e.id==='lm:edge:observe:arrow')).toMatchObject(support);
  expect(inspectPresentation(input,after).valid).toBe(true);
});

const corridor: DiagramSource = {
  schemaVersion: 1, id: 'corridor', title: 'Check paint clearance', profile: 'c4-modern-v1',
  nodes: ['a','b','c'].map(id => ({id, label:id.toUpperCase()})), page:{legend:false},
  layout:{mode:'explicit', routing:'orthogonal', positions:{a:{x:100,y:100}, b:{x:1200,y:100}, c:{x:650,y:200}}},
  relations:[{id:'e',from:'a',to:'b',line:'solid',colour:'accent',ports:{from:{side:'right'},to:{side:'left'}},
    route:{waypoints:[{x:730,y:166}]}}],
};

it('enforces full stroke clearance on authored corridors at build, after a move and on reopen', async () => {
  const input=toDrawing(corridor), runtime=await createLayoutRuntime();
  const before=snapshot(buildScene(input,{runtime})), moved=structuredClone(before);
  moveNode(moved,'c',0,-33.5);
  expect(reconcilePresentation(input,before,moved).status).toBe('refused');
  expect(inspectPresentation(input,moved).diagnostics.some(d=>d.code==='EDGE_CARD_CLEARANCE')).toBe(true);
  input.layout.positions!.c.y=171.3;
  expect(()=>buildScene(input,{runtime})).toThrowError(expect.objectContaining({
    diagnostics:expect.arrayContaining([expect.objectContaining({code:'DECLARED_ROUTE_OBSTRUCTED'})]),
  }));
});

it.each([560, 620])('keeps a repaired label clear of the head and its card after a %i-unit move', async delta => {
  const input=toDrawing({...corridor,relations:[{...corridor.relations![0],label:'Observe stock',line:'dashed',colour:'muted',
    labelPosition:{at:.8,side:'above',gap:8},route:{waypoints:[{x:450,y:166}]}}]});
  const before=snapshot(buildScene(input,{runtime:await createLayoutRuntime()})), moved=structuredClone(before);
  moveNode(moved,'b',-delta,0);
  const result=reconcilePresentation(input,before,moved);
  expect(result.status).toBe('repaired');
  const after=apply(moved,result);
  expect(after.geometry.labelAnchors['lm:edge:e:arrow']).not.toMatchObject({at:.8,side:'above',gap:8});
  expect(inspectPresentation(input,after).valid).toBe(true);
});

it('admits a diagonal straight connection with explicit ports and refuses a painted rail inside its endpoint', async () => {
  const runtime = await createLayoutRuntime();
  const diagonal = toDrawing({...corridor, nodes:corridor.nodes.slice(0,2), relations:[{
    id:'e', from:'a', to:'b', shape:'straight', colour:'muted', line:'dashed',
    ports:{from:{side:'right'},to:{side:'left'}},
  }],layout:{mode:'explicit',positions:{a:{x:100,y:100},b:{x:1200,y:300}}}});
  const built = snapshot(buildScene(diagonal,{runtime}));
  expect(inspectPresentation(diagonal,built).valid).toBe(true);
  const rail = toDrawing({...corridor,relations:[{...corridor.relations![0],
    route:{waypoints:[{x:450,y:166},{x:450,y:130},{x:1199,y:130},{x:1199,y:166}]}}]});
  expect(()=>buildScene(rail,{runtime})).toThrowError(expect.objectContaining({
    diagnostics:expect.arrayContaining([expect.objectContaining({code:'DECLARED_ROUTE_OBSTRUCTED'})]),
  }));
});

const chromiumPath=process.env.CHROMIUM_PATH ?? chromium.executablePath();
it.skipIf(!existsSync(chromiumPath)).each(['default','handwritten'] as const)('exports the %s warm C4 page with the official open arrow', async style => {
  const result=await buildDrawing(source,{chromiumPath,style});
  expect(result.checks.officialRestore).toBe(true);
  expect(result.checks.pngBytes).toBeGreaterThan(1000);
  expect(result.scene.appState.viewBackgroundColor).toBe('#FBF8F2');
  expect(result.scene.elements.find(e=>e.id==='lm:edge:observe:arrow')).toMatchObject(support);
},60000);
