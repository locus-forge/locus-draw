import {beforeAll,it,expect} from 'vitest';
import {createLayoutRuntime} from '../../src/graph-layout/engines-node.js';
import {layoutGraph,AutoLayoutError} from '../../src/graph-layout/pipeline.js';
import type {GraphLayoutRequest,LayoutRuntime} from '../../src/graph-layout/index.js';
import {createWorkBudget} from '../../src/limits.js';
import {layoutGraphWithBudget} from '../../src/graph-layout/pipeline.js';
import {compileConstraintsWithBudget} from '../../src/graph-layout/constraints.js';
import {projectScreenPlacement} from '../../src/graph-layout/placement.js';
import {placeRouteLabels} from '../../src/graph-layout/labels.js';
let runtime:LayoutRuntime;
beforeAll(async()=>{runtime=await createLayoutRuntime();});
export const request=(overrides:Partial<GraphLayoutRequest>={}):GraphLayoutRequest=>({
 nodes:['a','b','c'].map((id,i)=>({id,width:120+i*40,height:72+i*16,shape:'rectangle'})),edges:[],direction:'LR',
 constraints:[{type:'order',axis:'x',node:'b',other:'a',index:0},{type:'order',axis:'x',node:'c',other:'a',index:1},{type:'order',axis:'y',node:'c',other:'b',index:2}],
 profile:{placement:'screen',gapX:48,gapY:64,baseNodeGap:null,wideLabelCorridors:false,alignAdjacentRows:false,preferContentLabels:true,routeNudge:64},
 labelTypography:{fontSize:14,lineHeight:1.25,paddingX:12,paddingY:6},fit:{viewport:{width:1600,height:1000},minZoom:.1,maxZoom:30,paddingFraction:.94,maxSideDrop:.25},...overrides});
it('places a fork in screen coordinates and retains edge identity',()=>{
 const input=request({edges:[{id:'ab',from:'a',to:'b',label:'go'}]});
 const layout=layoutGraph(input,{runtime});const a=layout.boxes.get('a')!,b=layout.boxes.get('b')!,c=layout.boxes.get('c')!;
 expect(b.x).toBeGreaterThanOrEqual(a.x+a.width+48);expect(c.x).toBeGreaterThanOrEqual(a.x+a.width+48);
 expect(c.y).toBeGreaterThanOrEqual(b.y+b.height+64);expect(layout.edgeRoutes.get('ab')!.edge).toBe(input.edges[0]);
 expect(layout.diagnostics.some(d=>d.code==='LAYOUT_DIRECTION_IGNORED')).toBe(false);
});
it('keeps an unconstrained successor flowing right after a hard LR row',()=>{
 const input=request({constraints:[{type:'row',ids:['a','b'],index:0}],
  edges:[{id:'ab',from:'a',to:'b',label:''},{id:'bc',from:'b',to:'c',label:''}]});
 const result=layoutGraph(input,{runtime});
 expect(result.boxes.get('c')!.x).toBeGreaterThan(result.boxes.get('b')!.x+result.boxes.get('b')!.width);
});
it.each(['TB','LR'] as const)('keeps hard rows and columns with unequal dimensions in %s',direction=>{
 for(const type of ['row','column'] as const){
  const result=layoutGraph(request({direction,constraints:[{type,ids:['a','b','c'],index:3}]}),{runtime});
  const boxes=['a','b','c'].map(id=>result.boxes.get(id)!);
  for(let i=1;i<boxes.length;i++){
   if(type==='row'){expect(boxes[i].y+boxes[i].height/2).toBeCloseTo(boxes[0].y+boxes[0].height/2);expect(boxes[i].x).toBeGreaterThanOrEqual(boxes[i-1].x+boxes[i-1].width);}
   else{expect(boxes[i].x+boxes[i].width/2).toBeCloseTo(boxes[0].x+boxes[0].width/2);expect(boxes[i].y).toBeGreaterThanOrEqual(boxes[i-1].y+boxes[i-1].height);}
  }
 }
});
it('complete positions and routes bypass both engines; partial pins remain exact and warn',()=>{
 const automatic=layoutGraph(request(),{runtime});const positions=Object.fromEntries([...automatic.boxes].map(([id,box])=>[id,{x:box.x,y:box.y}]));
 positions.b={x:-500,y:-500};
 const forbidden={get graphviz(){throw Error('forbidden');},get Avoid(){throw Error('forbidden');}};
 expect(layoutGraph(request({positions}),{runtime:forbidden as any}).boxes.get('b')!.x).toBe(-500);
 const partial=layoutGraph(request({positions:{b:positions.b}}),{runtime});expect(partial.boxes.get('b')!.x).toBe(-500);
 expect(partial.diagnostics.some(d=>d.code==='PLACEMENT_HINT_UNMET'&&d.severity==='warning')).toBe(true);
});
it('invalid geometry and duplicate membership refuse before engines',()=>{
 const bad=request({areas:[{id:'one',title:'One',nodeIds:['a'],typography:{fontSize:18,lineHeight:1.25}},{id:'two',title:'Two',nodeIds:['a'],typography:{fontSize:18,lineHeight:1.25}}]});
 expect(()=>layoutGraph(bad)).toThrow(AutoLayoutError);
 try{layoutGraph(bad);}catch(error:any){expect(error.code).toBe('INVALID_LAYOUT_REQUEST');expect(error.diagnostics[0].path).toBe('/areas/1/nodeIds');}
 for(const change of [{nodes:[{...bad.nodes[0],placementInsets:{top:-1,left:0,right:0,bottom:0}}]}, {edges:[{id:'ab',from:'a',to:'b',label:'x',labelSize:{width:NaN,height:10}}]}]) expect(()=>layoutGraph(request(change as any))).toThrow(AutoLayoutError);
});
it('a shared tiny budget refuses before the engine and keeps its resource type',()=>{
 const budget=createWorkBudget();budget.charge('comparisons',7_999_999,'/test');
 expect(()=>layoutGraphWithBudget(request(),{runtime,budget})).toThrowError(expect.objectContaining({code:'LAYOUT_RESOURCE_LIMIT'}));
});
it('propagates the remaining budget failure on the single label-reserve retry',()=>{
 const budget=createWorkBudget();let passes=0;
 const input=request({nodes:[{id:'a',width:120,height:80,shape:'rectangle'}],constraints:[],
  edges:[{id:'loop',from:'a',to:'a',label:'No slot',labelSize:{width:1000,height:1000}}],
  routes:{loop:{sourceSide:'right',targetSide:'bottom'}},
  areas:[{id:'area',nodeIds:['a'],title:'Area',typography:{fontSize:18,lineHeight:1.25}}]});
 let completedPasses=0;
 const unresolved=layoutGraph(input,{runtime,measureAreaHeader:()=>{completedPasses++;return 64;}});
 expect(completedPasses).toBe(2);
 expect(unresolved.diagnostics.some(d=>d.code==='LABEL_NO_SLOT'&&d.edgeId==='loop')).toBe(true);
 expect(()=>layoutGraphWithBudget(input,{runtime,budget,measureAreaHeader:(_id,_width,shared)=>{
  expect(shared).toBe(budget);passes++;
  shared!.charge('comparisons',passes===1?6_000_000:3_000_000,'/test/retry');
  return 64;
 }})).toThrowError(expect.objectContaining({code:'LAYOUT_RESOURCE_LIMIT',diagnostics:[expect.objectContaining({path:'/test/retry'})]}));
 expect(passes).toBe(2);
});
it('reserves usable label slots on both sides of a foreign line through the corridor',()=>{
 const input=request({nodes:['a','b'].map(id=>({id,width:120,height:80,shape:'rectangle'})),
  direction:'TB',constraints:[{type:'order',axis:'y',other:'a',node:'b',index:0}],
  edges:[{id:'ab',from:'a',to:'b',label:'calls',labelSize:{width:40,height:40}}]});
 const budget=createWorkBudget(),constraints=compileConstraintsWithBudget(['a','b'],input.constraints,budget,true);
 const initial=()=>new Map([['a',{x:0,y:0,width:120,height:80}],['b',{x:0,y:300,width:120,height:80}]]);
 const first=initial(),packed=projectScreenPlacement(input,first,constraints,budget,{});
 const crossing=190;
 const labels=(boxes:typeof first,blocked?:'above'|'below')=>{
  const a=boxes.get('a')!,b=boxes.get('b')!;
  const obstacles=new Map(boxes);
  if(blocked) obstacles.set('blocker',{x:-40,width:200,y:blocked==='above'?a.y+a.height:crossing,
   height:blocked==='above'?crossing-a.y-a.height:b.y-crossing});
  return placeRouteLabels(obstacles,new Map([
   ['ab',{edge:input.edges[0],points:[[60,a.y+a.height],[60,b.y]] as [number,number][]}],
   ['foreign',{edge:{id:'foreign',from:'left',to:'right',label:''},points:[[-200,crossing],[400,crossing]] as [number,number][]}],
  ]),new Map([['ab',{width:40,height:40}],['foreign',{width:0,height:0}]]));
 };
 expect(labels(first).diagnostics.some(d=>d.edgeId==='ab'&&d.code==='LABEL_NO_SLOT')).toBe(true);
 const repaired=initial();projectScreenPlacement(input,repaired,constraints,budget,{},new Set(['ab']),packed.splits);
 for(const blocked of ['above','below'] as const){
  const result=labels(repaired,blocked),slot=result.centers.get('ab')!;
  expect(result.diagnostics.some(d=>d.edgeId==='ab')).toBe(false);
  expect(blocked==='above'?slot.box.top>=crossing:slot.box.bottom<=crossing).toBe(true);
 }
});
