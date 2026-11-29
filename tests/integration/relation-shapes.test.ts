import {describe,it,expect} from 'vitest';
import {parsePlantumlSource, printPlantumlSource, validateDiagramSource, toDrawing, RELATION_SHAPES} from '../../src/source/index.js';
import type {DiagramSource, RelationShape} from '../../src/source/types.js';
import {buildScene} from '../../src/scene/index.js';
import {createLayoutRuntime} from '../../src/graph-layout/engines-node.js';
import {inspectPresentation,reconcilePresentation,measureRoute,inspectSceneLayout,anchoredLabelBox} from '../../src/geometry/index.js';
import {snapshot as builtSnapshot,apply,moveNode,worldPoints} from '../geometry/helpers.js';

const snapshot = (build:any) => { const saved = builtSnapshot(build); for(const element of saved.elements) if(element.type === 'arrow') { const points = element.points!; element.width = Math.max(...points.map((p:any)=>p[0]))-Math.min(...points.map((p:any)=>p[0])); element.height = Math.max(...points.map((p:any)=>p[1]))-Math.min(...points.map((p:any)=>p[1])); } return saved; };
const source = (shape:RelationShape='curved'):DiagramSource => ({schemaVersion:1,id:'parcels',title:'Parcel transfer',question:'Who receives the parcel?',profile:'c4-reference-v1',
  nodes:[{id:'a',label:'Sender'},{id:'b',label:'Receiver'}],relations:[{id:'a-b',from:'a',to:'b',label:'sends',shape,
    ports:{from:{side:'right'},to:{side:'left'}}}],layout:{mode:'explicit',routing:'orthogonal',positions:{a:{x:80,y:120},b:{x:800,y:320}}},page:{legend:{mode:'auto'}}});
const arrow = (scene:any) => scene.elements.find((element:any)=>element.type==='arrow' && element.id.includes('edge:'));
const codes = (run:()=>unknown) => { try {run();return [];} catch(error:any) {return error.diagnostics.map((d:any)=>d.code);} };

describe('relation shapes through the public source/scene/geometry boundary',()=>{
  for (const routing of RELATION_SHAPES) for (const relations of [undefined,[],[{id:'a-b',from:'a',to:'b'}],...RELATION_SHAPES.map(shape=>[{id:'a-b',from:'a',to:'b',shape}])]) {
    it(`round trips ${routing} with ${JSON.stringify(relations)}`,()=>{
      const value = source();value.layout.routing=routing as RelationShape;value.relations=relations as any;
      if (relations===undefined) delete value.relations;
      const text=printPlantumlSource(value), parsed=parsePlantumlSource(text).source;
      expect(parsed.layout.routing).toBe(routing);
      expect(parsed.relations?.map(item=>Object.hasOwn(item,'shape') ? item.shape : null)??[])
        .toEqual(relations?.map((item:any)=>Object.hasOwn(item,'shape') ? item.shape : null)??[]);
      expect(printPlantumlSource(parsed)).toBe(text);
      expect(toDrawing(parsed).layout.presentation!.routing).toBe(routing);
      expect(toDrawing(parsed).layout.presentation!.relations['a-b']?.shape).toBe((relations?.[0] as any)?.shape);
    });
  }
  it('retains PlantUML defaults and order-independent explicit priority',()=>{
    const text=printPlantumlSource(source()).replace('skinparam linetype ortho\n','').replace(/LM_Shape[^\n]*\n/gu,'');
    expect(parsePlantumlSource(text).source.layout.routing).toBeUndefined();
    expect(toDrawing(parsePlantumlSource(text).source).layout.presentation!.routing).toBe('curved');
    expect(parsePlantumlSource(text.replace('title Parcel transfer','skinparam linetype polyline\ntitle Parcel transfer')).source.layout.routing).toBe('straight');
    for (const body of ['LM_LineShape(rounded)\nskinparam linetype polyline','skinparam linetype polyline\nLM_LineShape(rounded)'])
      expect(parsePlantumlSource(text.replace('title Parcel transfer',body+'\ntitle Parcel transfer')).source.layout.routing).toBe('rounded');
  });
  it('refuses unknown shapes, IDs, duplicate overrides, and straight waypoints',()=>{
    const value=source();const text=printPlantumlSource(value);
    for (const [statement,code] of [['LM_Shape("a-b", spline)','LM_DUPLICATE'],['LM_Shape("missing", curved)','LM_TARGET_UNKNOWN'],['LM_Shape(a, curved)','LM_TARGET_UNKNOWN']]) {
      const result=codes(()=>parsePlantumlSource(text.replace('@enduml',statement+'\n@enduml')));
      expect(result).toContain(code);
    }
    expect(codes(()=>validateDiagramSource({...value,relations:[{...value.relations![0],shape:'spline'}]}))).toContain('INVALID_VALUE');
    value.relations![0].shape='straight';value.relations![0].route={waypoints:[{x:500,y:200}]};
    expect(codes(()=>validateDiagramSource(value))).toContain('SHAPE_ROUTE_CONFLICT');
    expect(codes(()=>parsePlantumlSource(text.replace('LM_Shape("a-b", curved)','LM_Shape("a-b", straight)\nLM_Route("a-b", "500,200")')))).toContain('SHAPE_ROUTE_CONFLICT');
  });
  for (const profile of ['c4-reference-v1','editorial-v1'] as const) for (const mode of ['auto','grid','explicit'] as const) for (const shape of RELATION_SHAPES) {
    it(`builds and cold-inspects ${profile}/${mode}/${shape}`,async()=>{
      const value=source(shape as RelationShape);value.profile=profile;if(profile==='editorial-v1')value.accent='a';
      if(mode==='auto')value.layout={mode,direction:'LR'};
      if(mode==='grid')value.layout={mode,cells:{a:[0,0],b:[1,1]}};
      const input=toDrawing(value), built=buildScene(input,{runtime:await createLayoutRuntime()}), saved=snapshot(built);
      const actual=arrow(saved);expect(actual.roundness??null).toEqual(shape==='curved'?{type:2}:null);
      if(shape==='straight')expect(actual.points).toHaveLength(2);
      const before=structuredClone(saved);expect(inspectPresentation(input,saved).diagnostics).toEqual([]);expect(saved).toEqual(before);
      expect(inspectSceneLayout(saved).complete).toBe(true);
      const sample=saved.elements.find((e:any)=>e.type==='arrow' && e.id.includes(':legend:'))!;
      expect(sample.roundness??null).toEqual(shape==='curved'?{type:2}:null);
      if(shape==='curved')expect(sample.points).toHaveLength(3);
    });
  }
  it('measures the noncollinear native curve and anchors labels on its arc length',()=>{
    const input=toDrawing(source()), saved=snapshot(buildScene(input)), actual=arrow(saved), measured=measureRoute(actual);
    expect(measured.kind).toBe('native-curve');expect(actual.points.length).toBeGreaterThan(2);
    const label=saved.elements.find((e:any)=>e.id.endsWith(':label') && e.id.includes('edge:'))!;
    const anchor=saved.geometry.labelAnchors[actual.id];
    const expected=anchoredLabelBox(actual,label.width,label.height,anchor);
    expect(label.x).toBeCloseTo(expected.x,6);expect(label.y).toBeCloseTo(expected.y,6);
    const polyline=measureRoute({...actual,roundness:null});
    expect(Math.abs(measured.length-polyline.length)).toBeGreaterThan(1);
  });
  for(const shape of ['curved','straight'] as const)it(`repairs both moved ports for ${shape}, preserves roundness and refuses reversals before patches`,()=>{
    const value=source(shape);value.page={legend:false};const input=toDrawing(value);
    let prior=snapshot(buildScene(input));
    for(const node of ['a','b']) {
      const incoming=structuredClone(prior);moveNode(incoming,node,0,40);
      const result=reconcilePresentation(input,prior,incoming);expect(result.status).toBe('repaired');
      const repaired=apply(incoming,result),checked=inspectPresentation(input,repaired,{baseline:prior});
      expect(checked.valid,JSON.stringify(checked.diagnostics)).toBe(true);
      expect(checked.diagnostics.every(d=>d.severity==='warning')).toBe(true);
      expect(arrow(repaired).roundness??null).toEqual(arrow(prior).roundness??null);
      if(shape==='straight')expect(arrow(repaired).points).toHaveLength(2);
      prior=repaired;
    }
    for(const mutation of ['reverse','roundness','bindings','arrowhead','port','sparse']) {
      const incoming=structuredClone(prior), actual=arrow(incoming);
      if(mutation==='reverse')actual.points.reverse();
      if(mutation==='port')actual.points[0][1]+=20;
      if(mutation==='sparse')delete actual.points[0];
      if(mutation==='roundness')actual.roundness=shape==='curved'?null:{type:2};
      if(mutation==='bindings')[actual.startBinding,actual.endBinding]=[actual.endBinding,actual.startBinding];
      if(mutation==='arrowhead'){actual.startArrowhead=actual.endArrowhead;actual.endArrowhead=null;}
      const result=reconcilePresentation(input,prior,incoming);expect(result.status).toBe('refused');expect(result.patches).toEqual([]);
    }
  });
  it('refuses an obstructed straight instead of silently inserting an elbow',()=>{
    const value=source('straight');value.nodes.push({id:'c',label:'Obstacle'});
    (value.layout as any).positions={a:{x:80,y:120},b:{x:900,y:120},c:{x:500,y:120}};
    expect(codes(()=>buildScene(toDrawing(value)))).toContain('DECLARED_ROUTE_OBSTRUCTED');
  });
});

it('preserves diagonal curved waypoints and permits nonperpendicular straight ports',()=>{
 const value=source('curved');value.relations![0].route={waypoints:[{x:500,y:190},{x:650,y:310}]};
 const input=toDrawing(value), actual=arrow(snapshot(buildScene(input))), points=worldPoints(actual);
 expect(points).toContainEqual([500,190]);expect(points).toContainEqual([650,310]);
 const direct=source('straight'),saved=snapshot(buildScene(toDrawing(direct)));
 const ends=worldPoints(arrow(saved));expect(ends[0][1]).not.toBe(ends[1][1]);expect(inspectPresentation(toDrawing(direct),saved).valid).toBe(true);
 const overridden=source('orthogonal');overridden.layout.routing='curved';overridden.relations![0].route={waypoints:[{x:500,y:190},{x:650,y:310}]};
 expect(codes(()=>validateDiagramSource(overridden))).toContain('UNSUPPORTED_ROUTE_STYLE');
});
it('rejects new shapes outside the supported profiles/family, including an edgeless input',()=>{
 const input:any=toDrawing(source());input.layout.family='sequence';
 expect(codes(()=>buildScene(input))).toContain('INVALID_DRAW_INPUT');
 input.edges=[];input.layout.presentation.relations={};input.layout.presentation.routing='curved';delete input.layout.routes;
 expect(codes(()=>buildScene(input))).toContain('INVALID_DRAW_INPUT');
 input.layout.family='semantic';input.profile='legacy';expect(codes(()=>buildScene(input))).toContain('INVALID_DRAW_INPUT');
});
it('refuses a mirrored legend curve with the same bounds before any repair',()=>{
 const input=toDrawing(source()),previous=snapshot(buildScene(input)),changed=structuredClone(previous);
 const sample=changed.elements.find((e:any)=>e.type==='arrow' && e.id.includes(':legend:'))!;
 sample.points=sample.points!.map(([x,y]:any)=>[42-x,y]);
 const result=reconcilePresentation(input,previous,changed);
 expect(result.status).toBe('refused');expect(result.patches).toEqual([]);
 expect(inspectPresentation(input,changed).diagnostics.some((d:any)=>d.code==='LEGEND_SAMPLE_CHANGED')).toBe(true);
});
it('builds a mixed scene with independent per-relation forms and matching legend treatments',()=>{
 const value=source();value.nodes=[];value.relations=[];value.layout={mode:'explicit',routing:'curved',positions:{}};
 for(const [index,shape] of RELATION_SHAPES.entries()){
  const a=`a${index}`,b=`b${index}`;
  value.nodes.push({id:a,label:'Sender '+index},{id:b,label:'Receiver '+index});
  value.relations.push({id:`e${index}`,from:a,to:b,label:'sends '+index,shape,ports:{from:{side:'right'},to:{side:'left'}}});
  value.layout.positions[a]={x:80,y:120+index*350};value.layout.positions[b]={x:800,y:220+index*350};
 }
 const input=toDrawing(value),saved=snapshot(buildScene(input));
 expect(inspectPresentation(input,saved).diagnostics).toEqual([]);
 for(const [index,shape] of RELATION_SHAPES.entries()){
  const main=saved.elements.find(e=>e.id===`lm:edge:e${index}:arrow`)!;
  expect(main.roundness??null).toEqual(shape==='curved'?{type:2}:null);
  if(shape==='straight')expect(main.points).toHaveLength(2);
 }
 const samples=saved.elements.filter(e=>e.type==='arrow' && e.id.includes(':legend:'));
 expect(samples).toHaveLength(2);expect(samples.filter(e=>e.roundness?.type===2)).toHaveLength(1);
});
for (const shape of ['straight','curved'] as const)for(const fixed of ['from','to','none'] as const)it(`builds ${shape} with ${fixed} fixed and the other endpoints free`,async()=>{
 const value=source(shape);if(fixed==='none')delete value.relations![0].ports;else delete value.relations![0].ports![fixed==='from'?'to':'from'];
 const input=toDrawing(value),saved=snapshot(buildScene(input,{runtime:await createLayoutRuntime()}));
 expect(inspectPresentation(input,saved).diagnostics).toEqual([]);
 expect(arrow(saved).roundness??null).toEqual(shape==='curved'?{type:2}:null);
});

it('builds an unported straight relation without consulting either routing or placement engines at fixed positions',()=>{
 const value=source('straight');delete value.relations![0].ports;
 const input=toDrawing(value),forbidden={get graphviz(){throw Error('no placement');},get Avoid(){throw Error('no routing');}};
 const built=buildScene(input,{runtime:forbidden as any});
 const main=built.elements.find(e=>e.id==='lm:edge:a-b:arrow')!;
 expect(main.points).toHaveLength(2);
 expect(measureRoute(main as any).length).toBeGreaterThan(0);
});

it('refuses a rendered loop through long authored waypoints and accepts moving the returning waypoint',async()=>{
 const value:DiagramSource={schemaVersion:1,id:'parcel-arc',title:'Parcel route',question:'Which curve fits?',profile:'c4-reference-v1',
  nodes:[{id:'sender',label:'Sender'},{id:'receiver',label:'Receiver'},{id:'obstacle',label:'Obstacle'}],
  relations:[{id:'parcel',from:'sender',to:'receiver',label:'carries parcels',ports:{from:{side:'right'},to:{side:'right'}},
   route:{waypoints:[{x:1050,y:100},{x:1050,y:700}]}}],
  layout:{mode:'explicit',routing:'curved',positions:{sender:{x:0,y:0},receiver:{x:700,y:600},obstacle:{x:1100,y:160}}},page:{legend:false}};
 const runtime=await createLayoutRuntime();
 expect(()=>buildScene(toDrawing(value),{runtime})).toThrow(expect.objectContaining({diagnostics:[expect.objectContaining({
  code:'CURVE_UNREADABLE',path:'/relations/parcel',message:expect.stringContaining('returns to within 0.2 units of itself'),
 })]}));
 value.relations![0].route!.waypoints![1].y=656;
 const input=toDrawing(value),built=buildScene(input,{runtime}),saved=snapshot(built),main=arrow(saved);
 expect(main.roundness).toEqual({type:2});
 const route=measureRoute(main as any);
 expect(route.distanceToPoint([1050,100])).toBeLessThan(0.01);expect(route.distanceToPoint([1050,656])).toBeLessThan(0.01);
 const checked=inspectPresentation(input,saved);expect(checked.valid,JSON.stringify(checked.diagnostics)).toBe(true);
});

it('builds a curved two-stub corridor while preserving the declared bottom and left ports',async()=>{
 const value:DiagramSource={schemaVersion:1,id:'parcel-corridor',title:'Parcel corridor',question:'Which ports remain fixed?',profile:'c4-reference-v1',
  nodes:[{id:'sender',label:'Sender'},{id:'receiver',label:'Receiver'},{id:'obstacle',label:'Obstacle'}],
  relations:[{id:'parcel',from:'sender',to:'receiver',label:'carries',ports:{from:{side:'bottom'},to:{side:'left'}}}],
  layout:{mode:'explicit',routing:'curved',positions:{sender:{x:400,y:0},receiver:{x:800,y:320},obstacle:{x:400,y:260}}},page:{legend:false}};
 const input=toDrawing(value),built=buildScene(input,{runtime:await createLayoutRuntime()}),saved=snapshot(built),main=arrow(saved);
 const points=worldPoints(main),sender=built.layout.boxes.get('sender')!,receiver=built.layout.boxes.get('receiver')!;
 expect(points[0]).toEqual([sender.x+sender.width/2,sender.y+sender.height]);
 expect(points.at(-1)).toEqual([receiver.x,receiver.y+receiver.height/2]);
 expect(main.roundness).toEqual({type:2});
 const checked=inspectPresentation(input,saved);expect(checked.valid,JSON.stringify(checked.diagnostics)).toBe(true);
});

it.each([264,272])('builds close orthogonal cards at x=%i without a nonfinite optional candidate',async x=>{
 const value=source('orthogonal');delete value.relations![0].ports;
 value.page={legend:false};value.layout={mode:'explicit',positions:{a:{x:0,y:0},b:{x,y:0}}};
 const input=toDrawing(value),built=buildScene(input,{runtime:await createLayoutRuntime()});
 expect(built.diagnostics.filter(d=>d.severity==='error')).toEqual([]);
 const checked=inspectPresentation(input,snapshot(built));expect(checked.valid,JSON.stringify(checked.diagnostics)).toBe(true);
});

it('names the exact authored waypoint conflicting with protected text and accepts its repair',async()=>{
 const {diagramRoute}=await import('../../src/presentation/relationLabels.js');
 const {drawingModel}=await import('../../src/scene/input.js');
 const value=source('curved');value.relations![0].route={waypoints:[{x:450,y:310}]};
 const model=drawingModel(toDrawing(value)),edge=model.edges[0];
 const boxes=new Map([['a',{x:80,y:120,width:264,height:112}],['b',{x:800,y:320,width:264,height:112}]]);
 const route={points:[[344,176],[450,310],[800,376]],sourceSide:'right',targetSide:'left'};
 const text=[{x:400,y:300,width:200,height:20}];
 expect(()=>diagramRoute(model,edge,route,boxes,text)).toThrow(expect.objectContaining({diagnostics:[expect.objectContaining({
  code:'DECLARED_ROUTE_OBSTRUCTED',path:'/relations/a-b',message:expect.stringContaining('authored waypoint 1 [450, 310]'),
 })]}));
 model.layout.routes['a-b'].waypoints=[{x:650,y:250}];
 expect(()=>diagramRoute(model,edge,route,boxes,text)).not.toThrow();
});
