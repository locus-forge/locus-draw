import {describe,it,expect} from 'vitest';
import {compileConstraints} from '../../src/graph-layout/constraints.js';
import {compileLayoutHints, validateLayoutHints} from '../../src/presentation/layoutHints.js';
const compile=(hints:any[], profile='c4-reference-v1',direction='LR')=>compileLayoutHints({nodes:['a','b','c'].map(id=>({id})),presentationProfile:profile,layout:{family:'semantic',direction,hints}});
describe('screen constraints preserve independent orders and hard equalities',()=>{
  it('accepts a rightward fork with a downward sibling, without merging rows',()=>{
    const result=compile([{node:'b',rightOf:'a'},{node:'c',rightOf:'a'},{node:'c',below:'b'}]);
    expect(result.valid).toBe(true);expect(result.forms.map((f:any)=>f.type)).toEqual(['order','order','order']);
    expect(result.screen.y.get('b')).not.toBe(result.screen.y.get('c'));
  });
  it.each([
    [[{node:'b',rightOf:'a'},{node:'a',rightOf:'b'}],0],
    [[{node:'b',below:'a'},{node:'c',below:'b'},{node:'a',below:'c'}],0],
    [[{row:['b','c']},{node:'c',below:'b'}],1],
    [[{row:['b','c']},{column:['b','c']}],1],
  ])('rejects an author cycle at its source index', (hints:any,index:any)=>{
    const result=compile(hints);expect(result.valid).toBe(false);
    expect(result.diagnostics.some((d:any)=>d.code==='HINT_CONFLICT'&&d.path===`/layout/hints/${index}`)).toBe(true);
  });
  it('retains the public rightOf row contract and profile-free admission',()=>{
    const legacy=compileConstraints(['a','b'],[{type:'rightOf',node:'b',other:'a',index:0}]);
    expect(legacy.rows.find('a')).toBe(legacy.rows.find('b'));
    expect(compile([{node:'b',rightOf:'a'},{node:'c',rightOf:'a'},{node:'c',below:'b'}],'').valid).toBe(false);
  });
  it('lowers row/column/lane identically for validator and builder',()=>{
    const hints=[{column:['a','b']},{lane:['b','c']}],diagnostics:any[]=[];
    const validated=validateLayoutHints({hints,nodeIds:['a','b','c'],family:'semantic',direction:'LR',presentationProfile:'editorial-v1',report:(...row:any[])=>diagnostics.push(row)} as any);
    const compiled=compile(hints,'editorial-v1');
    expect(validated.valid).toBe(compiled.valid);expect(validated.forms).toEqual(compiled.forms);
  });
});
