import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as sourceApi from '@locus-forge/locus-draw/source';
const { parsePlantumlSource, printPlantumlSource, parseDiagramSourceText, validateDiagramSource,
  DrawSourceError, parseRelationshipBody, isPlainText, citationDiagnostics, toDrawing } = sourceApi;

assert.equal('compileDiagramSource' in sourceApi, false);
assert.equal(typeof toDrawing, 'function');
const packageJson = JSON.parse(await readFile(new URL('./node_modules/@locus-forge/locus-draw/package.json', import.meta.url), 'utf8'));
assert.equal(packageJson.name, '@locus-forge/locus-draw');
assert.equal(packageJson.exports['./source'].import, './dist/source/index.js');
// Recognized includes must remain data even when their targets do not exist.
globalThis.fetch = () => { throw new Error('Source import attempted network I/O.'); };
const text = '@startuml sample\n!include https://unreachable.invalid/C4_Component.puml\n!include /does/not/exist/locus-map.puml\n'
  + 'LM_Question("Where does the request go?")\ntitle Sample\nskinparam linetype ortho\n'
  + 'Component(api, "API")\nContainerDb(db, "Store")\nRel(api, db, "writes")\nLM_Sources(api, "src/api.ts:1-4")\n@enduml\n';
const result = parsePlantumlSource(text, { sourcePath: 'sample.puml' });
assert.deepEqual(result.diagnostics, []);
assert.equal(result.source.nodes[0].sources[0], 'src/api.ts:1-4');
assert.deepEqual(parsePlantumlSource(printPlantumlSource(result.source)).source, result.source);
assert.deepEqual(parseDiagramSourceText(JSON.stringify(result.source)), result.source);
assert.deepEqual(validateDiagramSource(result.source), result.source);
const drawing = toDrawing(result.source);
assert.equal(drawing.id, result.source.id);
assert.equal(drawing.profile, result.source.profile);
assert.deepEqual(drawing.nodes.map(node => node.id), ['api', 'db']);
assert.deepEqual(drawing.edges.map(edge => [edge.id, edge.from, edge.to, edge.displayText, edge.authoredText]),
  [['api-db', 'api', 'db', 'writes', 'writes']]);
assert.deepEqual(drawing.page, { title: 'Sample', question: 'Where does the request go?', notes: [], legend: false });
assert.doesNotMatch(JSON.stringify(drawing), /"(?:schemaVersion|evidence|assets|sources)"/);
assert.throws(() => parsePlantumlSource(text.replace('Rel(api, db,', 'Rel(api, missing,')), error => error instanceof DrawSourceError
  && error.code === 'DRAW_SOURCE_FAILED' && error.diagnostics.some(row => row.code === 'ALIAS_UNKNOWN' && row.line === 9 && row.column === 10));
assert.throws(() => parsePlantumlSource(text.replace('!include /does/not/exist/locus-map.puml', '!include /tmp/private.puml')), error => error instanceof DrawSourceError
  && error.diagnostics.some(row => row.code === 'PREPROCESSOR_UNSUPPORTED'));
assert.throws(() => parseDiagramSourceText('{"id":1,"id":2}'), error => error instanceof DrawSourceError && error.diagnostics[0].code === 'DUPLICATE_KEY');
assert.deepEqual(citationDiagnostics('../private:1').map(row => row.code), ['UNSAFE_PATH']);
const serialized = new Function(isPlainText.toString() + '\n' + parseRelationshipBody.toString() + '\nreturn parseRelationshipBody;')();
for (const body of ['Paragraph\n\n## Heading\n- First\n- Second\n```sh\nnot executed\n```', '```js\nblocked\n```', '<b>blocked</b>', null]) {
  assert.deepEqual(serialized(body), parseRelationshipBody(body));
}
console.log(JSON.stringify({ package: packageJson.name, version: packageJson.version, sourceOnlyImports: true,
  roundTrip: true, drawingProjection: true, errorsAndLocations: true, includesNotExecuted: true, serializedGrammar: true }));
