import {it, expect} from 'vitest';
import {measureRoute, curveQuality, curvePairQuality, terminalTriangle} from '../../src/presentation/routeGeometry.js';
const native = (points:number[][]) => measureRoute({x:0,y:0,points,roundness:{type:2},roughness:0});

it('finds a native hairpin hidden by four right-angled editable points',()=>{
 const points=[[0,0],[228,0],[228,10],[456,10]];
 const polyline=measureRoute({x:0,y:0,points});
 expect(curveQuality(polyline).turnDegrees).toBeLessThanOrEqual(180);
 const q=curveQuality(native(points));
 expect(q.turnDegrees).toBeGreaterThan(300);expect(q.reversal).toBe(true);
});

it('keeps a one-sided tangent at a stationary reversal and detects a broad returning loop',()=>{
 expect(curveQuality(native([[0,0],[150,0],[0,0]])).reversal).toBe(true);
 expect(curveQuality(native([[0,0],[200,0],[200,200],[0,200],[0,0]])).loop).toBe(true);
});

it('allows broad turns while rejecting a short oscillation',()=>{
 expect(curveQuality(native([[0,0],[100,0],[100,100],[0,100]]))).toMatchObject({reversal:false,loop:false});
 expect(curveQuality(native([[0,0],[24,0],[24,5],[48,5]])).reversal).toBe(true);
});

it('measures a long painted shared run beyond the common port approach',()=>{
 const a=native([[0,0],[420,0]]), b=native([[0,0],[390,0],[430,100]]);
 const q=curvePairQuality(a,b);
 expect(q.overlapLength).toBeGreaterThan(100);expect(q.overlap).toBe(true);
});

it('allows a common port approach and isolated crossings, without duplicating overlap across adaptive leaves',()=>{
 const a=native([[0,0],[200,0]]);
 expect(curvePairQuality(a,native([[0,0],[20,0],[60,100]]))).toMatchObject({overlap:false,headCollision:false});
 expect(curvePairQuality(a,native([[100,-100],[100,100]]))).toMatchObject({overlap:false,headCollision:false});
 const q=curvePairQuality(a,native([[0,0],[200,0]]));
 expect(q.overlapLength).toBeCloseTo(140,1);expect(q.headCollision).toBe(false);
});

it('uses the native 0.7 cubic sample for head direction rather than the last editable segment',()=>{
 const a=native([[0,0],[100,0],[100,20]]), b=native([[200,0],[100,0],[100,20]]);
 const q=curvePairQuality(a,b);
 expect(a.points.at(-2)).toEqual(b.points.at(-2));expect(q.tipDistance).toBe(0);
 expect(q.headDegrees).toBeGreaterThan(40);expect(q.headCollision).toBe(true);
 expect(terminalTriangle(a)).not.toEqual(terminalTriangle(b));
});

it('allows matching straight native heads even after different earlier bends',()=>{
 const a=native([[0,-100],[100,-100],[100,-60],[100,-30],[100,0]]);
 const b=native([[200,-100],[100,-100],[100,-60],[100,-30],[100,0]]);
 expect(curvePairQuality(a,b).headDegrees).toBeCloseTo(0);
 expect(curvePairQuality(a,b).headCollision).toBe(false);
});
