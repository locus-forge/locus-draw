import { describe, expect, it } from 'vitest';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';
import {
  EDITORIAL_PROFILE, EDITORIAL_V2_PROFILE, REGISTERED_SOURCE_PRESENTATION_PROFILES,
  isEditorialPresentationProfile, parseDiagramSourceText, parsePlantumlSource,
  printPlantumlSource, toDrawing, validateDiagramSource,
} from '../../src/source/index.js';
import { buildScene, presentation } from '../../src/scene/index.js';
import { inspectPresentation, reconcilePresentation } from '../../src/geometry/index.js';
import type { DiagramSource } from '../../src/source/index.js';
import type { DrawSceneBuild, PresentationSnapshot } from '../../src/scene/types.js';

const source = (profile: DiagramSource['profile'] = EDITORIAL_V2_PROFILE): DiagramSource => ({
  schemaVersion: 1, id: 'request', title: 'Request intake', question: 'Who accepts the request?',
  profile, accent: 'api',
  nodes: [
    { id: 'api', label: 'Request API', tag: 'ENTRY', technology: '@demo/api', body: 'Accepts a request.' },
    { id: 'analyst', label: 'Analyst', kind: 'person', tag: 'ACTOR', body: 'Reviews the request.' },
  ],
  layout: { mode: 'explicit', positions: { api: { x: 80, y: 80 }, analyst: { x: 520, y: 80 } } },
  page: { legend: false },
});

/** Native conversion defaults; official browser conversion is checked by integration. */
const snapshot = (build: DrawSceneBuild): PresentationSnapshot => ({
  geometry: structuredClone(build.geometry),
  elements: build.elements.map(element => ({ angle: 0, isDeleted: false, groupIds: [], boundElements: [], ...element })),
});

describe('versioned editorial card presentation', () => {
  it('admits and round-trips the exact new source marker through JSON and PlantUML', () => {
    const input = source();
    input.areas = [{ id: 'intake', title: 'Intake', nodes: ['api', 'analyst'], style: 'outline' }];
    input.page = { eyebrow: 'REQUEST FLOW', footer: 'Reviewed locally', legend: {
      mode: 'declared', items: [{ id: 'entry', label: 'Request entry', sample: { node: 'api' } }],
    } };
    expect(EDITORIAL_PROFILE).toBe('editorial-v1');
    expect(EDITORIAL_V2_PROFILE).toBe('editorial-v2');
    expect(REGISTERED_SOURCE_PRESENTATION_PROFILES[EDITORIAL_V2_PROFILE]).toBe(EDITORIAL_V2_PROFILE);
    expect(isEditorialPresentationProfile(EDITORIAL_PROFILE)).toBe(true);
    expect(isEditorialPresentationProfile(EDITORIAL_V2_PROFILE)).toBe(true);
    expect(isEditorialPresentationProfile('editorial-v3')).toBe(false);
    expect(parseDiagramSourceText(JSON.stringify(input))).toEqual(input);
    const printed = printPlantumlSource(input), parsed = parsePlantumlSource(printed).source;
    expect(printed).toContain('LM_Profile("editorial-v2")');
    expect(printPlantumlSource(parsed)).toBe(printed);
    const drawing = toDrawing(parsed), build = buildScene(drawing);
    expect(drawing.profile).toBe(EDITORIAL_V2_PROFILE);
    expect(drawing.layout.presentation?.accent).toBe('api');
    expect(drawing.layout.areas?.[0].style).toBe('outline');
    expect(build.parts.some(part => part.role === 'area-shape')).toBe(true);
    expect(build.parts.some(part => part.kind === 'page')).toBe(true);
    expect(inspectPresentation(drawing, snapshot(build)).valid).toBe(true);
  });

  it('builds editable v2 tiers with an unboxed muted tag and a single subdued frame', () => {
    const drawing = toDrawing(source()), build = buildScene(drawing);
    const element = (role: string) => build.elements.find(item => item.id === `lm:node:api:${role}`)!;
    expect(build.parts.some(part => part.role === 'tag-shape')).toBe(false);
    expect(build.parts.find(part => part.subjectId === 'api' && part.role === 'shape')?.presentation).toBe(EDITORIAL_V2_PROFILE);
    expect(element('shape')).toMatchObject({ type: 'rectangle', strokeWidth: 1, roughness: 0, roundness: { type: 3, value: 4 } });
    expect(element('name')).toMatchObject({ type: 'text', text: 'Request API', originalText: 'Request API', fontSize: 20, fontFamily: 2 });
    expect(element('tag')).toMatchObject({ type: 'text', text: 'ENTRY', fontSize: 12, fontFamily: 2 });
    expect(element('technology')).toMatchObject({ text: '@demo/api', fontSize: 13, fontFamily: 2 });
    expect(element('responsibility')).toMatchObject({ text: 'Accepts a request.', fontSize: 14, fontFamily: 2 });
    expect(element('tag').strokeColor).not.toBe(element('name').strokeColor);
    expect(element('responsibility').y - element('technology').y).toBeGreaterThan(13 * 1.25);
    const template = presentation.modelCardTemplate({ ...drawing, presentationProfile: drawing.profile });
    expect(presentation.resolveNativePresentation(drawing.nodes[0], { template }).palette.fill).toBe('#F8ECE8');
    expect(presentation.nativeLegend({ ...drawing, presentationProfile: drawing.profile }, { template }).roles).toHaveLength(2);
  });

  it('wraps full copy at the selected editorial width and keeps existing card sizes', async () => {
    const input = source();
    input.nodes = [
      { id: 'api', label: 'Review the release candidate', size: 'extra-wide' },
      { id: 'long', label: 'Measure the response under typical conditions '.repeat(4).trim(),
        body: 'Record the observed timings and compare the full sample. '.repeat(4).trim(), size: 'extra-wide' },
      { id: 'regular', label: 'Review' },
      { id: 'wide', label: 'Review', size: 'wide' },
    ];
    input.layout = { mode: 'grid', cells: { api: [0, 0], long: [0, 1], regular: [1, 0], wide: [1, 1] } };
    const printed = printPlantumlSource(input);
    expect(printed).toContain('$tags="accent+extra-wide"');
    const parsed = parsePlantumlSource(printed).source;
    const drawing = toDrawing(parsed), build = buildScene(drawing, { runtime: await createLayoutRuntime() });
    const element = (node: string, role: string) => build.elements.find(item => item.id === `lm:node:${node}:${role}`)!;
    expect(element('api', 'shape')).toMatchObject({ width: 420, height: 96 });
    expect(element('api', 'name')).toMatchObject({ text: input.nodes[0].label, fontSize: 20 });
    expect(element('regular', 'shape').width).toBe(232);
    expect(element('wide', 'shape').width).toBe(232);
    const owner = element('long', 'shape');
    expect(owner.width).toBe(420);
    expect(owner.height).toBeGreaterThan(208);
    for (const [role, copy, size] of [
      ['name', input.nodes[1].label, 20], ['responsibility', input.nodes[1].body!, 14],
    ] as const) {
      const tier = element('long', role);
      expect(tier.originalText).toBe(copy);
      expect(tier.text!.replaceAll('\n', ' ')).toBe(copy);
      expect(tier.fontSize).toBe(size);
      expect(tier.y + tier.height!).toBeLessThanOrEqual(owner.y + owner.height!);
    }
    const saved = snapshot(build);
    expect(inspectPresentation(drawing, saved).diagnostics).toEqual([]);
    expect(reconcilePresentation(drawing, saved, saved).status).toBe('unchanged');
  });

  it('honors extra-wide before the automatic sequence participant width', () => {
    const input = source();
    input.nodes[0].size = 'extra-wide';
    const drawing = toDrawing(input);
    drawing.layout.family = 'sequence';
    drawing.layout.presentation!.routing = 'orthogonal';
    const build = buildScene(drawing);
    expect(build.elements.find(item => item.id === 'lm:node:api:shape')?.width).toBe(420);
    expect(build.elements.find(item => item.id === 'lm:node:analyst:shape')?.width).toBe(260);
  });

  it('restricts extra-wide to the effective editorial-v2 card template', () => {
    const input = source(EDITORIAL_PROFILE);
    input.nodes[0].size = 'extra-wide';
    expect(() => validateDiagramSource(input)).toThrow();
    input.profile = EDITORIAL_V2_PROFILE;
    const drawing = toDrawing(input);
    expect(() => buildScene({ ...drawing, template: EDITORIAL_PROFILE })).toThrow(/Invalid drawing/);
  });

  it('retains v1 boxed tags, typography, frame and measured person clearance', () => {
    const drawing = toDrawing(source(EDITORIAL_PROFILE)), build = buildScene(drawing);
    const element = (role: string) => build.elements.find(item => item.id === `lm:node:api:${role}`)!;
    expect(build.parts.filter(part => part.role === 'tag-shape')).toHaveLength(2);
    expect(element('shape')).toMatchObject({ strokeWidth: 1.2, roundness: { type: 3, value: 6 } });
    expect(element('tag')).toMatchObject({ fontSize: 13, fontFamily: 3 });
    expect(element('name')).toMatchObject({ fontSize: 19, fontFamily: 2 });
    expect(element('technology')).toMatchObject({ fontSize: 15, fontFamily: 3 });
    expect(element('responsibility')).toMatchObject({ fontSize: 15, fontFamily: 2 });
    for (const profile of [EDITORIAL_PROFILE, EDITORIAL_V2_PROFILE]) {
      const input = toDrawing(source(profile)), template = presentation.modelCardTemplate({ ...input, presentationProfile: input.profile });
      const anatomy = presentation.nativeCardLayout(input.nodes[1], {}, undefined, { template });
      expect(anatomy.tiers.find(tier => tier.role === 'name')!.y).toBeGreaterThanOrEqual(
        template.person.padding + template.person.glyphSize + template.person.glyphGap,
      );
    }
  });

  it.each([EDITORIAL_PROFILE, EDITORIAL_V2_PROFILE])('keeps %s admission strict and refuses mixed saved anatomy', profile => {
    const input = source(profile), drawing = toDrawing(input), saved = snapshot(buildScene(drawing));
    expect(inspectPresentation(drawing, saved).valid).toBe(true);
    expect(reconcilePresentation(drawing, saved, saved).status).toBe('unchanged');
    const mixed = structuredClone(saved);
    mixed.geometry.parts.find(part => part.kind === 'node' && part.role === 'shape')!.presentation =
      profile === EDITORIAL_PROFILE ? EDITORIAL_V2_PROFILE : EDITORIAL_PROFILE;
    expect(inspectPresentation(drawing, mixed).valid).toBe(false);
    expect(reconcilePresentation(drawing, saved, mixed).status).toBe('refused');
    const failure = (code: string) => expect.objectContaining({ diagnostics: expect.arrayContaining([expect.objectContaining({ code })]) });
    expect(() => validateDiagramSource({ ...input, profile: 'editorial-v3' })).toThrowError(failure('PROFILE_KIND'));
    expect(() => buildScene({ ...drawing, profile: 'editorial-v3' } as any)).toThrow(/Invalid drawing/);
    const { accent, ...withoutAccent } = input;
    expect(() => validateDiagramSource(withoutAccent)).toThrowError(failure('ACCENT_REQUIRED'));
    expect(() => validateDiagramSource({ ...input, nodes: input.nodes.map(node => node.id === accent ? { ...node, external: true } : node) }))
      .toThrowError(failure('ACCENT_EXTERNAL'));
    expect(() => validateDiagramSource({ ...input, nodes: input.nodes.map(node => ({ ...node, tag: 'lowercase' })) }))
      .toThrowError(failure('PROFILE_KIND'));
  });
});
