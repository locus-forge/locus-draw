import {it, expect, beforeAll} from 'vitest';
import {createLayoutRuntime} from '../../src/graph-layout/engines-node.js';
let runtime: Awaited<ReturnType<typeof createLayoutRuntime>>;
beforeAll(async()=>{runtime=await createLayoutRuntime();});
import {toDrawing} from '../../src/source/index.js';
import {buildScene} from '../../src/scene/index.js';
import {reconcilePresentation, inspectPresentation} from '../../src/geometry/index.js';
import {snapshot, apply, moveNode, worldPoints} from './helpers.js';
import type {DiagramSource} from '../../src/source/types.js';

const source: DiagramSource = {schemaVersion:1,id:'parcel-history',title:'Parcel exchange',question:'Which parcel returns?',profile:'c4-reference-v1',
 nodes:[{id:'sender',label:'Orders',technology:'OrderService',body:'Accepts requests and tracks their status.'},
  {id:'receiver',label:'Warehouse',technology:'StockAdapter',body:'Reserves stock and confirms shipment.'}],
 relations:[{id:'outbound',from:'sender',to:'receiver',label:'snapshot; authorized request'},
  {id:'inbound',from:'receiver',to:'sender',label:'events and acknowledgments'}],
 layout:{mode:'grid',routing:'orthogonal',cells:{sender:[0,0],receiver:[0,1]},gap:[128,96]},page:{legend:false}};
const arrows = (scene:any) => scene.elements.filter((e:any)=>e.type==='arrow' && scene.geometry.autoRoutes[e.id]);
const routes = (scene:any) => arrows(scene).map((e:any)=>[e.id,e.x,e.y,e.points,scene.geometry.autoRoutes[e.id],scene.geometry.labelAnchors[e.id]]);
function nativeMove(scene:any, dx:number, dy=0) {
 const current=structuredClone(scene);moveNode(current,'receiver',dx,dy);
 for(const e of arrows(current)) {
  const points=worldPoints(e);
  if(e.startBinding.elementId==='lm:node:receiver:shape') {points[0][0]+=dx;points[0][1]+=dy;}
  if(e.endBinding.elementId==='lm:node:receiver:shape') {points.at(-1)![0]+=dx;points.at(-1)![1]+=dy;}
  e.x=points[0][0];e.y=points[0][1];e.points=points.map(p=>[p[0]-e.x,p[1]-e.y]);
  e.width=Math.max(...points.map(p=>p[0]))-Math.min(...points.map(p=>p[0]));
  e.height=Math.max(...points.map(p=>p[1]))-Math.min(...points.map(p=>p[1]));
 }
 return current;
}

it('repairs a retraced incoming route after a multistep native card move',()=>{
 const input=toDrawing(source);
 let before=snapshot(buildScene(input,{runtime}));
 for(const [dx,dy] of [...Array.from({length:6},()=>[36,12]),...Array.from({length:6},()=>[-272/6,160/6]),...Array.from({length:6},()=>[0,-160/6])]) {
  const current=nativeMove(before,dx,dy);
  const result=reconcilePresentation(input,before,current,{gestureActive:true});
  expect(result.status,JSON.stringify(result.diagnostics)).not.toBe('refused');
  before=apply(current,result);
  for(const arrow of arrows(before)) {
   const points=worldPoints(arrow);
   for(let i=1;i<points.length;i++) {
    const a=points[i-1],b=points[i];
    expect(Math.hypot(b[0]-a[0],b[1]-a[1])).toBeGreaterThan(0.01);
    if(i<points.length-1) {
     const c=points[i+1];
     const cross=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);
     const dot=(b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]);
     expect(Math.abs(cross)<0.01 && dot<0).toBe(false);
    }
   }
  }
 }
 expect(inspectPresentation(input,before).valid).toBe(true);
});

it.each(['orthogonal','curved'] as const)('restores exact %s routes from the native Undo input without restored metadata', shape=>{
 const input=toDrawing({...source,layout:{...source.layout,routing:shape}}),routeHistory=new Map<string,string>();
 const repair=(before:any,current:any)=>{
  const result=reconcilePresentation(input,before,current,{routeHistory});
  expect(result.status,JSON.stringify(result.diagnostics)).not.toBe('refused');
  const scene=apply(current,result),checked=inspectPresentation(input,scene);expect(checked.valid,JSON.stringify(checked.diagnostics)).toBe(true);return scene;
 };
 let before=snapshot(buildScene(input,{runtime}));
 for(let i=0;i<8;i++)before=repair(before,nativeMove(before,27,9));
 const saved=structuredClone(before);
 for(let i=0;i<8;i++)before=repair(before,nativeMove(before,-34));
 const dragged=structuredClone(before),undoInput=nativeMove(dragged,272);
 expect(undoInput.geometry).toEqual(dragged.geometry);
 const undone=repair(dragged,undoInput);expect(routes(undone)).toEqual(routes(saved));
 const redone=repair(undone,nativeMove(undone,-272));expect(routes(redone)).toEqual(routes(dragged));
 expect(routeHistory.size).toBeGreaterThan(0);
 expect(JSON.stringify(redone)).not.toContain('routeHistory');
});

// Excalidraw's history restores the target route, then redrawBoundArrows re-binds its ends:
// interior world points stay, the local origin shifts, and autoRoute goes stale against points.
function historyFrame(target:any, shifted:string[], [dx,dy]=[.9,6]) {
 const current=structuredClone(target);
 for(const e of arrows(current).filter((e:any)=>shifted.includes(e.id))) {
  const points=worldPoints(e);
  points[0]=[points[0][0]-dx,points[0][1]-dy];points[points.length-1]=[points.at(-1)![0]+dx,points.at(-1)![1]+dy];
  e.x=points[0][0];e.y=points[0][1];e.points=points.map(p=>[p[0]-e.x,p[1]-e.y]);
  e.width=Math.max(...points.map(p=>p[0]))-Math.min(...points.map(p=>p[0]));
  e.height=Math.max(...points.map(p=>p[1]))-Math.min(...points.map(p=>p[1]));
 }
 return current;
}
// Only an interior that differs from the prior frame escapes retainDiagramRouteProvenance.
const stale=(before:any,current:any)=>arrows(current).filter((e:any)=>{
 const route=current.geometry.autoRoutes[e.id],interior=e.points.slice(1,-1);
 const prior=worldPoints(arrows(before).find((old:any)=>old.id===e.id)).slice(1,-1);
 return interior.some((p:number[],i:number)=>p.some((v,axis)=>Math.abs(v-e.points[0][axis]-route[i][axis])>.25))
  && JSON.stringify(prior)!==JSON.stringify(worldPoints(e).slice(1,-1));
}).length;
class CountingHistory extends Map<string,string> {
 hits=0;
 get(key:string){const value=super.get(key);if(value!==undefined)this.hits++;return value;}
}
function twoLayouts(routeHistory:Map<string,string>,dx:number,dy:number) {
 const input=toDrawing(source);
 const repair=(before:any,current:any,gestureActive=false)=>{
  const result=reconcilePresentation(input,before,current,{routeHistory,gestureActive});
  expect(result.status,JSON.stringify(result.diagnostics)).not.toBe('refused');
  const scene=apply(current,result),checked=inspectPresentation(input,scene);expect(checked.valid,JSON.stringify(checked.diagnostics)).toBe(true);return scene;
 };
 let before=snapshot(buildScene(input,{runtime}));
 for(let i=0;i<8;i++)before=repair(before,nativeMove(before,27,9),true);
 before=repair(before,structuredClone(before));
 const saved=structuredClone(before);
 for(let i=0;i<8;i++)before=repair(before,nativeMove(before,dx/8,dy/8),true);
 before=repair(before,structuredClone(before));
 return {input,repair,saved,dragged:before};
}

it.each([[-300,-100,1,2],[-272,0,0,1]])('recalls the exact pair from native history frames after moving by %d,%d',(dx,dy,undoStale,redoStale)=>{
 const routeHistory=new CountingHistory(),{repair,saved,dragged}=twoLayouts(routeHistory,dx,dy);
 const ids=(scene:any)=>arrows(scene).map((e:any)=>e.id);
 const undoInput=historyFrame(saved,ids(saved));
 expect(stale(dragged,undoInput)).toBe(undoStale);
 routeHistory.hits=0;
 const undone=repair(dragged,undoInput);
 expect(routeHistory.hits).toBeGreaterThan(0);
 expect(routes(undone)).toEqual(routes(saved));
 const redoInput=historyFrame(dragged,ids(dragged));
 expect(stale(undone,redoInput)).toBe(redoStale);
 routeHistory.hits=0;
 const redone=repair(undone,redoInput);
 expect(routeHistory.hits).toBeGreaterThan(0);
 expect(routes(redone)).toEqual(routes(dragged));
 expect(JSON.stringify(redone)).not.toContain('routeHistory');
});

it('keeps a hand bend through a card move and a native Undo',()=>{
 const routeHistory=new CountingHistory(),{repair,saved}=twoLayouts(routeHistory,-272,0);
 const bent=structuredClone(saved),hand=arrows(bent).find((e:any)=>e.points.length>2);
 hand.points[1][1]+=40;
 const manual=repair(saved,bent),interior=(scene:any)=>worldPoints(arrows(scene).find((e:any)=>e.id===hand.id)).slice(1,-1);
 expect(interior(manual)).toEqual(worldPoints(hand).slice(1,-1));
 const moved=repair(manual,nativeMove(manual,120));
 expect(interior(moved)).toContainEqual(interior(manual)[0]);
 // Native ends stay on the card edge; the ordinary manual repair may add a corridor at a moved end.
 const undone=repair(moved,historyFrame(manual,[hand.id],[6,0]));
 expect(interior(undone)).toContainEqual(interior(manual)[0]);
});

it.each([[0,true],[40,false]])('applies a remembered route only when the frame interior matches it, offset %d',(offset,applied)=>{
 const routeHistory=new Map<string,string>(),{input,saved,dragged}=twoLayouts(routeHistory,-300,-100);
 // Validation ignores autoRoute, so this marker shows whether memory or a repair produced the route.
 const marker=[[1,1]];
 for(const [key,value] of routeHistory)routeHistory.set(key,JSON.stringify(JSON.parse(value).map(([id,route]:any)=>[id,{...route,autoRoute:marker}])));
 const undoInput=historyFrame(saved,arrows(saved).map((e:any)=>e.id)),hand=arrows(undoInput).find((e:any)=>e.points.length>2);
 hand.points[1][1]+=offset;
 const undone=apply(undoInput,reconcilePresentation(input,dragged,undoInput,{routeHistory}));
 expect(JSON.stringify(undone.geometry.autoRoutes[hand.id])===JSON.stringify(marker)).toBe(applied);
});

it('bounds the session while retaining the most recent layout',()=>{
 const input=toDrawing(source),routeHistory=new Map<string,string>();
 let before=snapshot(buildScene(input,{runtime})),prior=before;
 for(let i=0;i<36;i++) {
  prior=before;
  const current=nativeMove(before,4);
  before=apply(current,reconcilePresentation(input,before,current,{routeHistory}));
 }
 expect(routeHistory.size).toBeLessThanOrEqual(32);
 expect([...routeHistory].reduce((size,[key,value])=>size+key.length+value.length,0)).toBeLessThanOrEqual(1024*1024);
 const current=nativeMove(before,-4),result=reconcilePresentation(input,before,current,{routeHistory});
 expect(routes(apply(current,result))).toEqual(routes(prior));
});

it('rejects an obstructed remembered set and uses the ordinary repair',()=>{
 const input=toDrawing(source),routeHistory=new Map<string,string>(),before=snapshot(buildScene(input,{runtime}));
 const current=nativeMove(before,80),moved=apply(current,reconcilePresentation(input,before,current,{routeHistory}));
 const [key,value]=[...routeHistory][0],remembered=JSON.parse(value);
 remembered[0][1].x+=1000;
 routeHistory.set(key,JSON.stringify(remembered));
 const undo=nativeMove(moved,-80),result=reconcilePresentation(input,moved,undo,{routeHistory});
 expect(result.status,JSON.stringify(result.diagnostics)).not.toBe('refused');
 const repaired=apply(undo,result);
 expect(arrows(repaired)[0].x).not.toBe(remembered[0][1].x);
 expect(inspectPresentation(input,repaired).valid).toBe(true);
});

it('retains the start of one gesture longer than the memory capacity',()=>{
 const input=toDrawing(source),routeHistory=new Map<string,string>(),initial=snapshot(buildScene(input,{runtime}));
 // Selection callbacks may arrive before the first actual movement.
 reconcilePresentation(input,initial,structuredClone(initial),{routeHistory,gestureActive:true});
 let before=initial;
 for(let i=0;i<80;i++) {
  const current=nativeMove(before,4);
  const result=reconcilePresentation(input,before,current,{routeHistory,gestureActive:true});
  expect(result.status,JSON.stringify(result.diagnostics)).not.toBe('refused');
  before=apply(current,result);
 }
 expect(routeHistory.size).toBe(1);
 // Release callbacks also have no card displacement.
 reconcilePresentation(input,before,structuredClone(before),{routeHistory,gestureActive:false});
 const current=nativeMove(before,-320),result=reconcilePresentation(input,before,current,{routeHistory});
 expect(routes(apply(current,result))).toEqual(routes(initial));
});
