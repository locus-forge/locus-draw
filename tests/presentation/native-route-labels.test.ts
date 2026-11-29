import { describe, expect, it } from 'vitest';
import { nativeRouteLabelSize, EDGE_LABEL_TYPOGRAPHY } from '../../src/presentation/autoLayout/shared.js';
import { createWorkBudget } from '../../src/limits.js';
import { layoutGraphWithBudget } from '../../src/graph-layout/pipeline.js';
import { excalidrawLabelPath, placeRouteLabels } from '../../src/graph-layout/labels.js';
import { wrapText } from '../../src/graph-layout/text.js';
import type { EdgeRoute, GraphLayoutRequest } from '../../src/graph-layout/types.js';

const typography = {...EDGE_LABEL_TYPOGRAPHY, fontSize:18};
const text = 'returns bundle for download\n[scene matches model]';
const route = (points: number[][], label = text) => ({ edge: { id: 'download', from: 'a', to: 'b', label }, points,
  manual: true, sourceSide: 'bottom', targetSide: 'top' } as EdgeRoute);
const size = (value: EdgeRoute) => nativeRouteLabelSize(value, typography, createWorkBudget());
const length = (points: number[][]) => points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0);

function request(): GraphLayoutRequest {
  return { nodes: [{id:'a',width:100,height:80,shape:'rectangle'}, {id:'b',width:100,height:80,shape:'rectangle'}],
    edges: [route([]).edge], positions: {a:{x:-50,y:-80},b:{x:-50,y:400}},
    routes: {download:{sourceSide:'bottom',targetSide:'top'}},
    profile: {baseNodeGap:null,wideLabelCorridors:true,alignAdjacentRows:true,preferContentLabels:true,routeNudge:64},
    labelTypography: typography,
    fit: {viewport:{width:1898,height:909},minZoom:0.1,maxZoom:30,paddingFraction:0.94,maxSideDrop:0.2} };
}

describe('native post-route label reservation', () => {
  it('reserves three lines on the actual vertical route and retains wide authored breaks', () => {
    const input = request(), before = structuredClone(input), measured: EdgeRoute[] = [];
    const actual = layoutGraphWithBudget(input, {budget:createWorkBudget(), measureRouteLabel:(value, budget) => {
      measured.push(structuredClone(value)); return nativeRouteLabelSize(value, typography, budget);
    }});
    expect(measured[0].points).toEqual([[0,0],[0,400]]);
    const allocated = actual.edgeRoutes.get('download')!;
    expect(allocated.labelBox!.bottom - allocated.labelBox!.top).toBe(73.5);
    expect(size(route([[0,0],[0,400]])).height).toBe(73.5);
    for (const points of [[[0,0],[900,0]], [[0,0],[900,0],[900,300]]]) {
      expect(wrapText(text, 630, 18)).toBe(text);
      expect(size(route(points)).height).toBe(51);
    }
    expect(allocated.manual).toBe(true);
    expect(allocated.points.every(p => p[0] === 0)).toBe(true);
    expect(length(allocated.points)).toBe(400);
    expect(allocated.points.length % 2).toBe(1);
    expect(allocated.points.length).toBeLessThanOrEqual(17);
    expect(input).toEqual(before);
  });

  it('keeps area headers as obstacles and a conservative no-slot box in the pipeline', () => {
    const input = request();
    input.areas = [{id:'area',nodeIds:['b'],title:'Header\n'.repeat(40),typography:{fontSize:24,lineHeight:1.25}}];
    const actual = layoutGraphWithBudget(input, {budget:createWorkBudget(),measureRouteLabel:(value,budget) => nativeRouteLabelSize(value,typography,budget)});
    expect(actual.diagnostics).toContainEqual(expect.objectContaining({code:'LABEL_NO_SLOT'}));
    const box = actual.edgeRoutes.get('download')!.labelBox!;
    expect(box.bottom-box.top).toBe(73.5);
  });

  it('retains strict point limits, reversals and tiny corners when anchoring the measured reserve', () => {
    for (const points of [Array.from({length:17},(_,i)=>[0,i*25]), [[0,0],[0,100],[0,50],[0,400]], [[0,0],[0,0.1],[0.1,0.1],[0.1,400]]]) {
      const value = route(points), before = structuredClone(value);
      const labels = placeRouteLabels(new Map(),new Map([['download',value]]),new Map([['download',size(value)]]));
      const actual = excalidrawLabelPath(points, labels.centers.get('download')!.center);
      expect(actual.valid).toBe(true);
      expect(length(actual.points)).toBeCloseTo(length(points),9);
      expect(actual.points[0]).toEqual(points[0]); expect(actual.points.at(-1)).toEqual(points.at(-1));
      for (const corner of points.length === 4 ? points.slice(1,-1) : []) expect(actual.points).toContainEqual(corner);
      expect(actual.points.length).toBeLessThanOrEqual(17); expect(value).toEqual(before);
    }
    const points = Array.from({length:18},(_,i)=>[i%2*10,i*30]);
    expect(excalidrawLabelPath(points,[0,200]).valid).toBe(false);
  });

  it('reserves original capacity as well as predicted lines, retaining long tokens and fallback glyphs', () => {
    expect(size(route([[0,0],[0,300]], 'passes model projection'))).toEqual({width:210,height:51});
    for (const label of ['uninterruptedtoken'.repeat(8),'🧭'.repeat(40)]) {
      const value = route([[0,0],[0,800]],label), before = structuredClone(value);
      expect(size(value).width).toBeGreaterThanOrEqual(210);
      expect(value).toEqual(before);
    }
  });
});
