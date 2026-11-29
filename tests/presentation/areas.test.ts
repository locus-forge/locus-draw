import {beforeAll,it,expect} from 'vitest';
import {createLayoutRuntime} from '../../src/graph-layout/engines-node.js';
import {layoutGraph} from '../../src/graph-layout/pipeline.js';
import type {GraphLayoutRequest,LayoutRuntime} from '../../src/graph-layout/index.js';
let runtime:LayoutRuntime;
beforeAll(async()=>{runtime=await createLayoutRuntime();});
const area=(id:string,nodeIds:string[],parentId?:string)=>({id,nodeIds,parentId,title:`Header ${id}`,typography:{fontSize:18,lineHeight:1.25},frame:{minWidth:208,left:24,right:24,bottom:24}});
const request=(overrides:Partial<GraphLayoutRequest>={}):GraphLayoutRequest=>({
 nodes:['a','b','c','d','out'].map(id=>({id,width:160,height:80,shape:'rectangle'})),edges:[],direction:'LR',
 constraints:[{type:'row',ids:['a','c'],index:0},{type:'order',axis:'y',other:'a',node:'b',index:1}],
 areas:[area('first',['b']),area('nested',['a'],'first'),area('second',['c','d'])],
 profile:{placement:'screen',gapX:48,gapY:64,baseNodeGap:null,wideLabelCorridors:false,alignAdjacentRows:false,preferContentLabels:true,routeNudge:64},
 labelTypography:{fontSize:14,lineHeight:1.25,paddingX:12,paddingY:6},fit:{viewport:{width:1600,height:1000},minZoom:.1,maxZoom:30,paddingFraction:.94,maxSideDrop:.25},...overrides});
const contains=(outer:any,inner:any)=>inner.x>=outer.x-1e-6&&inner.y>=outer.y-1e-6&&inner.x+inner.width<=outer.x+outer.width+1e-6&&inner.y+inner.height<=outer.y+outer.height+1e-6;
const disjoint=(a:any,b:any)=>a.x+a.width<=b.x||b.x+b.width<=a.x||a.y+a.height<=b.y||b.y+b.height<=a.y;
it.each(['TB','LR'] as const)('packs sibling areas as blocks with a nested child, exterior node and cross-area row in %s',direction=>{
 const input=request({direction});const result=layoutGraph(input,{runtime,measureAreaHeader:()=>64});
 for(const a of input.areas!){const box=result.areas.get(a.id)!;for(const id of a.nodeIds)expect(contains(box,result.boxes.get(id))).toBe(true);if(a.parentId)expect(contains(result.areas.get(a.parentId),box)).toBe(true);}
 expect(disjoint(result.areas.get('first'),result.areas.get('second'))).toBe(true);
 for(const box of result.areas.values())expect(disjoint(box,result.boxes.get('out'))).toBe(true);
 const a=result.boxes.get('a')!,c=result.boxes.get('c')!;expect(a.y+a.height/2).toBeCloseTo(c.y+c.height/2);
});
it('measures the header at final width and reserves a below-note without changing the routing box',()=>{
 const widths:number[]=[];const input=request({nodes:[{id:'a',width:240,height:80,shape:'rectangle',placementInsets:{left:0,right:0,top:0,bottom:90}}],constraints:[],areas:[area('first',['a'])]});
 const result=layoutGraph(input,{runtime,measureAreaHeader:(_id,width)=>{widths.push(width);return 142;}});
 const box=result.areas.get('first')!,node=result.boxes.get('a')!;
 expect(widths).toEqual([box.width]);expect(node.height).toBe(80);
 expect(node.y-box.y).toBeGreaterThanOrEqual(142);expect(box.y+box.height-node.y-node.height).toBeGreaterThanOrEqual(90+24);
});
it.each([
 [area('first',['a']),area('other',['a'])],
 [area('first',['a'],'missing')],
 [area('first',['a'],'other'),area('other',['b'],'first')],
 [area('first',[])],
])('rejects malformed forests before Graphviz',areas=>{
 try{layoutGraph(request({areas}),{runtime:{get graphviz(){throw Error('Engine must not run');}} as any});expect.fail();}
 catch(error:any){expect(error.code).toBe('INVALID_LAYOUT_REQUEST');}
});
it('reports containment packing failure separately from a proven author cycle',()=>{
 // Interleaving two area branches in a single row cannot be packed as disjoint blocks.
 const input=request({areas:[area('first',['a','b']),area('second',['c','d'])],constraints:[{type:'row',ids:['a','c','b','d'],index:7}]});
 expect(()=>layoutGraph(input,{runtime})).toThrowError(expect.objectContaining({code:'PLACEMENT_FAILED'}));
});
it('preserves an unknown header callback failure exactly',()=>{
 const error=new Error('measurement failed');expect(()=>layoutGraph(request(),{runtime,measureAreaHeader:()=>{throw error;}})).toThrow(error);
});
