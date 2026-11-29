import { describe, expect, it } from 'vitest';
import { parseCommonMarkBody, commonMarkVisibleText, type CommonMarkNode } from '../../src/markdown/index.js';
import { isMarkdownText } from '../../src/source/index.js';

const flatten = (nodes: CommonMarkNode[]): CommonMarkNode[] => nodes.flatMap(node => [node, ...flatten(node.children)]);
describe('the CommonMark API', () => {
  it('uses standard block/inline semantics including nested ordered lists and references', () => {
    const { nodes, error } = parseCommonMarkBody('# Heading\n\n7. **first**\n   - *nested* [link][ref]\n\n   second paragraph\n\n> quote\n\nSetext\n---\n\n---\n\n[ref]: https://example.test "Title"');
    expect(error).toBeNull();
    const all = flatten(nodes);
    expect(all.filter(node => node.type === 'heading').map(node => node.level)).toEqual([1, 2]);
    expect(all.filter(node => node.type === 'list').map(node => [node.listType, node.listStart, node.listTight])).toEqual([
      ['ordered', 7, false], ['bullet', undefined, true],
    ]);
    expect(all.find(node => node.type === 'link')).toMatchObject({ destination: 'https://example.test', title: 'Title' });
    for (const type of ['strong', 'emph', 'block_quote', 'thematic_break']) expect(all.some(node => node.type === type)).toBe(true);
    expect(commonMarkVisibleText(nodes)).toContain('nested link');
    expect(commonMarkVisibleText(nodes)).not.toContain('https:');
  });
  it('distinguishes soft/hard breaks, decodes inline syntax and treats arbitrary code as text', () => {
    const text = 'soft\nline  \nhard\\\nbreak &amp; ``a`b``\n\n~~~python custom\npath.split(\'/\')\n<node/>\n~~~\n\n```unknown\nliteral\n```\n\n```\nunclosed';
    const { nodes, error } = parseCommonMarkBody(text), all = flatten(nodes);
    expect(error).toBeNull();
    expect(all.filter(node => node.type === 'softbreak')).toHaveLength(1);
    expect(all.filter(node => node.type === 'linebreak')).toHaveLength(2);
    expect(all.filter(node => node.type === 'code_block').map(node => [node.info, node.literal])).toEqual([
      ['python custom', "path.split('/')\n<node/>\n"], ['unknown', 'literal\n'], ['', 'unclosed\n'],
    ]);
    expect(commonMarkVisibleText(nodes)).toContain('soft line\nhard\nbreak & a`b');
  });
  it('retains raw HTML and unsafe destinations as AST data for the safe renderer', () => {
    const { nodes } = parseCommonMarkBody('<script>never()</script>\n\n[unsafe](javascript:never) ![alt *text*](https://example.test/image.png)\n\n`<b>code</b>`');
    const all = flatten(nodes);
    expect(all.find(node => node.type === 'html_block')?.literal).toContain('<script>');
    expect(all.find(node => node.type === 'link')?.destination).toBe('javascript:never');
    expect(commonMarkVisibleText(nodes)).toContain('unsafe alt text');
    expect(commonMarkVisibleText(nodes)).toContain('<b>code</b>');
    expect(parseCommonMarkBody('')).toEqual({ nodes: [], error: null });
  });
  it('enforces text hygiene and quota without limiting CommonMark nesting', () => {
    expect(parseCommonMarkBody('> '.repeat(3_000) + 'end').error).toBeNull();
    expect(commonMarkVisibleText(parseCommonMarkBody('> '.repeat(3_000) + 'end').nodes)).toBe('end');
    expect(parseCommonMarkBody('x'.repeat(16_384)).error).toBeNull();
    for (const text of [null, 'bad\0text', 'x'.repeat(16_385)]) expect(parseCommonMarkBody(text).error).not.toBeNull();
  });
  it('extracts tight and loose nested lists with renderer-equivalent block boundaries', () => {
    const text = '7. **ordered**\n   - *nested* [safe](https://example.test/path)\n\n> quoted\n\nlast';
    expect(commonMarkVisibleText(parseCommonMarkBody(text).nodes)).toBe('ordered\nnested safe\n\nquoted\n\nlast');
    const loose = '- loose\n\n  second paragraph\n\n  1. nested loose\n\n- next item';
    expect(commonMarkVisibleText(parseCommonMarkBody(loose).nodes)).toBe('loose\n\nsecond paragraph\n\nnested loose\n\nnext item');
  });
  it('rejects DEL and the complete C1 range while retaining tab, LF and CR', () => {
    expect(isMarkdownText('tab\tline\ncarriage\rreturn')).toBe(true);
    for (let code = 0x7f; code <= 0x9f; code += 1) {
      const text = 'before' + String.fromCharCode(code) + 'after';
      expect(isMarkdownText(text)).toBe(false);
      expect(parseCommonMarkBody(text).error).not.toBeNull();
    }
  });
});
