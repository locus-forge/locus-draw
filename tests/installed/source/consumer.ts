import { parseDiagramSourceText, parsePlantumlSource, validateDiagramSource, DrawSourceError,
  type DiagramSource, type SourceDiagnostic, type PlantumlSourceResult } from '@locus-forge/locus-draw/source';
const candidate: unknown = {};
const source: Readonly<DiagramSource> = validateDiagramSource(candidate);
const parsed: PlantumlSourceResult = parsePlantumlSource('');
const json: Readonly<DiagramSource> = parseDiagramSourceText('');
const label: string = source.nodes[0].label;
if (source.layout.mode === 'grid') {
  const cell: [number, number] = source.layout.cells[source.nodes[0].id];
  void cell;
}
if (source.layout.mode === 'explicit') {
  const x: number = source.layout.positions[source.nodes[0].id].x;
  void x;
}
const errors: SourceDiagnostic[] = new DrawSourceError([]).diagnostics;
// @ts-expect-error The admitted root is frozen, not a mutable declaration.
source.title = 'Changed';
// @ts-expect-error Unknown routing is not admitted.
const invalid: DiagramSource['layout'] = { mode: 'auto', routing: 'spline' };
// @ts-expect-error Source admission returns source data, not a Map compilation result.
source.model;
void [parsed, json, label, errors, invalid];
