import { expect, it } from 'vitest';
import { toDrawing, parsePlantumlSource, printPlantumlSource, type DiagramSource } from '../../src/source/index.js';
import { buildScene, presentation } from '../../src/scene/index.js';
import { drawingModel } from '../../src/scene/input.js';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';

const profiles = ['editorial-v4', 'c4-modern-v2'] as const;
const nodes: DiagramSource['nodes'] = [
  { id: 'act', label: 'Run the task build', body: 'Build a local project.' },
  { id: 'server', label: 'Локальный сервер проверки исходных документов', technology: 'Node.js', tag: 'API', badge: 'Preview', status: 'proposed' },
  { id: 'store', label: 'Archive', kind: 'store' },
  { id: 'gate', label: 'Approved?', kind: 'decision', badge: 'Review' },
  { id: 'file', label: 'Status report', kind: 'artifact' },
  { id: 'reader', label: 'Reader', kind: 'person', external: true },
  { id: 'runtime', label: 'Runtime', kind: 'container' },
  { id: 'system', label: 'System', kind: 'system' },
];
it.each(profiles)('%s preserves canonical facts and measures each tier in both font styles', async profile => {
  const source: DiagramSource = { schemaVersion: 1, id: 'review', title: 'Review', profile, nodes, language: 'ru',
    layout: { mode: 'grid', cells: Object.fromEntries(nodes.map((n,i) => [n.id,[Math.floor(i / 4),i % 4]])) } };
  const input = toDrawing(parsePlantumlSource(printPlantumlSource(source)).source);
  expect(input.nodes[0].technical.type).toBe('Component');
  const legend = presentation.nativeLegend(drawingModel(input));
  expect(legend.roles).toContainEqual(expect.objectContaining({ glyph: 'person', strokeStyle: 'dashed', label: expect.stringContaining('Внешний') }));
  for (const style of ['default', 'handwritten'] as const) {
    const build = buildScene(input, { runtime: await createLayoutRuntime(), style });
    const get = (id: string, role: string) => build.elements.find(e => e.id === 'lm:node:' + id + ':' + role);
    const name = get('server', 'name')!, badge = get('server', 'badge-shape')!;
    expect(name.text).toContain('\n');
    expect(badge.y).toBeGreaterThanOrEqual(name.y + name.height!);
    const modern = profile === 'c4-modern-v2';
    expect(name.fontSize).toBe(modern ? 24 : 20);
    const metadata = get('server', modern ? 'type' : 'technology')!;
    expect(metadata).toMatchObject({ text: modern ? '[Компонент: Node.js]' : 'Node.js', fontSize: modern ? 14 : 13 });
    expect(metadata.y).toBeGreaterThanOrEqual(badge.y + badge.height!);
    expect(get('server','tag')?.originalText).toBe('API');
    expect(get('server','claim')?.originalText).toBe('Предложение');
    expect(get('act','icon-badge')).toBeUndefined();
    expect(!!get('act','icon-body')).toBe(modern);
    expect(!!get('act','type')).toBe(modern);
    if (!modern) expect(get('act','name')?.x).toBe(get('act','responsibility')?.x);
    for (const id of ['store', 'gate']) {
      const frame = get(id,'shape')!, meta = get(id,'type')!;
      expect(meta.textAlign).toBe('center');
      expect(meta.x + meta.width! / 2).toBeCloseTo(frame.x + frame.width! / 2);
      expect(meta.y).toBeGreaterThan(get(id,'name')!.y);
    }
    const cap = get('store','card-cap')!, fold = get('file','card-fold')!;
    expect(get('store','name')!.y).toBeGreaterThanOrEqual(cap.y + cap.height!);
    expect(get('file','name')!.x + get('file','name')!.width!).toBeLessThanOrEqual(fold.x);
    expect(get('reader','shape')?.strokeStyle).toBe('dashed');
  }
});
