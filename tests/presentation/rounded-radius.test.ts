import {expect,it} from 'vitest';
import {diagramRoute} from '../../src/presentation/relationLabels.js';
it.each([[128,16],[32,8]])('rounds a %s-unit corner with radius %s', (length,radius) => {
  const model = {presentationProfile:'c4-reference-v1', layout:{presentation:{routing:'rounded',relations:{e:{display:true,line:'solid',colour:'default'}}}}};
  const points = diagramRoute(model,{id:'e',from:'a',to:'b'}, {points:[[0,0],[length,0],[length,length]]},new Map());
  expect(points).toHaveLength(7);
  expect(points[1]).toEqual([length-radius,0]);
  expect(points.at(-2)).toEqual([length,radius]);
  expect(radius).toBeLessThanOrEqual(length/4);
});
