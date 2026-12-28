import { describe, it, expect } from 'vitest';
import { parseDiagramSourceText, validateDiagramSource, toDrawing } from '../../src/source/index.js';

const source = {
  schemaVersion: 1, id: 'trail', title: 'Trail', profile: 'c4-reference-v1',
  layout: { mode: 'auto', direction: 'LR' },
  nodes: [{ id: 'a', label: 'Entry' }, { id: 'b', label: 'Result' }],
};

describe('main path source contract', () => {
  it('preserves the declaration through JSON admission and lowers it to one layout hint', () => {
    const input = { ...source, mainPath: ['a', 'b'] };
    const admitted = parseDiagramSourceText(JSON.stringify(input));
    expect(admitted).toEqual(input);
    const drawing = toDrawing(admitted);
    expect(drawing.layout.hints).toEqual([{ mainPath: ['a', 'b'] }]);
    expect(drawing.layout.direction).toBe('LR');
  });

  it('rejects malformed paths, repetitions and unknown targets', () => {
    for (const mainPath of [null, 'a b', [], ['a'], ['a', 'a'], ['a', 'missing']]) {
      expect(() => validateDiagramSource({ ...source, mainPath })).toThrow();
    }
  });
});
