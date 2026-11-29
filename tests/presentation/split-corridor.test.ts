import {it,expect} from 'vitest';
import {buildScene} from '../../src/scene/index.js';
import {toDrawing} from '../../src/source/index.js';
import {createLayoutRuntime} from '../../src/graph-layout/engines-node.js';
import {measureRoute} from '../../src/geometry/index.js';
import type {DiagramSource} from '../../src/source/types.js';

it.each(['orthogonal','curved'] as const)('keeps an automatic %s corridor direct beside a transverse relation',async shape=>{
 const source:DiagramSource={schemaVersion:1,id:'parcel-crossing',title:'Parcel exchange',question:'Which route carries the parcel?',profile:'c4-reference-v1',
  nodes:['sender','receiver','north','south'].map(id=>({id,label:id})),
  relations:[{id:'transfer',from:'sender',to:'receiver',label:'sends parcels',shape,ports:{from:{side:'right'},to:{side:'left'}}},
   {id:'transverse',from:'north',to:'south',shape:'orthogonal',ports:{from:{side:'right'},to:{side:'left'}}}],
  layout:{mode:'auto',direction:'LR',routing:shape,hints:[{row:['sender','receiver']},{column:['north','sender']},{column:['receiver','south']}]},page:{legend:false}};
 const runtime=await createLayoutRuntime(),built=buildScene(toDrawing(source),{runtime});
 const a=built.elements.find(e=>e.id==='lm:edge:transfer:arrow')!,b=built.elements.find(e=>e.id==='lm:edge:transverse:arrow')!;
 const route=measureRoute(a as any);
 expect(route.intersectsPath(measureRoute(b as any))).toBe(true);
 expect(a.points).toHaveLength(2);
 expect(built.diagnostics.filter(d=>d.severity==='error')).toEqual([]);
});
