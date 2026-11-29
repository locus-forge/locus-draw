import {describe,it,expect} from 'vitest';
import {toDrawing} from '../../src/source/index.js';
import {buildScene} from '../../src/scene/index.js';
import {createLayoutRuntime} from '../../src/graph-layout/engines-node.js';
import {inspectPresentation,reconcilePresentation,reconcileLabelGeometry,inspectRepairDirection,measureRoute} from '../../src/geometry/index.js';
import {snapshot,moveNode,apply,worldPoints} from './helpers.js';
import {drawingModel} from '../../src/scene/input.js';
import {selectRelationPair,reconcileDiagramEndpoints} from '../../src/presentation/relationLabels.js';
import {createWorkBudget,pairSearchBudget} from '../../src/limits.js';
import {hydrateSnapshot} from '../../src/scene/snapshot.js';
import {terminalTriangle} from '../../src/presentation/routeGeometry.js';
import type {DiagramSource} from '../../src/source/types.js';

const source = (shape='orthogonal'):DiagramSource => ({schemaVersion:1,id:'parcel-routing',title:'Parcel route',question:'Which route is clear?',profile:'c4-reference-v1',
 nodes:[{id:'sender',label:'Sender'},{id:'receiver',label:'Receiver'},{id:'obstacle',label:'Obstacle'}],
 relations:[{id:'transfer',from:'sender',to:'receiver',label:'sends parcels',shape:shape as any,ports:{from:{side:'right'},to:{side:'left'}}}],
 layout:{mode:'explicit',positions:{sender:{x:80,y:100},receiver:{x:1000,y:100},obstacle:{x:500,y:70}}},page:{legend:false}});
const arrow = (s:any) => s.elements.find((e:any)=>e.id==='lm:edge:transfer:arrow');
const json = (s:any)=>JSON.parse(JSON.stringify(s));

describe('automatic route provenance',()=>{
 it.each(['orthogonal','rounded','curved'])('returns an unrelated automatic %s detour to a direct pair after save/reopen',async shape=>{
  const input=toDrawing(source(shape)),runtime=await createLayoutRuntime();
  const before=json(snapshot(buildScene(input,{runtime})));
  expect(arrow(before).points.length).toBeGreaterThan(2);
  expect(before.geometry.autoRoutes[arrow(before).id]).toBeDefined();
  expect(inspectPresentation(input,before).valid).toBe(true);
  const moved=json(before);moveNode(moved,'obstacle',0,400);
  const result=reconcilePresentation(input,before,moved);
  expect(result.status).toBe('repaired');
  const saved=json(apply(moved,result));
  expect(arrow(saved).points).toHaveLength(2);
  expect(measureRoute(arrow(saved)).length).toBeCloseTo(656);
  expect(inspectPresentation(input,saved).valid).toBe(true);
  const again=reconcilePresentation(input,saved,json(saved));
  expect(again.status).toBe('unchanged');
  expect(again.geometry).toEqual(saved.geometry);
 });
 it('retains a hand-edited bend with stale provenance across move and reopen',async()=>{
  const input=toDrawing(source()),runtime=await createLayoutRuntime();
  const before=json(snapshot(buildScene(input,{runtime})));
  const main=arrow(before),points=worldPoints(main);
  // Keep the endpoint approaches, and extend only the clear outer bay.
  for(let i=2;i<points.length-2;i++)points[i][1]-=80;
  main.points=points.map(p=>[p[0]-main.x,p[1]-main.y]);
  const edited=json(before),moved=json(edited);moveNode(moved,'obstacle',0,400);
  const result=reconcilePresentation(input,edited,moved),saved=json(apply(moved,result));
  expect(worldPoints(arrow(saved))).toEqual(worldPoints(main));
  expect(saved.geometry.autoRoutes).toEqual(edited.geometry.autoRoutes);
 });
 it('accepts a missing legacy value without adding one on cold reading',async()=>{
  const input=toDrawing(source()),runtime=await createLayoutRuntime();
  const saved=json(snapshot(buildScene(input,{runtime})));delete saved.geometry.autoRoutes;
  const before=json(saved);expect(inspectPresentation(input,saved).valid).toBe(true);expect(saved).toEqual(before);
 });
 it.each([null,{},[[NaN,0]],[[1]],new Array(1)])('refuses malformed provenance %j',async value=>{
  const input=toDrawing(source()),runtime=await createLayoutRuntime(),saved=snapshot(buildScene(input,{runtime}));
  (saved.geometry as any).autoRoutes={[arrow(saved).id]:value};
  expect(inspectPresentation(input,saved).diagnostics.map(d=>d.code)).toContain('EDGE_AUTO_ROUTE_CHANGED');
 });
 it('refuses provenance on a node',async()=>{
  const input=toDrawing(source()),runtime=await createLayoutRuntime(),saved=snapshot(buildScene(input,{runtime}));
  (saved.geometry as any).autoRoutes={'lm:node:sender:shape':[]};
  expect(inspectPresentation(input,saved).valid).toBe(false);
 });
});

it('keeps the best feasible pair and warns at the optional comparison ceiling',async()=>{
 const input=toDrawing(source()),runtime=await createLayoutRuntime(),built=buildScene(input,{runtime}),saved=snapshot(built);
 const model=drawingModel(input),edge=model.edges[0],points=worldPoints(arrow(saved)),budget=createWorkBudget(),diagnostics:any[]=[];
 for(let i=0;i<5;i++)pairSearchBudget(budget).charge('comparisons',150_000,'/test');
 const selected=selectRelationPair(model,edge,{sourceSide:'right',targetSide:'left'},points,built.layout.boxes,[],new Map([[edge.id,points]]),[],budget as never,{diagnostics});
 expect(selected.label?.noSlot).not.toBe(true);
 expect(selected.points).toEqual(points);
 expect(diagnostics.map(d=>d.code)).toContain('ROUTE_COMPARISON_LIMIT');
 expect(buildScene(input,{runtime}).elements).toEqual(built.elements);
});

it.each(['orthogonal','curved'] as const)('keeps a 120-unit %s corridor straight with a visible terminal triangle',async shape=>{
 const s:DiagramSource={schemaVersion:1,id:'small-parcel-corridor',title:'Parcel routing',question:'Which passage is free?',profile:'c4-reference-v1',
  nodes:[{id:'sender',label:'Sender'},{id:'receiver',label:'Receiver'},{id:'north',label:'North'},{id:'south',label:'South'}],
  relations:[{id:'parcel',from:'sender',to:'receiver',label:'sends',technology:'events',shape,ports:{from:{side:'right'},to:{side:'left'}}},
   {id:'transverse',from:'north',to:'south',shape:'orthogonal',ports:{from:{side:'bottom'},to:{side:'top'}},route:{waypoints:[{x:392,y:0},{x:392,y:400},{x:396,y:400}]}}],
  layout:{mode:'explicit',positions:{sender:{x:80,y:100},receiver:{x:464,y:100},north:{x:264,y:-150},south:{x:264,y:500}}},page:{legend:false}};
 const input=toDrawing(s),built=buildScene(input),saved=snapshot(built),a=saved.elements.find(e=>e.id==='lm:edge:parcel:arrow')!;
 expect(measureRoute(a as any).length).toBeCloseTo(120,6);
 const points=worldPoints(a);
 expect(points.every(p=>Math.abs(p[1]-points[0][1])<1e-6)).toBe(true);
 expect(points.at(-1)![0]-points.at(-2)![0]).toBeGreaterThanOrEqual(12);
 expect(inspectPresentation(input,saved).valid).toBe(true);
});

// Native binding moves only the attached end; interior world points stay put.
function nativeCardFrame(current:any, nodeId:string, dx:number, dy:number) {
 moveNode(current,nodeId,dx,dy);
 for(const e of current.elements)if(e.type==='arrow') {
  const points=worldPoints(e);
  if(e.startBinding?.elementId===`lm:node:${nodeId}:shape`) {points[0][0]+=dx;points[0][1]+=dy;}
  if(e.endBinding?.elementId===`lm:node:${nodeId}:shape`) {points.at(-1)![0]+=dx;points.at(-1)![1]+=dy;}
  e.x=points[0][0];e.y=points[0][1];e.points=points.map(p=>[p[0]-e.x,p[1]-e.y]);
 }
}
const gestureSource = ():DiagramSource => ({...source(),id:'parcel-gesture',
 nodes:[{id:'sender',label:'Sender'},{id:'receiver',label:'Receiver'},{id:'obstacle',label:'Obstacle'},{id:'journal',label:'Journal'}],
 relations:[...source().relations,{id:'journal-entry',from:'obstacle',to:'journal',label:'records',shape:'orthogonal'}],
 layout:{mode:'explicit',positions:{sender:{x:80,y:200},receiver:{x:920,y:200},obstacle:{x:500,y:200},journal:{x:500,y:560}}}});

it.each(['obstacle','journal'])('keeps automatic provenance across consecutive native frames moving %s',async nodeId=>{
 const input=toDrawing(gestureSource()),runtime=await createLayoutRuntime();
 let before=json(snapshot(buildScene(input,{runtime})));
 for(let frame=0;frame<8;frame++) {
  const current=json(before);nativeCardFrame(current,nodeId,-8,16);
  const result=reconcilePresentation(input,before,current);
  expect(result.status,JSON.stringify(result.diagnostics)).not.toBe('refused');
  before=json(apply(current,result));
  for(const e of before.elements.filter((e:any)=>e.type==='arrow'&&e.id.startsWith('lm:edge:'))) {
   const interior=e.points.slice(1,-1).map((p:number[])=>[p[0]-e.points[0][0],p[1]-e.points[0][1]]);
   expect(interior,`frame ${frame}, ${e.id}`).toEqual(before.geometry.autoRoutes[e.id]);
   expect(e.points.every((p:number[],i:number)=>!i||Math.abs(p[0]-e.points[i-1][0])<1e-6||Math.abs(p[1]-e.points[i-1][1])<1e-6)).toBe(true);
  }
  expect(inspectPresentation(input,before).valid).toBe(true);
 }
});

it('repairs an Undo history frame restoring attached geometry and metadata but retaining unrelated NEVER routes',async()=>{
 const input=toDrawing(gestureSource()),runtime=await createLayoutRuntime(),initial=json(snapshot(buildScene(input,{runtime})));
 initial.geometry.labelAnchors['lm:edge:journal-entry:arrow']={at:0.4,side:'below',gap:12};
 const anchored=json(apply(initial,reconcileLabelGeometry(initial,initial)));
 Object.assign(initial,anchored);
 let before=initial;
 for(let frame=0;frame<8;frame++) {
  const current=json(before);nativeCardFrame(current,'obstacle',-40,24);
  before=json(apply(current,reconcilePresentation(input,before,current)));
 }
 expect(arrow(before).points).toHaveLength(2);
 const undo=json(before);nativeCardFrame(undo,'obstacle',320,-192);
 const attachedId='lm:edge:journal-entry:arrow';
 undo.elements[undo.elements.findIndex((e:any)=>e.id===attachedId)]=json(initial.elements.find((e:any)=>e.id===attachedId));
 undo.geometry.autoRoutes[attachedId]=json(initial.geometry.autoRoutes[attachedId]);
 undo.geometry.labelAnchors[attachedId]=json(initial.geometry.labelAnchors[attachedId]);
 expect(undo.geometry.autoRoutes[attachedId]).not.toEqual(before.geometry.autoRoutes[attachedId]);
 expect(undo.geometry.labelAnchors[attachedId]).not.toEqual(before.geometry.labelAnchors[attachedId]);
 expect(arrow(undo).points).toHaveLength(2);
 const repaired=reconcilePresentation(input,before,undo),undone=json(apply(undo,repaired));
 expect(repaired.status,JSON.stringify(repaired.diagnostics)).toBe('repaired');
 expect(arrow(undone).points.length).toBeGreaterThan(2);
 expect(inspectPresentation(input,undone).valid).toBe(true);
 const redo=json(undone);nativeCardFrame(redo,'obstacle',-320,192);
 redo.elements[redo.elements.findIndex((e:any)=>e.id===attachedId)]=json(before.elements.find((e:any)=>e.id===attachedId));
 redo.geometry.autoRoutes[attachedId]=json(before.geometry.autoRoutes[attachedId]);
 redo.geometry.labelAnchors[attachedId]=json(before.geometry.labelAnchors[attachedId]);
 const redoResult=reconcilePresentation(input,undone,redo);
 expect(redoResult.status,JSON.stringify(redoResult.diagnostics)).not.toBe('refused');
 const redone=json(apply(redo,redoResult));
 expect(arrow(redone).points).toHaveLength(2);
 expect(inspectPresentation(input,redone).valid).toBe(true);
});

it.each(['orthogonal','rounded','curved'] as const)('leaves room for a full terminal triangle on a clear %s detour',async shape=>{
 const input=toDrawing({...source(shape),layout:{mode:'explicit',positions:{sender:{x:80,y:200},receiver:{x:920,y:200},obstacle:{x:500,y:200}}}});
 const built=buildScene(input,{runtime:await createLayoutRuntime()}),saved=snapshot(built),a=arrow(saved),p=worldPoints(a);
 expect(p.length).toBeGreaterThan(2);
 expect(Math.hypot(p.at(-1)![0]-p.at(-2)![0],p.at(-1)![1]-p.at(-2)![1])).toBeGreaterThanOrEqual(30-1e-6);
 const triangle=terminalTriangle(measureRoute(a));
 expect(Math.hypot(triangle[1][0]-triangle[0][0],triangle[1][1]-triangle[0][1])).toBeCloseTo(15);
 expect(inspectPresentation(input,saved).valid).toBe(true);
});

it.each(['orthogonal','rounded','curved'] as const)('uses a common axis for overlapping free %s ports',async shape=>{
 const s:DiagramSource={...source(shape),nodes:source().nodes.slice(0,2),relations:[{id:'transfer',from:'sender',to:'receiver',label:'sends',shape}],
 layout:{mode:'explicit',positions:{sender:{x:80,y:200},receiver:{x:700,y:188}}}};
 const input=toDrawing(s),saved=snapshot(buildScene(input,{runtime:await createLayoutRuntime()}));
 const p=worldPoints(arrow(saved));
 expect(p).toHaveLength(2);expect(p[0][1]).toBe(p[1][1]);
 expect(inspectPresentation(input,saved).valid).toBe(true);
});

it('recognizes a manual bend made in its own frame before an endpoint move',async()=>{
 const input=toDrawing(source()),runtime=await createLayoutRuntime(),initial=json(snapshot(buildScene(input,{runtime}))),edit=json(initial);
 const p=worldPoints(arrow(edit));for(let i=2;i<p.length-2;i++)p[i][1]-=80;
 arrow(edit).points=p.map(point=>[point[0]-arrow(edit).x,point[1]-arrow(edit).y]);
 const manual=json(apply(edit,reconcilePresentation(input,initial,edit)));
 expect(arrow(manual).points).toEqual(arrow(edit).points);
 const moved=json(manual);nativeCardFrame(moved,'sender',-16,0);
 const repaired=reconcilePresentation(input,manual,moved),saved=json(apply(moved,repaired));
 expect(repaired.status).not.toBe('refused');
 expect(saved.geometry.autoRoutes).toEqual(manual.geometry.autoRoutes);
 expect(worldPoints(arrow(saved)).some(point=>point[1]===p[2][1])).toBe(true);
 expect(inspectPresentation(input,saved).valid).toBe(true);
});

it.each(['orthogonal','curved'] as const)('retains a feasible %s detour when the terminal gap is tight',async shape=>{
 const input=toDrawing({...source(shape),layout:{mode:'explicit',positions:{sender:{x:80,y:200},receiver:{x:788,y:200},obstacle:{x:500,y:200}}}});
 const saved=snapshot(buildScene(input,{runtime:await createLayoutRuntime()})),p=worldPoints(arrow(saved));
 expect(p.length).toBeGreaterThan(2);
 expect(Math.hypot(p.at(-1)![0]-p.at(-2)![0],p.at(-1)![1]-p.at(-2)![1])).toBeLessThan(30);
 expect(inspectPresentation(input,saved).valid).toBe(true);
});


it('compares a short upper detour before spending the optional search allowance',async()=>{
 const s:DiagramSource={...gestureSource(),id:'bounded-detour',
  nodes:[{id:'sender',label:'Sender',body:'Creates a parcel'},{id:'obstacle',label:'Obstacle',body:'Blocks the passage'},
   {id:'receiver',label:'Receiver',body:'Accepts the parcel'},{id:'journal',label:'Journal',body:'Stores records'}],
  relations:[{id:'order-flow',from:'sender',to:'receiver',label:'transfers',shape:'orthogonal',ports:{from:{side:'right'},to:{side:'left'}}},
   {id:'journal-entry',from:'obstacle',to:'journal',label:'records',shape:'orthogonal'}]};
 const input=toDrawing(s),built=buildScene(input,{runtime:await createLayoutRuntime()});
 const model=drawingModel(input),edge=model.edges.find(e=>e.id==='order-flow')!;
 const start=[344,256],end=[920,256];
 // A feasible long solver route must not consume the search before a simple outer bay is visited.
 const initial=[start,[356,256],[356,708],[326,708],[326,749.5],[908,749.5],[908,256],end];
 const selected=selectRelationPair(model,edge,{sourceSide:'right',targetSide:'left'},initial,built.layout.boxes,[],new Map());
 const p=selected.points,a={x:0,y:0,points:p,angle:0,roughness:0,roundness:null};
 expect(measureRoute(a as any).length).toBeLessThanOrEqual(760);
 expect(p.length-2).toBeLessThanOrEqual(4);
 expect(p.slice(1,-1).some(point=>point[1]<p[0][1])).toBe(true);
 expect(Math.hypot(p.at(-1)![0]-p.at(-2)![0],p.at(-1)![1]-p.at(-2)![1])).toBeGreaterThanOrEqual(30);
 const head=terminalTriangle(measureRoute(a as any));
 expect(Math.hypot(head[1][0]-head[0][0],head[1][1]-head[0][1])).toBeCloseTo(15);
 expect(selected.label?.noSlot).not.toBe(true);
 expect(p[0]).toEqual(start);expect(p.at(-1)).toEqual(end);
});

it.each(['horizontal','vertical'] as const)('rejects a shared %s axis at card corners',async orientation=>{
 const s:DiagramSource={...source(),nodes:source().nodes.slice(0,2),relations:[{id:'transfer',from:'sender',to:'receiver',label:'sends',shape:'orthogonal'}],
  layout:{mode:'explicit',positions:{sender:{x:80,y:200},receiver:orientation==='horizontal'?{x:700,y:310}:{x:342,y:600}}}};
 const input=toDrawing(s),saved=snapshot(buildScene(input,{runtime:await createLayoutRuntime()}));
 const p=worldPoints(arrow(saved));
 expect(p.length).toBeGreaterThan(2);
 expect(inspectPresentation(input,saved).valid).toBe(true);
});

// Excalidraw 0.18.1 updateBoundPoint, restricted to an unrotated rectangle,
// focus 0 and gap 1: intersect the expanded box along adjacent -> center.
function releaseBoundEnds(current:any) {
 for(const e of current.elements.filter((e:any)=>e.type==='arrow'&&e.startBinding)) {
  const p=worldPoints(e),prior=json(p);
  for(const [binding,index,adjacent] of [[e.startBinding,0,1],[e.endBinding,p.length-1,p.length-2]] as const) {
   const box=current.elements.find((node:any)=>node.id===binding.elementId);
   const center=[box.x+box.width/2,box.y+box.height/2];
   const v=[prior[adjacent][0]-center[0],prior[adjacent][1]-center[1]];
   const t=Math.min((box.width/2+binding.gap)/Math.abs(v[0]),(box.height/2+binding.gap)/Math.abs(v[1]));
   p[index]=[center[0]+t*v[0],center[1]+t*v[1]];
  }
  e.x=p[0][0];e.y=p[0][1];e.points=p.map(point=>[point[0]-e.x,point[1]-e.y]);
  e.width=Math.max(...p.map(p=>p[0]))-Math.min(...p.map(p=>p[0]));
  e.height=Math.max(...p.map(p=>p[1]))-Math.min(...p.map(p=>p[1]));
 }
}
it.each(['orthogonal','rounded','curved'].flatMap(shape=>['sender','receiver'].flatMap(nodeId=>[0.25,0.5].map(at=>({shape,nodeId,at})))))('restores release-only $shape endpoints at $at and keeps the next $nodeId move automatic',async({shape,nodeId,at})=>{
 const s=source(shape);s.relations[0].ports!.from!.at=at;
 const input=toDrawing(s),runtime=await createLayoutRuntime();
 let before=json(snapshot(buildScene(input,{runtime})));
 for(const e of before.elements.filter((e:any)=>e.type==='arrow'&&e.startBinding)) {e.startBinding.gap=1;e.endBinding.gap=1;}
 for(let frame=0;frame<8;frame++) {
  const current=json(before);nativeCardFrame(current,nodeId,-8,16);
  before=json(apply(current,reconcilePresentation(input,before,current)));
 }
 const released=json(before);releaseBoundEnds(released);
 const id='lm:edge:transfer:arrow',old=before.elements.find((e:any)=>e.id===id),incoming=released.elements.find((e:any)=>e.id===id);
 expect(old.points.length).toBeGreaterThan(2);
 worldPoints(incoming).slice(1,-1).forEach((p,i)=>p.forEach((v,j)=>expect(v).toBeCloseTo(worldPoints(old)[i+1][j],8)));
 expect(worldPoints(incoming)[0]).not.toEqual(worldPoints(old)[0]);
 const result=reconcilePresentation(input,before,released,{restoreBoundEndpoints:true});
 const settled=json(apply(released,result));
 expect(worldPoints(settled.elements.find((e:any)=>e.id===id))).toEqual(worldPoints(old));
 expect(settled.geometry.autoRoutes).toEqual(before.geometry.autoRoutes);
 const next=json(settled);nativeCardFrame(next,nodeId,-8,16);
 const saved=json(apply(next,reconcilePresentation(input,settled,next)));
 for(const e of saved.elements.filter((e:any)=>e.type==='arrow'&&e.startBinding)) {
  expect(e.points.slice(1,-1).map((p:number[])=>[p[0]-e.points[0][0],p[1]-e.points[0][1]])).toEqual(saved.geometry.autoRoutes[e.id]);
 }
 expect(inspectPresentation(input,saved).valid).toBe(true);
});

it('preserves endpoint editing without viewer evidence, changed bends, and stale automatic metadata',async()=>{
 const input=toDrawing(source()),initial=json(snapshot(buildScene(input,{runtime:await createLayoutRuntime()})));
 for(const e of initial.elements.filter((e:any)=>e.type==='arrow'&&e.startBinding)){e.startBinding.gap=1;e.endBinding.gap=1;}
 const released=json(initial);releaseBoundEnds(released);
 for(const options of [undefined,{restoreBoundEndpoints:false}]) {
  const result=reconcilePresentation(input,initial,released,options);
  expect(worldPoints(arrow(apply(released,result)))).toEqual(worldPoints(arrow(released)));
 }
 const reversed=json(released),a=arrow(reversed),p=worldPoints(a);[p[0],p[p.length-1]]=[p[p.length-1],p[0]];
 a.x=p[0][0];a.y=p[0][1];a.points=p.map(point=>[point[0]-a.x,point[1]-a.y]);
 expect(reconcilePresentation(input,initial,reversed,{restoreBoundEndpoints:true}).status).toBe('refused');
 const bent=json(released);arrow(bent).points[2][1]-=40;
 expect(worldPoints(arrow(apply(bent,reconcilePresentation(input,initial,bent,{restoreBoundEndpoints:true}))))).toEqual(worldPoints(arrow(bent)));
 const manual=json(initial);arrow(manual).points[2][1]-=40;
 const next=json(manual);releaseBoundEnds(next);
 expect(worldPoints(arrow(apply(next,reconcilePresentation(input,manual,next,{restoreBoundEndpoints:true}))))).toEqual(worldPoints(arrow(next)));
});

it('still refuses protected geometry and malformed anchors when route history metadata may change',async()=>{
 const input=toDrawing(source()),initial=json(snapshot(buildScene(input,{runtime:await createLayoutRuntime()})));
 for(const mutate of [
  (s:any)=>{s.geometry.parts[0].subjectId='other';},
  (s:any)=>{s.geometry.groupGeometry.other={dx:0,dy:0,width:20,height:20};},
  (s:any)=>{s.geometry.labelAnchors[arrow(s).id]={at:Infinity,side:'below',gap:12};},
  (s:any)=>{s.geometry.autoRoutes[arrow(s).id]=[null];},
 ]) {
  const current=structuredClone(initial);mutate(current);
  expect(reconcilePresentation(input,initial,current).status).toBe('refused');
  expect(inspectRepairDirection(input,current,initial,{restoreBoundEndpoints:true})).toBe(false);
  expect(inspectRepairDirection(input,initial,current,{restoreBoundEndpoints:true})).toBe(false);
 }
});

it.each(['orthogonal','curved'])('compares free %s sides before choosing a long moved detour',async shape=>{
 const s=gestureSource();s.relations[1].shape=shape as any;
 const input=toDrawing(s),runtime=await createLayoutRuntime(),before=snapshot(buildScene(input,{runtime})),current=json(before);
 nativeCardFrame(current,'obstacle',-223.1,238.9);
 const result=reconcilePresentation(input,before,current);
 expect(result.status,JSON.stringify(result.diagnostics)).toBe('repaired');
 const saved=apply(current,result),log=saved.elements.find(e=>e.id==='lm:edge:journal-entry:arrow')!;
 expect(measureRoute(log as any).length).toBeLessThan(200);
 expect(result.geometry.autoRoutes![log.id]).toEqual((log as any).points.slice(1,-1));
 const checked=inspectPresentation(input,saved,{baseline:before});expect(checked.valid,JSON.stringify(checked.diagnostics)).toBe(true);
 expect(reconcilePresentation(input,before,json(current))).toEqual(result);
});

it.each([false,true])('a refused frame transports only automatic provenance with interior points (manual=%s)',async manual=>{
 const input=toDrawing(gestureSource()),runtime=await createLayoutRuntime(),before=snapshot(buildScene(input,{runtime}));
 const log=before.elements.find(e=>e.id==='lm:edge:journal-entry:arrow') as any;
 const p=[[632,312],[632,360],[820,360],[820,480],[632,480],[632,560]];
 log.x=p[0][0];log.y=p[0][1];log.points=p.map(point=>[point[0]-log.x,point[1]-log.y]);
 log.width=188;log.height=248;
 before.geometry.autoRoutes![log.id]=log.points.slice(1,-1).map((p:number[])=>[...p]);
 if(manual)before.geometry.autoRoutes![log.id][2][0]-=80;
 const current=json(before);nativeCardFrame(current,'obstacle',400,0);
 const result=reconcilePresentation(input,before,current);
 expect(result.status).toBe('refused');expect(result.patches).toEqual([]);expect(result.geometry).toEqual(current.geometry);
 expect(result.diagnostics).toContainEqual(expect.objectContaining({code:'DECLARED_ROUTE_OBSTRUCTED',path:'/relations/transfer'}));
 const refused=apply(current,result),failedLog=refused.elements.find(e=>e.id===log.id) as any;
 expect(worldPoints(failedLog)).toEqual(worldPoints(current.elements.find(e=>e.id===log.id)));
 const inner=(a:any)=>a.points.slice(1,-1).map((p:number[])=>[p[0]-a.points[0][0],p[1]-a.points[0][1]]);
 if(manual)expect(result.retainedAutoRoutes).toBeUndefined();
 else expect(result.retainedAutoRoutes).toEqual({[log.id]:inner(failedLog)});
 const cleared=json(refused);nativeCardFrame(cleared,'obstacle',-400,400);
 const next=reconcilePresentation(input,refused,cleared);
 expect(next.status,JSON.stringify(next.diagnostics)).not.toBe('refused');
 const settled=apply(cleared,next),settledLog=settled.elements.find(e=>e.id===log.id) as any;
 if(manual) {
  expect(next.geometry.autoRoutes![log.id]).toEqual(before.geometry.autoRoutes![log.id]);
  expect(next.geometry.autoRoutes![log.id]).not.toEqual(inner(settledLog));
  expect(worldPoints(settledLog)).toContainEqual(p[3]);
 } else expect(next.geometry.autoRoutes![log.id]).toEqual(inner(settledLog));
 expect(inspectPresentation(input,settled).valid).toBe(true);
});

it('keeps an improving curved route without a limit warning when no unobstructed pair is found',async()=>{
 const input=toDrawing(source('curved')),built=buildScene(input,{runtime:await createLayoutRuntime()});
 const before=snapshot(built),moved=structuredClone(before);moveNode(moved,'obstacle',0,-24);
 const previous=hydrateSnapshot(before),current=hydrateSnapshot(moved),budget=createWorkBudget('inspection'),diagnostics:any[]=[];
 // Exhaust optional invocation work; the curved short search cannot find a pair.
 for(let i=0;i<5;i++)pairSearchBudget(budget).charge('comparisons',150_000,'/setup');
 const model=drawingModel(input),edge=model.edges[0],points=worldPoints(arrow(moved));
 expect(()=>selectRelationPair(model,edge,{sourceSide:'right',targetSide:'left'},points,built.layout.boxes,[],new Map(),[],
  pairSearchBudget(budget) as never)).toThrow(expect.objectContaining({diagnostics:[expect.objectContaining({code:'DECLARED_ROUTE_OBSTRUCTED'})]}));
 const result=reconcileDiagramEndpoints(model,previous,current,budget,diagnostics);
 expect(result).toBe(current);
 expect(result.find(e=>e.id===arrow(moved).id)).toEqual(current.find(e=>e.id===arrow(moved).id));
 expect(diagnostics).toEqual([]);
});
