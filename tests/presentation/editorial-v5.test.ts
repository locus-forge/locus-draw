import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { inspectPresentation, reconcilePresentation } from '../../src/geometry/index.js';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';
import { wrapText as graphWrapText } from '../../src/graph-layout/text.js';
import { protectedSceneParts } from '../../src/presentation/page.js';
import {
  matchesRelationLabelMetrics, relationLabelMetrics, relationLabelTypography, wrapRelationLabel,
} from '../../src/presentation/relationLabels.js';
import { buildSceneSkeleton } from '../../src/presentation/skeleton.js';
import { buildScene, presentation, type DrawLayoutInput, type SceneElement } from '../../src/scene/api.js';
import { drawingModel } from '../../src/scene/input.js';
import { splitElements } from '../../src/scene/snapshot.js';
import { DEFAULT_HEXAGON_FIT_TITLE_MAX_WIDTH, parsePlantumlSource, printPlantumlPreview, printPlantumlSource, toDrawing, validateDiagramSource, type CardWidthPolicy, type DiagramSource } from '../../src/source/index.js';
import { snapshot } from '../geometry/helpers.js';

const {
  EDITORIAL_V4, EDITORIAL_V5, balanceSingleParagraph, nativeTextWidth, nativeTypographyTextWidth,
  renderedTextWidth, wrapNativeText, wrapPresentationText, nodeTextTiers, modelCardTemplate,
  requiredTitleCardWidth, resolveNativePresentation, resolveTitleFirstWidth,
} = presentation;

function source(nodes: DiagramSource['nodes'], cardWidthPolicy?: CardWidthPolicy): DiagramSource {
  return {
    schemaVersion: 1, id: 'widths', title: 'Card width choices', profile: 'editorial-v5', nodes,
    layout: {
      mode: 'explicit', positions: Object.fromEntries(nodes.map(({ id }, i) => [id, { x: 800 * i, y: 80 }])),
      ...(cardWidthPolicy && { cardWidthPolicy }),
    },
  };
}

function measureCards(value: DiagramSource) {
  const model = drawingModel(toDrawing(value));
  const template = modelCardTemplate(model);
  return new Map(model.nodes.map(node => [node.id, nodeTextTiers(node, {}, undefined, { template })]));
}

function nameText(card: ReturnType<typeof nodeTextTiers>) {
  return card.tiers.find(tier => tier.role === 'name')!.text;
}

it('opts into extended Helvetica advances without changing either historical measurement', () => {
  const advances = {
    '₽': 667, '—': 1000, '–': 557, '«': 557, '»': 557, '№': 901,
    '…': 1000, '→': 1000, '\u00a0': 278, '−': 584, '×': 584, '≠': 549,
    '•': 351,
  };
  const size = 20;
  const width = (advance: number) => advance / 1000 * size * 1.02 + 2;
  for (const [char, advance] of Object.entries(advances)) {
    expect(nativeTypographyTextWidth(char, size)).toBe(width(advance));
    expect(nativeTextWidth(char, size)).toBe(width(1000));
    expect(nativeTextWidth(char, size, true)).toBe(width(1000));
    expect(nativeTextWidth(char, size, { legacy: true, typography: true })).toBe(width(1000));
  }
  const cyrillic = 'Рё1';
  expect(nativeTypographyTextWidth(cyrillic, size)).toBe(width(667 + 557 + 556));
  expect(nativeTextWidth(cyrillic, size, false)).toBe(width(667 + 557 + 556));
  expect(nativeTextWidth(cyrillic, size, true)).toBe(width(1000 + 1000 + 556));
  expect(renderedTextWidth('₽', size, 2, { typography: true })).toBe(width(667));
  for (const font of [3, 5]) {
    expect(renderedTextWidth('₽', size, font, { typography: true })).toBe(renderedTextWidth('₽', size, font));
  }
  expect(wrapPresentationText({ presentationProfile: 'editorial-v5' }, '«Р»', 40, size)).toBe('«Р»');
  expect(wrapPresentationText({ presentationProfile: 'editorial-v4' }, '«Р»', 40, size)).toContain('\n');
});

it('reserves editorial-v5 relation labels with the same advances used for wrapping', () => {
  for (const presentationProfile of ['editorial-v2', 'editorial-v3', 'editorial-v4'] as const) {
    expect(relationLabelTypography({ presentationProfile })).toEqual({ fontSize: 13, fontFamily: 2 });
  }
  const model = { presentationProfile: 'editorial-v5' } as const;
  const edge = { id: 'price', displayText: '«₽» «₽» «₽»' };
  const metrics = relationLabelMetrics(model, edge)!;
  expect(metrics).toMatchObject({
    fontSize: 15, fontFamily: 2, width: nativeTypographyTextWidth(edge.displayText, 15) + 2,
    legacyWidth: nativeTextWidth(edge.displayText, 15) + 2,
  });
  expect(relationLabelTypography({ ...model, handwritten: true })).toEqual({ fontSize: 15, fontFamily: 5 });
  expect(wrapRelationLabel(metrics, nativeTypographyTextWidth('«₽»', 15) + 2.01)).toBe('«₽»\n«₽»\n«₽»');
});

it('uses the new type scale, wider tiers and responsibility gap for v5', () => {
  const nodes: DiagramSource['nodes'] = [
    { id: 'normal', label: 'First', technology: 'Node.js', tag: 'API', body: 'The first stage.', badge: 'Preview' },
    { id: 'wide', label: 'Second', size: 'wide' },
    { id: 'extra', label: 'Third', size: 'extra-wide' },
  ];
  const v5 = source(nodes);
  const cards = measureCards(v5);
  expect([...cards.values()].map(card => card.width)).toEqual([320, 420, 520]);
  expect(cards.get('normal')!.tiers.map(tier => [tier.role, tier.fontSize, tier.gap])).toEqual([
    ['name', 20, 0], ['badge', 13, 0], ['technology', 14, 6], ['tag', 13, 6], ['responsibility', 16, 8],
  ]);
  expect(EDITORIAL_V5.card).toMatchObject({ minHeight: 96, maxHeight: 1200, technologySize: 14 });
  expect(EDITORIAL_V5.extraWide).toEqual({ width: 520, maxHeight: 1200 });
  const v4 = measureCards({ ...v5, profile: 'editorial-v4' });
  expect(EDITORIAL_V4.card).toMatchObject({ nameSize: 20, responsibilitySize: 14, typeSize: 13, maxHeight: 304 });
  expect([...v4.values()].map(card => card.width)).toEqual([320, 320, 420]);
  expect(v4.get('normal')!.tiers.find(tier => tier.role === 'responsibility')).toMatchObject({ fontSize: 14, gap: 6 });
  expect(parsePlantumlSource(printPlantumlSource(v5)).source.profile).toBe('editorial-v5');
});

it('balances two-line titles while protecting every word that fits alone', () => {
  const measure = (text: string) => text.length;
  const wrap = (text: string, width: number, size: number) => wrapNativeText(text, width, size, measure).split('\n');
  const paragraph = 'abcdefghijk abcdefg';
  const initial = wrap(paragraph, 16, 1);
  expect(balanceSingleParagraph(paragraph, initial, 16, 1, wrap, measure)).toEqual(['abcdefghij', 'k abcdefg']);
  expect(balanceSingleParagraph(paragraph, initial, 16, 1, wrap, measure, { preserveWholeWords: true })).toEqual(initial);
  const hyphenated = 'a-bbbbbbbbbb c';
  const hyphenatedInitial = wrap(hyphenated, 10, 1);
  expect(hyphenatedInitial).toEqual(['a-', 'bbbbbbbbbb', 'c']);
  expect(balanceSingleParagraph(hyphenated, hyphenatedInitial, 10, 1, wrap, measure, { preserveWholeWords: true })).toEqual(hyphenatedInitial);

  const words = [8, 4, 3, 3].map(n => 'W'.repeat(n));
  const cards = measureCards(source([
    { id: 'balanced', label: words.join(' ') },
    { id: 'authored', label: words.slice(0, 2).join(' ') + '\r\n' + words.slice(2).join(' ') },
  ]));
  expect(nameText(cards.get('balanced')!)).toBe(words[0] + '\n' + words.slice(1).join(' '));
  expect(nameText(cards.get('authored')!)).toBe(words.slice(0, 2).join(' ') + '\n' + words.slice(2).join(' '));
});

it('rounds up through the width steps and uses a custom cap as the final candidate', () => {
  const nodes = [14, 15, 20, 24, 25, 28].map(n => ({ id: `width-${n}`, label: 'W'.repeat(n), size: 'extra-wide' as const }));
  const widths = (policy: CardWidthPolicy) => [...measureCards(source(nodes, policy)).values()].map(card => card.width);
  expect(widths({ mode: 'fit-title' })).toEqual([320, 420, 480, 512, 560, 560]);
  expect(widths({ mode: 'fit-title', maxWidth: 460 })).toEqual([320, 420, 460, 460, 460, 460]);
  expect(widths({ mode: 'fit-title', maxWidth: 640 })).toEqual([320, 420, 480, 512, 560, 640]);
  expect(widths({ mode: 'tier' })).toEqual(Array(6).fill(520));
});

it('accounts for icons, shape cuts and authored lines while allowing a badge below the title', () => {
  const label = 'W'.repeat(14);
  const nodes: DiagramSource['nodes'] = [
    { id: 'plain', label },
    { id: 'badge', label, badge: 'Preview' },
    { id: 'icon', label, iconId: 'data_data_quality_check_02-11' },
    { id: 'authored', label: label + '\r\n' + label },
    { id: 'decision', label: 'W'.repeat(18), kind: 'decision' },
    { id: 'artifact', label: 'W'.repeat(13), kind: 'artifact' },
    { id: 'doc-artifact', label: 'W'.repeat(13), kind: 'artifact', shape: 'document' },
    { id: 'flat-artifact', label: 'W'.repeat(13), kind: 'artifact', shape: 'card' },
  ];
  const cardWidths = (policy: CardWidthPolicy) => measureCards(source(nodes, policy));
  const cards = cardWidths({ mode: 'fit-title' });
  expect([...cards.values()].map(card => card.width)).toEqual([320, 320, 420, 320, 480, 320, 420, 320]);
  expect(nameText(cards.get('authored')!)).toBe(label + '\n' + label);
  expect(cards.get('badge')!.badgeBox!.y).toBeGreaterThan(cards.get('badge')!.tiers[0].y! + cards.get('badge')!.tiers[0].height);
  expect(cardWidths({ mode: 'fit-title', hexagonMaxWidth: 420 }).get('decision')!.width).toBe(420);
  expect(cardWidths({ mode: 'fit-title', maxWidth: 380, hexagonMaxWidth: 500 }).get('decision')!.width).toBe(380);

  const model = drawingModel(toDrawing(source(nodes)));
  const width = (id: string) => {
    const node = model.nodes.find(node => node.id === id)!;
    const template = EDITORIAL_V5;
    const resolved = resolveNativePresentation(node, { template: { ...template, nodeAppearance: model.layout.presentation!.nodeAppearance } });
    return requiredTitleCardWidth(node, resolved, template);
  };
  expect(width('plain')).toBe(width('authored'));
  expect(width('plain')).toBe(width('badge'));
  expect(width('icon') - width('plain')).toBe(28);
  expect(width('artifact')).toBe(width('flat-artifact'));
  expect(width('doc-artifact') - width('flat-artifact')).toBe(24);
  expect(width('decision')).toBe(Math.ceil(nativeTypographyTextWidth('W'.repeat(18), 20) + 36 + 28 + 48));
});

it('honors per-node width overrides and preserves caller-supplied widths', () => {
  const sample = source([{ id: 'custom', label: 'Short', width: 378.5, size: 'extra-wide' }], { mode: 'fit-title' });
  for (const profile of ['editorial-v4', 'editorial-v5', 'c4-modern-v2'] as const) {
    const input = toDrawing({ ...sample, profile, nodes: [{ ...sample.nodes[0], size: 'wide' }] });
    expect(input.layout.presentation).toMatchObject({ nodeWidths: { custom: 378.5 }, cardWidthPolicy: { mode: 'fit-title' } });
    const built = buildScene(input);
    expect(built.elements.find(e => e.id === 'lm:node:custom:shape')!.width).toBe(378.5);
    expect(inspectPresentation(input, snapshot(built)).valid).toBe(true);
  }
  const model = drawingModel(toDrawing(sample));
  const template = { ...EDITORIAL_V5, ...model.layout.presentation };
  const node = model.nodes[0], resolved = resolveNativePresentation(node, { template });
  expect(resolveTitleFirstWidth(node, resolved, 301, template)).toBe(301);
  expect(resolveTitleFirstWidth(node, resolved, undefined, template)).toBe(378.5);
  expect(toDrawing(source([{ id: 'plain', label: 'No override' }])).layout.presentation).not.toHaveProperty('nodeWidths');
});

it('admits only supported finite width controls and rejects references to absent nodes', () => {
  const sample = source([{ id: 'one', label: 'One', width: 240 }], { mode: 'fit-title', maxWidth: 640, hexagonMaxWidth: 320 });
  const input = toDrawing(sample);
  for (const layout of [{ mode: 'auto' }, { mode: 'grid', cells: { one: [0, 0] } }, sample.layout]) {
    expect(validateDiagramSource({ ...sample, layout: { ...layout, cardWidthPolicy: sample.layout.cardWidthPolicy } }).layout.cardWidthPolicy).toEqual(sample.layout.cardWidthPolicy);
  }
  for (const width of [239, 641, NaN, Infinity, '320']) {
    expect(() => validateDiagramSource({ ...sample, nodes: [{ ...sample.nodes[0], width }] })).toThrow();
    const visual = { ...input.layout.presentation!, nodeWidths: { one: width } };
    expect(() => drawingModel({ ...input, layout: { ...input.layout, presentation: visual } })).toThrow();
  }
  for (const cardWidthPolicy of [
    {}, { mode: 'loose' }, { mode: 'tier', maxWidth: 400 }, { mode: 'tier', hexagonMaxWidth: 420 },
    { mode: 'fit-title', maxWidth: 319 }, { mode: 'fit-title', hexagonMaxWidth: 641 },
    { mode: 'fit-title', maxWidth: Infinity }, { mode: 'fit-title', hexagonMaxWidth: '420' },
    { mode: 'fit-title', units: 'pixels' },
  ]) {
    expect(() => validateDiagramSource({ ...sample, layout: { ...sample.layout, cardWidthPolicy } })).toThrow();
    expect(() => drawingModel({ ...input, layout: { ...input.layout, presentation: { ...input.layout.presentation, cardWidthPolicy } } })).toThrow();
  }
  expect(() => validateDiagramSource({ ...sample, profile: 'editorial-v3' })).toThrow();
  expect(() => drawingModel({ ...input, template: 'editorial-v3' })).toThrow();
  expect(() => drawingModel({ ...input, profile: 'editorial-v3', template: 'editorial-v5' })).toThrow();
  expect(() => drawingModel({ ...input, layout: { ...input.layout, presentation: { ...input.layout.presentation, cardWidthPolicy: { mode: 'fit-title', maxWidth: undefined } } } })).not.toThrow();
  for (const textBlocked of [
    source([{ id: 'one', label: 'One', width: 320 }]),
    source([{ id: 'one', label: 'One' }], { mode: 'fit-title', maxWidth: 512 }),
  ]) {
    expect(() => printPlantumlSource(textBlocked)).toThrowError(expect.objectContaining({
      diagnostics: expect.arrayContaining([expect.objectContaining({ code: 'TEXT_NOT_REPRESENTABLE' })]),
    }));
    expect(() => printPlantumlPreview(textBlocked)).not.toThrow();
  }
  const presentation: DrawLayoutInput['presentation'] = { ...input.layout.presentation!, nodeWidths: { absent: 420 } };
  expect(() => drawingModel({ ...input, layout: { ...input.layout, presentation } })).toThrowError(expect.objectContaining({
    diagnostics: expect.arrayContaining([expect.objectContaining({ path: '/layout/presentation/nodeWidths/absent' })]),
  }));
});

it('aggregates cap, tier and multi-line warnings with exact grid-column deltas', async () => {
  const nodes: DiagramSource['nodes'] = [
    { id: 'first', label: 'W'.repeat(20) },
    { id: 'second', label: 'W'.repeat(25) },
    { id: 'hex', label: 'W'.repeat(19), kind: 'decision' },
    { id: 'short', label: 'Short', width: 350 },
    { id: 'long', label: 'W'.repeat(42), width: 240 },
    { id: 'authored', label: 'Part one\nPart two' },
    { id: 'intentional', label: 'W'.repeat(18), width: 240 },
  ];
  const cardWidthPolicy = { mode: 'fit-title', maxWidth: 420, hexagonMaxWidth: 320 } as const;
  const value: DiagramSource = { ...source(nodes), layout: { mode: 'grid',
    cells: { first: [0, 0], second: [1, 0], hex: [0, 1], short: [1, 1], long: [2, 0], authored: [2, 1], intentional: [3, 0] },
    cardWidthPolicy,
  } };
  const built = buildScene(toDrawing(value), { runtime: await createLayoutRuntime() });
  const warnings = built.diagnostics.filter(item => item.code === 'CARD_TITLE_WRAP');
  expect(warnings).toHaveLength(1);
  expect(warnings[0]).toMatchObject({ severity: 'warning', path: '/layout/presentation', ids: ['first', 'second', 'hex', 'long'] });
  expect(warnings[0].message).toContain('2 of 7 card titles fit without wrapping');
  expect(warnings[0].message).toContain('hex needs 480 units, uses 320, and spans 2 lines (hexagon cap reached, grid column 1)');
  expect(warnings[0].message).toContain('Suggested width 560.');
  expect(warnings[0].message).toContain('+270 units total grid width (column 0 to 560, column 1 to 480)');
  expect(warnings[0].message).toContain('Shorten this title.');
  expect(built.diagnostics.some(item => item.code === 'orphan-wrap')).toBe(false);
  const alreadyWideColumn: DiagramSource = {
    ...source([
      { id: 'wide_card', label: 'W'.repeat(24) },
      { id: 'capped_hex', label: 'W'.repeat(18), kind: 'decision' },
    ], { mode: 'fit-title', maxWidth: 560, hexagonMaxWidth: 420 }),
    layout: { mode: 'grid', cells: { wide_card: [0, 0], capped_hex: [1, 0] }, cardWidthPolicy: { mode: 'fit-title', maxWidth: 560, hexagonMaxWidth: 420 } },
  };
  const zeroDeltaWarning = buildScene(toDrawing(alreadyWideColumn), { runtime: await createLayoutRuntime() }).diagnostics.find(item => item.code === 'CARD_TITLE_WRAP')!;
  expect(zeroDeltaWarning.ids).toEqual(['capped_hex']);
  expect(zeroDeltaWarning.message).toContain('+0 units total grid width.');
  expect(zeroDeltaWarning.message).not.toContain('column 0 to');
  const tierSource = source([{ id: 'tier', label: 'W'.repeat(15) }], { mode: 'tier' });
  expect(buildScene(toDrawing(tierSource)).diagnostics).toContainEqual(expect.objectContaining({ code: 'CARD_TITLE_WRAP', ids: ['tier'] }));
  expect(buildScene(toDrawing({ ...tierSource, profile: 'editorial-v4' })).diagnostics).toEqual([]);
  expect(buildScene(toDrawing({ ...source(nodes.slice(0, 1), { mode: 'fit-title', maxWidth: 320 }), profile: 'editorial-v4' }))
    .diagnostics).toContainEqual(expect.objectContaining({ code: 'CARD_TITLE_WRAP', ids: ['first'] }));
});

const storyRoot = process.env.LOCUS_DRAW_STORY_DIR;
it.skipIf(!storyRoot)('preserves the saved editorial-v4 story labels and fits the real story titles in v5', async () => {
  const read = async (path: string) => JSON.parse(await readFile(join(storyRoot!, path), 'utf8'));
  const story = validateDiagramSource(await read('sources/story.map.json'));
  const saved = await read('pages/story/story.locus-map.json');
  const elements: SceneElement[] = saved.scenes.story.elements;
  const input = toDrawing(story);
  expect(story.profile).toBe('editorial-v4');
  const model = drawingModel(input);
  const labels = model.edges.map(edge => [edge, elements.find(e => e.id === `lm:edge:${edge.id}:label`)] as const);
  expect(labels).toHaveLength(13);
  for (const [edge, label] of labels) {
    expect(label).toBeDefined();
    expect(matchesRelationLabelMetrics(model, edge, label), edge.id).toBe(true);
  }
  for (const [id, card] of measureCards(story)) {
    expect(elements.find(e => e.id === `lm:node:${id}:name`)!.text).toBe(nameText(card));
  }
  const runtime = await createLayoutRuntime();
  for (const [maxWidth, hexagonMaxWidth, expected] of [
    [512, undefined, ['ch_sma', 'ch_news_lbl']],
    [560, undefined, []],
    [512, 420, ['ch_sma', 'ch_news_lbl', 'verdict_today']],
    [560, 420, ['verdict_today']],
  ] as const) {
    const v5: DiagramSource = { ...story, profile: 'editorial-v5',
      layout: { ...story.layout, cardWidthPolicy: { mode: 'fit-title', maxWidth, ...(hexagonMaxWidth && { hexagonMaxWidth }) } } };
    const built = buildScene(toDrawing(v5), { runtime });
    const wrapped = v5.nodes.filter(node => built.elements.find(e => e.id === `lm:node:${node.id}:name`)!.text!.includes('\n'));
    expect(wrapped.map(node => node.id)).toEqual(expected);
    expect(built.diagnostics.filter(item => item.code === 'CARD_TITLE_WRAP').flatMap(item => item.ids)).toEqual(expected);
  }
});

it('places badges predictably on a dedicated row in editorial-v5 while preserving legacy inline placement in editorial-v4 and c4-modern-v2', async () => {
  const runtime = await createLayoutRuntime();
  const makeBadgeSource = (profile: 'editorial-v5' | 'editorial-v4' | 'c4-modern-v2'): DiagramSource => ({
    schemaVersion: 1,
    id: `badge-align-${profile}`,
    title: 'Badge alignment check',
    profile,
    layout: {
      mode: 'grid',
      cells: {
        short: [0, 0],
        longer: [0, 1],
        gate: [1, 0],
        ledger: [1, 1],
      },
    },
    nodes: [
      { id: 'short', kind: 'component', size: 'wide', label: 'API', badge: 'Ready', body: 'Short title card.' },
      { id: 'longer', kind: 'component', size: 'wide', label: 'Verification Pipeline Gate', badge: 'Blocked', body: 'Long single-line sibling.' },
      { id: 'gate', kind: 'decision', label: 'Schema ok?', badge: 'Gate', body: 'Centered hexagon check.' },
      { id: 'ledger', kind: 'store', label: 'Audit Log', badge: 'Append', body: 'Centered cylinder store.' },
    ],
    relations: [
      { id: 'r1', from: 'short', to: 'gate', kind: 'flow' },
      { id: 'r2', from: 'longer', to: 'ledger', kind: 'data' },
    ],
  });

  // editorial-v5 always uses a dedicated secondary row directly beneath the title.
  {
    const input = toDrawing(makeBadgeSource('editorial-v5'));
    const build = buildScene(input, { runtime });
    expect(inspectPresentation(input, snapshot(build))).toMatchObject({ valid: true, diagnostics: [] });

    const shape = (id: string) => build.elements.find((el) => el.id === `lm:node:${id}:shape`)!;
    const title = (id: string) => build.elements.find((el) => el.id === `lm:node:${id}:name`)!;
    const badgeBox = (id: string) => build.elements.find((el) => el.id === `lm:node:${id}:badge-shape`)!;
    const badgeText = (id: string) => build.elements.find((el) => el.id === `lm:node:${id}:badge`)!;

    const shortTitle = title('short');
    const longerTitle = title('longer');
    const shortBadge = badgeBox('short');
    const longerBadge = badgeBox('longer');

    expect(shortTitle.text).not.toContain('\n');
    expect(longerTitle.text).not.toContain('\n');
    expect(shortBadge.y).toBe(longerBadge.y);
    expect(shortBadge.y).toBeCloseTo(shortTitle.y + shortTitle.height! + 6, 3);
    expect(shortBadge.x - shape('short').x).toBe(longerBadge.x - shape('longer').x);
    expect(badgeText('short').y).toBeCloseTo(shortBadge.y + 4, 3);

    for (const centeredId of ['gate', 'ledger'] as const) {
      const card = shape(centeredId);
      const t = title(centeredId);
      const b = badgeBox(centeredId);
      expect(b.y).toBeCloseTo(t.y + t.height! + 6, 3);
      expect(b.x + b.width! / 2).toBeCloseTo(card.x + card.width! / 2, 1);
    }
  }

  // editorial-v4 and c4-modern-v2 keep legacy inline top-right badge placement on short-title cards.
  for (const profile of ['editorial-v4', 'c4-modern-v2'] as const) {
    const input = toDrawing(makeBadgeSource(profile));
    const build = buildScene(input, { runtime });
    expect(inspectPresentation(input, snapshot(build))).toMatchObject({ valid: true, diagnostics: [] });
    const shortTitle = build.elements.find((el) => el.id === 'lm:node:short:name')!;
    const shortBadge = build.elements.find((el) => el.id === 'lm:node:short:badge-shape')!;
    expect(shortBadge.y).toBeLessThan(shortTitle.y + shortTitle.height!);
    expect(shortBadge.x).toBeGreaterThan(shortTitle.x);
  }
});

it('defaults fit-title decision hexagons to 512 for Cyrillic and long titles while honoring explicit overrides', () => {
  expect(DEFAULT_HEXAGON_FIT_TITLE_MAX_WIDTH).toBe(512);
  expect(presentation.DEFAULT_HEXAGON_FIT_TITLE_MAX_WIDTH).toBe(512);

  // Realistic Russian decision titles:
  // - cyrillicFit needs ~501 units (> 480 and <= 512, so it fits cleanly at the 512 default)
  // - cyrillicOver needs ~542 units (> 512 and <= 560, so it caps at 512 by default and fits at 560 when raised)
  const cyrillicFit = 'Достаточно ли ликвидности по сделке?';
  const cyrillicOver = 'Пройдена ли проверка параметров сделки?';
  const nodes: DiagramSource['nodes'] = [
    { id: 'fit512', kind: 'decision', label: cyrillicFit },
    { id: 'over512', kind: 'decision', label: cyrillicOver },
    { id: 'pinned', kind: 'decision', label: cyrillicFit, width: 390 },
    { id: 'tierWide', kind: 'decision', label: cyrillicFit, size: 'extra-wide' },
  ];

  const defaultFit = measureCards(source(nodes, { mode: 'fit-title' }));
  expect(defaultFit.get('fit512')!.width).toBe(512);
  expect(nameText(defaultFit.get('fit512')!)).toBe(cyrillicFit);
  expect(defaultFit.get('over512')!.width).toBe(512);
  expect(nameText(defaultFit.get('over512')!)).toContain('\n');
  expect(defaultFit.get('pinned')!.width).toBe(390);
  expect(defaultFit.get('tierWide')!.width).toBe(512);

  // Default fit-title emits no wrap warning for fit512, and reports hexagon cap at 512 for over512.
  const defaultBuilt = buildScene(toDrawing(source([nodes[0], nodes[1]], { mode: 'fit-title' })));
  const defaultWrap = defaultBuilt.diagnostics.find(item => item.code === 'CARD_TITLE_WRAP')!;
  expect(defaultWrap.ids).toEqual(['over512']);
  expect(defaultWrap.message).toContain('uses 512');
  expect(defaultWrap.message).toContain('hexagon cap reached');
  expect(defaultWrap.message).toContain('Suggested width 560.');

  // Explicit hexagonMaxWidth: 420 restores the narrower 420 cap and warns on fit512.
  const narrowCapBuilt = buildScene(toDrawing(source([nodes[0]], { mode: 'fit-title', hexagonMaxWidth: 420 })));
  expect(narrowCapBuilt.elements.find(e => e.id === 'lm:node:fit512:shape')!.width).toBe(420);
  expect(narrowCapBuilt.elements.find(e => e.id === 'lm:node:fit512:name')!.text).toContain('\n');
  const narrowWrap = narrowCapBuilt.diagnostics.find(item => item.code === 'CARD_TITLE_WRAP')!;
  expect(narrowWrap.ids).toEqual(['fit512']);
  expect(narrowWrap.message).toContain('uses 420');
  expect(narrowWrap.message).toContain('hexagon cap reached');
  expect(narrowWrap.message).toContain('Suggested width 512.');

  // Raising hexagonMaxWidth to 560 lets over512 fit on one line without warnings.
  const raisedBuilt = buildScene(toDrawing(source([nodes[0], nodes[1]], { mode: 'fit-title', hexagonMaxWidth: 560 })));
  expect(raisedBuilt.elements.find(e => e.id === 'lm:node:over512:shape')!.width).toBe(560);
  expect(raisedBuilt.elements.find(e => e.id === 'lm:node:over512:name')!.text).toBe(cyrillicOver);
  expect(raisedBuilt.diagnostics.filter(item => item.code === 'CARD_TITLE_WRAP')).toEqual([]);

  // Lowering maxWidth below 512 with hexagonMaxWidth omitted clamps to maxWidth (hexagon cap inactive).
  const maxWidthClamped = buildScene(toDrawing(source([nodes[0]], { mode: 'fit-title', maxWidth: 460 })));
  expect(maxWidthClamped.elements.find(e => e.id === 'lm:node:fit512:shape')!.width).toBe(460);
  const clampedWrap = maxWidthClamped.diagnostics.find(item => item.code === 'CARD_TITLE_WRAP')!;
  expect(clampedWrap.ids).toEqual(['fit512']);
  expect(clampedWrap.message).toContain('uses 460');
  expect(clampedWrap.message).toContain('hexagon cap inactive');

  // Explicit node.width and tier mode (extra-wide: 520 on v5, 420 on v4, 280/360 on c4-modern-v2) remain preserved.
  const tierCards = measureCards(source([nodes[2], nodes[3]], { mode: 'tier' }));
  expect(tierCards.get('pinned')!.width).toBe(390);
  expect(tierCards.get('tierWide')!.width).toBe(520);

  const v4Tier = measureCards({ ...source([{ id: 'd', kind: 'decision', label: cyrillicFit, size: 'extra-wide' }]), profile: 'editorial-v4' });
  expect(v4Tier.get('d')!.width).toBe(420);
  const modernTier = measureCards({ ...source([
    { id: 'd', kind: 'decision', label: cyrillicFit },
    { id: 'w', kind: 'decision', label: cyrillicFit, size: 'wide' },
  ]), profile: 'c4-modern-v2' });
  expect(modernTier.get('d')!.width).toBe(280);
  expect(modernTier.get('w')!.width).toBe(360);

  // Versioned title-first profiles opting into fit-title share the 512 default hexagon cap.
  const v4Fitted = measureCards({ ...source([{ id: 'd', kind: 'decision', label: cyrillicFit }], { mode: 'fit-title' }), profile: 'editorial-v4' });
  expect(v4Fitted.get('d')!.width).toBe(512);
  expect(nameText(v4Fitted.get('d')!)).toBe(cyrillicFit);

  // c4-modern-v2 uses 24-unit titles, so a 28-char Cyrillic decision title (needs 490 units) quantizes to 512 on one line.
  const modernCyrillicFit = 'Подтверждён ли лимит сделки?';
  const modernFitted = measureCards({ ...source([{ id: 'd', kind: 'decision', label: modernCyrillicFit }], { mode: 'fit-title' }), profile: 'c4-modern-v2' });
  expect(modernFitted.get('d')!.width).toBe(512);
  expect(nameText(modernFitted.get('d')!)).toBe(modernCyrillicFit);
});

it('measures and wraps card body bullet lines cleanly without orphan bullets or clipping across profiles', () => {
  const { matchesNativeText } = presentation;
  const longTokenBullet = '• parseMarkdownBlocksWithSuperLongName';
  const wrappedLong = wrapNativeText(longTokenBullet, 150, 16, nativeTypographyTextWidth);
  const longLines = wrappedLong.split('\n');
  expect(longLines.length).toBeGreaterThan(1);
  expect(longLines[0]).not.toBe('•');
  expect(longLines[0].startsWith('• parse')).toBe(true);
  expect(longLines.every(line => nativeTypographyTextWidth(line, 16) <= 150)).toBe(true);
  expect(matchesNativeText(wrappedLong, longTokenBullet)).toBe(true);

  const hyphenBullet = '• parse-markdown-blocks-pipeline';
  const wrappedHyphen = wrapNativeText(hyphenBullet, 130, 16, nativeTypographyTextWidth);
  const hyphenLines = wrappedHyphen.split('\n');
  expect(hyphenLines[0]).toBe('• parse-');
  expect(hyphenLines.every(line => nativeTypographyTextWidth(line, 16) <= 130)).toBe(true);
  expect(matchesNativeText(wrappedHyphen, hyphenBullet)).toBe(true);

  // Ultra-narrow widths where even "• p" cannot fit fall back safely without trailing spaces.
  const tiny = wrapNativeText('• abc', 10, 16, nativeTypographyTextWidth);
  expect(tiny.split('\n')[0]).toBe('•');
  expect(matchesNativeText(tiny, '• abc')).toBe(true);

  // Delimiter splitting never breaks inside a grapheme cluster (e.g. combining mark after hyphen).
  const combiningHyphen = '• a-\u0301b';
  const wrappedNativeCombining = wrapNativeText(combiningHyphen, 37, 14, nativeTextWidth);
  const wrappedGraphCombining = graphWrapText(combiningHyphen, 37, 14);
  for (const wrapped of [wrappedNativeCombining, wrappedGraphCombining]) {
    expect(wrapped.split('\n').some(line => line.startsWith('\u0301'))).toBe(false);
    expect(matchesNativeText(wrapped, combiningHyphen)).toBe(true);
  }

  // Balancing never strands a previously attached leading bullet onto its own line.
  const wrapHelv = (text: string, w: number, s: number) => wrapNativeText(text, w, s, nativeTextWidth).split('\n');
  const initialBulletLines = wrapHelv('• a b', 29, 14);
  expect(initialBulletLines).toEqual(['• a', 'b']);
  expect(balanceSingleParagraph('• a b', initialBulletLines, 29, 14, wrapHelv, nativeTextWidth)).toEqual(['• a', 'b']);

  // Multi-line bullet bodies build and pass full presentation inspection across profiles.
  const bulletBody = [
    '• Выделяет свёрнутые details и блоки кода',
    '• Отделяет блочные формулы $$...$$ и TOC',
    '• Разбирает списки, цитаты, таблицы и абзацы',
  ].join('\n');
  const shortBullets = '• Validates schema\n• Persists state\n• Emits events';

  for (const [profile, body, size] of [
    ['editorial-v5', bulletBody, 'wide'],
    ['editorial-v4', shortBullets, 'extra-wide'],
    ['c4-modern-v2', shortBullets, 'wide'],
    ['c4-reference-v1', shortBullets, 'wide'],
    ['task-card-v1', bulletBody, 'compact'],
  ] as const) {
    const diagram: DiagramSource = {
      schemaVersion: 1,
      id: `bullets-${profile}`,
      title: 'Card bullets',
      profile,
      language: body === bulletBody ? 'ru' : 'en',
      nodes: [{
        id: 'step',
        label: body === bulletBody ? 'Шаг 1 · Разбор Markdown на блоки' : 'Parse Markdown',
        technology: 'Text.kt :: parseMarkdownBlocks()',
        body,
        size,
        ...(profile === 'task-card-v1' ? { outcome: 'Produces typed block tokens' } : {}),
      }],
      layout: { mode: 'explicit', positions: { step: { x: 80, y: 80 } } },
    };
    const input = toDrawing(diagram);
    const built = buildScene(input);
    const shape = built.elements.find(e => e.id === 'lm:node:step:shape')!;
    const resp = built.elements.find(e => e.id === 'lm:node:step:responsibility')!;
    expect(resp.originalText).toBe(body);
    expect(matchesNativeText(resp.text, body)).toBe(true);
    expect(resp.text!.split('\n').every(line => line.trim() !== '•')).toBe(true);
    expect(resp.x).toBeGreaterThanOrEqual(shape.x);
    expect(resp.x + resp.width!).toBeLessThanOrEqual(shape.x + shape.width!);
    expect(resp.y + resp.height!).toBeLessThanOrEqual(shape.y + shape.height!);
    if (profile === 'task-card-v1') {
      const outcome = built.elements.find(e => e.id === 'lm:node:step:outcome')!;
      expect(outcome.y).toBeGreaterThan(resp.y + resp.height!);
    }
    expect(inspectPresentation(input, snapshot(built)).valid).toBe(true);
  }
});

it('preserves saved-scene inspection and reconciliation for pre-update bullet snapshots while rejecting forged note moves', async () => {
  const runtime = await createLayoutRuntime();
  const cases: { profile: DiagramSource['profile']; body: string }[] = [
    { profile: 'editorial-v2', body: `• ${'A'.repeat(28)} ends` },
    { profile: 'editorial-v3', body: `• ${'A'.repeat(28)} ends` },
    { profile: 'editorial-v4', body: `• ${'A'.repeat(28)} ends` },
    { profile: 'c4-reference-v1', body: `• ${'A'.repeat(22)} ends` },
    { profile: 'c4-modern-v2', body: `• ${'A'.repeat(22)} ends` },
    // Triggers the editorial-v5 "•" advance change (1000 -> 351) across a wrap boundary.
    { profile: 'editorial-v5', body: `• ${'A'.repeat(23)} x` },
  ];

  for (const { profile, body } of cases) {
    const diagram: DiagramSource = {
      schemaVersion: 1,
      id: `saved-bullets-${profile}`,
      title: 'Saved bullet compatibility',
      profile,
      nodes: [{ id: 'card', label: 'Card', body }],
      layout: { mode: 'auto' },
      page: { legend: false, notes: [{ id: 'below-note', below: 'card', text: 'Anchored note' }] },
    };
    const input = toDrawing(diagram);
    const oldModel = { ...drawingModel(input), savedLegacyBullets: true };
    const oldSnapshot = snapshot(splitElements(buildSceneSkeleton(oldModel, runtime).elements, protectedSceneParts(oldModel)));
    const freshSnapshot = snapshot(buildScene(input, { runtime }));

    const oldFrame = oldSnapshot.elements.find(e => e.id === 'lm:node:card:shape')!;
    const freshFrame = freshSnapshot.elements.find(e => e.id === 'lm:node:card:shape')!;
    expect(oldFrame.height).toBeGreaterThan(freshFrame.height!);

    // Saved pre-update snapshot passes inspection and reconciliation cleanly without shrinking the card.
    expect(inspectPresentation(input, oldSnapshot).diagnostics).toEqual([]);
    const oldNote = oldSnapshot.elements.find(e => e.id.endsWith(':note:below-note'))!;
    const moved = structuredClone(oldSnapshot);
    for (const el of moved.elements) if (el.id.startsWith('lm:node:card:')) el.x += 40;
    const repaired = reconcilePresentation(input, oldSnapshot, moved);
    expect(repaired.status).toBe('repaired');
    expect(repaired.patches.find(patch => patch.elementId === oldNote.id)?.changes).toEqual({ x: oldNote.x + 40 });

    // Fresh post-update snapshot passes inspection, and tampering its below-note to the old height is rejected.
    expect(inspectPresentation(input, freshSnapshot).diagnostics).toEqual([]);
    const forged = structuredClone(freshSnapshot);
    const note = forged.elements.find(e => e.id.endsWith(':note:below-note'))!;
    note.y += oldFrame.height! - freshFrame.height!;
    expect(inspectPresentation(input, forged).valid).toBe(false);
    expect(inspectPresentation(input, forged, { baseline: freshSnapshot }).valid).toBe(false);
  }

  // Finding #1: copying legacy display text onto a fresh explicit-layout card must not unlock legacy note placement.
  const explicitDiagram: DiagramSource = {
    schemaVersion: 1,
    id: 'saved-bullets-explicit-forge',
    title: 'Explicit forge guard',
    profile: 'editorial-v5',
    nodes: [{ id: 'card', label: 'Card', body: `• ${'A'.repeat(23)} x` }],
    layout: { mode: 'explicit', positions: { card: { x: 80, y: 80 } } },
    page: { legend: false, notes: [{ id: 'below-note', below: 'card', text: 'Anchored note' }] },
  };
  const explicitInput = toDrawing(explicitDiagram);
  const explicitOldModel = { ...drawingModel(explicitInput), savedLegacyBullets: true };
  const explicitOld = snapshot(splitElements(buildSceneSkeleton(explicitOldModel).elements, protectedSceneParts(explicitOldModel)));
  const explicitFresh = snapshot(buildScene(explicitInput));
  const explicitDelta = explicitOld.elements.find(e => e.id === 'lm:node:card:shape')!.height!
    - explicitFresh.elements.find(e => e.id === 'lm:node:card:shape')!.height!;
  expect(explicitDelta).toBeGreaterThan(0);
  const forgedTextOnly = structuredClone(explicitFresh);
  forgedTextOnly.elements.find(e => e.id === 'lm:node:card:responsibility')!.text =
    explicitOld.elements.find(e => e.id === 'lm:node:card:responsibility')!.text;
  const forgedNote = forgedTextOnly.elements.find(e => e.id.endsWith(':note:below-note'))!;
  forgedNote.y += explicitDelta;
  if (forgedTextOnly.geometry.groupGeometry[forgedNote.id]) {
    forgedTextOnly.geometry.groupGeometry[forgedNote.id].dy += explicitDelta;
  }
  expect(inspectPresentation(explicitInput, forgedTextOnly).valid).toBe(false);

  // Finding #2a: saved editorial-v5 badge ("• OK") and legend cardAnatomy width changes remain admitted.
  const badgeAndAnatomyDiagram: DiagramSource = {
    schemaVersion: 1,
    id: 'saved-bullets-badge-anatomy',
    title: 'Badge and anatomy',
    profile: 'editorial-v5',
    nodes: [{ id: 'card', label: 'Card', badge: '• OK' }],
    layout: { mode: 'explicit', positions: { card: { x: 80, y: 80 } } },
    page: {
      legend: {
        mode: 'auto',
        cardAnatomy: { slots: ['Title', `• ${'M'.repeat(22)}`, 'Body'] },
      },
    },
  };
  const badgeInput = toDrawing(badgeAndAnatomyDiagram);
  const badgeOldModel = { ...drawingModel(badgeInput), savedLegacyBullets: true };
  const badgeOld = snapshot(splitElements(buildSceneSkeleton(badgeOldModel).elements, protectedSceneParts(badgeOldModel)));
  const badgeFresh = snapshot(buildScene(badgeInput));
  expect(badgeOld.elements.find(e => e.id === 'lm:node:card:badge-shape')!.width)
    .toBeGreaterThan(badgeFresh.elements.find(e => e.id === 'lm:node:card:badge-shape')!.width!);
  expect(inspectPresentation(badgeInput, badgeOld).diagnostics).toEqual([]);
  expect(reconcilePresentation(badgeInput, badgeOld, badgeOld).status).toBe('unchanged');

  // Finding #2b: saved grid-cell notes with leading bullets remain admitted.
  const gridNoteDiagram: DiagramSource = {
    schemaVersion: 1,
    id: 'saved-bullets-grid-note',
    title: 'Grid note',
    profile: 'editorial-v4',
    nodes: [{ id: 'card', label: 'Card' }],
    layout: { mode: 'grid', cells: { card: [0, 0] } },
    page: { legend: false, notes: [{ id: 'cell-note', cell: [1, 0], text: `• ${'A'.repeat(32)}` }] },
  };
  const gridNoteInput = toDrawing(gridNoteDiagram);
  const gridOldModel = { ...drawingModel(gridNoteInput), savedLegacyBullets: true };
  const gridOld = snapshot(splitElements(buildSceneSkeleton(gridOldModel, runtime).elements, protectedSceneParts(gridOldModel)));
  const gridFresh = snapshot(buildScene(gridNoteInput, { runtime }));
  expect(gridOld.elements.find(e => e.id.endsWith(':note:cell-note'))!.height)
    .toBeGreaterThan(gridFresh.elements.find(e => e.id.endsWith(':note:cell-note'))!.height!);
  expect(inspectPresentation(gridNoteInput, gridOld).diagnostics).toEqual([]);

  // Finding #2c: saved combining-mark-after-hyphen body lines keep legacy hyphen-split geometry.
  const combiningDiagram: DiagramSource = {
    schemaVersion: 1,
    id: 'saved-bullets-combining-hyphen',
    title: 'Combining hyphen legacy',
    profile: 'editorial-v5',
    nodes: [{ id: 'card', label: 'Card', body: `• a-\u0301${'b'.repeat(30)}` }],
    layout: { mode: 'explicit', positions: { card: { x: 80, y: 80 } } },
    page: { legend: false, notes: [{ id: 'below-note', below: 'card', text: 'Anchored note' }] },
  };
  const combiningInput = toDrawing(combiningDiagram);
  const combiningOldModel = { ...drawingModel(combiningInput), savedLegacyBullets: true };
  const combiningOld = snapshot(splitElements(buildSceneSkeleton(combiningOldModel).elements, protectedSceneParts(combiningOldModel)));
  const combiningFresh = snapshot(buildScene(combiningInput));
  expect(combiningOld.elements.find(e => e.id === 'lm:node:card:shape')!.height)
    .toBeGreaterThan(combiningFresh.elements.find(e => e.id === 'lm:node:card:shape')!.height!);
  expect(inspectPresentation(combiningInput, combiningOld).diagnostics).toEqual([]);

  // Finding #3: malformed snapshots with null or numeric-id entries report structured errors instead of throwing.
  const malformed = structuredClone(explicitFresh);
  (malformed.elements as unknown[]).push(null);
  const malformedInspection = inspectPresentation(explicitInput, malformed);
  expect(malformedInspection.valid).toBe(false);
  expect(malformedInspection.diagnostics.some(d => d.code === 'INVALID_PRESENTATION_SNAPSHOT')).toBe(true);
  const malformedReconcile = reconcilePresentation(explicitInput, malformed, explicitFresh);
  expect(malformedReconcile.status).toBe('refused');
  expect(malformedReconcile.diagnostics.some(d => d.code === 'INVALID_PRESENTATION_SNAPSHOT')).toBe(true);

  const c4PersonInput = toDrawing({
    schemaVersion: 1,
    id: 'malformed-numeric-id',
    title: 'Numeric id guard',
    profile: 'c4-reference-v1',
    nodes: [{ id: 'user', label: 'Visitor', kind: 'person' }],
    layout: { mode: 'explicit', positions: { user: { x: 80, y: 80 } } },
    page: { legend: { mode: 'auto' } },
  });
  const c4NumericId = snapshot(buildScene(c4PersonInput));
  (c4NumericId.elements as unknown[]).push({ id: 123, type: 'rectangle' });
  expect(inspectPresentation(c4PersonInput, c4NumericId).diagnostics.some(d => d.code === 'INVALID_PRESENTATION_SNAPSHOT')).toBe(true);

  // Wrapped editorial-v5 relation label with "•" saved before the 351-unit advance remains admitted.
  const wrappedEdgeDiagram: DiagramSource = {
    schemaVersion: 1,
    id: 'saved-bullets-wrapped-edge',
    title: 'Wrapped edge bullet',
    profile: 'editorial-v5',
    nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
    relations: [{ id: 'a-b', from: 'a', to: 'b', label: '• ₽MMMM writes book' }],
    layout: { mode: 'grid', cells: { a: [0, 0], b: [0, 1] }, gap: [140, 64] },
    page: { legend: false },
  };
  const wrappedEdgeInput = toDrawing(wrappedEdgeDiagram);
  const wrappedEdgeOldModel = { ...drawingModel(wrappedEdgeInput), savedLegacyBullets: true };
  const wrappedEdgeOld = snapshot(splitElements(buildSceneSkeleton(wrappedEdgeOldModel, runtime).elements, protectedSceneParts(wrappedEdgeOldModel)));
  expect(wrappedEdgeOld.elements.find(e => e.id === 'lm:edge:a-b:label')!.text).toContain('\n');
  expect(inspectPresentation(wrappedEdgeInput, wrappedEdgeOld).diagnostics).toEqual([]);
  expect(reconcilePresentation(wrappedEdgeInput, wrappedEdgeOld, wrappedEdgeOld).status).toBe('unchanged');

  // Wrapped editorial-v5 legend anatomy note with "•" remains admitted using the legend's own wrap width.
  const anatomyNoteDiagram: DiagramSource = {
    schemaVersion: 1,
    id: 'saved-bullets-anatomy-note',
    title: 'Anatomy note bullet',
    profile: 'editorial-v5',
    nodes: [{ id: 'card', label: 'Card' }],
    layout: { mode: 'explicit', positions: { card: { x: 80, y: 80 } } },
    page: {
      legend: {
        mode: 'auto',
        cardAnatomy: { slots: ['Title', 'Body'], note: `• ${'M'.repeat(32)}` },
      },
    },
  };
  const anatomyNoteInput = toDrawing(anatomyNoteDiagram);
  const anatomyNoteOldModel = { ...drawingModel(anatomyNoteInput), savedLegacyBullets: true };
  const anatomyNoteOld = snapshot(splitElements(buildSceneSkeleton(anatomyNoteOldModel).elements, protectedSceneParts(anatomyNoteOldModel)));
  const anatomyNoteFresh = snapshot(buildScene(anatomyNoteInput));
  expect(anatomyNoteOld.elements.find(e => e.id.endsWith(':anatomy:note'))!.height)
    .toBeGreaterThan(anatomyNoteFresh.elements.find(e => e.id.endsWith(':anatomy:note'))!.height!);
  expect(inspectPresentation(anatomyNoteInput, anatomyNoteOld).diagnostics).toEqual([]);

  // Wrapped editorial-v5 declared legend item row with "•" remains admitted using the legend's 280px row width.
  const legendRowDiagram: DiagramSource = {
    schemaVersion: 1,
    id: 'saved-bullets-legend-row',
    title: 'Legend row bullet',
    profile: 'editorial-v5',
    nodes: [{ id: 'card', label: 'Card' }],
    layout: { mode: 'explicit', positions: { card: { x: 80, y: 80 } } },
    page: {
      legend: {
        mode: 'declared',
        items: [{ id: 'item', label: `• ${'M'.repeat(24)}`, sample: { node: 'card' } }],
        cardAnatomy: { slots: ['Title', 'Body'], note: 'M'.repeat(34) },
      },
    },
  };
  const legendRowInput = toDrawing(legendRowDiagram);
  const legendRowOldModel = { ...drawingModel(legendRowInput), savedLegacyBullets: true };
  const legendRowOld = snapshot(splitElements(buildSceneSkeleton(legendRowOldModel).elements, protectedSceneParts(legendRowOldModel)));
  const legendRowFresh = snapshot(buildScene(legendRowInput));
  expect(legendRowOld.elements.find(e => e.id.endsWith(':item:label'))!.height)
    .toBeGreaterThan(legendRowFresh.elements.find(e => e.id.endsWith(':item:label'))!.height!);
  expect(inspectPresentation(legendRowInput, legendRowOld).diagnostics).toEqual([]);

  // Bullet-free card bodies with combining marks after hyphens preserve historical wrapping unchanged.
  const bulletFreeCombiningDiagram: DiagramSource = {
    schemaVersion: 1,
    id: 'saved-bullet-free-combining',
    title: 'Bullet-free combining',
    profile: 'editorial-v5',
    nodes: [{ id: 'card', label: 'Card', body: `a-\u0301${'b'.repeat(32)}` }],
    layout: { mode: 'explicit', positions: { card: { x: 80, y: 80 } } },
    page: { legend: false, notes: [{ id: 'below-note', below: 'card', text: 'Anchored note' }] },
  };
  const bulletFreeInput = toDrawing(bulletFreeCombiningDiagram);
  const bulletFreeOldModel = { ...drawingModel(bulletFreeInput), savedLegacyBullets: true };
  const bulletFreeOld = snapshot(splitElements(buildSceneSkeleton(bulletFreeOldModel).elements, protectedSceneParts(bulletFreeOldModel)));
  const bulletFreeFresh = snapshot(buildScene(bulletFreeInput));
  expect(bulletFreeFresh.elements.find(e => e.id === 'lm:node:card:shape')!.height)
    .toBe(bulletFreeOld.elements.find(e => e.id === 'lm:node:card:shape')!.height);
  expect(inspectPresentation(bulletFreeInput, bulletFreeOld).diagnostics).toEqual([]);
});
