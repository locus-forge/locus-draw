import {it,expect} from 'vitest';
import {toDrawing} from '../../src/source/index.js';
import {buildScene} from '../../src/scene/index.js';
import {createLayoutRuntime} from '../../src/graph-layout/engines-node.js';
import {inspectPresentation} from '../../src/geometry/index.js';
import {snapshot} from '../geometry/helpers.js';

it('centers new automatic headings on final graph bounds and cold-admits a consistent wider header',async()=>{
 const input=toDrawing({schemaVersion:1,id:'header-width',title:'Parcel exchange',question:'Who receives?',profile:'c4-reference-v1',
  nodes:[{id:'a',label:'A'},{id:'b',label:'B'}],relations:[{id:'ab',from:'a',to:'b'}],layout:{mode:'auto',direction:'LR'},page:{legend:false}});
 const runtime=await createLayoutRuntime(),built=buildScene(input,{runtime}),saved=snapshot(built);
 const title=saved.elements.find(e=>e.id.endsWith(':role:title'))!;
 const boxes=[...built.layout.boxes.values()];
 const left=Math.min(...boxes.map(b=>b.x)),right=Math.max(...boxes.map(b=>b.x+b.width));
 expect(title.x+title.width!/2).toBeCloseTo((left+right)/2);
 const wider=structuredClone(saved);
 for(const part of wider.geometry.parts)if(part.kind==='page'){
  const e=wider.elements.find(e=>e.id===part.elementId)!;
  e.width!+=100;wider.geometry.groupGeometry[e.id].width=e.width!;
 }
 expect(inspectPresentation(input,wider).valid).toBe(true);
 expect(inspectPresentation(input,wider,{baseline:saved}).valid).toBe(false);
 const tooNarrow=structuredClone(saved);
 for(const part of tooNarrow.geometry.parts)if(part.kind==='page'){
  const e=tooNarrow.elements.find(e=>e.id===part.elementId)!;
  e.width=639;tooNarrow.geometry.groupGeometry[e.id].width=639;
 }
 expect(inspectPresentation(input,tooNarrow).valid).toBe(false);
 // The old canonical width is 2 * 264 + 150 = 678; its old left origin remains admissible.
 const legacy=structuredClone(saved),dx=left-title.x;
 for(const part of legacy.geometry.parts)if(part.kind==='page'){
  const e=legacy.elements.find(e=>e.id===part.elementId)!;e.x+=dx;
 }
 const before=structuredClone(legacy);
 expect(title.width).toBe(678);
 expect(inspectPresentation(input,legacy).valid).toBe(true);
 expect(legacy).toEqual(before);
});
