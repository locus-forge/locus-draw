import { beforeAll, describe, expect, it } from 'vitest';
import { toDrawing } from '../../src/source/index.js';
import type { DiagramSource } from '../../src/source/index.js';
import { buildScene } from '../../src/scene/index.js';
import { drawingModel } from '../../src/scene/input.js';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';
import { layoutGraph } from '../../src/graph-layout/pipeline.js';
import { gatherAroundMainPath } from '../../src/graph-layout/mainPath.js';
import { createWorkBudget } from '../../src/limits.js';
import type { LayoutRuntime } from '../../src/graph-layout/index.js';
import { compileLayoutHints, validateLayoutHints } from '../../src/presentation/layoutHints.js';
import { inspectPresentation } from '../../src/geometry/index.js';
import type { GraphLayoutRequest } from '../../src/graph-layout/index.js';
import { snapshot } from '../geometry/helpers.js';

// Neutral invented order flow: six steps with branches and one card after the result.
const PATH = ['cart', 'checkout', 'payment', 'warehouse', 'courier', 'customer'];
const source = (overrides: Partial<DiagramSource> = {}): DiagramSource => ({
  schemaVersion: 1, id: 'order-flow', title: 'Order flow', question: 'How does an order reach the customer?',
  profile: 'c4-reference-v1',
  nodes: [
    ...PATH.map(id => ({ id, label: id[0].toUpperCase() + id.slice(1) })),
    { id: 'ledger', label: 'Ledger' },
    { id: 'survey', label: 'Survey' },
  ],
  relations: [
    { id: 'r1', from: 'cart', to: 'checkout', label: 'submits the basket' },
    { id: 'r2', from: 'checkout', to: 'payment', label: 'requests payment' },
    { id: 'r3', from: 'payment', to: 'warehouse', label: 'releases the order' },
    { id: 'r4', from: 'warehouse', to: 'courier', label: 'hands over the parcel' },
    { id: 'r5', from: 'courier', to: 'customer', label: 'delivers' },
    { id: 'r6', from: 'payment', to: 'ledger', label: 'records' },
    { id: 'r7', from: 'customer', to: 'survey', label: 'rates the delivery' },
  ],
  mainPath: [...PATH],
  layout: { mode: 'auto' },
  page: { legend: false },
  ...overrides,
} as DiagramSource);
const withoutPath = (overrides: Partial<DiagramSource> = {}) => { const { mainPath: _, ...rest } = source(overrides); return rest as DiagramSource; };

const request = (overrides: Partial<GraphLayoutRequest> = {}): GraphLayoutRequest => ({
  nodes: ['a', 'b', 'c'].map(id => ({ id, width: 120, height: 72, shape: 'rectangle' as const })), edges: [], direction: 'LR',
  profile: { placement: 'screen', gapX: 48, gapY: 64, baseNodeGap: null, wideLabelCorridors: false, alignAdjacentRows: false, preferContentLabels: true, routeNudge: 64 },
  labelTypography: { fontSize: 14, lineHeight: 1.25, paddingX: 12, paddingY: 6 },
  fit: { viewport: { width: 1600, height: 1000 }, minZoom: .1, maxZoom: 30, paddingFraction: .94, maxSideDrop: .25 }, ...overrides,
} as GraphLayoutRequest);

let runtime: LayoutRuntime;
beforeAll(async () => { runtime = await createLayoutRuntime(); });

const centre = (box: { x: number; y: number; width: number; height: number }) =>
  ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

describe('a declared main path places the automatic layout', () => {
  it('lowers to a reading-direction hint only in automatic mode', () => {
    const auto = toDrawing(source());
    expect(auto.layout.direction).toBe('LR');
    expect(auto.layout.hints).toEqual([{ mainPath: PATH }]);
    expect(toDrawing(source({ layout: { mode: 'auto', direction: 'TB' } })).layout.direction).toBe('TB');
    const plain = toDrawing(withoutPath());
    expect(plain.layout.direction).toBe('TB');
    expect(plain.layout.hints).toBeUndefined();
    const cells = Object.fromEntries([...PATH, 'ledger', 'survey'].map((id, index) => [id, [index > 5 ? 1 : 0, index % 6]]));
    const positions = Object.fromEntries([...PATH, 'ledger', 'survey'].map((id, index) => [id, { x: index * 300, y: 0 }]));
    for (const layout of [{ mode: 'grid', cells }, { mode: 'explicit', positions }] as const)
      expect(JSON.stringify(toDrawing(source({ layout } as any)).layout)).not.toContain('mainPath');
  });

  it('keeps the path on one line in path order, branches beside it and nothing past the result (LR)', () => {
    const built = buildScene(toDrawing(source()), { runtime });
    const boxes = built.layout.boxes;
    const path = PATH.map(id => boxes.get(id)!);
    for (const [index, box] of path.entries()) {
      expect(centre(box).y).toBeCloseTo(centre(path[0]).y);
      if (index) expect(box.x).toBeGreaterThanOrEqual(path[index - 1].x + path[index - 1].width);
    }
    const line = centre(path[0]).y, depth = Math.max(...path.map(box => box.height));
    const last = path.at(-1)!;
    for (const [id, anchor] of [['ledger', 'payment'], ['survey', 'customer']] as const) {
      const box = boxes.get(id)!, owner = boxes.get(anchor)!;
      // Nearest band: just above or below the main line, within one card of its anchor column.
      expect(Math.abs(centre(box).y - line)).toBeLessThanOrEqual(depth / 2 + 64 + box.height / 2 + 1);
      expect(Math.abs(centre(box).y - line)).toBeGreaterThan(depth / 2);
      expect(Math.abs(centre(box).x - centre(owner).x)).toBeLessThanOrEqual(owner.width);
    }
    expect(boxes.get('survey')!.x + boxes.get('survey')!.width).toBeLessThanOrEqual(last.x + last.width + 1);
  });

  it('keeps the page no wider than the path when a card follows the result', () => {
    const built = buildScene(toDrawing(source()), { runtime });
    const title = snapshot(built).elements.find(element => element.id.endsWith(':role:title'))!;
    const boxes = [...built.layout.boxes.values()];
    const extent = Math.max(...boxes.map(box => box.x + box.width)) - Math.min(...boxes.map(box => box.x));
    expect(title.width).toBeLessThanOrEqual(extent + 1);
  });

  it('places the path as one column when the author chose top-down', () => {
    const built = buildScene(toDrawing(source({ layout: { mode: 'auto', direction: 'TB' } })), { runtime });
    const path = PATH.map(id => built.layout.boxes.get(id)!);
    for (const [index, box] of path.entries()) {
      expect(centre(box).x).toBeCloseTo(centre(path[0]).x);
      if (index) expect(box.y).toBeGreaterThanOrEqual(path[index - 1].y + path[index - 1].height);
    }
    const last = path.at(-1)!, survey = built.layout.boxes.get('survey')!;
    expect(survey.y + survey.height).toBeLessThanOrEqual(last.y + last.height + 1);
  });

  it('keeps explicit author hints for cards beside the path', () => {
    const above = buildScene(toDrawing(source({ layout: { mode: 'auto', hints: [{ node: 'ledger', place: 'top' }] } })), { runtime }).layout.boxes;
    expect(above.get('ledger')!.y + above.get('ledger')!.height).toBeLessThanOrEqual(above.get('payment')!.y);
    const column = buildScene(toDrawing(source({ layout: { mode: 'auto', hints: [{ column: ['payment', 'ledger'] }] } })), { runtime }).layout.boxes;
    expect(centre(column.get('ledger')!).x).toBeCloseTo(centre(column.get('payment')!).x);
    for (const id of PATH) expect(centre(column.get(id)!).y).toBeCloseTo(centre(column.get('cart')!).y);
  });

  it.each(['LR', 'TB'] as const)('keeps a wide branch inside the path ends (%s)', direction => {
    const input = source({ layout: { mode: 'auto', direction } });
    input.nodes = input.nodes.map(node => node.id === 'survey' || node.id === 'ledger' ? { ...node, size: 'wide' } : node);
    const boxes = buildScene(toDrawing(input), { runtime }).layout.boxes;
    const end = (box: any) => direction === 'LR' ? box.x + box.width : box.y + box.height;
    const start = (box: any) => direction === 'LR' ? box.x : box.y;
    for (const id of ['ledger', 'survey']) {
      expect(end(boxes.get(id)!)).toBeLessThanOrEqual(end(boxes.get('customer')!) + 1);
      expect(start(boxes.get(id)!)).toBeGreaterThanOrEqual(start(boxes.get('cart')!) - 1);
    }
  });

  it('keeps a shorter branch centre level with the result, as the Map endpoint check reads it (TB)', () => {
    const input = source({ layout: { mode: 'auto', direction: 'TB' } });
    input.nodes = input.nodes.map(node => node.id === 'customer'
      ? { ...node, body: 'Receives the parcel at the door. Signs for it and keeps the receipt for later questions.' } : node);
    const boxes = buildScene(toDrawing(input), { runtime }).layout.boxes;
    const customer = boxes.get('customer')!, survey = boxes.get('survey')!;
    expect(survey.height).toBeLessThan(customer.height);
    expect(centre(survey).y).toBeLessThanOrEqual(centre(customer).y + 8);
    expect(survey.y + survey.height).toBeLessThanOrEqual(customer.y + customer.height + 1);
  });

  describe.each(['LR', 'TB'] as const)('nothing past the result (%s)', direction => {
    const lr = direction === 'LR';
    const end = (box: any) => lr ? box.x + box.width : box.y + box.height;
    const mid = (box: any) => lr ? centre(box).x : centre(box).y;
    const within = (boxes: Map<string, any>, id: string) => {
      const customer = boxes.get('customer');
      expect(end(boxes.get(id)), `${id} edge`).toBeLessThanOrEqual(end(customer) + 1);
      expect(mid(boxes.get(id)), `${id} centre`).toBeLessThanOrEqual(mid(customer) + 8);
    };
    const wide = (input: DiagramSource) => ({ ...input, nodes: input.nodes.map(node => node.id === 'survey' ? { ...node, size: 'wide' } : node) } as DiagramSource);
    it('for a wide branch sharing an area with only the result', () => {
      const boxes = buildScene(toDrawing(wide(source({ areas: [{ id: 'end', title: 'End', nodes: ['customer', 'survey'] }],
        layout: { mode: 'auto', direction } }))), { runtime }).layout.boxes;
      within(boxes, 'survey');
    });
    it('for a branch in a child area of the result\'s area', () => {
      const boxes = buildScene(toDrawing(source({ areas: [{ id: 'end', title: 'End', nodes: ['customer'] },
        { id: 'feedback', title: 'Feedback', nodes: ['survey'], parent: 'end' }], layout: { mode: 'auto', direction } } as any)), { runtime }).layout.boxes;
      within(boxes, 'survey');
    });
    it.each([lr ? 'top' : 'left', lr ? 'bottom' : 'right'])('for a branch the author places on one side (%s)', place => {
      const boxes = buildScene(toDrawing(source({ layout: { mode: 'auto', direction, hints: [{ node: 'survey', place }] } } as any)), { runtime }).layout.boxes;
      within(boxes, 'survey');
      const line = lr ? centre(boxes.get('cart')!).y : centre(boxes.get('cart')!).x, at = lr ? centre(boxes.get('survey')!).y : centre(boxes.get('survey')!).x;
      expect(Math.sign(at - line)).toBe(['top', 'left'].includes(place) ? -1 : 1);
    });
    it('keeps two branches ordered across the axis off the main line and in their order', () => {
      // TB: ledger rightOf survey; LR: ledger below survey. Both join different path cards.
      const hint = lr ? { node: 'ledger', below: 'survey' } : { node: 'ledger', rightOf: 'survey' };
      const boxes = buildScene(toDrawing(source({ layout: { mode: 'auto', direction, hints: [hint] } } as any)), { runtime }).layout.boxes;
      const acrossOf = (box: any) => lr ? centre(box).y : centre(box).x;
      const line = acrossOf(boxes.get('cart')!), depth = Math.max(...PATH.map(id => lr ? boxes.get(id)!.height : boxes.get(id)!.width));
      for (const id of PATH) expect(acrossOf(boxes.get(id)!)).toBeCloseTo(line);
      for (const id of ['ledger', 'survey']) expect(Math.abs(acrossOf(boxes.get(id)!) - line), id).toBeGreaterThan(depth / 2);
      expect(acrossOf(boxes.get('ledger')!)).toBeGreaterThan(acrossOf(boxes.get('survey')!));
      within(boxes, 'ledger'); within(boxes, 'survey');
    });
    it.each([{ extra: [] as string[][] }, { extra: [['a', 'x']] }])('chains side orders through a card of ordinary placement (extra relations $extra)', ({ extra }) => {
      // f is fixed along the axis next to b; x comes before f across, and f before the entry a.
      const hints = lr ? [{ node: 'f', rightOf: 'b' }, { node: 'f', below: 'x' }, { node: 'a', below: 'f' }]
        : [{ node: 'f', below: 'b' }, { node: 'f', rightOf: 'x' }, { node: 'a', rightOf: 'f' }];
      const small = { schemaVersion: 1, id: 'chain', title: 'Chain', question: 'Which side?', profile: 'c4-reference-v1',
        nodes: ['a', 'b', 'c', 'f', 'x'].map(id => ({ id, label: id.toUpperCase() })),
        relations: [['a', 'b'], ['b', 'c'], ...extra].map(([from, to], index) => ({ id: `r${index}`, from, to, label: 'goes' })),
        mainPath: ['a', 'b', 'c'], layout: { mode: 'auto', direction, hints }, page: { legend: false } } as any;
      const boxes = buildScene(toDrawing(small), { runtime }).layout.boxes;
      const acrossOf = (box: any) => lr ? centre(box).y : centre(box).x;
      expect(acrossOf(boxes.get('x')!)).toBeLessThan(acrossOf(boxes.get('f')!));
      expect(acrossOf(boxes.get('f')!)).toBeLessThan(acrossOf(boxes.get('a')!));
    });
    it('refuses side hints that contradict each other before placement', () => {
      // The ledger would be before the line by its side and after it by its order.
      const hints = lr ? [{ node: 'ledger', place: 'top' }, { node: 'ledger', below: 'payment' }]
        : [{ node: 'ledger', place: 'left' }, { node: 'ledger', rightOf: 'payment' }];
      expect(() => buildScene(toDrawing(source({ layout: { mode: 'auto', direction, hints } } as any)), { runtime }))
        .toThrowError(/conflicting layout hints/);
    });
    it('for a branch ordered across the reading axis', () => {
      const hint = lr ? { node: 'survey', below: 'customer' } : { node: 'survey', rightOf: 'customer' };
      const boxes = buildScene(toDrawing(source({ layout: { mode: 'auto', direction, hints: [hint] } } as any)), { runtime }).layout.boxes;
      within(boxes, 'survey');
    });
  });

  it.each(['left', 'right'] as const)('honours an explicit side column (%s) beside a declared path', place => {
    const boxes = buildScene(toDrawing(source({ layout: { mode: 'auto', hints: [{ node: 'survey', place }] } })), { runtime }).layout.boxes;
    const survey = boxes.get('survey')!, cart = boxes.get('cart')!, customer = boxes.get('customer')!;
    if (place === 'left') expect(survey.x + survey.width).toBeLessThanOrEqual(cart.x);
    else expect(survey.x).toBeGreaterThanOrEqual(customer.x + customer.width);
    for (const id of PATH) expect(centre(boxes.get(id)!).y).toBeCloseTo(centre(cart).y);
  });

  describe.each(['LR', 'TB'] as const)('reading areas (%s)', direction => {
    const lr = direction === 'LR';
    const acrossOf = (box: any) => lr ? centre(box).y : centre(box).x;
    const build = (areas: DiagramSource['areas']) => buildScene(toDrawing(source({ areas, layout: { mode: 'auto', direction } })), { runtime }).layout;
    const offLine = (layout: any, ids: string[]) => {
      const line = acrossOf(layout.boxes.get('cart')), depth = Math.max(...PATH.map(id => lr ? layout.boxes.get(id).height : layout.boxes.get(id).width));
      for (const id of PATH) expect(acrossOf(layout.boxes.get(id))).toBeCloseTo(line);
      for (const id of ids) expect(Math.abs(acrossOf(layout.boxes.get(id)) - line), id).toBeGreaterThan(depth / 2);
    };
    const contains = (layout: any, area: string, ids: string[]) => {
      const frame = layout.areas.get(area);
      for (const id of ids) {
        const box = layout.boxes.get(id);
        expect(box.x).toBeGreaterThanOrEqual(frame.x); expect(box.y).toBeGreaterThanOrEqual(frame.y);
        expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width); expect(box.y + box.height).toBeLessThanOrEqual(frame.y + frame.height);
      }
    };
    it('keeps a branch that shares an area with a path card out of the main line', () => {
      const layout = build([{ id: 'front', title: 'Front', nodes: ['cart', 'ledger'] }]);
      offLine(layout, ['ledger', 'survey']);
      contains(layout, 'front', ['cart', 'ledger']);
    });
    it('keeps branches out of an area that holds only path cards', () => {
      const layout = build([{ id: 'pay', title: 'Pay', nodes: ['checkout', 'payment'] }]);
      offLine(layout, ['ledger', 'survey']);
      contains(layout, 'pay', ['checkout', 'payment']);
    });
    it('places an area of branches beside the main line', () => {
      const layout = build([{ id: 'records', title: 'Records', nodes: ['ledger', 'survey'] }]);
      offLine(layout, ['ledger', 'survey']);
      contains(layout, 'records', ['ledger', 'survey']);
    });
  });

  it('saves and reopens a scene that carries the hint', () => {
    const input = toDrawing(source());
    const saved = snapshot(buildScene(input, { runtime }));
    expect(inspectPresentation(input, saved).valid).toBe(true);
  });

  it('leaves a source without a declared path on its previous automatic layout', () => {
    const input = toDrawing(withoutPath({ layout: { mode: 'auto', direction: 'LR' } }));
    expect(input.layout.hints).toBeUndefined();
    const built = buildScene(input, { runtime });
    expect(built.layout.boxes.size).toBe(8);
  });
});

describe('an invalid main-path hint is refused', () => {
  const ids = ['a', 'b', 'c'];
  const compile = (hints: unknown[], direction: 'LR' | 'TB' = 'LR') =>
    compileLayoutHints({ nodes: ids.map(id => ({ id })), presentationProfile: 'editorial-v1', layout: { family: 'semantic', direction, hints } } as any);
  it.each([
    ['fewer than two nodes', [{ mainPath: ['a'] }], 'INVALID_HINT'],
    ['an unknown node', [{ mainPath: ['a', 'missing'] }], 'UNKNOWN_HINT_NODE'],
    ['a repeated node', [{ mainPath: ['a', 'b', 'a'] }], undefined],
    ['two declarations', [{ mainPath: ['a', 'b'] }, { mainPath: ['b', 'c'] }], 'HINT_CONFLICT'],
    ['a crossing column (LR)', [{ mainPath: ['a', 'b'] }, { column: ['a', 'b'] }], 'HINT_CONFLICT'],
    ['a crossing row (TB)', [{ mainPath: ['a', 'b'] }, { row: ['a', 'b'] }], 'HINT_CONFLICT'],
    ['a mixed form', [{ mainPath: ['a', 'b'], row: ['a', 'b'] }], 'HINT_CONFLICT'],
  ] as const)('%s', (name, hints, code) => {
    const result = compile([...hints], name.includes('(TB)') ? 'TB' : 'LR');
    expect(result.valid).toBe(false);
    expect(result.diagnostics.length).toBeGreaterThan(0);
    if (code) expect(result.diagnostics.map((item: any) => item.code)).toContain(code);
    const reported: unknown[] = [];
    const validated = validateLayoutHints({ hints: [...hints], nodeIds: ids, family: 'semantic', direction: name.includes('(TB)') ? 'TB' : 'LR',
      presentationProfile: 'editorial-v1', report: (...row: unknown[]) => reported.push(row) } as any);
    expect(validated.valid).toBe(false);
    expect(reported.length).toBeGreaterThan(0);
  });

  it('refuses a malformed hint at scene input', () => {
    const valid = toDrawing(source());
    for (const mainPath of ['cart checkout', [1, 2], null]) {
      const input = structuredClone(valid) as any;
      input.layout.hints = [{ mainPath }];
      expect(() => drawingModel(input)).toThrow();
    }
  });

  it.each([
    { name: 'fewer than two nodes', hints: [{ mainPath: ['cart'] }] },
    { name: 'an unknown node', hints: [{ mainPath: ['cart', 'missing'] }] },
    { name: 'a repeated node', hints: [{ mainPath: ['cart', 'checkout', 'cart'] }] },
    { name: 'two declarations', hints: [{ mainPath: ['cart', 'checkout'] }, { mainPath: ['ledger', 'survey'] }] },
    { name: 'a crossing column (LR)', hints: [{ mainPath: ['cart', 'checkout'] }, { column: ['cart', 'checkout'] }] },
    { name: 'a crossing row (TB)', hints: [{ mainPath: ['cart', 'checkout'] }, { row: ['cart', 'checkout'] }], direction: 'TB' },
  ])('refuses $name when the scene is built', ({ hints, direction }) => {
    const input = structuredClone(toDrawing(source())) as any;
    input.layout.hints = hints;
    if (direction) input.layout.direction = direction;
    expect(() => buildScene(input, { runtime })).toThrowError(expect.objectContaining({
      diagnostics: expect.arrayContaining([expect.objectContaining({ code: expect.stringMatching(/HINT/) })]),
    }));
  });

  it('charges the branch search to the shared budget', () => {
    // 400 branches all joined to the result compete for one column: the worst case for the band search.
    const nodes = Array.from({ length: 402 }, (_, index) => ({ id: `n${index}`, width: 120, height: 72, shape: 'rectangle' as const }));
    const edges = nodes.slice(2).map((node, index) => ({ id: `e${index}`, from: 'n1', to: node.id, label: '' }));
    const model = request({ nodes, edges, mainPath: ['n0', 'n1'], constraints: [{ type: 'row', ids: ['n0', 'n1'], index: 0 }] });
    const boxes = () => new Map(nodes.map((node, index) => [node.id, { x: index < 2 ? index * 200 : 200, y: index < 2 ? 0 : 100 + index, width: 120, height: 72 }]));
    const nearlySpent = createWorkBudget();
    nearlySpent.charge('comparisons', 7_990_000, '/test');
    expect(() => gatherAroundMainPath(model, boxes(), nearlySpent)).toThrowError(expect.objectContaining({ code: 'LAYOUT_RESOURCE_LIMIT' }));
    const started = performance.now();
    try { gatherAroundMainPath(model, boxes(), createWorkBudget()); } catch (error: any) { expect(error.code).toBe('LAYOUT_RESOURCE_LIMIT'); }
    expect(performance.now() - started).toBeLessThan(5_000);
  });

  it('refuses an invalid path in a direct layout request before the engines', () => {
    for (const mainPath of [['a'], ['a', 'missing'], ['a', 'a']])
      expect(() => layoutGraph(request({ mainPath }), { runtime }))
        .toThrowError(expect.objectContaining({ code: 'INVALID_LAYOUT_REQUEST' }));
  });
});
