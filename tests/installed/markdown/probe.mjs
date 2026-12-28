import assert from 'node:assert/strict';
import { parseCommonMarkBody, commonMarkVisibleText } from '@locus-forge/locus-draw/markdown';
import { validateDiagramSource, parseDiagramSourceText } from '@locus-forge/locus-draw/source';
const body = '\n\tindent  \r\n\n# Heading\n\n```python\npath.split(\'/\')\n<node/>\n```\n';
const first = validateDiagramSource({
  schemaVersion: 1, id: 'installed', title: 'Installed', profile: 'c4-reference-v1',
  layout: { mode: 'auto' }, nodes: [{ id: 'api', label: 'API', details: body, detailsFormat: 'commonmark-v1' }],
});
assert.equal(first.nodes[0].details, body);
assert.deepEqual(parseDiagramSourceText(JSON.stringify(first)), first);
const parsed = parseCommonMarkBody(body);
assert.equal(parsed.error, null);
assert.match(commonMarkVisibleText(parsed.nodes), /path\.split\('\/'\)/);
assert.deepEqual(parseCommonMarkBody(''), { nodes: [], error: null });
globalThis.fetch = () => { throw new Error('Markdown import/parser attempted network I/O'); };
assert.equal(parseCommonMarkBody('<script>literal</script>').error, null);
console.log(JSON.stringify({ installedCommonMark: true, sourceRoundtrip: true, emptyDocument: true }));
