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
  it('round-trips repeated tones and paints native card and legend samples', () => {
    const { accent, ...input } = source();
    const nodes = input.nodes.map(node => ({ ...node, tone: 'negative' as const }));
    const toned = { ...input, nodes, page: { legend: { mode: 'auto' as const } } };
    const parsed = parsePlantumlSource(printPlantumlSource(toned)).source;
    expect(parsed.nodes.map(node => node.tone)).toEqual(['negative', 'negative']);
    const drawing = toDrawing(parsed);
    expect(drawing.layout.presentation?.nodeTones).toEqual({api: 'negative', analyst: 'negative'});
    const build = buildScene(drawing);
    for (const node of nodes) {
      const part = build.geometry.parts.find(p => p.subjectId === node.id && p.role === 'shape');
      expect(build.elements.find(el => el.id === part?.elementId)?.backgroundColor).toBe('#F9DEDD');
    }
    const sparse = { ...toned, nodes: [...nodes, { id: 'toString', label: 'Neutral card' }],
      layout: { mode: 'explicit' as const, positions: { api:{x:0,y:0}, analyst:{x:500,y:0}, toString:{x:1000,y:0} } } };
    expect(buildScene(toDrawing(sparse))).toBeTruthy();
    expect(() => validateDiagramSource({ ...toned, accent })).toThrow();
    expect(() => validateDiagramSource({ ...toned, profile: 'c4-reference-v1' })).toThrow();
    expect(() => validateDiagramSource({ ...toned, profile: 'editorial-v1' })).toThrow();
  });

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
    expect(isEditorialPresentationProfile('editorial-unknown')).toBe(false);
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

  it.each([EDITORIAL_V2_PROFILE, EDITORIAL_PROFILE])('reopens a narrow editorial page under %s', profile => {
    const input = source();
    input.areas = [{ id: 'intake', title: 'Intake', nodes: ['api', 'analyst'], style: 'outline' }];
    input.page = { eyebrow: 'REQUEST FLOW', footer: 'Reviewed locally', legend: false };
    input.nodes.push({ id: 'wide', label: 'Supporting context', size: 'extra-wide' });
    if (input.layout?.mode !== 'explicit') throw new Error('Expected explicit fixture positions.');
    input.layout.positions.wide = { x: 960, y: 80 };
    const drawing = { ...toDrawing(input), profile, template: EDITORIAL_V2_PROFILE };
    const oldModel = { ...drawingModel(drawing), savedNarrowEditorial: true };
    const old = snapshot(splitElements(buildSceneSkeleton(oldModel).elements, protectedSceneParts(oldModel)));
    expect(old.elements.find(element => element.id === 'lm:node:analyst:shape')?.width).toBe(232);
    expect(old.elements.find(element => element.id === 'lm:node:wide:shape')?.width).toBe(420);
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

  it('moves a narrow below-note without resizing under an explicit editorial template', async () => {
    const input = source();
    input.nodes = [{ id: 'api', label: 'Request API' }];
    input.layout = { mode: 'auto' };
    input.page = { legend: false, notes: [{ id: 'details', below: 'api', text: 'Supporting note' }] };
    const drawing = { ...toDrawing(input), profile: EDITORIAL_PROFILE, template: EDITORIAL_V2_PROFILE };
    const oldModel = { ...drawingModel(drawing), savedNarrowEditorial: true };
    const original = snapshot(splitElements(buildSceneSkeleton(oldModel, await createLayoutRuntime()).elements, protectedSceneParts(oldModel)));
    const note = original.elements.find(element => element.id.endsWith(':note:details'))!;
    expect(note.width).toBe(232);
    const moved = structuredClone(original);
    for (const element of moved.elements) if (element.id.startsWith('lm:node:api:')) element.x += 80;
    const repaired = reconcilePresentation(drawing, original, moved);
    expect(repaired.status).toBe('repaired');
    expect(repaired.patches.find(patch => patch.elementId === note.id)?.changes).toEqual({ x: note.x + 80 });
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
    expect(element('regular', 'shape').width).toBe(320);
    expect(element('wide', 'shape').width).toBe(320);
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

  it('keeps handwriting solid by default and lightens only the selected neutral hatching', () => {
    const input = source();
    input.relations = [{ id: 'review', from: 'api', to: 'analyst', line: 'dashed', colour: 'api', shape: 'straight' }];
    input.page = { legend: { mode: 'declared', items: [
      { id: 'worker', label: 'Worker', sample: { node: 'analyst' } },
      { id: 'entry', label: 'Entry', sample: { node: 'api' } },
      { id: 'handoff', label: 'Handoff', sample: { relation: 'review' } },
    ] } };
    const drawing = toDrawing(input);
    const plain = buildScene(drawing, { style: 'handwritten' });
    const hatched = buildScene(drawing, { style: 'handwritten', handwrittenCardFill: 'hachure' });
    const solid = buildScene(drawing, { style: 'handwritten', handwrittenCardFill: 'solid' });
    expect(solid).toEqual(plain);
    expect(buildScene(drawing, { handwrittenCardFill: 'hachure' })).toEqual(buildScene(drawing));
    const ownerId = 'lm:node:analyst:shape', sampleId = 'lm:page:request:legend:worker:sample';
    const accentId = 'lm:node:api:shape', accentSample = 'lm:page:request:legend:entry:sample';
    const faceIds = new Set([ownerId, sampleId, accentId, accentSample]);
    expect(hatched.elements.filter(e => !faceIds.has(e.id))).toEqual(plain.elements.filter(e => !faceIds.has(e.id)));
    expect(hatched.geometry).toEqual(plain.geometry);
    for (const id of [ownerId, sampleId, accentId, accentSample]) {
      const ordinary = id === ownerId || id === sampleId;
      expect(hatched.elements.find(e => e.id === id)).toMatchObject({
        strokeColor: ordinary ? '#A9AAAE' : '#BF4520', backgroundColor: ordinary ? '#E1E3E6' : '#F8ECE8',
        fillStyle: 'hachure', opacity: 100, roughness: 1, strokeWidth: 2,
      });
    }
    const current = snapshot(hatched), legacy = structuredClone(current);
    const paint = (saved: PresentationSnapshot, id: string) => saved.elements.find(e => e.id === id)!;
    for (const id of [ownerId, sampleId]) paint(legacy, id).backgroundColor = '#A9AAAE';
    for (const saved of [snapshot(plain), current, legacy]) {
      expect(inspectPresentation(drawing, saved).diagnostics).toEqual([]);
      expect(reconcilePresentation(drawing, saved, saved).status).toBe('unchanged');
    }
    for (const [id, field, value] of [
      [sampleId, 'backgroundColor', '#A9AAAE'], [ownerId, 'backgroundColor', '#A9AAAE'],
      [ownerId, 'backgroundColor', '#AAABAE'], [sampleId, 'roughness', 0],
      [ownerId, 'strokeColor', '#A9ABAE'], [ownerId, 'opacity', 99],
    ] as const) {
      const mixed = structuredClone(current);
      Object.assign(paint(mixed, id), { [field]: value });
      expect(inspectPresentation(drawing, mixed).valid).toBe(false);
      expect(reconcilePresentation(drawing, current, mixed).status).toBe('refused');
    }
    const forged = structuredClone(legacy);
    for (const id of [ownerId, sampleId]) paint(forged, id).backgroundColor = '#AAABAE';
    expect(inspectPresentation(drawing, forged).valid).toBe(false);
    expect(inspectPresentation(drawing, legacy, { baseline: current }).valid).toBe(false);
    expect(inspectPresentation(drawing, current, { baseline: snapshot(plain) }).valid).toBe(false);
    expect(reconcilePresentation(drawing, current, legacy).status).toBe('refused');
    expect(reconcilePresentation(drawing, snapshot(plain), current).status).toBe('refused');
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
    expect(() => validateDiagramSource({ ...input, profile: 'editorial-unknown' })).toThrowError(failure('PROFILE_KIND'));
    expect(() => buildScene({ ...drawing, profile: 'editorial-unknown' } as any)).toThrow(/Invalid drawing/);
    const { accent, ...withoutAccent } = input;
    if (profile === EDITORIAL_PROFILE) expect(() => validateDiagramSource(withoutAccent)).toThrowError(failure('ACCENT_REQUIRED'));
    else expect(validateDiagramSource(withoutAccent)).toBeTruthy();
    expect(() => validateDiagramSource({ ...input, nodes: input.nodes.map(node => node.id === accent ? { ...node, external: true } : node) }))
      .toThrowError(failure('ACCENT_EXTERNAL'));
    expect(() => validateDiagramSource({ ...input, nodes: input.nodes.map(node => ({ ...node, tag: 'lowercase' })) }))
      .toThrowError(failure('PROFILE_KIND'));
  });
});
