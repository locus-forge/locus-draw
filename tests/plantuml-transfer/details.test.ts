import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DrawSourceError } from '../../src/source/errors.js';
import {
  confirmDetails, convertPlantumlSvg, detailsBlockBoundary, detailsCallFailure, detailsOf, partlySelectedDetails, readDrawRecords, scanDrawRecords,
  type DetailsBinding, type TransferPage,
} from '../../src/plantuml-transfer/index.js';

// LM_Details and LM_Sources records of a transferred source, bound to blind-scenario pages without PlantUML or a browser.
const FIXTURES = join(import.meta.dirname, '../fixtures/plantuml-transfer/cases');
const pageOf = (id: string): TransferPage => convertPlantumlSvg(readFileSync(join(FIXTURES, `case-${id}.svg`), 'utf8'));
const lines = (text: string) => text.split('\n').map((_, index) => ({ sourcePath: '/src/plan.puml', line: index + 1 }));
const records = (text: string, pages = 1) => readDrawRecords(text, lines(text), pages);
const bind = (id: string, body: string) => detailsOf(pageOf(id), records(`@startuml\n${body}\n@enduml`).get(1)?.details, { scene: 'plan.excalidraw' });
const details = (id: string, body: string) => bind(id, body)?.report;
const codes = (work: () => unknown) => {
  try {
    work();
  } catch (error) {
    return (error as { diagnostics: Array<{ code: string; line?: number }> }).diagnostics.map(item => [item.code, item.line]);
  }
  return [];
};

describe('details records', () => {
  it('keeps the lines of a details block exactly, and reads sources with quoted values', () => {
    const text = [
      '@startuml', "/' LM_Details(api)", '  Indented **text**  ', '', '```text', "it's", '```', "'/",
      "' LM_Sources(api, docs/a.md:3-9, \"b, c.md\",  docs/x.md )", "  /' LM_Details(\"two words\")", 'Second.', "  '/", '@enduml',
    ].join('\n');
    expect(records(text).get(1)!.details).toEqual([
      { name: 'api', details: "  Indented **text**  \n\n```text\nit's\n```", origin: { sourcePath: '/src/plan.puml', line: 2 } },
      { name: 'api', sources: ['docs/a.md:3-9', 'b, c.md', 'docs/x.md'], origin: { sourcePath: '/src/plan.puml', line: 9 } },
      { name: 'two words', details: 'Second.', origin: { sourcePath: '/src/plan.puml', line: 10 } },
    ]);
  });

  it('gives records their page as Draw records, and ignores them inside another block comment', () => {
    const text = "@startuml\n' LM_Sources(a, x.md)\nnewpage\n/'\n' LM_Sources(hidden, y.md)\n'/\n/' LM_Details(b)\nB.\n'/\n@enduml";
    const read = records(text, 2);
    expect([...read.keys()]).toEqual([1, 2]);
    expect(read.get(1)!.details.map(record => record.name)).toEqual(['a']);
    expect(read.get(2)!.details.map(record => record.name)).toEqual(['b']);
    expect(codes(() => records("@startuml\n' LM_Sources(a, x.md)\nnewpage\nnewpage\n@enduml", 2))).toEqual([['DRAW_RECORD_PAGE', 2]]);
    // The block content is text, so a 'draw: line or newpage inside it is not read.
    expect([...records("@startuml\n/' LM_Details(a)\nnewpage\n'draw: place a at (1, 1)\n'/\n@enduml").get(1)!.place]).toEqual([]);
  });

  it('refuses every other comment form, before pages are known, apart from the page refusals of draw records', () => {
    const text = [
      '@startuml',
      "' LM_Details(api, \"Text.\")",
      "/' LM_Sources(api, x.md)",
      "'/",
      "/' LM_Details(api) Text. '/",
      "/' LM_Details(api)",
      'Text.',
      "end '/",
      "' LM_Sources(api)",
      "' LM_Sources(api, , x.md)",
      "' LM_Sources(api, \"x.md)",
      "Alice -> Bob: after /' LM_Details(Alice) '/",
      "'draw: bogus",
      '@enduml',
    ].join('\n');
    const scan = scanDrawRecords(text, lines(text));
    expect(scan.forms.map(problem => [problem.code, problem.line])).toEqual([2, 3, 5, 8, 9, 10, 11, 12].map(line => ['DRAW_DETAILS_FORM', line]));
    expect(scan.forms[7]!.message).toContain('cannot end a line');
    // A malformed 'draw: record stays with the refusals that need the pages.
    expect(scan.problems.map(problem => [problem.code, problem.line])).toEqual([['DRAW_COMMAND_UNKNOWN', 13]]);
    expect(codes(() => records("@startuml\n/' LM_Details(api)\nNever closed.\n@enduml"))).toEqual([['DRAW_DETAILS_FORM', 2]]);
    // A record word inside an ordinary comment is not a record.
    expect(codes(() => records("@startuml\n' see LM_Detailsfoo\n/' LM_Detailed notes\n'/\n@enduml"))).toEqual([]);
  });

  it('refuses a block that the expansion closes at the end of an included file', () => {
    const text = "@startuml\n/' LM_Details(api)\nText.\n'/\n@enduml";
    const origins = lines(text);
    // Lines 2 and 3 come from meta.inc, which ends inside the block; the expansion adds the closer at the include line.
    origins[1] = { sourcePath: '/src/meta.inc', line: 1 };
    origins[2] = { sourcePath: '/src/meta.inc', line: 2 };
    origins[3] = { sourcePath: '/src/plan.puml', line: 2 };
    const scan = scanDrawRecords(text, origins);
    expect(scan.forms).toEqual([expect.objectContaining({ code: 'DRAW_DETAILS_FORM', sourcePath: '/src/meta.inc', line: 1, message: expect.stringContaining('in its file') })]);
    expect(scan.found).toEqual([]);
  });

  it('refuses a block whose lines are not consecutive in its file, as !includesub leaves them', () => {
    const text = "@startuml\n/' LM_Details(Alice)\nFirst paragraph.\nLast paragraph.\n'/\n@enduml";
    const origins = lines(text);
    // meta.inc lines 2, 3, 7 and 8: the selected parts around !endsub and !startsub.
    [2, 3, 7, 8].forEach((line, index) => { origins[index + 1] = { sourcePath: '/src/meta.inc', line }; });
    const scan = scanDrawRecords(text, origins);
    expect(scan.forms).toEqual([expect.objectContaining({ code: 'DRAW_DETAILS_FORM', sourcePath: '/src/meta.inc', line: 2, message: expect.stringContaining('!startsub') })]);
    expect(scan.found).toEqual([]);
  });

  it('leaves every call to PlantUML, whatever procedures the source defines, and explains a raw block PlantUML cannot draw', () => {
    const scan = (text: string) => scanDrawRecords(text, lines(text));
    // Empty and drawing procedures, overloads and a stub in an earlier diagram: none makes a call a record or a refusal.
    for (const text of [
      '@startuml\n!unquoted procedure LM_Details($id, $text)\n!endprocedure\nnote over Alice\nLM_Details(Alice, "dropped")\nend note\n@enduml',
      '@startuml\n!unquoted procedure LM_Details($id, $text)\nAlice -> Bob: $text\n!endprocedure\n!unquoted procedure LM_Details($id, $text, $style)\n!endprocedure\nLM_Details(Alice, "drawn")\n@enduml',
      '@startuml\n!unquoted procedure LM_Details($id, $text)\n!endprocedure\n@enduml\n@startuml\nnote over Alice\nLM_Details(Alice, "visible")\nend note\n@enduml',
    ]) {
      const read = scan(text);
      expect([read.forms, read.found, read.rawDetails], text).toEqual([[], [], []]);
    }
    const plain = '@startuml\nnote over Alice <<team:loan>>\nLM_Details(Alice, "displayed")\nend note\nLM_Details(api) <<MARKDOWN\n@enduml';
    const read = scan(plain);
    expect(read.rawDetails.map(entry => [entry.origin.line, entry.head])).toEqual([[5, 'LM_Details(api)']]);
    const failed = (line: number) => new DrawSourceError([{ code: 'PLANTUML_FAILED', path: '/plantuml', severity: 'error', message: 'Syntax error', sourcePath: '/src/plan.puml', line, column: 1 }]);
    expect(codes(() => { throw detailsCallFailure(failed(5), read); })).toEqual([['DRAW_DETAILS_FORM', 5]]);
    expect((detailsCallFailure(failed(5), read) as DrawSourceError).diagnostics[0]!.message).toContain("/' LM_Details(api)");
    // A failure at a plain call stays PlantUML's, as on 745c4ed.
    const call = failed(3);
    expect(detailsCallFailure(call, read)).toBe(call);
  });

  it('finds a details block that the selected lines of an included file hold only in part', () => {
    const numbered = (text: string) => text.split('\n').map((value, index) => ({ text: value, line: index + 1 }));
    const pick = (lines: ReturnType<typeof numbered>, keep: number[]) => lines.filter(entry => keep.includes(entry.line));
    // The opening line is outside the sub, a body line inside it that looks like a sources record.
    const wrong = numbered("/' LM_Details(Alice)\nExample of syntax.\n!startsub selected\n' LM_Sources(Bob, docs/example.md)\n'/\nAlice -> Bob: selected\n!endsub");
    expect(partlySelectedDetails(wrong, pick(wrong, [4, 5, 6]), '/src/meta.inc')).toMatchObject({ code: 'DRAW_DETAILS_FORM', sourcePath: '/src/meta.inc', line: 1 });
    // Wholly outside or wholly inside the selection: nothing to refuse.
    const outside = numbered("!startsub other\n /' LM_Details(Alice)\nHidden details.\n'/\n!endsub\n!startsub selected\nAlice -> Bob: selected\n!endsub");
    expect(partlySelectedDetails(outside, pick(outside, [7]), '/src/meta.inc')).toBeUndefined();
    const inside = numbered("!startsub selected\n /' LM_Details(Alice)\nIntroduction.\n' Selected part of the details.\n'/\nAlice -> Bob: selected\n!endsub");
    expect(partlySelectedDetails(inside, pick(inside, [2, 3, 4, 5, 6]), '/src/meta.inc')).toBeUndefined();
    // A block left open at the end of the file counts to its last line.
    const open = numbered("!startsub selected\n/' LM_Details(Alice)\n!endsub\nText.");
    expect(partlySelectedDetails(open, pick(open, [2]), '/src/meta.inc')).toMatchObject({ line: 2 });
  });

  it('finds a diagram boundary inside a details block of a whole file', () => {
    const numbered = (text: string) => text.split('\n').map((value, index) => ({ text: value, line: index + 1 }));
    expect(detailsBlockBoundary(numbered("@startuml\nAlice -> Bob: before\n/' LM_Details(Alice)\n@startuml\n'/\n@enduml"), '/src/plan.puml'))
      .toMatchObject({ code: 'DRAW_DETAILS_FORM', line: 4, sourcePath: '/src/plan.puml' });
    expect(detailsBlockBoundary(numbered("@startuml\n/' LM_Details(Alice)\n```text\n@enduml '/"), '/src/meta.inc')).toMatchObject({ line: 4 });
    // An @end line before the first diagram bounds nothing.
    expect(detailsBlockBoundary(numbered("/' LM_Details(Alice)\n@enduml\n'/\n@startuml\nAlice -> Bob: selected\n@enduml"), '/src/meta.inc')).toBeUndefined();
    expect(detailsBlockBoundary(numbered("@startuml\n/' LM_Details(Alice)\n@enduml\n'/"), '/src/meta.inc')).toMatchObject({ line: 3 });
    // Elsewhere a boundary is PlantUML's own business.
    expect(detailsBlockBoundary(numbered("@startuml\n/' notes\n@startuml\n'/\n/' LM_Details(a)\ntext\n'/\n@enduml"), '/src/plan.puml')).toBeUndefined();
  });
});

describe('binding details to the scene', () => {
  it('binds records to named elements by full name or unique last segment, joining repeats (case 02)', () => {
    const report = details('02', [
      "/' LM_Details(loan_api)", 'Handles **loan** requests.', "'/", "' LM_Sources(loan_api, docs/adr/0007-loans.md, docs/loans.md)",
      "' LM_Sources(library_loans.reader_web, web/form.tsx:10-42)", "/' LM_Details(reader_web)", 'First.', "'/", "/' LM_Details(reader_web)", 'Second.', "'/",
    ].join('\n'))!;
    expect(report).toEqual({
      version: 1, page: 1, scene: 'plan.excalidraw',
      elements: [
        { name: 'library_loans.loan_api', kind: 'entity', sceneId: 'entity:library_loans.loan_api/shape', details: 'Handles **loan** requests.',
          detailsFormat: 'commonmark-v1', sources: ['docs/adr/0007-loans.md', 'docs/loans.md'] },
        { name: 'library_loans.reader_web', kind: 'entity', sceneId: 'entity:library_loans.reader_web/shape', details: 'First.\n\nSecond.',
          detailsFormat: 'commonmark-v1', sources: ['web/form.tsx:10-42'] },
      ],
    });
    const page = pageOf('02');
    for (const entry of report.elements) {
      expect(page.elements.find(element => element.id === entry.sceneId)!.customData).toMatchObject({ plantuml: { name: entry.name } });
    }
    expect(() => confirmDetails({ report, origins: [] }, page)).not.toThrow();
  });

  it('binds a database to its binding frame, a participant to its lifeline, and writes nothing for a page without records', () => {
    expect(details('06', "' LM_Sources(reading_store, db/readings.sql)")!.elements).toEqual([
      { name: 'reading_store', kind: 'entity', sceneId: 'entity:reading_store/bindingFrame', sources: ['db/readings.sql'] },
    ]);
    expect(details('08', "/' LM_Details(client)\nStarts a reservation.\n'/")!.elements[0]).toMatchObject({ name: 'client', kind: 'participant', sceneId: 'participant:client/lifeline' });
    expect(details('06', '')).toBeUndefined();
  });

  it('refuses a missing name, an element without a name, a link and an ambiguous segment, with their lines', () => {
    expect(codes(() => details('02', "' LM_Sources(loan_gateway, x.md)"))).toEqual([['DRAW_NAME_UNKNOWN', 2]]);
    // Activity steps have no names; a visible label is not one.
    expect(codes(() => details('05', "/' LM_Details(\"Parcel scanned\")\nFirst scan.\n'/"))).toEqual([['DRAW_NAME_UNKNOWN', 2]]);
    expect(codes(() => details('06', "' LM_Sources(sensor_hub->normalizer, x.md)\n' LM_Sources(normalizer-reading_store, y.md)")))
      .toEqual([['DRAW_DETAILS_UNSUPPORTED', 2], ['DRAW_DETAILS_UNSUPPORTED', 3]]);
    // Two named elements that no link joins: the name is unknown, not a link.
    const missing = () => details('06', "' LM_Sources(sensor_hub->dashboard, x.md)");
    expect(codes(missing)).toEqual([['DRAW_NAME_UNKNOWN', 2]]);
    const page = pageOf('02');
    const copy = structuredClone(page.elements.find(element => element.id === 'entity:library_loans.loan_api/shape')!);
    page.elements.push({ ...copy, id: 'entity:other.loan_api/shape', customData: { plantuml: { kind: 'entity', name: 'other.loan_api', part: 'shape' } } });
    const read = records("@startuml\n' LM_Sources(loan_api, x.md)\n@enduml").get(1)!.details;
    expect(codes(() => detailsOf(page, read))).toEqual([['DRAW_NAME_AMBIGUOUS', 2]]);
  });

  it('refuses empty or oversized details, sources of another form and more than 16 sources', () => {
    const many = Array.from({ length: 9 }, (_, index) => `s${index}.md`).join(', ');
    expect(codes(() => details('06', [
      "/' LM_Details(normalizer)", '   ', "'/",
      "' LM_Sources(normalizer, ../outside.md, /abs.md, https://example.test/a, HTTPS://example.test/a)",
      `' LM_Sources(dashboard, ${many})`, `' LM_Sources(dashboard, ${many})`,
      "/' LM_Details(sensor_hub)", 'x'.repeat(16_384), "'/", "/' LM_Details(sensor_hub)", 'y', "'/",
    ].join('\n')))).toEqual([
      ['DRAW_DETAILS_INVALID', 2], ['DRAW_DETAILS_INVALID', 5], ['DRAW_DETAILS_INVALID', 5], ['DRAW_DETAILS_INVALID', 5], ['DRAW_DETAILS_INVALID', 5],
      ['DRAW_DETAILS_INVALID', 7], ['DRAW_DETAILS_INVALID', 11],
    ]);
    // Exactly 16 sources and 16384 characters are allowed.
    const eight = Array.from({ length: 8 }, (_, index) => `s${index}.md`).join(', ');
    expect(details('06', `' LM_Sources(dashboard, ${eight})\n' LM_Sources(dashboard, ${eight})\n/' LM_Details(dashboard)\n${'x'.repeat(16_384)}\n'/`)!.elements[0]!.sources).toHaveLength(16);
  });

  it('confirms each entry against the written scene by id and name, at the line of its first record', () => {
    const page = pageOf('02');
    const binding: DetailsBinding = bind('02', "\n' LM_Sources(loan_api, x.md)")!;
    expect(binding.report.elements.map(entry => entry.sceneId)).toEqual(['entity:library_loans.loan_api/shape']);
    expect(() => confirmDetails(binding, page)).not.toThrow();
    const entry = binding.report.elements[0]!;
    for (const changed of [{ sceneId: 'entity:missing/shape' }, { name: 'library_loans.reader_web' }]) {
      const report = { ...binding.report, elements: [{ ...entry, ...changed }] };
      expect(codes(() => confirmDetails({ ...binding, report }, page))).toEqual([['DRAW_DETAILS_UNBOUND', 3]]);
    }
    const deleted = { elements: page.elements.map(element => (element.id === entry.sceneId ? { ...element, isDeleted: true } : element)) };
    expect(codes(() => confirmDetails(binding, deleted))).toEqual([['DRAW_DETAILS_UNBOUND', 3]]);
  });
});

describe('the details file contract', () => {
  // The field table of docs/contracts/package.md is the schema; every file the build writes must follow it.
  const table = readFileSync(join(import.meta.dirname, '../../docs/contracts/package.md'), 'utf8')
    .split('### Details and sources')[1]!.split('\n### ')[0]!.split('\n').filter(line => /^\| `/.test(line))
    .map(line => line.split('|').map(cell => cell.trim()))
    .map(([, field, type]) => ({ field: field!.replace(/`/g, ''), type: type! }));
  const typeOf = (value: unknown) => (Array.isArray(value) ? (value.every(item => typeof item === 'string') ? 'array of strings' : 'array') : typeof value);

  it('documents exactly the fields the file has, with their types', () => {
    const report = details('02', "/' LM_Details(loan_api)\nText.\n'/\n' LM_Sources(loan_api, x.md)\n' LM_Sources(reader_web, y.md)")!;
    const documented = new Map(table.map(row => [row.field, row.type]));
    const top = Object.keys(report).sort();
    expect(top).toEqual([...documented.keys()].filter(field => !field.includes('.')).sort());
    for (const key of top) expect(typeOf((report as unknown as Record<string, unknown>)[key]), key).toBe(documented.get(key));
    const entryFields = [...documented.keys()].filter(field => field.startsWith('elements[].')).map(field => field.slice('elements[].'.length));
    const seen = new Set<string>();
    for (const entry of report.elements) {
      for (const [key, value] of Object.entries(entry)) {
        seen.add(key);
        expect(entryFields, key).toContain(key);
        expect(typeOf(value), key).toBe(documented.get(`elements[].${key}`));
      }
      // Required entry fields; details and sources are optional, detailsFormat goes with details.
      expect(Object.keys(entry)).toEqual(expect.arrayContaining(['name', 'kind', 'sceneId']));
      expect('details' in entry).toBe('detailsFormat' in entry);
    }
    expect([...seen].sort()).toEqual([...entryFields].sort());
    expect(report.version).toBe(1);
  });
});
