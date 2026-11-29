import type { Box, GraphLayoutRequest, CompiledConstraints, Size, PlaceConstraint, Diagnostic, GraphLayoutResult, FitPolicy } from './types.js';

const centerY = (box: Box) => box.y + box.height / 2;

/** Exterior columns keep the main rows intact and follow their partners vertically. */
export function placeSideColumns(model: GraphLayoutRequest, boxes: Map<string, Box>, constraints: CompiledConstraints, edgeLabelSizes: Map<string, Size>, { compact = false } = {}) {
  const sides = constraints.sidePlacements;
  if (!sides.size) return;
  const main = [...boxes].filter(([id]) => !sides.has(id)).map(([, box]) => box);
  const minX = main.length ? Math.min(...main.map(box => box.x)) : 80;
  const maxX = main.length ? Math.max(...main.map(box => box.x + box.width)) : 80;
  const topIds = [...constraints.topGroups].flatMap(root => constraints.groups.get(root)!);
  const bottomIds = [...constraints.bottomGroups].flatMap(root => constraints.groups.get(root)!);
  const topCenter = () => Math.max(...topIds.map(id => centerY(boxes.get(id)!)));
  const bottomCenter = () => Math.min(...bottomIds.map(id => centerY(boxes.get(id)!)));
  // When both extreme rows are fixed, reserve enough vertical room for a full
  // side column before deriving partner medians. No-side layouts skip this pass.
  if (topIds.length && bottomIds.length) {
    const requiredSpan = Math.max(...['left', 'right'].map(side => {
      const heights = [...sides].filter(([, hint]) => hint.place === side).map(([id]) => boxes.get(id)!.height);
      return heights.length < 2 ? 0 : heights.reduce((sum, height) => sum + height, 0)
        - Math.min(...heights) + (heights.length - 1) * 120;
    }));
    const start = topCenter(), span = bottomCenter() - start;
    if (span > 0 && requiredSpan > span) for (const box of main) {
      const y = start + (centerY(box) - start) * requiredSpan / span;
      box.y = y - box.height / 2;
    }
  }
  for (const side of ['left', 'right']) {
    const ids = [...sides].filter(([, hint]) => hint.place === side).map(([id]) => id);
    if (!ids.length) continue;
    const wanted = ids.map(id => {
      const partners = new Set(model.edges.filter(edge => edge.from === id || edge.to === id)
        .map(edge => edge.from === id ? edge.to : edge.from).filter(other => !sides.has(other)));
      const ys = [...partners].map(other => centerY(boxes.get(other)!)).sort((a, b) => a - b);
      const middle = Math.floor(ys.length / 2);
      const y = ys.length ? (ys[middle] + ys[Math.floor((ys.length - 1) / 2)]) / 2 : centerY(boxes.get(id)!);
      return { id, y };
    }).sort((a, b) => a.y - b.y || a.id.localeCompare(b.id));
    const width = Math.max(...ids.map(id => boxes.get(id)!.width));
    // Start with incident-label clearance. A compact candidate uses the margin
    // width and is retained only after routing confirms labels, hints and Fit.
    const gap = compact ? 80 : Math.max(160, ...model.edges.filter(edge => ids.includes(edge.from) || ids.includes(edge.to))
      .map(edge => edgeLabelSizes.get(edge.id)!.width + 48));
    let floor = -Infinity;
    for (const { id, y } of wanted) {
      const box = boxes.get(id)!;
      box.x = (side === 'left' ? minX - gap - width : maxX + gap) + (width - box.width) / 2;
      box.y = Math.max(y - box.height / 2, floor);
      floor = box.y + box.height + 120;
    }
    // Pack back from the bottom band, then forward from the top band. This
    // preserves column order when separated medians leave less room at one end.
    if (bottomIds.length) {
      let ceiling = bottomCenter() + boxes.get(wanted.at(-1)!.id)!.height / 2;
      for (const { id } of [...wanted].reverse()) {
        const box = boxes.get(id)!;
        box.y = Math.min(box.y, ceiling - box.height);
        ceiling = box.y - 120;
      }
    }
    if (topIds.length) {
      let floor = topCenter() - boxes.get(wanted[0].id)!.height / 2;
      for (const { id } of wanted) {
        const box = boxes.get(id)!;
        box.y = Math.max(box.y, floor);
        floor = box.y + box.height + 120;
      }
    }
  }
}

/** Check final boxes after explicit pins; place semantics match the author measure. */
export function checkPlacementHints(boxes: Map<string, Box>, constraints: CompiledConstraints, severity: 'warning' | 'error'): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const violatesPlace = (hint: PlaceConstraint, id: string, own: Box, other: Box) => ({
    top: () => other.y + other.height <= own.y,
    bottom: () => other.y >= own.y + own.height,
    left: () => constraints.placements.get(id)?.place !== 'left' && other.x < own.x + own.width,
    right: () => constraints.placements.get(id)?.place !== 'right' && other.x + other.width > own.x,
  })[hint.place]();
  for (const hint of constraints.forms) {
    let met;
    if (hint.type === 'place') {
      const own = boxes.get(hint.node)!;
      met = [...boxes].every(([id, other]) => id === hint.node || !violatesPlace(hint, id, own, other));
    } else if ((hint.type === 'row' || hint.type === 'column')) {
      const row = hint.ids.map(id => boxes.get(id)!);
      met = hint.type === 'row' ? row.every(box => Math.abs(centerY(box) - centerY(row[0])) <= 2)
        && row.slice(1).every((box, index) => box.x >= row[index].x + row[index].width)
        : row.every(box=>Math.abs(box.x+box.width/2-row[0].x-row[0].width/2)<=2)
          && row.slice(1).every((box,index)=>box.y>=row[index].y+row[index].height);
    } else {
      const own = boxes.get(hint.node)!, other = boxes.get(hint.other)!;
      met = hint.type === 'order' ? (hint.axis==='x' ? own.x>=other.x+other.width : own.y>=other.y+other.height)
        : hint.type === 'below' ? own.y >= other.y + other.height
        : own.x >= other.x + other.width && Math.abs(centerY(own) - centerY(other)) <= 2;
    }
    if (!met) diagnostics.push({ code: 'PLACEMENT_HINT_UNMET', path: `/layout/hints/${hint.index}`, severity, constraintIndex: hint.index,
      ...(hint.type === 'row' || hint.type === 'column' ? {} : { nodeId: hint.node }),
      message: `Final coordinates do not satisfy the ${hint.type === 'place' ? hint.place : hint.type} hint.` });
  }
  return diagnostics;
}

/** Match the author measure's application Fit: cards and routes, excluding edge text. */
export function layoutFit(layout: Pick<GraphLayoutResult, 'boxes' | 'edgeRoutes'>, policy: FitPolicy) {
  const xs: number[] = [], ys: number[] = [];
  for (const box of layout.boxes.values()) { xs.push(box.x, box.x + box.width); ys.push(box.y, box.y + box.height); }
  for (const route of layout.edgeRoutes.values()) {
    for (const [x, y] of route.points) { xs.push(x); ys.push(y); }
  }
  return fitZoomForBounds(xs.length ? { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) } : null,
    policy);
}

/** Viewport fit arithmetic; consumers supply their camera bounds and convention. */
export function fitZoomForBounds(
  bounds: { minX: number; minY: number; maxX: number; maxY: number } | null,
  policy: Omit<FitPolicy, 'maxSideDrop'> & { maxSideDrop?: number },
): number {
  const { viewport, minZoom, maxZoom, paddingFraction } = policy;
  if (!bounds) return minZoom;
  const width = Math.max(1, bounds.maxX - bounds.minX), height = Math.max(1, bounds.maxY - bounds.minY);
  return Math.max(minZoom, Math.min(maxZoom, paddingFraction * Math.min(viewport.width / width, viewport.height / height)));
}

// Screen placement uses fixed-size centers and flexible area boundaries. Every
// edge is a minimum distance; author equalities have already joined centers.
import type { AreaBox, LayoutOptions, LayoutArea } from './types.js';
import { assertDerivedSize } from '../limits.js';
import type { WorkBudget } from '../limits.js';
import { areaGeometry } from './areas.js';
import type { MainPathBound } from './mainPath.js';

type Axis = 'x' | 'y';
type Separation = { left: string; right: string; axis: Axis };
type Block = { key: string; node?: string; area?: LayoutArea; children: Block[]; members: string[]; initial: Box };
type Distance = { from: string; to: string; gap: number };

class ScreenAxis {
  variables = new Set<string>();
  edges: Distance[] = [];
  constructor(readonly budget: WorkBudget) {}
  add(from: string, to: string, gap: number) {
    this.budget.charge('values', 3, '/layout/placement');
    this.variables.add(from); this.variables.add(to); this.edges.push({from,to,gap});
  }
  solve(): Map<string, number> | null {
    this.budget.charge('comparisons', this.variables.size + this.edges.length * 2, '/layout/placement');
    this.budget.charge('values', this.variables.size * 4 + this.edges.length, '/layout/placement');
    const outgoing = new Map([...this.variables].map(id=>[id,[] as Distance[]]));
    const indegree = new Map([...this.variables].map(id=>[id,0]));
    const values = new Map([...this.variables].map(id=>[id,0]));
    for (const edge of this.edges) {
      outgoing.get(edge.from)!.push(edge); indegree.set(edge.to,indegree.get(edge.to)!+1);
    }
    const ready = [...this.variables].filter(id=>indegree.get(id)===0);
    for (let cursor=0;cursor<ready.length;cursor++) for (const edge of outgoing.get(ready[cursor])!) {
      values.set(edge.to,Math.max(values.get(edge.to)!,values.get(edge.from)!+edge.gap));
      indegree.set(edge.to,indegree.get(edge.to)!-1);
      if (indegree.get(edge.to)===0) ready.push(edge.to);
    }
    return ready.length===this.variables.size ? values : null;
  }
  /** Translate disconnected components to the same DOT centers, without
   * restoring DOT's excessive distances inside a constrained component. */
  align(values: Map<string,number>, preferred: Map<string,number>) {
    this.budget.charge('comparisons',this.variables.size+this.edges.length*2,'/layout/placement');
    const adjacent = new Map([...this.variables].map(id=>[id,[] as string[]]));
    for (const {from,to} of this.edges) {adjacent.get(from)!.push(to); adjacent.get(to)!.push(from);}
    const seen = new Set<string>();
    for (const id of this.variables) {
      if (seen.has(id)) continue;
      const group=[id]; seen.add(id); let delta=0,count=0;
      for(let i=0;i<group.length;i++) {
        const current=group[i];
        if(preferred.has(current)) {delta+=preferred.get(current)!-values.get(current)!;count++;}
        for(const next of adjacent.get(current)!) if(!seen.has(next)) {seen.add(next);group.push(next);}
      }
      if(count) for(const item of group) values.set(item,values.get(item)!+delta/count);
    }
  }
}

/** DOT supplies composition, clusters and only rank-compatible constraints. */
export function screenDotSource(model: GraphLayoutRequest, constraints: CompiledConstraints, budget: WorkBudget): string {
  const q=(value:string)=>JSON.stringify(value), direction=model.direction??'TB';
  const lines=['digraph G {',`rankdir=${direction}; newrank=true; splines=false; nodesep=0.5; ranksep=0.7;`, 'node [shape=box,fixedsize=true,label=""];'];
  const areas=model.areas??[], owners=new Set(areas.flatMap(area=>area.nodeIds));
  const nodeLine=(id:string)=> {
    const node=model.nodes.find(node=>node.id===id)!;
    return `${q(id)} [width=${node.width/72},height=${node.height/72}];`;
  };
  for(const node of model.nodes) if(!owners.has(node.id)) lines.push(nodeLine(node.id));
  const pending: ({area:LayoutArea;close?:boolean})[]=areas.filter(area=>!area.parentId).reverse().map(area=>({area}));
  while(pending.length) {
    const {area,close}=pending.pop()!;
    if(close) {lines.push('}');continue;}
    lines.push(`subgraph ${q(`cluster:${area.id}`)} {`,...area.nodeIds.map(nodeLine));
    pending.push({area,close:true},...areas.filter(child=>child.parentId===area.id).reverse().map(area=>({area})));
  }
  for(const form of constraints.forms) if(form.type==='row'||form.type==='column') {
    if((direction==='TB')===(form.type==='row')) lines.push(`{rank=same;${form.ids.map(q).join(';')};}`);
  }
  const principal=direction==='TB'?'y':'x';
  const ranks=constraints.screen!;
  for(const edge of model.edges) {
    // A return edge must not create an extra mandatory rank, nor reverse
    // screen order already fixed by the author on either axis.
    lines.push(`${q(edge.from)} -> ${q(edge.to)} [constraint=false];`);
  }
  for(const order of ranks.orders) if(order.axis===principal) lines.push(`${q(order.from)} -> ${q(order.to)} [style=invis,weight=20];`);
  budget.charge('comparisons', model.nodes.length + ranks.orders.length + model.edges.length, '/layout/placement');
  budget.charge('values', model.nodes.length * 2, '/layout/placement');
  const flow = new Map(ranks[principal]);
  const find = (id:string):string => {
    let root=id;
    while(flow.get(root)!==root) root=flow.get(root)!;
    while(flow.get(id)!==id) {const next=flow.get(id)!;flow.set(id,root);id=next;}
    return root;
  };
  for(const order of ranks.orders) if(order.axis===principal) flow.set(find(order.to),find(order.from));
  // Retain DOT flow between independently hinted blocks. Inside one author
  // order component, return/branch edges must not add extra preferred ranks.
  for(const edge of model.edges) if(find(edge.from)!==find(edge.to))
    lines.push(`${q(edge.from)} -> ${q(edge.to)} [weight=1];`);
  lines.push('}');return lines.join('\n');
}

/** Bounded projection of DOT blocks onto screen orders and containment. */
export function projectScreenPlacement(model: GraphLayoutRequest, boxes: Map<string,Box>, constraints: CompiledConstraints,
  budget: WorkBudget, options: LayoutOptions, repair = new Set<string>(), previous?: Separation[], mainPathBounds: MainPathBound[] = []) {
  budget.charge('comparisons',(model.areas?.length??0)**2*4+model.nodes.length**2,'/layout/areas');
  const nodes=new Map(model.nodes.map(node=>[node.id,node]));
  const areas=model.areas??[], byArea=new Map(areas.map(area=>[area.id,area]));
  const blocks=new Map<string,Block>();
  const nk=(id:string)=>JSON.stringify(['node',id]), ak=(id:string)=>JSON.stringify(['area',id]);
  for(const node of model.nodes) blocks.set(nk(node.id),{key:nk(node.id),node:node.id,children:[],members:[node.id],initial:{...boxes.get(node.id)!}});
  const ordered: LayoutArea[]=[];
  const stack=areas.filter(area=>!area.parentId).map(area=>({area,done:false}));
  while(stack.length) {
    budget.charge('comparisons',1,'/layout/areas');
    const {area,done}=stack.pop()!;
    if(done) {ordered.push(area);continue;}
    stack.push({area,done:true},...areas.filter(child=>child.parentId===area.id).map(area=>({area,done:false})));
  }
  for(const area of ordered) {
    const children=[...area.nodeIds.map(id=>blocks.get(nk(id))!),...areas.filter(child=>child.parentId===area.id).map(child=>blocks.get(ak(child.id))!)];
    budget.charge('values',children.length,'/layout/areas');
    blocks.set(ak(area.id),{key:ak(area.id),area,children,members:children.flatMap(child=>child.members),
      initial:areaGeometry(area.title,children.map(child=>child.initial),area.typography)});
  }
  const owned=new Set(areas.flatMap(area=>area.nodeIds));
  const roots=[...model.nodes.filter(node=>!owned.has(node.id)).map(node=>blocks.get(nk(node.id))!),
    ...areas.filter(area=>!area.parentId).map(area=>blocks.get(ak(area.id))!)];
  const lists=[roots,...ordered.map(area=>blocks.get(ak(area.id))!.children)];
  const pairs=lists.reduce((sum,list)=>sum+list.length*(list.length-1)/2,0);
  budget.charge('comparisons',pairs*4,'/layout/placement');
  budget.charge('values',pairs*4+blocks.size*12,'/layout/placement');
  const screen=constraints.screen!, axes={x:new ScreenAxis(budget),y:new ScreenAxis(budget)};
  const center=(id:string,axis:Axis)=>JSON.stringify(['center',screen[axis].get(id)!]);
  const bound=(block:Block,axis:Axis,end:boolean)=>block.node?center(block.node,axis):JSON.stringify(['bound',block.area!.id,end]);
  const inset=(block:Block,axis:Axis,end:boolean)=> {
    if(!block.node)return 0;
    const node=nodes.get(block.node)!;
    return (axis==='x'?node.width:node.height)/2+(node.placementInsets?.[axis==='x'?(end?'right':'left'):(end?'bottom':'top')]??0);
  };
  const header=new Map<string,number>();
  const baseGap=(axis:Axis)=>axis==='x'?(model.profile.gapX??72):(model.profile.gapY??80);
  const gapFor=(left:Block,right:Block,axis:Axis)=> {
    // The area's empty bottom inset already contributes to vertical content
    // clearance. Keep the exterior text/line margin and measured label reserve.
    const trailingInset=axis==='y'&&left.area?(left.area.frame?.bottom??32):0;
    let gap=Math.max(32,baseGap(axis)-trailingInset);
    budget.charge('comparisons',model.edges.length*(left.members.length+right.members.length+1),'/layout/placement');
    for(const edge of model.edges) if(left.members.includes(edge.from)&&right.members.includes(edge.to)||left.members.includes(edge.to)&&right.members.includes(edge.from)) {
      const size=edge.labelSize;
      if(size) gap=Math.max(gap, (axis==='x'?size.width:size.height)+32);
      // A foreign line may bisect the available corridor. Reserve a full
      // label slot on each side, once, only for the failed incident corridor.
      if(size&&repair.has(edge.id)) gap=Math.max(gap,2*((axis==='x'?size.width:size.height)+16)+model.profile.routeNudge);
    }
    return gap;
  };
  const addBase=(axis:Axis)=> {
    const graph=axes[axis];
    for(const node of model.nodes) graph.variables.add(center(node.id,axis));
    for(const order of screen.orders.filter(order=>order.axis===axis)) {
      const left=blocks.get(nk(order.from))!, right=blocks.get(nk(order.to))!;
      graph.add(center(order.from,axis),center(order.to,axis),inset(left,axis,true)+inset(right,axis,false)+gapFor(left,right,axis));
    }
    // Main-path placement keeps each gathered card inside the path span and in its band.
    for(const item of mainPathBounds) if(item.axis===axis) graph.add(center(item.from,axis),center(item.to,axis),item.gap);
    for(const area of ordered) {
      const block=blocks.get(ak(area.id))!, frame=area.frame??{minWidth:208,left:32,right:32,bottom:32};
      const start=bound(block,axis,false),end=bound(block,axis,true);
      const before=axis==='x'?frame.left:header.get(area.id)??0, after=axis==='x'?frame.right:frame.bottom;
      graph.add(start,end,axis==='x'?frame.minWidth:before+after);
      for(const child of block.children) {
        graph.add(start,bound(child,axis,false),before+inset(child,axis,false));
        graph.add(bound(child,axis,true),end,after+inset(child,axis,true));
      }
    }
  };
  const apply=(split:Separation)=> {
    const left=blocks.get(split.left)!,right=blocks.get(split.right)!;
    axes[split.axis].add(bound(left,split.axis,true),bound(right,split.axis,false),inset(left,split.axis,true)+inset(right,split.axis,false)+gapFor(left,right,split.axis));
  };
  addBase('x');addBase('y');
  const failure=()=>Object.assign(new Error('The selected screen packing cannot satisfy area containment and orders.'),{code:'PLACEMENT_FAILED',diagnostics:[{code:'PLACEMENT_FAILED',path:'/layout',message:'The selected screen packing cannot satisfy area containment and orders.'}]});
  if(!axes.x.solve()||!axes.y.solve())throw failure();
  const splits:Separation[]=[];
  if(previous) {for(const split of previous) {apply(split);splits.push(split);}}
  else for(const list of lists) for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++) {
    const a=list[i],b=list[j],dx=b.initial.x+b.initial.width/2-a.initial.x-a.initial.width/2,dy=b.initial.y+b.initial.height/2-a.initial.y-a.initial.height/2;
    const preferred:Axis=Math.abs(dx)/(a.initial.width+b.initial.width)>Math.abs(dy)/(a.initial.height+b.initial.height)?'x':'y';
    const candidates:Separation[]=[];
    for(const axis of [preferred,preferred==='x'?'y':'x'] as Axis[]) {
      const forward=(axis==='x'?dx:dy)>=0;
      candidates.push({left:(forward?a:b).key,right:(forward?b:a).key,axis},{left:(forward?b:a).key,right:(forward?a:b).key,axis});
    }
    let chosen:Separation|undefined;
    for(const candidate of candidates) {
      apply(candidate);
      if(axes[candidate.axis].solve()) {chosen=candidate;break;}
      axes[candidate.axis].edges.pop();
    }
    if(!chosen)throw failure();
    splits.push(chosen);
  }
  const x=axes.x.solve();if(!x)throw failure();
  const preferredX=new Map(model.nodes.map(node=>[center(node.id,'x'),boxes.get(node.id)!.x+node.width/2]));
  axes.x.align(x,preferredX);
  for(const area of ordered) {
    const block=blocks.get(ak(area.id))!,width=x.get(bound(block,'x',true))!-x.get(bound(block,'x',false))!;
    const height=options.measureAreaHeader?.(area.id,width,budget)??areaGeometry(area.title,[{x:0,y:0,width:Math.max(1,width-64),height:1}],area.typography).headerHeight+24;
    if(!Number.isFinite(height)||height<0)throw new TypeError('Area header measurement must return a finite nonnegative band.');
    assertDerivedSize(Math.max(1,height), `/layout/areas/${area.id}/header`);
    header.set(area.id,height);
  }
  axes.y=new ScreenAxis(budget);addBase('y');for(const split of splits.filter(split=>split.axis==='y'))apply(split);
  const y=axes.y.solve();if(!y)throw failure();
  axes.y.align(y,new Map(model.nodes.map(node=>[center(node.id,'y'),boxes.get(node.id)!.y+node.height/2])));
  for(const node of model.nodes) Object.assign(boxes.get(node.id)!,{x:x.get(center(node.id,'x'))!-node.width/2,y:y.get(center(node.id,'y'))!-node.height/2});
  const result=new Map<string,AreaBox>();
  for(const area of ordered) {
    const block=blocks.get(ak(area.id))!;
    const left=x.get(bound(block,'x',false))!,top=y.get(bound(block,'y',false))!;
    result.set(area.id,{x:left,y:top,width:x.get(bound(block,'x',true))!-left,height:y.get(bound(block,'y',true))!-top,text:area.title,headerHeight:header.get(area.id)!});
  }
  return {areas:result,splits};
}
