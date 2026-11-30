import { describe, expect, it } from 'vitest';
import {
  EDITORIAL_PROFILE, EDITORIAL_V2_PROFILE, REGISTERED_SOURCE_PRESENTATION_PROFILES,
  isEditorialPresentationProfile, parseDiagramSourceText, parsePlantumlSource,
  printPlantumlSource, toDrawing, validateDiagramSource,
} from '../../src/source/index.js';
import { buildScene, presentation, splitElements } from '../../src/scene/index.js';
import { buildSceneSkeleton } from '../../src/presentation/skeleton.js';
import { protectedSceneParts } from '../../src/presentation/page.js';
import { drawingModel } from '../../src/scene/input.js';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';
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
const snapshot = (build: Pick<DrawSceneBuild, 'elements' | 'geometry'>): PresentationSnapshot => ({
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
    expect(element('shape')).toMatchObject({ type: 'rectangle', width: 320, strokeWidth: 1, roughness: 0, roundness: { type: 3, value: 4 } });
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

  it('fits a typical editorial heading on one line in handwriting', () => {
    const input = source(), title = 'Compile model and view';
    const drawing = toDrawing({ ...input, nodes: input.nodes.map(node => node.id === 'api' ? { ...node, label: title } : node) });
    const build = buildScene(drawing, { style: 'handwritten' });
    expect(build.elements.find(item => item.id === 'lm:node:api:name')).toMatchObject({ text: title, fontFamily: 5 });
    expect(inspectPresentation(drawing, snapshot(build)).valid).toBe(true);
  });

  it('reopens a narrow editorial page with a person icon and fixed outline', () => {
    const input = source();
    input.areas = [{ id: 'intake', title: 'Intake', nodes: ['api', 'analyst'], style: 'outline' }];
    input.page = { eyebrow: 'REQUEST FLOW', footer: 'Reviewed locally', legend: false };
    const drawing = toDrawing(input);
    const oldModel = { ...drawingModel(drawing), savedNarrowEditorial: true };
    const old = snapshot(splitElements(buildSceneSkeleton(oldModel).elements, protectedSceneParts(oldModel)));
    expect(old.elements.find(element => element.id === 'lm:node:analyst:shape')?.width).toBe(232);
    expect(inspectPresentation(drawing, old).diagnostics).toEqual([]);
    const editedHeading = structuredClone(old);
    editedHeading.elements.find(element => element.id === 'lm:node:api:name')!.fontSize = 14.5;
    expect(inspectPresentation(drawing, editedHeading, { baseline: old }).diagnostics).toEqual([]);
    expect(inspectPresentation(drawing, editedHeading).diagnostics).toEqual([]);
    const moved = structuredClone(old);
    moved.elements.find(element => element.id.endsWith(':question'))!.y += 3;
    expect(inspectPresentation(drawing, moved).diagnostics.some(d => d.code === 'PAGE_PART_POSITION_CHANGED')).toBe(true);
  });

  it('retains the protected-page diagnostic when the old width cannot fit a new title', () => {
    const input = source();
    input.nodes[0]!.label = 'Requests Requests Requests Requests Requests';
    const drawing = toDrawing(input);
    const edited = snapshot(buildScene(drawing));
    edited.elements.find(element => element.id.endsWith(':question'))!.y += 3;
    expect(inspectPresentation(drawing, edited).diagnostics.some(d => d.code === 'PAGE_PART_POSITION_CHANGED')).toBe(true);
  });

  it('moves a fresh wide below-note with a long-title card', async () => {
    const input = source();
    input.nodes = [{ id: 'api', label: 'Requests Requests Requests Requests Requests' }];
    input.layout = { mode: 'auto' };
    input.page = { legend: false, notes: [{ id: 'details', below: 'api', text: 'Supporting note' }] };
    const drawing = toDrawing(input);
    const original = snapshot(buildScene(drawing, { runtime: await createLayoutRuntime() }));
    const moved = structuredClone(original);
    for (const element of moved.elements) if (element.id.startsWith('lm:node:api:')) element.x += 80;
    const repaired = reconcilePresentation(drawing, original, moved);
    expect(repaired.status).toBe('repaired');
    expect(repaired.patches.find(patch => patch.elementId.endsWith(':note:details'))?.changes.x).toBe(
      original.elements.find(element => element.id.endsWith(':note:details'))!.x + 80,
    );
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
