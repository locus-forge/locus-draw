import { describe, expect, it, expectTypeOf } from 'vitest';
import {
  DrawSourceError, citationDiagnostics, copyJson, isPlainText, parseDiagramSourceText,
  parsePlantumlSource, parseRelationshipBody, printPlantumlSource, validateDiagramSource,
  locatePlantumlDiagnostics,
} from '../../src/source/index.js';
import type { DiagramSource, PlantumlSourceResult } from '../../src/source/index.js';

const source: DiagramSource = {
  schemaVersion: 1, id: 'sample', title: 'Sample', question: 'Where does the request go?',
  profile: 'c4-reference-v1', nodes: [{ id: 'api', label: 'API' }, { id: 'db', label: 'Store', kind: 'store' }],
  relations: [{ id: 'api-db', from: 'api', to: 'db', label: 'writes', sources: ['src/store.ts:2-4'] }],
  layout: { mode: 'grid', cells: { api: [0, 0], db: [0, 1] } },
};
const puml = (body: string) => '@startuml sample\n!include <C4/C4_Component>\n!include locus-map.puml\n'
  + 'LM_Question("Where does the request go?")\ntitle Sample\nskinparam linetype ortho\n' + body + '\n@enduml\n';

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
  it('admits JSON and ordinary C4 without a question and omits default authoring metadata', () => {
    const { question: _question, ...withoutQuestion } = source;
    const admitted = parseDiagramSourceText(JSON.stringify(withoutQuestion));
    expect(Object.hasOwn(admitted, 'question')).toBe(false);
    const minimal = '@startuml sample\n!include <C4/C4_Component>\ntitle Sample\n'
      + 'Component(api, "API")\nComponent(db, "Store")\nRel(api, db, "writes")\n@enduml';
    const parsed = parsePlantumlSource(minimal);
    expect(parsed.diagnostics).toEqual([]);
    expect(Object.hasOwn(parsed.source, 'question')).toBe(false);
    for (const candidate of [withoutQuestion, { ...withoutQuestion, language: 'en' }, source]) {
      const printed = printPlantumlSource(candidate);
      expect(printed).not.toMatch(/LM_(Profile|Language)\(/);
      expect(printed.includes('LM_Question(')).toBe(candidate.question !== undefined);
      const again = parsePlantumlSource(printed);
      expect(again.source.question).toBe(candidate.question);
      expect(again.source.profile).toBe(candidate.profile);
      expect(again.source.language).toBe('en');
      expect(printPlantumlSource(again.source)).toBe(printed);
    }
    const russian = printPlantumlSource({ ...withoutQuestion, language: 'ru' });
    expect(russian).toContain('LM_Language("ru")');
    expect(parsePlantumlSource(russian).source.language).toBe('ru');
    for (const question of ['', null, 12]) {
      expect(diagnostics(() => validateDiagramSource({ ...source, question })).some(row => row.path === '/question')).toBe(true);
    }
  });

  it('admits repeated details and warns through the existing PUML diagnostics', () => {
    const candidate = { ...source, nodes: [{ ...source.nodes[0], details: 'API' }, source.nodes[1]],
      relations: [{ ...source.relations![0], details: 'writes' }] };
    expect(validateDiagramSource(candidate)).toEqual(candidate);
    const parsed = parsePlantumlSource(printPlantumlSource(candidate), { sourcePath: 'repeated.puml' });
    expect(parsed.diagnostics.map(row => [row.code, row.severity, row.path])).toEqual([
      ['DETAILS_REPEATS_CANVAS', 'warning', '/nodes/0/details'],
      ['DETAILS_REPEATS_CANVAS', 'warning', '/relations/0/details'],
    ]);
    expect(parsed.diagnostics.every(row => row.sourcePath === 'repeated.puml' && row.line > 1)).toBe(true);
    expect(parsed.source.nodes[0].details).toBe('API');
    expect(parsed.source.relations?.[0].details).toBe('writes');
  });

  it('ignores extended style arguments after parsing syntax, while semantic commands stay strict', () => {
    for (const style of [
      'UpdateElementStyle("component", $futureOption=NestedStyle("red", 2))',
      'UpdateRelStyle("blue", "red", 3, 4, $futureOption="yes")',
      'SHOW_PERSON_OUTLINE($futureOption="yes")',
    ]) {
      const parsed = parsePlantumlSource(puml('Component(api, "API")\n' + style));
      expect(parsed.diagnostics.map(row => [row.code, row.severity])).toEqual([['PLANTUML_STYLE_IGNORED', 'warning']]);
    }
    for (const statement of [
      'UpdateElementStyle("component", $futureOption=NestedStyle("red", 2)',
      'UpdateElementStyle("component", $futureOption="unclosed)',
      'UpdateElementStyle("component", , "red")',
      'UpdateElementStyle("component", $futureOption=1, $futureOption=2)',
      'UpdateElementStyle("component", $futureOption=1, "red")',
      'UnknownSemanticCommand(api)',
      'Component(api, "API", $futureOption="no")',
    ]) expect(diagnostics(() => parsePlantumlSource(puml(statement))).some(row => row.severity === 'error')).toBe(true);
  });

  it('exposes source data and diagnostics, without a Map compilation contract', () => {
    const admitted = validateDiagramSource(source);
    expectTypeOf(admitted).toEqualTypeOf<Readonly<DiagramSource>>();
    expectTypeOf<typeof parsePlantumlSource>().returns.toEqualTypeOf<PlantumlSourceResult>();
    expect(admitted).toEqual(source);
    expect(admitted).not.toBe(source);
    expect(Object.isFrozen(admitted)).toBe(true);
    expect(Object.isFrozen(admitted.nodes)).toBe(false);
    admitted.nodes[0].label = 'Changed copy';
    expect(source.nodes[0].label).toBe('API');
  });

  it('preserves canonical printing, citations, order, and syntax locations', () => {
    const text = printPlantumlSource(source);
    const parsed = parsePlantumlSource(text, { sourcePath: 'sample.puml' });
    expect(printPlantumlSource(parsed.source)).toBe(text);
    expect(parsed.source.nodes.map(node => node.id)).toEqual(['api', 'db']);
    expect(parsed.source.relations?.[0].sources).toEqual(['src/store.ts:2-4']);
    expect(parsed.diagnostics).toEqual([]);
    const rows = diagnostics(() => parsePlantumlSource(puml('Component(api, "API")\nRel(api, missing, "writes")'), { sourcePath: 'bad.puml' }));
    expect(rows).toContainEqual({ code: 'ALIAS_UNKNOWN', path: '', message: 'Declare node missing before using it in a drawn relation, hint, or note.', severity: 'error', sourcePath: 'bad.puml', line: 8, column: 10 });
    expect(locatePlantumlDiagnostics([{ code: 'TEST', message: 'Test', path: '/nodes/0/label' }], { '/nodes/0': { line: 8, column: 2 } }, 'sample.puml'))
      .toEqual([{ code: 'TEST', message: 'Test', path: '/nodes/0/label', severity: 'error', sourcePath: 'sample.puml', line: 8, column: 2 }]);
  });

  it('refuses executable preprocessing and unknown relation shapes', () => {
    for (const statement of ['!include /tmp/private.puml', '!includeurl https://example.test/private.puml', '!define RUN anything']) {
      expect(diagnostics(() => parsePlantumlSource(puml(statement))).some(row => row.code === 'PREPROCESSOR_UNSUPPORTED')).toBe(true);
    }
    expect(diagnostics(() => parsePlantumlSource(puml('Component(api, "API")\nComponent(db, "DB")\nRel(api, db, "calls")\nLM_Shape("api-db", spline)')))
      .some(row => row.code === 'INVALID_VALUE')).toBe(true);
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

  it('reads Markdown details blocks that PlantUML treats as comments', () => {
    const declared = 'Component(api, "API", "Express", "Accepts orders")\nComponent(db, "Store")\nRel(api, db, "writes")\n';
    const parsed = parsePlantumlSource(puml(declared
      + 'LM_Details(api, "Opening paragraph.")\n'
      + "/' LM_Details(api)\n\n    Validates the `cart` first.\n\n    - writes `orders`\n    - never calls payments\n\n'/\n"
      + "/' LM_Details(\"api-db\")\nOne SQL transaction per change.\nNo other writer.\n'/\n"
      + "/' an ordinary comment that mentions LM_Details is ignored\n'/\n"
      + "/' LM_Details describes the metadata form.\nOrdinary prose.\n'/"), { sourcePath: 'block.puml' });
    expect(parsed.diagnostics).toEqual([]);
    expect(parsed.source.nodes[0].details).toBe('Opening paragraph.\n\nValidates the `cart` first.\n\n- writes `orders`\n- never calls payments');
    expect(parsed.source.relations?.[0].details).toBe('One SQL transaction per change.\nNo other writer.');
    const printed = printPlantumlSource(parsed.source);
    expect(printed).toContain('\n!include artifacts/locus-map.puml\n');
    expect(printed).toContain("/' LM_Details(api)\nOpening paragraph.\n\nValidates the `cart` first.\n");
    expect(printed).toContain("/' LM_Details(\"api-db\")");
    expect(printPlantumlSource(parsePlantumlSource(printed).source)).toBe(printed);
    const oneLine = printPlantumlSource({ ...source, nodes: [{ id: 'api', label: 'API', details: "Ends with '/ here\nsecond" }, source.nodes[1]] });
    expect(oneLine).toContain('LM_Details("api", ');
    expect(parsePlantumlSource(oneLine).source.nodes[0].details).toBe("Ends with '/ here\nsecond");
  });

  it('locates malformed details blocks', () => {
    const declared = 'Component(api, "API")\n';
    const codes = (body: string) => diagnostics(() => parsePlantumlSource(puml(declared + body))).map(row => [row.code, row.line]);
    expect(codes("/' LM_Details(api)\n\n'/")).toContainEqual(['DETAILS_BLOCK_INVALID', 8]);
    expect(codes("/' LM_Details(api)\ntext '/")).toContainEqual(['DETAILS_BLOCK_INVALID', 9]);
    expect(codes("/' LM_Details(api) extra\ntext\n'/")).toContainEqual(['DETAILS_BLOCK_INVALID', 8]);
    expect(codes("/' LM_Details(missing)\ntext\n'/")).toContainEqual(['LM_TARGET_UNKNOWN', 8]);
    expect(codes("/' LM_Details(api)\n```js\nblocked\n```\n'/").map(([code]) => code)).toContain('INVALID_TEXT');
  });

  it('admits Markdown node details and warns when a card description is a path', () => {
    expect(validateDiagramSource({ ...source, nodes: [{ id: 'api', label: 'API', details: '## Limits\n- only `POST`\n\n```sh\nnpm start\n```' }, source.nodes[1]] }).nodes[0].details)
      .toContain('## Limits');
    for (const details of ['First\tcolumn', '```text\nkey\tvalue\n```']) {
      const admitted = validateDiagramSource({ ...source, nodes: [{ id: 'api', label: 'API', details }, source.nodes[1]],
        relations: [{ ...source.relations![0], details }] });
      expect([admitted.nodes[0].details, admitted.relations?.[0].details]).toEqual([details, details]);
    }
    for (const descr of ['src/orders/service.ts', 'README.md', 'service.py:10-20', 'docs/guides/setup', './run']) {
      const parsed = parsePlantumlSource(puml(`Component(api, "API", "Express", "${descr}")`));
      expect(parsed.diagnostics.map(row => row.code)).toEqual(['DESCR_LOOKS_LIKE_PATH']);
    }
    for (const descr of ['Accepts orders', 'v1 / v2 delivery', 'Ridge JSON + raw state', 'read/write', 'I/O', 'encode/decode']) {
      expect(parsePlantumlSource(puml(`Component(api, "API", "Express", "${descr}")`)).diagnostics).toEqual([]);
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
    const printed = printPlantumlSource(admitted);
    const reparsed = parsePlantumlSource(printed);
    expect(reparsed.diagnostics).toEqual([]);
    expect(reparsed.source.nodes[0].body).toBe(bulletBody);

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

    // PlantUML $descr with Markdown list syntax surfaces the same hint with source location.
    const pumlBulletErr = diagnostics(() => parsePlantumlSource(puml('Component(api, "API", "Express", "- First\\n- Second")'), { sourcePath: 'bullets.puml' }));
    expect(pumlBulletErr[0]).toMatchObject({ code: 'INVALID_TEXT', path: '/nodes/0/body', sourcePath: 'bullets.puml', line: 7 });
    expect(pumlBulletErr[0].message).toContain('• ');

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
