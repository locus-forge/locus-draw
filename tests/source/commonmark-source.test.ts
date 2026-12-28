import { describe, expect, it } from 'vitest';
import { parseDiagramSourceText, validateDiagramSource, DrawSourceError } from '../../src/source/index.js';

const source = () => ({
  schemaVersion: 1, id: 'markdown', title: 'Markdown', profile: 'c4-reference-v1',
  layout: { mode: 'auto' }, nodes: [{ id: 'api', label: 'API' }, { id: 'db', label: 'Store' }],
  relations: [{ id: 'api-db', from: 'api', to: 'db', label: 'writes' }],
});

describe('explicit CommonMark source', () => {
  it('preserves literal text, meaningful whitespace and line endings through JSON', () => {
    const texts = [
      '\n\tindented  \nnext\\\n\n"quoted" path.split(\'/\')\n',
      'first\r\n\tsecond  \rthird\r', '  uniform indentation  \n  stays  ',
      '```xml\n<node onload="never()"/>\n```\n\n<script>never()</script>',
    ];
    for (const details of texts) {
      const base = source();
      const candidate = { ...base, nodes: [
        { ...base.nodes[0], details, detailsFormat: 'commonmark-v1' }, base.nodes[1],
      ] };
      expect(validateDiagramSource(candidate)).toEqual(candidate);
      expect(parseDiagramSourceText(JSON.stringify(candidate))).toEqual(candidate);
    }
  });

  it('keeps legacy semantics and quota, with a separate marked 16384-character quota', () => {
    const base = source();
    const withDetails = (text: string, marked: boolean) => ({ ...base, nodes: [{ ...base.nodes[0], details: text,
      ...(marked ? { detailsFormat: 'commonmark-v1' } : {}) }, base.nodes[1]] });
    expect(validateDiagramSource(withDetails('x'.repeat(16_384), true)).nodes[0].details).toHaveLength(16_384);
    expect(() => validateDiagramSource(withDetails('x'.repeat(16_385), true))).toThrow(DrawSourceError);
    expect(validateDiagramSource(withDetails('x'.repeat(4_000), false)).nodes[0].details).toHaveLength(4_000);
    expect(() => validateDiagramSource(withDetails('x'.repeat(4_001), false))).toThrow(DrawSourceError);
    expect(() => validateDiagramSource(withDetails('```python\ncode\n```', false))).toThrow(DrawSourceError);
    expect(() => validateDiagramSource(withDetails('<script>literal</script>', false))).toThrow(DrawSourceError);
  });

  it('refuses missing or unknown formats and unsafe control characters', () => {
    const base = source();
    for (const node of [{ ...base.nodes[0], detailsFormat: 'commonmark-v1' },
      { ...base.nodes[0], details: 'text', detailsFormat: 'future' },
      { ...base.nodes[0], details: 'before\u0085after', detailsFormat: 'commonmark-v1' },
      { ...base.nodes[0], details: 'bad\0text', detailsFormat: 'commonmark-v1' }]) {
      expect(() => validateDiagramSource({ ...base, nodes: [node, base.nodes[1]] })).toThrow(DrawSourceError);
    }
  });
});
