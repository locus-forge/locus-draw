import {beforeAll,it,expect} from 'vitest';
import {toDrawing} from '../../src/source/index.js';
import {buildScene} from '../../src/scene/index.js';
import {createLayoutRuntime} from '../../src/graph-layout/engines-node.js';
import {inspectPresentation,reconcilePresentation} from '../../src/geometry/index.js';
import {canonicalAutoAreaGeometries} from '../../src/presentation/areas.js';
import {snapshot,moveNode,apply} from './helpers.js';
let runtime:any;
beforeAll(async()=>{runtime=await createLayoutRuntime();});
const source=(direction='TB',rich=true):any=>({schemaVersion:1,id:'portable-area',title:'Portable area',question:'Are the saved frames retained?',profile:'c4-reference-v1',
 nodes:[{id:'a',label:'A'},{id:'b',label:'B'}],relations:[{id:'ab',from:'a',to:'b',label:'calls'}],
 areas:[{id:'core',title:rich?'A long area title that wraps over several lines at the solved width':'Core',nodes:['a','b'],...(rich?{subtitle:'A subtitle',notes:[{id:'n',text:'Area copy'}]}:{})}],
 layout:{mode:'auto', routing: "orthogonal",direction,hints:[{node:'b',below:'a'}]},page:{legend:false,notes:rich?[{id:'area-note',text:'Header note',area:'core'},{id:'below',text:'Attached below A',below:'a',area:'core'}]:[]}});
const shape=(current:any)=>current.elements.find((e:any)=>e.id.endsWith(':core:shape'));
it.each(['TB','LR'])('uses final graph frames in the scene and cold inspection without engines in %s',direction=>{
 const input=toDrawing(source(direction));const build=buildScene(input,{runtime});const current=snapshot(build);
 const {x,y,width,height}=build.layout.areas.get('core')!;
 expect(shape(current)).toMatchObject({x,y,width,height});
 expect(inspectPresentation(input,JSON.parse(JSON.stringify(current))).valid).toBe(true);
 const moved=structuredClone(current);moveNode(moved,'b',16,8);
 const result=reconcilePresentation(input,current,moved);expect(result.status).not.toBe('refused');
 const saved=apply(moved,result);expect(inspectPresentation(input,saved).valid).toBe(true);
 expect(shape(saved)).toEqual(shape(current));
});
it('accepts legacy model-derived TB dimensions without relocating any part',()=>{
 const input=toDrawing(source('TB',false));const current=snapshot(buildScene(input,{runtime}));
 const old=canonicalAutoAreaGeometries({...input,presentationProfile:input.profile}).get('core')!;
 const frame=shape(current);Object.assign(frame,{width:old.width,height:old.height});
 Object.assign(current.geometry.groupGeometry[frame.id],{width:frame.width,height:frame.height});
 const title=current.elements.find((e:any)=>e.id.endsWith(':core:title'))!;
 title.width=frame.width-48;current.geometry.groupGeometry[title.id].width=title.width;
 const before=structuredClone(current);
 expect(inspectPresentation(input,current).valid).toBe(true);expect(current).toEqual(before);
});
it('retains translated area groups but rejects isolated resize, title inset, text, role and style changes',()=>{
 const input=toDrawing(source());const current=snapshot(buildScene(input,{runtime}));
 const moved=structuredClone(current),group=shape(moved).groupIds[0];
 for(const element of moved.elements)if(element.groupIds?.includes(group)){element.x-=20;element.y-=8;}
 expect(inspectPresentation(input,moved,{baseline:current}).valid).toBe(true);
 const colliding=structuredClone(current);
 const title=colliding.elements.find((e:any)=>e.id.endsWith(':core:title'))!;
 const node=colliding.elements.find((e:any)=>e.id==='lm:node:a:shape')!;
 const dx=node.x-title.x,dy=node.y-title.y;
 for(const element of colliding.elements)if(element.groupIds?.includes(group)){element.x+=dx;element.y+=dy;}
 expect(inspectPresentation(input,colliding,{baseline:current}).diagnostics.some((d:any)=>d.code==='PAGE_GRAPH_COLLISION')).toBe(true);
 for(const mutate of [
  (s:any)=>{shape(s).width+=30;},
  (s:any)=>{s.elements.find((e:any)=>e.id.endsWith(':core:title')).x+=8;},
  (s:any)=>{s.elements.find((e:any)=>e.id.endsWith(':core:title')).originalText='Changed';},
  (s:any)=>{shape(s).strokeColor='#ff0000';},
  (s:any)=>{s.geometry.parts.find((p:any)=>p.role==='area-title').role='area-subtitle';},
 ]){const changed=structuredClone(current);mutate(changed);expect(inspectPresentation(input,changed,{baseline:current}).valid).toBe(false);expect(inspectPresentation(input,changed).valid).toBe(false);}
});
it('rejects tiny or narrow forged frames despite a consistent cached catalog',()=>{
 const input=toDrawing(source());const current=snapshot(buildScene(input,{runtime}));
 for(const width of [40,207]){
  const changed=structuredClone(current),frame=shape(changed);frame.width=width;frame.height=50;
  Object.assign(changed.geometry.groupGeometry[frame.id],{width,height:50});
  expect(inspectPresentation(input,changed).valid).toBe(false);
 }
});
