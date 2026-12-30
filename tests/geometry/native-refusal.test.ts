import {readFileSync} from 'node:fs';
import {it,expect} from 'vitest';
import {reconcilePresentation,inspectPresentation,measureRoute} from '../../src/geometry/index.js';
import {apply,moveNode,worldPoints} from './helpers.js';

// Both frames retain the captured routes and fractional endpoints. The translated
// edge labels and masks use their English widths at the original centers.
const fixture=JSON.parse(readFileSync(new URL('../fixtures/geometry/native-endpoint-refusal.json',import.meta.url),'utf8'));
const id='lm:edge:order-flow:arrow';
const arrow=(s:any)=>s.elements.find((e:any)=>e.id===id);
const interior=(a:any)=>a.points.slice(1,-1).map((p:number[])=>[p[0]-a.points[0][0],p[1]-a.points[0][1]]);
function setPoints(a:any,points:number[][]) {
 a.x=points[0][0];a.y=points[0][1];a.points=points.map(p=>[p[0]-a.x,p[1]-a.y]);
 a.width=Math.max(...points.map(p=>p[0]))-Math.min(...points.map(p=>p[0]));
 a.height=Math.max(...points.map(p=>p[1]))-Math.min(...points.map(p=>p[1]));
}
function moveTarget(s:any,x:number,y:number,stationaryDrift=0) {
 const shape=s.elements.find((e:any)=>e.id==='lm:node:target:shape'),dx=x-shape.x,dy=y-shape.y;
 moveNode(s,'target',dx,dy);
 const a=arrow(s),points=worldPoints(a),sourceMoves=a.startBinding.elementId===shape.id;
 const moved=sourceMoves?points[0]:points.at(-1)!;moved[0]+=dx;moved[1]+=dy;
 const fixed=sourceMoves?points.at(-1)!:points[0];fixed[0]+=stationaryDrift;
 setPoints(a,points);
}
function data(mirror=false) {
 const f=structuredClone(fixture);
 if(mirror) {
  const edge=f.input.edges.find((e:any)=>e.id==='order-flow');[edge.from,edge.to]=[edge.to,edge.from];
  const route=f.input.layout.routes['order-flow'];[route.sourceSide,route.targetSide]=[route.targetSide,route.sourceSide];
  const ports=f.input.layout.presentation.relations['order-flow'].ports;[ports.from,ports.to]=[ports.to,ports.from];
  for(const s of [f.before,f.blocked]) {
   const a=arrow(s);setPoints(a,worldPoints(a).reverse());[a.startBinding,a.endBinding]=[a.endBinding,a.startBinding];
  }
  f.before.geometry.autoRoutes[id]=interior(arrow(f.before));
  f.blocked.geometry.autoRoutes[id]=structuredClone(f.before.geometry.autoRoutes[id]);
 }
 return f;
}

for(const mirror of [false,true])for(const frames of [1,3])for(const at of [0.3,0.5])
it(`fractional opposite endpoint after ${frames} refused frames stays automatic (mirror=${mirror}, at=${at})`,()=>{
 const f=data(mirror);let before=f.before,current=f.blocked;
 before.geometry.labelAnchors[id].at=at;current.geometry.labelAnchors[id].at=at;
 for(let frame=0;frame<frames;frame++) {
  if(frame) {current=structuredClone(before);moveTarget(current,645+frame,361.7+frame*0.5,0.413);}
  expect(worldPoints(arrow(current)).slice(1,-1)).toEqual(worldPoints(arrow(before)).slice(1,-1));
  const result=reconcilePresentation(f.input,before,current,{restoreBoundEndpoints:true});
  expect(result.status,JSON.stringify(result.diagnostics)).toBe('refused');
  expect(result.patches).toEqual([]);expect(result.geometry).toEqual(current.geometry);
  expect(result.retainedAutoRoutes?.[id]).toEqual(interior(arrow(current)));
  before=apply(current,result);
 }
 current=structuredClone(before);moveTarget(current,829.4944591081489,421.0020590253946);
 const result=reconcilePresentation(f.input,before,current,{restoreBoundEndpoints:true});
 expect(result.status,JSON.stringify(result.diagnostics)).toBe('repaired');
 const settled=apply(current,result),a=arrow(settled),points=worldPoints(a);
 expect(settled.geometry.autoRoutes[id]).toEqual(interior(a));
 expect(points.length).toBeLessThanOrEqual(6);
 const direction=mirror?-1:1;
 expect(points.slice(1).every((p,i)=>direction*(p[0]-points[i][0])>=-1e-6)).toBe(true);
 expect(measureRoute(a).length).toBeLessThanOrEqual(708);
 expect(settled.geometry.labelAnchors[id].at).toBe(0.4);
 const inspected=inspectPresentation(f.input,settled);
 expect(inspected.valid,JSON.stringify(inspected.diagnostics)).toBe(true);
});

for(const count of [1,4])it(`a translated manual bend with ${count} interior points survives the native sequence`,()=>{
 const f=data(),a=arrow(f.before),points=worldPoints(a);
 const authored=points.slice(1,1+count).map(p=>[p[0],p[1]-20]);
 setPoints(a,[points[0],...authored,points.at(-1)!]);
 // One-point bends must not be mistaken for a translated automatic point.
 f.before.geometry.autoRoutes[id]=authored.map(p=>[p[0]-a.x-10,p[1]-a.y]);
 let before=apply(f.before,reconcilePresentation(f.input,f.before,f.before));
 let current=structuredClone(before);moveTarget(current,645,361.7,0.91914503001806);
 for(let frame=0;frame<3;frame++) {
  const result=reconcilePresentation(f.input,before,current,{restoreBoundEndpoints:true});
  expect(result.retainedAutoRoutes).toBeUndefined();
  expect(result.geometry.autoRoutes[id]).toEqual(f.before.geometry.autoRoutes[id]);
  expect(result.geometry.autoRoutes[id]).not.toEqual(interior(arrow(apply(current,result))));
  before=apply(current,result);current=structuredClone(before);moveTarget(current,646+frame,362.2+frame*0.5,0.413);
 }
 moveTarget(current,829.4944591081489,421.0020590253946);
 const result=reconcilePresentation(f.input,before,current),settled=apply(current,result);
 expect(result.status,JSON.stringify(result.diagnostics)).not.toBe('refused');
 expect(settled.geometry.autoRoutes[id]).toEqual(f.before.geometry.autoRoutes[id]);
 expect(settled.geometry.autoRoutes[id]).not.toEqual(interior(arrow(settled)));
 for(const point of count===1?authored:authored.slice(1,-1))expect(worldPoints(arrow(settled))).toContainEqual(point);
});

it('editing an automatic interior point without a card move makes the next native sequence manual',()=>{
 const f=data(),edited=structuredClone(f.before),a=arrow(edited);
 a.points[2][1]-=20;
 const result=reconcilePresentation(f.input,f.before,edited);
 const before=apply(edited,result),current=structuredClone(before);
 moveTarget(current,645,361.7,0.91914503001806);
 const refused=reconcilePresentation(f.input,before,current);
 expect(refused.retainedAutoRoutes).toBeUndefined();
 expect(refused.geometry.autoRoutes[id]).not.toEqual(interior(arrow(apply(current,refused))));
 expect(refused.geometry.autoRoutes[id]).toEqual(f.before.geometry.autoRoutes[id]);
});

for(const count of [1,3])it(`manual neighbor with ${count} interior points stays manual through three actual refusals`,()=>{
 const f=data(),manualId='lm:edge:log:arrow';
 const manual=(s:any)=>s.elements.find((e:any)=>e.id===manualId);
 const p=worldPoints(manual(f.before)),authored=count===1?[[632,420]]:[[632,380],[620,420],[632,480]];
 for(const s of [f.before,f.blocked]) {
  setPoints(manual(s),[p[0],...authored,p.at(-1)!]);
  s.geometry.autoRoutes[manualId]=authored.map(point=>[point[0]-p[0][0]-10,point[1]-p[0][1]]);
 }
 let before=f.before,current=f.blocked;
 for(let frame=0;frame<3;frame++) {
  if(frame){current=structuredClone(before);moveTarget(current,645+frame,361.7+frame*0.5,0.413);}
  const result=reconcilePresentation(f.input,before,current);
  expect(result.status,JSON.stringify(result.diagnostics)).toBe('refused');
  expect(result.retainedAutoRoutes?.[manualId]).toBeUndefined();
  expect(result.patches).toEqual([]);before=apply(current,result);
 }
 current=structuredClone(before);moveTarget(current,829.4944591081489,421.0020590253946);
 const result=reconcilePresentation(f.input,before,current),settled=apply(current,result);
 expect(result.status,JSON.stringify(result.diagnostics)).not.toBe('refused');
 expect(settled.geometry.autoRoutes[manualId]).toEqual(f.before.geometry.autoRoutes[manualId]);
 expect(worldPoints(manual(settled))).toEqual([p[0],...authored,p.at(-1)!]);
});

it('a common translation retains automatic provenance before the next card move',()=>{
 const f=data(),before=f.before;
 const parts=new Map(before.geometry.parts.map((part:any)=>[part.elementId,part]));
 for(const e of before.elements)if(['node','edge'].includes((parts.get(e.id) as any)?.kind)){e.x+=50;e.y+=20;}
 const current=structuredClone(before);moveTarget(current,879.4944591081489,441.0020590253946);
 const result=reconcilePresentation(f.input,before,current),settled=apply(current,result);
 expect(result.status,JSON.stringify(result.diagnostics)).not.toBe('refused');
 expect(settled.geometry.autoRoutes[id]).toEqual(interior(arrow(settled)));
 expect(arrow(settled).points.length).toBeLessThanOrEqual(6);
});
