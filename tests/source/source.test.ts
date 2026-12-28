import { describe, expect, it, expectTypeOf } from 'vitest';
import {
  DrawSourceError, citationDiagnostics, copyJson, isPlainText, parseDiagramSourceText,
  parseRelationshipBody, validateDiagramSource,
} from '../../src/source/index.js';
import type { DiagramSource } from '../../src/source/index.js';

const source: DiagramSource = {
  schemaVersion: 1, id: 'sample', title: 'Sample', question: 'Where does the request go?',
  profile: 'c4-reference-v1', nodes: [{ id: 'api', label: 'API' }, { id: 'db', label: 'Store', kind: 'store' }],
  relations: [{ id: 'api-db', from: 'api', to: 'db', label: 'writes', sources: ['src/store.ts:2-4'] }],
  layout: { mode: 'grid', cells: { api: [0, 0], db: [0, 1] } },
};

function diagnostics(operation: () => unknown) {
  try { operation(); } catch (error) {
    expect(error).toBeInstanceOf(DrawSourceError);
    if (error instanceof DrawSourceError) {
      expect(error.code).toBe('DRAW_SOURCE_FAILED');
      expect(error.name).toBe('DrawSourceError');
      return error.diagnostics;
    }
    throw error;
  }
  throw new Error('Expected source admission to fail.');
}

describe('standalone source boundary', () => {
  it('admits data without a question and preserves explicit languages', () => {
    const { question: _question, ...withoutQuestion } = source;
    const admitted = parseDiagramSourceText(JSON.stringify(withoutQuestion));
    expect(Object.hasOwn(admitted, 'question')).toBe(false);
    for (const language of ['en', 'ru']) {
      expect(validateDiagramSource({ ...withoutQuestion, language }).language).toBe(language);
    }
    for (const question of ['', null, 12]) {
      expect(diagnostics(() => validateDiagramSource({ ...source, question })).some(row => row.path === '/question')).toBe(true);
    }
  });

  it('admits repeated details on nodes and relations', () => {
    const candidate = { ...source, nodes: [{ ...source.nodes[0], details: 'API' }, source.nodes[1]],
      relations: [{ ...source.relations![0], details: 'writes' }] };
    expect(validateDiagramSource(candidate)).toEqual(candidate);
    expect(parseDiagramSourceText(JSON.stringify(candidate))).toEqual(candidate);
  });

  it('exposes source data and diagnostics, without a Map compilation contract', () => {
    const admitted = validateDiagramSource(source);
    expectTypeOf(admitted).toEqualTypeOf<Readonly<DiagramSource>>();
    expect(admitted).toEqual(source);
    expect(admitted).not.toBe(source);
    expect(Object.isFrozen(admitted)).toBe(true);
    expect(Object.isFrozen(admitted.nodes)).toBe(false);
    admitted.nodes[0].label = 'Changed copy';
    expect(source.nodes[0].label).toBe('API');
  });

  it('retains node order and citations and reports the path of an unknown endpoint', () => {
    const parsed = parseDiagramSourceText(JSON.stringify(source));
    expect(parsed.nodes.map(node => node.id)).toEqual(['api', 'db']);
    expect(parsed.relations?.[0].sources).toEqual(['src/store.ts:2-4']);
    const broken = { ...source, relations: [{ ...source.relations![0], to: 'missing' }] };
    expect(diagnostics(() => validateDiagramSource(broken))).toContainEqual(
      expect.objectContaining({ code: 'BROKEN_REFERENCE', path: '/relations/0/to' }),
    );
  });

  it('refuses unknown relation shapes', () => {
    expect(diagnostics(() => validateDiagramSource({ ...source, layout: { mode: 'auto', routing: 'spline' } }))
      .some(row => row.code === 'INVALID_VALUE')).toBe(true);
  });

  it('retains strict JSON admission without invoking getters or mutating callers', () => {
    let invoked = false;
    expect(diagnostics(() => validateDiagramSource({ ...source, get title() { invoked = true; return 'bad'; } }))
      .some(row => row.code === 'JSON_VALUE_REQUIRED')).toBe(true);
    expect(invoked).toBe(false);
    expect(diagnostics(() => parseDiagramSourceText('{"id":"one","id":"two"}'))[0].code).toBe('DUPLICATE_KEY');
    expect(diagnostics(() => parseDiagramSourceText('x'.repeat(2_000_001)))[0].code).toBe('INPUT_LIMIT');
    const issues: string[] = [];
    const cycle: { child?: unknown } = {}; cycle.child = cycle;
    expect(copyJson(cycle, code => issues.push(code))).toBeUndefined();
    expect(issues).toEqual(['JSON_VALUE_REQUIRED']);
  });

  it('admits Markdown details and preserves tabs in nodes and relations', () => {
    expect(validateDiagramSource({ ...source, nodes: [{ id: 'api', label: 'API', details: '## Limits\n- only `POST`\n\n```sh\nnpm start\n```' }, source.nodes[1]] }).nodes[0].details)
      .toContain('## Limits');
    for (const details of ['First\tcolumn', '```text\nkey\tvalue\n```']) {
      const admitted = validateDiagramSource({ ...source, nodes: [{ id: 'api', label: 'API', details }, source.nodes[1]],
        relations: [{ ...source.relations![0], details }] });
      expect([admitted.nodes[0].details, admitted.relations?.[0].details]).toEqual([details, details]);
    }
  });

  it('owns portable citations and a non-executable body grammar', () => {
    expect(citationDiagnostics('src/store.ts:2-4')).toEqual([]);
    expect(citationDiagnostics('../secret:1')[0].code).toBe('UNSAFE_PATH');
    expect(citationDiagnostics('src/store.ts:4-2')[0].code).toBe('INVALID_RANGE');
    expect(citationDiagnostics('src/\u2063store.ts:1')[0].code).toBe('INVISIBLE_TEXT');
    for (const text of ['## Contract\n- First\n- Second\n\n```sh\nnever-executed\n```', '```js\nblocked\n```', '<b>blocked</b>', null]) {
      const parsed = parseRelationshipBody(text);
      expect(parsed.error === null).toBe(typeof text === 'string' && text.startsWith('## Contract'));
      expect(isPlainText(text)).toBe(typeof text === 'string' && !text.includes('<b>'));
    }
  });

  it('admits Unicode bullet lines in card body and hints toward "• " when Markdown list syntax is used', () => {
    const bulletBody = '• Parses collapsed details and code fences\n• Isolates block formulas and TOC\n• Splits lists, quotes, and tables';
    const withBullets: DiagramSource = {
      ...source,
      profile: 'editorial-v5',
      nodes: [{ id: 'api', label: 'Parse Markdown', technology: 'Text.kt :: parseMarkdownBlocks', body: bulletBody }, source.nodes[1]],
    };
    const admitted = validateDiagramSource(withBullets);
    expect(admitted.nodes[0].body).toBe(bulletBody);
    expect(parseDiagramSourceText(JSON.stringify(admitted)).nodes[0].body).toBe(bulletBody);

    // Inline hyphens inside bullet lines remain valid plain text.
    expect(validateDiagramSource({
      ...source,
      nodes: [{ id: 'api', label: 'API', body: '• Handles $10–$20 ranges - no markup\n• Preserves step-by-step order' }, source.nodes[1]],
    }).nodes[0].body).toContain('step-by-step');

    // Markdown list prefixes in card body fail with INVALID_TEXT and point to "• " (U+2022).
    for (const badBody of [
      '- First item\n- Second item',
      '* Star item',
      '+ Plus item',
      '1. Ordered item\n2. Next item',
      'Summary:\n  - Indented bullet',
      '• Canonical bullet\n- Stray markdown bullet',
    ]) {
      const rows = diagnostics(() => validateDiagramSource({
        ...source,
        nodes: [{ id: 'api', label: 'API', body: badBody }, source.nodes[1]],
      }));
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ code: 'INVALID_TEXT', path: '/nodes/0/body' });
      expect(rows[0].message).toContain('• ');
      expect(rows[0].message).toContain('U+2022');
      expect(rows[0].message).toContain('details');
    }

    // Non-list markup, HTML, links, fences, headings, and control characters stay strictly rejected with the standard message.
    for (const unsafeBody of [
      '<b>bold</b>',
      '• Item with <script>alert(1)</script>',
      '## Heading\n- Mixed list',
      '```text\ncode\n```',
      '• See [docs](https://example.test)',
      '• Control\u0007bell',
      '<b>HTML</b>\n- plus list',
    ]) {
      const rows = diagnostics(() => validateDiagramSource({
        ...source,
        nodes: [{ id: 'api', label: 'API', body: unsafeBody }, source.nodes[1]],
      }));
      expect(rows).toEqual([{ code: 'INVALID_TEXT', path: '/nodes/0/body', message: 'Use plain text without markup or control characters.' }]);
    }

    // Invisible characters inside bulleted body remain rejected with INVISIBLE_TEXT.
    expect(diagnostics(() => validateDiagramSource({
      ...source,
      nodes: [{ id: 'api', label: 'API', body: '• Visible\u200bhidden' }, source.nodes[1]],
    })).map(row => row.code)).toContain('INVISIBLE_TEXT');

    // Non-body fields still reject Markdown list syntax without emitting the card-body bullet hint.
    const nonBodyCases: { candidate: DiagramSource; path: string }[] = [
      { candidate: { ...source, title: '- Title' }, path: '/title' },
      { candidate: { ...source, question: '1. Which service?' }, path: '/question' },
      { candidate: { ...source, nodes: [{ id: 'api', label: '- API' }, source.nodes[1]] }, path: '/nodes/0/label' },
      { candidate: { ...source, nodes: [{ id: 'api', label: 'API', tag: '- TAG' }, source.nodes[1]] }, path: '/nodes/0/tag' },
      { candidate: { ...source, nodes: [{ id: 'api', label: 'API', technology: '* Express' }, source.nodes[1]] }, path: '/nodes/0/technology' },
      {
        candidate: {
          ...source,
          profile: 'task-card-v1',
          nodes: [{ id: 'api', label: 'API', outcome: '- Done' }, source.nodes[1]],
        },
        path: '/nodes/0/outcome',
      },
      { candidate: { ...source, relations: [{ ...source.relations![0], label: '- writes' }] }, path: '/relations/0/label' },
      { candidate: { ...source, areas: [{ id: 'zone', title: '- Zone', nodes: ['api'] }] }, path: '/areas/0/title' },
      { candidate: { ...source, page: { footer: '- Footer item' } }, path: '/page/footer' },
    ];
    for (const { candidate, path } of nonBodyCases) {
      const rows = diagnostics(() => validateDiagramSource(candidate));
      expect(rows).toContainEqual({ code: 'INVALID_TEXT', path, message: 'Use plain text without markup or control characters.' });
    }
  });
});
