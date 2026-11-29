import { parseCommonMarkBody, commonMarkVisibleText, type CommonMarkNode } from '@locus-forge/locus-draw/markdown';
import { printPlantumlPreview, type SourceNode } from '@locus-forge/locus-draw/source';
const node: SourceNode = { id: 'a', label: 'A', details: '# Heading', detailsFormat: 'commonmark-v1' };
const nodes: CommonMarkNode[] = parseCommonMarkBody(node.details).nodes;
const text: string = commonMarkVisibleText(nodes);
const preview: string = printPlantumlPreview({});
// @ts-expect-error Unknown body formats do not become new Markdown dialects.
const invalid: SourceNode = { id: 'a', label: 'A', detailsFormat: 'future' };
void [text, preview, invalid];
