import {it,expect} from 'vitest';
import fixture from '../fixtures/geometry/late-short-pair.json';
import {selectRelationPair} from '../../src/presentation/relationLabels.js';
import {createWorkBudget,pairSearchBudget,PairComparisonLimit,DRAW_RESOURCE_LIMITS} from '../../src/limits.js';
import {measureRoute,curveQuality,curvePairQuality} from '../../src/geometry/index.js';

it('reserves the late short pair after several expensive earlier relations',()=>{
 // Neutral labels preserve per-line widths; the fixture retains only numeric routing geometry.
 const budget=createWorkBudget(),diagnostics:any[]=[];
 const results=fixture.rows.map(row=>selectRelationPair(fixture.model,fixture.model.edges.find(e=>e.id===row.id),row.route,row.points,
  new Map(row.boxes as any),row.occupied,new Map(row.routes as any),row.areaBoundaries,budget as never,{diagnostics}));
 const selected=results.at(-1)!;
 expect(diagnostics.some(d=>d.code==='ROUTE_COMPARISON_LIMIT')).toBe(true);
 expect(measureRoute({x:0,y:0,points:selected.points,angle:0,roughness:0,roundness:null} as any).length).toBeLessThanOrEqual(240);
 expect(selected.label?.noSlot).not.toBe(true);
 const own=measureRoute({x:0,y:0,points:selected.points,angle:0,roughness:0,roundness:null} as any);
 const crossings=fixture.rows.at(-1)!.routes.filter(([id,points])=>id!==fixture.rows.at(-1)!.id
  && own.intersectsPath(measureRoute({x:0,y:0,points,angle:0,roughness:0,roundness:null} as any)));
 expect(crossings.length).toBeLessThanOrEqual(1);
});

it('optional text exhaustion is a comparison limit, with the parent reserve intact',()=>{
 const budget=createWorkBudget();budget.charge('textUnits',DRAW_RESOURCE_LIMITS.textUnits-1,'/test');
 expect(()=>pairSearchBudget(budget).text('two','/test')).toThrow(PairComparisonLimit);
 expect(()=>budget.text('x','/mandatory')).not.toThrow();
});

it('retains a feasible pair with a warning near the aggregate text limit',()=>{
 const edge={id:'parcel',from:'sender',to:'receiver',displayText:'sends'},model={presentationProfile:'c4-reference-v1',edges:[edge],layout:{}};
 const boxes=new Map([['sender',{x:0,y:0,width:100,height:100}],['receiver',{x:300,y:0,width:100,height:100}]]);
 const budget=createWorkBudget(),diagnostics:any[]=[];
 budget.charge('textUnits',DRAW_RESOURCE_LIMITS.textUnits-edge.displayText.length-1,'/test');
 const selected=selectRelationPair(model,edge,{sourceSide:'right',targetSide:'left'},[[100,50],[300,50]],boxes,[],new Map([['crossing',[[200,-100],[200,200]]]]),[],budget as never,{diagnostics});
 expect(selected.label?.noSlot).not.toBe(true);
 expect(diagnostics.some(d=>d.code==='ROUTE_COMPARISON_LIMIT')).toBe(true);
});

it.each([[96,80],[200,140]])('enforces rendered-curve quality with a fixed expected outcome on the grid at gap %i/%i',async(horizontal,vertical)=>{
 const {readFile}=await import('node:fs/promises');
 const {parsePlantumlSource,toDrawing}=await import('../../src/source/index.js');
 const {buildScene}=await import('../../src/scene/index.js');
 const {createLayoutRuntime}=await import('../../src/graph-layout/engines-node.js');
 const text=await readFile(new URL('../fixtures/geometry/curved-grid.puml',import.meta.url),'utf8');
 expect(text).not.toContain('linetype');expect(text).not.toContain('LM_LineShape');
 const {source}=parsePlantumlSource(text.replace('LM_GridGap(96, 80)',`LM_GridGap(${horizontal}, ${vertical})`));
 expect(source.nodes).toHaveLength(12);expect(source.relations).toHaveLength(14);
 expect(source.layout.routing).toBeUndefined();
 expect(toDrawing(source).layout.presentation!.routing).toBe('curved');
 const input=toDrawing(source),runtime=await createLayoutRuntime();
 if(horizontal===96) {
  // The dense case must refuse precisely; a fourteen-arrow proxy is insufficient.
  expect(()=>buildScene(input,{runtime})).toThrow(expect.objectContaining({diagnostics:[expect.objectContaining({
   code:'CURVE_UNREADABLE',path:'/relations/flow8',message:expect.stringContaining('within 4 units of relation "flow10"'),
  })]}));
  let message='';
  try {buildScene(input,{runtime});}catch(error:any){message=error.diagnostics[0].message;}
  const command=/LM_LineShape\(rounded\)/.exec(message)?.[0];
  expect(command).toBe('LM_LineShape(rounded)');expect(message).toContain('"routing":"rounded"');
  const repaired=parsePlantumlSource(text.replace('@enduml',`${command}\n@enduml`)).source;
  expect(buildScene(toDrawing(repaired),{runtime}).elements.filter(e=>e.type==='arrow'&&e.id.startsWith('lm:edge:'))).toHaveLength(14);
 } else {
 const curved=buildScene(input,{runtime});
 const arrows=curved.elements.filter(e=>e.type==='arrow'&&e.id.startsWith('lm:edge:'));
 expect(arrows).toHaveLength(14);
 expect(arrows.every(e=>e.roundness?.type===2)).toBe(true);
 expect(curved.diagnostics.filter(d=>d.severity==='error')).toEqual([]);
 const measured=arrows.map(a=>measureRoute(a as any));
 for(const route of measured)expect(curveQuality(route)).toMatchObject({reversal:false,loop:false});
 for(let i=0;i<measured.length;i++)for(let j=i+1;j<measured.length;j++)
  expect(curvePairQuality(measured[i],measured[j])).toMatchObject({overlap:false,headCollision:false});
 const {inspectPresentation}=await import('../../src/geometry/index.js');
 const {snapshot}=await import('../geometry/helpers.js');
 const checked=inspectPresentation(input,snapshot(curved));
 expect(checked.valid,JSON.stringify(checked.diagnostics)).toBe(true);
 }
 // The same grid remains a successful fourteen-relation orthogonal control.
 source.layout.routing='orthogonal';
 const scene=buildScene(toDrawing(source),{runtime});
 expect(scene.elements.filter(e=>e.type==='arrow'&&e.id.startsWith('lm:edge:'))).toHaveLength(14);
});

it.each([65,80])('builds all %i relations through the real scene builder with fair optional work',async count=>{
 const {toDrawing}=await import('../../src/source/index.js');
 const {buildScene}=await import('../../src/scene/index.js');
 const {createLayoutRuntime}=await import('../../src/graph-layout/engines-node.js');
 const input=toDrawing({schemaVersion:1,id:'parallel-parcels',title:'Parallel parcels',question:'Which transfers fit?',profile:'c4-reference-v1',
  nodes:[{id:'sender',label:'Sender'},{id:'receiver',label:'Receiver'},{id:'north',label:'North'},{id:'south',label:'South'}],
  relations:Array.from({length:count},(_,i)=>({id:`parcel-${i}`,from:i===count-1?'north':'sender',to:i===count-1?'south':'receiver',
   ...(i===count-1?{label:'transfer'}:{}),shape:'orthogonal' as const,ports:{from:{side:'right' as const},to:{side:'left' as const}}})),
  layout:{mode:'explicit',positions:{sender:{x:80,y:60},receiver:{x:920,y:60},north:{x:80,y:500},south:{x:920,y:500}}},page:{legend:false}});
 const scene=buildScene(input,{runtime:await createLayoutRuntime()});
 expect(scene.elements.filter(e=>e.type==='arrow'&&e.id.startsWith('lm:edge:'))).toHaveLength(count);
 expect(scene.layout.diagnostics.some(d=>d.code==='ROUTE_COMPARISON_LIMIT'&&d.severity==='warning')).toBe(true);
});

it.each(['expansion','required','first'])('marks the own ceiling as reduced only before expansion (%s)',stage=>{
 const budget=pairSearchBudget(createWorkBudget(),()=>stage);
 let error:any;
 try { budget.charge('values',stage==='expansion'?10_001:50_001,'/test'); } catch(e) { error=e; }
 expect(error).toBeInstanceOf(PairComparisonLimit);
 expect(error.searchReduced).toBe(stage!=='expansion');
});

it.each(['share','reserve','invocation','text'])('marks external %s truncation as reduced',reason=>{
 const parent=createWorkBudget();
 if(reason==='share')parent.charge('values',DRAW_RESOURCE_LIMITS.values-1000,'/setup');
 if(reason==='reserve')parent.charge('values',DRAW_RESOURCE_LIMITS.values-100,'/setup');
 if(reason==='invocation')for(let i=0;i<5;i++)pairSearchBudget(parent).charge('values',10_000,'/setup');
 const work=pairSearchBudget(parent,()=> 'expansion',reason==='share'?10:1);
 let error:any;
 try { if(reason==='text')work.text('x'.repeat(DRAW_RESOURCE_LIMITS.textFieldUnits+1),'/test');
  else work.charge('values',reason==='share'?100:reason==='reserve'?40:1,'/test'); }catch(e){error=e;}
 expect(error).toBeInstanceOf(PairComparisonLimit);expect(error.searchReduced).toBe(true);
});

it('upgrades a normal pair limit when a later relation gets reduced search, without duplicates or downgrade',()=>{
 const diagnostics:any[]=[], row=fixture.rows[1],budget=createWorkBudget();
 const select=(work:any,r=row)=>selectRelationPair(fixture.model,fixture.model.edges.find(e=>e.id===r.id),r.route,r.points,
  new Map(r.boxes as any),r.occupied,new Map(r.routes as any),r.areaBoundaries,work,{diagnostics});
 select(budget);
 expect(diagnostics).toEqual([expect.objectContaining({code:'ROUTE_COMPARISON_LIMIT',searchReduced:false})]);
 // Spend optional candidates before the next relation in this invocation.
 for(let i=0;i<8;i++)pairSearchBudget(budget).charge('candidates',1000,'/setup');
 select(budget,fixture.rows[3]);
 expect(diagnostics).toEqual([expect.objectContaining({code:'ROUTE_COMPARISON_LIMIT',searchReduced:true,path:'/layout/labels/flow7'})]);
 select(createWorkBudget());
 expect(diagnostics).toEqual([expect.objectContaining({code:'ROUTE_COMPARISON_LIMIT',searchReduced:true})]);
});

it('marks a hard resource limit after a feasible pair as reduced',()=>{
 const edge={id:'parcel',from:'sender',to:'receiver',displayText:''},model={presentationProfile:'c4-reference-v1',edges:[edge],layout:{presentation:{routing:'orthogonal' as const,relations:{},nodeSizes:{}}}};
 const boxes=new Map([['sender',{x:0,y:0,width:100,height:100}],['receiver',{x:300,y:0,width:100,height:100}]]);
 const diagnostics:any[]=[],points=[[100,50],[300,50]];
 const oversized=Array.from({length:DRAW_RESOURCE_LIMITS.listLength+1},(_,i)=>[200,i]);
 const selected=selectRelationPair(model,edge,{sourceSide:'right',targetSide:'left'},points,boxes,[],new Map([['crossing',oversized]]),[],createWorkBudget() as never,{diagnostics});
 expect(selected.points).toEqual(points);expect(selected.label?.noSlot).not.toBe(true);
 expect(diagnostics).toEqual([expect.objectContaining({code:'ROUTE_COMPARISON_LIMIT',searchReduced:true})]);
});

it('replaces the collapsed incoming drag loop with a clear ordinary detour',()=>{
 const edge={id:'parcel',from:'sender',to:'receiver',displayText:''};
 const model={presentationProfile:'c4-reference-v1',edges:[edge],layout:{presentation:{routing:'orthogonal' as const,relations:{},nodeSizes:{}}}};
 // Both free endpoints now lie on the bottom edges after a grouped-card move.
 const boxes=new Map([['sender',{x:-144,y:-112,width:264,height:112}],
  ['receiver',{x:-174,y:-112,width:264,height:112}]]);
 const previous=[[-12,0],[-12,48],[-42,48],[-42,0]];
 const incoming=[[-42,0],[-42,48],[-42,48],[-42,0]];
 const selected=selectRelationPair(model,edge,{sourceSide:'bottom',targetSide:'bottom'},incoming,
  boxes,[],new Map(),[],undefined,{previous});
 expect(selected.points).toEqual([[-12,0],[-12,40],[-42,40],[-42,0]]);
 expect(selected.label?.noSlot).not.toBe(true);
});
