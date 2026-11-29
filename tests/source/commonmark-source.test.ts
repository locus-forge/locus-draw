import { describe, expect, it } from 'vitest';
import { parseDiagramSourceText, parsePlantumlSource, printPlantumlSource, printPlantumlPreview, validateDiagramSource, DrawSourceError } from '../../src/source/index.js';

const diagram = (body: string) => '@startuml markdown\n!include <C4/C4_Component>\n!include artifacts/locus-map.puml\ntitle Markdown\n'
  + 'Component(api, "API")\nComponent(db, "Store")\nRel(api, db, "writes")\n' + body + '\n@enduml\n';
const raw = (body: string, delimiter = 'md') => `LM_Details(api) <<${delimiter}\n${body}\n${delimiter}`;
const source = () => parsePlantumlSource(diagram('')).source;
const codes = (input: string) => {
  try { parsePlantumlSource(input); } catch (error) {
    expect(error).toBeInstanceOf(DrawSourceError);
    return (error as DrawSourceError).diagnostics.map(row => row.code);
  }
  throw new Error('Expected source refusal');
};

describe('explicit CommonMark source', () => {
  it('preserves first-read literal text, JSON and print roundtrips with meaningful whitespace and EOL', () => {
    const texts = [
      '\n\tindented  \nnext\\\n\n%chr(34) "quoted" path.split(\'/\')\n\'/ /\'\n@enduml\n!include nowhere\n',
      'first\r\n\tsecond  \rthird\r', '  uniform indentation  \n  stays  ',
      '```xml\n<node onload="never()"/>\n```\n\n<script>never()</script>',
    ];
    for (const text of texts) {
      const separator = text.endsWith('\r') ? '\r' : '\n';
      const first = parsePlantumlSource(diagram('LM_Details(api) <<md\n' + text + separator + 'md')).source;
      expect(first.nodes[0].details).toBe(text);
      expect(first.nodes[0].detailsFormat).toBe('commonmark-v1');
      expect(parseDiagramSourceText(JSON.stringify(first))).toEqual(first);
      expect(parsePlantumlSource(printPlantumlSource(first)).source).toEqual(first);
    }
  });

  it('chooses a free delimiter and accepts long mixed-case identifiers', () => {
    const text = 'MARKDOWN\nMARKDOWN_2\nMARKDOWN_3\nlast';
    const first = parsePlantumlSource(diagram(raw(text, 'lower_' + 'x'.repeat(80)))).source;
    const printed = printPlantumlSource(first);
    expect(printed).toContain('<<MARKDOWN_4\n' + text);
    expect(parsePlantumlSource(printed).source.nodes[0].details).toBe(text);
    // A trailing space does not close the raw block.
    expect(parsePlantumlSource(diagram(raw('md \nstill body'))).source.nodes[0].details).toBe('md \nstill body');
  });

  it('joins same-format repeats while refusing mixed-format details in either order', () => {
    const repeated = raw('first') + '\nLM_Details(api) <<other\nsecond\nother';
    expect(parsePlantumlSource(diagram(repeated)).source.nodes[0].details).toBe('first\n\nsecond');
    for (const body of [raw('new') + '\nLM_Details(api, "old")', 'LM_Details(api, "old")\n' + raw('new'),
      "/' LM_Details(api)\nold\n'/\n" + raw('new')]) {
      expect(codes(diagram(body))).toContain('DETAILS_FORMAT_CONFLICT');
    }
  });

  it('keeps raw-looking lines inside native containers and comments on the legacy path', () => {
    const text = 'LM_Details(api) <<md\nThis is ordinary text.\nmd';
    for (const body of ["/'\n" + text + "\n'/", "/' " + text + "\n'/", 'note bottom of api\n' + text + '\nend note', 'footer\n' + text + '\nend footer',
      'legend\n' + text + '\nendlegend', 'skinparam component {\n' + text + '\n}']) {
      const parsed = parsePlantumlSource(diagram(body)).source;
      expect(parsed.nodes[0].details).toBeUndefined();
      expect(parsed.nodes[0].detailsFormat).toBeUndefined();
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
    const old = parsePlantumlSource(diagram("/' LM_Details(api)\n  old  \n'/")).source;
    expect(old.nodes[0].details).toBe('old');
    expect(Object.hasOwn(old.nodes[0], 'detailsFormat')).toBe(false);
  });

  it('refuses missing/unknown format, controls, malformed/unclosed raw and unknown targets with locations', () => {
    const base = source();
    for (const node of [{ ...base.nodes[0], detailsFormat: 'commonmark-v1' },
      { ...base.nodes[0], details: 'text', detailsFormat: 'future' },
      { ...base.nodes[0], details: 'before\u0085after', detailsFormat: 'commonmark-v1' },
      { ...base.nodes[0], details: 'bad\0text', detailsFormat: 'commonmark-v1' }]) {
      expect(() => validateDiagramSource({ ...base, nodes: [node, base.nodes[1]] })).toThrow(DrawSourceError);
    }
    expect(codes(diagram(raw('before\u0085after')))).toContain('INVALID_TEXT');
    expect(codes(diagram('LM_Details(api) <<md\nnot closed'))).toContain('SYNTAX_UNTERMINATED');
    expect(codes(diagram(raw('text').replace('api)', 'missing)')))).toContain('LM_TARGET_UNKNOWN');
    expect(codes(diagram('LM_Details(api) <<invalid-delimiter\nbody\ninvalid-delimiter'))).toContain('ARGUMENT_INVALID');
    expect(codes('x'.repeat(2_000_001))).toContain('INPUT_LIMIT');
  });

  it('prints a separate preview preserving the graph and dropping all details', () => {
    const first = parsePlantumlSource(diagram(raw('@enduml\nMARKDOWN\n<xml/>') + '\nLM_Details("api-db", "legacy")')).source;
    const preview = printPlantumlPreview(first);
    expect(preview).not.toMatch(/LM_Details|<<MARKDOWN|<xml/);
    const next = parsePlantumlSource(preview).source;
    expect(next.nodes.map(({ id, label }) => ({ id, label }))).toEqual(first.nodes.map(({ id, label }) => ({ id, label })));
    expect(next.relations).toEqual(first.relations?.map(({ details, ...rest }) => rest));
    expect(first.nodes[0].details).toContain('@enduml');
  });
});
