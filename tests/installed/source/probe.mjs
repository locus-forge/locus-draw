import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as sourceApi from '@locus-forge/locus-draw/source';
const { parseDiagramSourceText, validateDiagramSource,
  DrawSourceError, parseRelationshipBody, isPlainText, citationDiagnostics, toDrawing } = sourceApi;

assert.equal('compileDiagramSource' in sourceApi, false);
assert.equal(typeof toDrawing, 'function');
const packageJson = JSON.parse(await readFile(new URL('./node_modules/@locus-forge/locus-draw/package.json', import.meta.url), 'utf8'));
assert.equal(packageJson.name, '@locus-forge/locus-draw');
assert.equal(packageJson.exports['./source'].import, './dist/source/index.js');
globalThis.fetch = () => { throw new Error('Source import attempted network I/O.'); };
const source = validateDiagramSource({
  schemaVersion: 1, id: 'sample', title: 'Sample', profile: 'c4-reference-v1', question: 'Where does the request go?',
  nodes: [{ id: 'api', label: 'API', sources: ['src/api.ts:1-4'] }, { id: 'db', label: 'Store', kind: 'store' }],
  relations: [{ id: 'api-db', from: 'api', to: 'db', label: 'writes' }],
  layout: { mode: 'auto', routing: 'orthogonal' }, page: { legend: false },
});
assert.equal(source.nodes[0].sources[0], 'src/api.ts:1-4');
assert.deepEqual(parseDiagramSourceText(JSON.stringify(source)), source);
const drawing = toDrawing(source);
assert.equal(drawing.id, source.id);
assert.equal(drawing.profile, source.profile);
assert.deepEqual(drawing.nodes.map(node => node.id), ['api', 'db']);
assert.deepEqual(drawing.edges.map(edge => [edge.id, edge.from, edge.to, edge.displayText, edge.authoredText]),
  [['api-db', 'api', 'db', 'writes', 'writes']]);
assert.deepEqual(drawing.page, { title: 'Sample', question: 'Where does the request go?', notes: [], legend: false });
assert.doesNotMatch(JSON.stringify(drawing), /"(?:schemaVersion|evidence|assets|sources)"/);
assert.throws(() => validateDiagramSource({ ...source, relations: [{ ...source.relations[0], to: 'missing' }] }),
  error => error instanceof DrawSourceError && error.code === 'DRAW_SOURCE_FAILED'
    && error.diagnostics.some(row => row.code === 'BROKEN_REFERENCE' && row.path === '/relations/0/to'));
assert.throws(() => parseDiagramSourceText('{"id":1,"id":2}'), error => error instanceof DrawSourceError && error.diagnostics[0].code === 'DUPLICATE_KEY');
assert.deepEqual(citationDiagnostics('../private:1').map(row => row.code), ['UNSAFE_PATH']);
const serialized = new Function(isPlainText.toString() + '\n' + parseRelationshipBody.toString() + '\nreturn parseRelationshipBody;')();
for (const body of ['Paragraph\n\n## Heading\n- First\n- Second\n```sh\nnot executed\n```', '```js\nblocked\n```', '<b>blocked</b>', null]) {
  assert.deepEqual(serialized(body), parseRelationshipBody(body));
}
console.log(JSON.stringify({ package: packageJson.name, version: packageJson.version, sourceOnlyImports: true,
  roundTrip: true, drawingProjection: true, diagnosticPaths: true, serializedGrammar: true }));
