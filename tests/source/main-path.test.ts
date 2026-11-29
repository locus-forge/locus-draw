import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parsePlantumlSource, printPlantumlSource, validateDiagramSource, toDrawing } from '../../src/source/index.js';
const puml = (path: string) => `@startuml trail
!include <C4/C4_Component>
!include locus-map.puml
title Trail
LM_MainPath("${path}")
Component(a, "Entry")
Component(b, "Result")
@enduml`;
describe('main path source contract', () => {
  it('preserves the declaration through canonical printing and JSON admission and lowers it to one layout hint', () => {
    const source = parsePlantumlSource(puml('a b')).source;
    expect(source.mainPath).toEqual(['a', 'b']);
    const drawing = toDrawing(source);
    expect(drawing.layout.hints).toEqual([{ mainPath: ['a', 'b'] }]);
    expect(drawing.layout.direction).toBe('LR');
    const printed = printPlantumlSource(source);
    expect(printed).toContain('LM_MainPath("a b")');
    expect(printed.match(/LM_MainPath/g)).toHaveLength(1);
    expect(printed).not.toContain('LM_Row');
    expect(parsePlantumlSource(printed).source).toEqual(source);
    expect(validateDiagramSource(JSON.parse(JSON.stringify(source)))).toEqual(source);
  });
  for (const path of ['', 'a', 'a a', 'a missing']) it(`refuses invalid path ${path}`, () => {
    expect(() => parsePlantumlSource(puml(path))).toThrow();
  });
  it('rejects a repeated declaration with a source location', () => {
    try {
      parsePlantumlSource(puml('a b').replace('title Trail', 'title Trail\nLM_MainPath(\"a b\")'));
      throw new Error('Expected rejection');
    } catch (error) {
      expect((error as any).diagnostics).toContainEqual(expect.objectContaining({ code: 'LM_DUPLICATE', line: 6 }));
    }
  });
  it('rejects malformed JSON paths at the source boundary', () => {
    const source = parsePlantumlSource(puml('a b').replace('LM_MainPath("a b")', '')).source;
    for (const mainPath of [null, 'a b', [], ['a'], ['a', 'a'], ['a', 'missing']]) {
      expect(() => validateDiagramSource({ ...source, mainPath })).toThrow();
    }
  });
  it('supplies an empty native PlantUML procedure', () => {
    expect(readFileSync(new URL('../../skills/locus-draw/assets/locus-map.puml', import.meta.url), 'utf8'))
      .toMatch(/!unquoted procedure LM_MainPath\(\$ids\)\s*!endprocedure/u);
  });
});
