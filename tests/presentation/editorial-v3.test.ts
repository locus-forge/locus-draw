import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { expect, it } from 'vitest';
import { parsePlantumlSource, printPlantumlSource, toDrawing, type DiagramSource } from '../../src/source/index.js';
import { buildDrawing } from '../../src/standalone/node/build.js';
import { resolvedLegend } from '../../src/presentation/page.js';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';
import { semanticElementId } from '../../src/presentation/identity.js';
import { buildScene, presentation } from '../../src/scene/index.js';
import { drawingModel } from '../../src/scene/input.js';

const source: DiagramSource = {
  schemaVersion: 1, id: 'review', title: 'Review flow', profile: 'editorial-v3',
  nodes: [
    { id: 'editor', label: 'Reviewer', kind: 'person' },
    { id: 'gate', label: 'Accept changes?', kind: 'decision', tag: 'CHECK', status: 'proposed' },
    { id: 'store', label: 'Archive', kind: 'store' },
    { id: 'tool', label: 'Publisher', kind: 'external' },
    { id: 'report', label: 'Report', kind: 'artifact', status: 'unknown' },
    { id: 'service', label: 'Repository', kind: 'component', size: 'extra-wide', tone: 'positive' },
  ],
  relations: [{ id: 'approve', from: 'gate', to: 'store', label: 'Accept' }],
  layout: { mode: 'grid', cells: { editor: [0,0], gate: [0,1], store: [0,2], tool: [1,0], report: [1,1], service: [1,2] } },
};

it('round-trips a decision annotation and rejects ambiguous, repeated and unknown targets with locations', () => {
  const printed = printPlantumlSource(source);
  expect(printed).toContain('LM_Decision(gate)');
  const parsed = parsePlantumlSource(printed).source;
  expect(printPlantumlSource(parsed)).toBe(printed);
  expect(toDrawing(parsed).nodes).toEqual(toDrawing(source).nodes);
  const decision = toDrawing(parsed).nodes.find(node => node.id === 'gate')!;
  expect(decision.kind).toBe('decision');
  expect(Object.hasOwn(decision.technical, 'type')).toBe(false);
  const annotation = printed.split('\n').findIndex(line => line === 'LM_Decision(gate)') + 1;
  for (const [invalid, code, line] of [
    [printed.replace('editorial-v3', 'editorial-v2'), 'PROFILE_KIND', annotation],
    [printed.replace('LM_Decision(gate)', 'LM_Decision(missing)'), 'LM_TARGET_UNKNOWN', annotation],
    [printed.replace('LM_Decision(gate)', 'LM_Decision(gate)\nLM_Decision(gate)'), 'LM_DUPLICATE', annotation + 1],
    [printed.replace('LM_Decision(gate)', 'LM_Decision(store)'), 'PROFILE_KIND', annotation],
    [printed.replace('LM_Decision(gate)', 'LM_Decision(report)'), 'PROFILE_KIND', annotation],
    [printed.replace('LM_Decision(gate)', 'LM_Decision(tool)'), 'PROFILE_KIND', annotation],
  ] as const) expect(() => parsePlantumlSource(invalid)).toThrowError(expect.objectContaining({
    diagnostics: expect.arrayContaining([expect.objectContaining({ code, line })]),
  }));
});

it('measures a role header, preserves the authored copy, and matches both guides to visible card faces', async () => {
  const input = toDrawing(source), model = drawingModel(input);
  const template = presentation.modelCardTemplate(model);
  const guide = presentation.nativeLegend(model, { template });
  const build = buildScene(input, { runtime: await createLayoutRuntime() });
  for (const node of model.nodes) {
    const get = (role: string) => build.elements.find(e => e.id === semanticElementId('node', node.id, role));
    const frame = get('shape')!, face = get('card-outline') ?? frame, badge = get('icon-badge')!, type = get('type')!;
    const name = get('name')!;
    expect(badge.y + badge.height!).toBeLessThanOrEqual(name.y);
    expect(badge.x + badge.width!).toBeLessThan(type.x);
    expect(get('icon-body')).toBeDefined();
    const row = resolvedLegend(model)!.items.find(i => i.sample.node === node.id)!;
    expect(build.elements.find(e => e.id.endsWith(':legend:' + row.id + ':sample'))).toMatchObject({
      strokeColor: face.strokeColor, backgroundColor: face.backgroundColor, strokeStyle: face.strokeStyle, strokeWidth: face.strokeWidth,
    });
    expect(guide.roles).toContainEqual(expect.objectContaining({ fill: face.backgroundColor, stroke: face.strokeColor, strokeStyle: face.strokeStyle }));
    if (node.id === 'store') expect(badge.y).toBeGreaterThanOrEqual(get('card-cap')!.y + get('card-cap')!.height!);
    if (node.id === 'gate') {
      expect(frame.strokeColor).toBe('transparent');
      expect(get('tag')?.originalText).toBe('CHECK');
      expect(get('claim')?.originalText).toBe('Proposed');
    }
    if (node.id === 'tool') {
      expect(type.originalText).toMatch(/External/);
      expect(face.strokeStyle).toBe('dashed');
    }
    if (node.id === 'report') expect(face.strokeStyle).toBe('dotted');
  }
  expect(presentation.presentationLabels('en', 'editorial-v3').claims.current).toMatch(/external/);
  expect(guide.relations[0].arrowhead).toBe('triangle');
});

it('explains shared dashes in the exported page key and keeps native hatched samples in sync', async () => {
  const input = toDrawing({ ...source, language: 'ru', accent: 'editor' });
  const model = drawingModel(input);
  const legend = presentation.nativeLegend(model);
  expect(legend.roles.some(role => role.label?.includes('Акцент'))).toBe(true);
  input.guide = { title: 'Ключ', scope: '', fillLabel: '', appearance: '', claims: '', orderHint: '',
    roles: legend.roles as NonNullable<typeof input.guide>['roles'], relationKeys: legend.relations };
  const build = buildScene(input, { runtime: await createLayoutRuntime(), style: 'handwritten', handwrittenCardFill: 'hachure' });
  const heading = build.elements.find(e => e.id.endsWith(':legend:title:title'))!;
  expect(heading.originalText).toContain('Действующий внешний участник');
  expect(heading.originalText).toContain('Предложение');
  for (const id of ['tool', 'store', 'gate', 'report']) {
    const node = model.nodes.find(n => n.id === id)!;
    const resolved = presentation.resolveNativePresentation(node, {template: presentation.modelCardTemplate(model)});
    const role = legend.roles.find(r => r.fill === resolved.palette.fill && r.body === resolved.body && r.stroke === resolved.palette.stroke)!;
    const part = resolved.body === 'rectangle' ? 'shape' : 'card-outline';
    const face = build.elements.find(e => e.id === semanticElementId('node', id, part))!;
    const guide = build.elements.find(e => e.id.endsWith('key:role:' + role.id + ':' + (part === 'shape' ? 'sample' : part)));
    expect(guide).toMatchObject({ backgroundColor: face.backgroundColor, strokeColor: face.strokeColor,
      strokeWidth: face.strokeWidth, strokeStyle: face.strokeStyle, fillStyle: 'hachure', roughness: 1 });
  }
});

const chromiumPath = process.env.CHROMIUM_PATH ?? chromium.executablePath();
it.skipIf(!existsSync(chromiumPath)).each(['default', 'handwritten'] as const)(
  'exports the %s page with official restored bindings and a painted external swatch', async style => {
    const result = await buildDrawing(source, { chromiumPath, style });
    expect(result.checks.officialRestore).toBe(true);
    expect(result.checks.pngBytes).toBeGreaterThan(1000);
    const arrow = result.scene.elements.find(item => item.id === 'lm:edge:approve:arrow');
    expect(arrow).toMatchObject({ startBinding: { elementId: 'lm:node:gate:shape' }, endBinding: { elementId: 'lm:node:store:shape' } });
    expect(result.scene.elements.find(e => e.id.endsWith(':legend:title:title'))).toMatchObject({
      originalText: expect.stringContaining('Proposed claims have a label and dashed border'),
    });
    expect(result.scene.elements.some(e => e.id.includes(':legend:') && e.strokeColor === '#7E8A99' && e.strokeStyle === 'dashed')).toBe(true);
  }, 60000);
