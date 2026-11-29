import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { convertPlantumlSvg, parseSvgDocument, readPlantumlOutput, type TransferPage } from '../../src/plantuml-transfer/index.js';
import { boxOutlineRadius, isRhombus, parsePathData, parseTransform, type Point } from '../../src/plantuml-transfer/geometry.js';

const FIXTURES = join(import.meta.dirname, '../fixtures/plantuml-transfer');
const svgOf = (name: string) => readFileSync(join(FIXTURES, name), 'utf8');
type Element = Record<string, any>;
const CASES = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10'] as const;

function absolute(element: Element): Point[] {
  return (element.points as Point[]).map(([x, y]) => [x + element.x, y + element.y]);
}
const byId = (page: TransferPage) => new Map(page.elements.map(element => [element.id, element as Element]));
const address = (element: Element | undefined) => element?.customData?.plantuml;
const near = (a: Point, b: Point, tolerance = 1e-6) => Math.abs(a[0] - b[0]) <= tolerance && Math.abs(a[1] - b[1]) <= tolerance;
function namesInSvg(svg: string): string[] {
  const names = [...svg.matchAll(/data-qualified-name="([^"]+)"/g)].map(match => match[1]!);
  const graphviz = [...svg.matchAll(/<g id="[^"]+" class="(?:node|cluster)">\s*<title>([^<]+)<\/title>/g)].map(match => match[1]!);
  return [...new Set([...names, ...graphviz])];
}
/** Distance from a point to the rectangle outline of an element. */
function gapToBox(point: Point, element: Element): number {
  const dx = Math.max(element.x - point[0], 0, point[0] - element.x - element.width);
  const dy = Math.max(element.y - point[1], 0, point[1] - element.y - element.height);
  const outside = Math.hypot(dx, dy);
  if (outside > 0) return outside;
  return Math.min(point[0] - element.x, element.x + element.width - point[0], point[1] - element.y, element.y + element.height - point[1]);
}

describe('PlantUML SVG transfer on the ten blind scenarios', () => {
  // Counts measured on the committed PlantUML 1.2026.6 SVGs; the structural checks below say why they are right.
  const expected: Record<(typeof CASES)[number], { type: string; objects: number; arrows: number; bound: number; texts: number }> = {
    '01': { type: 'DESCRIPTION', objects: 4, arrows: 3, bound: 3, texts: 14 },
    '02': { type: 'DESCRIPTION', objects: 4, arrows: 2, bound: 2, texts: 20 },
    '03': { type: 'DESCRIPTION', objects: 5, arrows: 3, bound: 3, texts: 18 },
    '04': { type: 'DESCRIPTION', objects: 5, arrows: 4, bound: 4, texts: 11 },
    '05': { type: 'ACTIVITY', objects: 8, arrows: 8, bound: 8, texts: 9 },
    '06': { type: 'DESCRIPTION', objects: 5, arrows: 4, bound: 4, texts: 13 },
    '07': { type: 'DESCRIPTION', objects: 8, arrows: 7, bound: 7, texts: 11 },
    '08': { type: 'SEQUENCE', objects: 3, arrows: 6, bound: 6, texts: 16 },
    '09': { type: 'ACTIVITY', objects: 9, arrows: 7, bound: 7, texts: 11 },
    '10': { type: 'GRAPHVIZ', objects: 10, arrows: 7, bound: 7, texts: 13 },
  };

  for (const id of CASES) {
    it(`case ${id}: every named object keeps its address and every arrow is bound to the objects it names or touches`, () => {
      const svg = svgOf(`cases/case-${id}.svg`);
      const page = convertPlantumlSvg(svg);
      const elements = byId(page);
      expect(page.diagramType).toBe(expected[id].type);
      const cornerCount = ({ '05': 3, '09': 4, '10': 7 } as Record<string, number>)[id] ?? 0;
      const warnings = Array<string>(cornerCount).fill('TRANSFER_SIMPLIFIED_CORNER_RADIUS');
      warnings.push('TRANSFER_SIMPLIFIED_BOLD');
      if (['01', '02', '03'].includes(id)) warnings.push('TRANSFER_SIMPLIFIED_ITALIC');
      expect(page.diagnostics.map(row => row.code)).toEqual(warnings);
      expect(page.stats).toMatchObject({
        objects: expected[id].objects, arrows: expected[id].arrows, boundArrows: expected[id].bound,
        halfBoundArrows: 0, texts: expected[id].texts, simplifications: new Set(warnings).size,
      });
      expect(new Set(page.elements.map(element => element.id)).size).toBe(page.elements.length);
      // Every SVG name reaches customData.
      const names = new Set(page.elements.map(element => address(element)?.name).filter(Boolean));
      for (const name of namesInSvg(svg)) expect(names, name).toContain(name);
      for (const element of page.elements) expect(address(element)?.part, element.id).toEqual(expect.any(String));
      for (const arrow of page.elements.filter(element => element.type === 'arrow') as Element[]) {
        const start = elements.get(arrow.start?.id), end = elements.get(arrow.end?.id);
        expect(['rectangle', 'ellipse', 'diamond'], arrow.id).toContain(start?.type);
        expect(['rectangle', 'ellipse', 'diamond'], arrow.id).toContain(end?.type);
        const points = absolute(arrow);
        if (address(arrow).from) {
          // Bound by name: each end goes to the object the SVG names, and the arrow points at its target.
          expect(address(start).name, arrow.id).toBe(address(arrow).from);
          expect(address(end).name, arrow.id).toBe(address(arrow).to);
        } else {
          // Bound by touch: each end lies on the bound shape's outline.
          expect(gapToBox(points[0]!, start!), arrow.id).toBeLessThanOrEqual(1.5);
          expect(gapToBox(points.at(-1)!, end!), arrow.id).toBeLessThanOrEqual(1.5);
        }
        // An end and its bound object share no group with the arrow: moving the object moves only the end.
        expect(arrow.groupIds.some((group: string) => start!.groupIds.includes(group))).toBe(false);
      }
      // Text stays separate, grouped with its object, never inside a container.
      for (const text of page.elements.filter(element => element.type === 'text') as Element[]) {
        expect(text.containerId).toBeUndefined();
        if (address(text).name && address(text).kind !== 'link') {
          const shape = page.elements.find(element => element.type !== 'text' && address(element).name === address(text).name) as Element;
          expect(shape.groupIds).toEqual(text.groupIds);
        }
      }
    });
  }

  it('keeps the SVG points of an arrow and ends it at the arrowhead tip (case 02)', () => {
    const page = convertPlantumlSvg(svgOf('cases/case-02.svg'));
    const arrow = byId(page).get('link:library_loans.reader_web->library_loans.loan_api/arrow')!;
    // <path d="M215.69,173.4883 C…367.11,173.4883"> with the polygon tip at 375.11.
    expect(near(absolute(arrow)[0]!, [215.69, 173.4883])).toBe(true);
    expect(near(absolute(arrow).at(-1)!, [375.11, 173.4883])).toBe(true);
    expect(arrow).toMatchObject({ endArrowhead: 'triangle', startArrowhead: null, start: { id: 'entity:library_loans.reader_web/shape' },
      end: { id: 'entity:library_loans.loan_api/shape' } });
    // The database has no editor shape: a transparent frame of its outline takes the binding inside its group.
    const store = byId(page).get('entity:library_loans.loan_store/bindingFrame')!;
    expect(store).toMatchObject({ type: 'rectangle', strokeColor: 'transparent', backgroundColor: 'transparent',
      groupIds: ['group:entity:library_loans.loan_store'] });
    expect(byId(page).get('link:library_loans.loan_api->library_loans.loan_store/arrow')!.end).toEqual({ id: store.id });
    // PlantUML writes "Reader", " ", "Web" as three runs; the scene has one editable line.
    expect(page.elements.filter(element => element.type === 'text').map(element => element.text)).toContain('Reader Web');
  });

  it('binds sequence messages to the lifelines and keeps each participant one group (case 08)', () => {
    const page = convertPlantumlSvg(svgOf('cases/case-08.svg'));
    const elements = byId(page);
    const participant = page.elements.filter(element => address(element).name === 'reservation_api') as Element[];
    expect(participant.map(element => address(element).part).sort()).toEqual(['head', 'head', 'lifeline', 'lifeline']);
    expect(new Set(participant.map(element => element.groupIds.join()))).toEqual(new Set(['group:participant:reservation_api']));
    const messages = page.elements.filter(element => element.type === 'arrow') as Element[];
    expect(messages.map(message => `${address(message).from}->${address(message).to}`)).toEqual([
      'client->reservation_api', 'reservation_api->inventory', 'inventory->reservation_api',
      'reservation_api->inventory', 'inventory->reservation_api', 'reservation_api->client',
    ]);
    for (const message of messages) {
      expect(message.start.id).toMatch(/\/lifeline$/);
      expect(message.end.id).toMatch(/\/lifeline$/);
      // PlantUML's invisible lifeline hit area is the bindable shape.
      expect(elements.get(message.end.id)).toMatchObject({ type: 'rectangle', width: 8, strokeColor: 'transparent', backgroundColor: 'transparent' });
      expect(message.endArrowhead).toBe('triangle');
    }
    // msg3 is drawn left to right with its head on the left: the arrow is reversed to end at the head.
    expect(near(absolute(messages[2]!).at(-1)!, [203.583, 170.0928])).toBe(true);
    expect(messages[2]!.strokeStyle).toBe('dotted');
  });

  it('recovers Activity steps and their arrows from geometry alone (case 09)', () => {
    const page = convertPlantumlSvg(svgOf('cases/case-09.svg'));
    const elements = byId(page);
    const groupOfText = (text: string) => (page.elements.find(element => element.text === text) as Element).groupIds[0];
    const shapeOf = (group: string) => page.elements.find(element => element.groupIds.includes(group) && ['rectangle', 'ellipse', 'diamond'].includes(element.type)
      && address(element).part !== 'decoration') as Element;
    const arrows = page.elements.filter(element => element.type === 'arrow') as Element[];
    const between = (from: string, to: string) => arrows.find(arrow => arrow.start.id === shapeOf(groupOfText(from)).id && arrow.end.id === shapeOf(groupOfText(to)).id);
    expect(between('Submit claim', 'Review claim')).toBeDefined();
    expect(between('Review claim', 'Review outcome?')).toBeDefined();
    expect(between('Review outcome?', 'Receive decision')).toBeDefined();
    expect(between('Review outcome?', 'Record reimbursement')).toBeDefined();
    // The three segments 153→158, 158 across, 158→173 are one arrow with its original corners.
    expect(absolute(between('Submit claim', 'Review claim')!).map(point => point.map(value => Math.round(value * 100) / 100)))
      .toEqual([[179.18, 153.27], [179.18, 158.27], [371.09, 158.27], [371.09, 173.27]]);
    // The stop marker's dot belongs to its ring; lane borders stay plain lines.
    const stops = page.elements.filter(element => element.type === 'ellipse' && address(element).part === 'decoration') as Element[];
    expect(stops).toHaveLength(2);
    for (const dot of stops) expect(elements.get(dot.groupIds[0].replace('group:', '') + '/shape')?.type).toBe('ellipse');
    expect(page.elements.filter(element => element.type === 'line' && address(element).kind === 'line')).toHaveLength(4);
    // The hexagonal decision keeps its outline and binds through a transparent frame.
    expect(shapeOf(groupOfText('Review outcome?'))).toMatchObject({ type: 'rectangle', strokeColor: 'transparent' });
  });

  it('applies the Graphviz transform and recognises rounded boxes as rectangles (case 10)', () => {
    const page = convertPlantumlSvg(svgOf('cases/case-10.svg'));
    const elements = byId(page);
    // transform="scale(1 1) rotate(0) translate(14.4 320.65)"; node path spans x 18.63…87.54, y −236…−200.
    expect(elements.get('node:receive/shape')).toMatchObject({ type: 'rectangle', x: 18.63 + 14.4, y: -236 + 320.65, roundness: { type: 3 } });
    expect(elements.get('node:receive/shape')!.width).toBeCloseTo(87.54 - 18.63, 6);
    for (const name of ['cluster_intake', 'cluster_repair', 'cluster_quality']) expect(elements.get(`cluster:${name}/shape`)?.type).toBe('rectangle');
    const fail = elements.get('edge:inspect->diagnose/arrow')!;
    expect(fail).toMatchObject({ start: { id: 'node:inspect/shape' }, end: { id: 'node:diagnose/shape' }, strokeColor: '#996323' });
    expect(page.textAnchors['edge:inspect->diagnose/label']).toEqual({ x: 410.61 + 14.4, anchor: 'middle' });
    expect(page.appState.viewBackgroundColor).toBe('white');
  });
});

describe('PlantUML Graphviz scale', () => {
  it('scales stroke widths and dashes with the Graphviz size transform (size="1,1")', () => {
    // transform="scale(0.62069 0.62069) rotate(0) translate(4 112)"; the nodes are 54 × 36 with stroke-width 2.
    const page = convertPlantumlSvg(svgOf('graphviz/scaled.svg'));
    const elements = byId(page);
    const node = elements.get('node:a/shape')!;
    expect(node.type).toBe('ellipse');
    expect(node.x).toBeCloseTo(4 * 0.62069, 6);
    expect(node.width).toBeCloseTo(54 * 0.62069, 6);
    expect(node.height).toBeCloseTo(36 * 0.62069, 6);
    expect(node.strokeWidth).toBeCloseTo(2 * 0.62069, 6);
    const edge = elements.get('edge:a->b/arrow')!;
    expect(edge).toMatchObject({ start: { id: 'node:a/shape' }, end: { id: 'node:b/shape' }, strokeStyle: 'dashed' });
    expect(edge.strokeWidth).toBeCloseTo(0.62069, 6);
  });
});

describe('PlantUML link markers: the trace is the arrow, the marker its head', () => {
  /** The longest straight line of each SVG message group: the message's trace, as PlantUML drew it. */
  function sequenceTraces(svg: string): Array<{ from: string; to: string; ends: [Point, Point] }> {
    return [...svg.matchAll(/<g class="message" data-entity-1="(\w+)" data-entity-2="(\w+)"[^>]*>(.*?)<\/g>/gs)].map(([, from, to, body]) => {
      const lines = [...body!.matchAll(/<line[^>]*x1="([\d.]+)" x2="([\d.]+)" y1="([\d.]+)" y2="([\d.]+)"/g)]
        .map(match => [[Number(match[1]), Number(match[3])], [Number(match[2]), Number(match[4])]] as [Point, Point]);
      const trace = lines.sort((a, b) => Math.hypot(b[1][0] - b[0][0], b[1][1] - b[0][1]) - Math.hypot(a[1][0] - a[0][0], a[1][1] - a[0][1]))[0]!;
      return { from: from!, to: to!, ends: trace };
    });
  }

  it('turns ->, ->>, ->x, -->, <-> and -\\ into arrows along the message line, bound to both lifelines', () => {
    const svg = svgOf('markers/sequence.svg');
    const page = convertPlantumlSvg(svg);
    const elements = byId(page);
    const arrows = page.elements.filter(element => element.type === 'arrow') as Element[];
    const lifeline = (uid: string) => `participant:${{ part1: 'Alice', part2: 'Bob', part3: 'Carol' }[uid]}/lifeline`;
    expect(arrows.map(arrow => [arrow.startArrowhead, arrow.endArrowhead])).toEqual([
      [null, 'triangle'], [null, 'arrow'], [null, 'bar'], [null, 'triangle'], ['triangle', 'triangle'], [null, 'triangle'],
    ]);
    const traces = sequenceTraces(svg);
    expect(traces).toHaveLength(arrows.length);
    for (const [index, arrow] of arrows.entries()) {
      const { from, to, ends } = traces[index]!;
      const points = absolute(arrow);
      // The arrow is the drawn line itself: two points on PlantUML's line, pointing from `from` to `to`.
      // An open marker keeps the line's end; a filled head moves that end to the head's tip, at most 4 units on.
      expect(points, arrow.id).toHaveLength(2);
      const toEnd = Math.abs(ends[0][0] - elements.get(lifeline(to))!.x) < Math.abs(ends[1][0] - elements.get(lifeline(to))!.x) ? 0 : 1;
      const expected = [ends[1 - toEnd]!, ends[toEnd]!];
      for (const [end, head] of [[0, arrow.startArrowhead], [1, arrow.endArrowhead]] as const) {
        expect(points[end]![1], arrow.id).toBe(expected[end]![1]);
        if (head === 'triangle') expect(Math.abs(points[end]![0] - expected[end]![0]), arrow.id).toBeLessThanOrEqual(4 + 1e-9);
        else expect(points[end]![0], arrow.id).toBe(expected[end]![0]);
      }
      expect([arrow.start.id, arrow.end.id], arrow.id).toEqual([lifeline(from), lifeline(to)]);
    }
    // Every marker stroke became part of a head; only the lifelines stay plain lines.
    expect(page.elements.filter(element => element.type === 'line').map(element => address(element).part)).toEqual(['lifeline', 'lifeline', 'lifeline']);
    expect(page.diagnostics).toEqual([expect.objectContaining({ code: 'TRANSFER_SIMPLIFIED_MARKER', severity: 'warning', message: expect.stringContaining('bar') })]);
    expect(page.stats).toMatchObject({ arrows: 6, boundArrows: 6, simplifications: 1 });
  });

  it('turns the cross and the arrowheads of a graph link into heads on its path', () => {
    const page = convertPlantumlSvg(svgOf('markers/description.svg'));
    const elements = byId(page);
    const arrow = (name: string) => elements.get(`link:${name}/arrow`)!;
    expect(arrow('A->C')).toMatchObject({ startArrowhead: null, endArrowhead: 'bar', start: { id: 'entity:A/shape' }, end: { id: 'entity:C/shape' } });
    expect(arrow('A->B')).toMatchObject({ endArrowhead: 'triangle', strokeStyle: 'dashed', end: { id: 'entity:B/shape' } });
    expect(arrow('A->D')).toMatchObject({ endArrowhead: 'triangle', end: { id: 'entity:D/shape' } });
    expect(arrow('B->E')).toMatchObject({ startArrowhead: 'triangle', endArrowhead: 'triangle' });
    // The A–C path ends where its cross is drawn; the cross strokes are not separate lines.
    expect(absolute(arrow('A->C')).at(-1)!.map(value => Math.round(value * 100) / 100)).toEqual([83.13, 112.03]);
    expect(page.elements.filter(element => element.type === 'line')).toEqual([]);
    expect(page.diagnostics.map(item => item.code)).toEqual(['TRANSFER_SIMPLIFIED_MARKER']);
  });

  it('maps Graphviz heads to Excalidraw arrowheads and reports each one it only approximates', () => {
    const page = convertPlantumlSvg(svgOf('markers/graphviz-heads.svg'));
    const elements = byId(page);
    const head = (node: string) => elements.get(`edge:a->${node}/arrow`)!.endArrowhead;
    // normal, vee, tee, box, inv, crow, diamond, onormal, odiamond, dot
    expect(['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9', 'n10'].map(head))
      .toEqual(['triangle', 'triangle', 'bar', 'triangle', 'triangle', 'triangle', 'diamond', 'triangle_outline', 'diamond_outline', null]);
    expect(page.diagnostics).toEqual([expect.objectContaining({ code: 'TRANSFER_SIMPLIFIED_MARKER', message: expect.stringMatching(/vee, tee, box, inv or crow.*\(5 places\)/) })]);
    expect(page.stats.simplifications).toBe(1);
  });
});

describe('PlantUML simplifications and refusals', () => {
  it('reports the source and rendered corner radii on the affected native rectangle only', () => {
    const page = convertPlantumlSvg('<svg width="240" height="170">'
      + '<rect x="4" y="3" width="123.396" height="37.2485" rx="12.5"/>'
      + '<rect x="4" y="48" width="100" height="40" rx="10"/>'
      + '<rect x="4" y="98" width="100" height="40" rx="4" ry="8"/>'
      + '<rect x="152" y="10" width="40" height="40"/>'
      + '<rect transform="scale(2 1)" x="4" y="135" width="100" height="32" rx="4" ry="6"/></svg>', { page: 3 });
    const rectangles = page.elements.filter(e => e.type === 'rectangle' && e.id !== 'canvas');
    expect(rectangles[0]).toMatchObject({ x: 4, y: 3, width: 123.396, height: 37.2485, roundness: { type: 3, value: 12.5 } });
    expect(page.diagnostics).toEqual([
      expect.objectContaining({ code: 'TRANSFER_SIMPLIFIED_CORNER_RADIUS', severity: 'warning',
        path: `/pages/3/${rectangles[0]!.id}`, message: expect.stringContaining('radius 12.5 becomes radius 9.312125') }),
      expect.objectContaining({ code: 'TRANSFER_SIMPLIFIED_CORNER_RADIUS', severity: 'warning',
        path: `/pages/3/${rectangles[2]!.id}`, message: expect.stringContaining('radii 4 × 8 becomes radius 4') }),
      expect.objectContaining({ code: 'TRANSFER_SIMPLIFIED_CORNER_RADIUS', severity: 'warning',
        path: `/pages/3/${rectangles[4]!.id}`, message: expect.stringContaining('radii 8 × 6 becomes radius 8') }),
    ]);
    expect(page.stats.simplifications).toBe(1);
  });

  it('reports the text styles lost on a page and keeps its strings editable', () => {
    const svg = '<svg width="180" height="90"><text x="2" y="15">Normal</text>'
      + '<g font-weight="700"><text x="2" y="35">Strong</text>'
      + '<text x="2" y="55" style="font-style:oblique">Both</text></g></svg>';
    const page = convertPlantumlSvg(svg, { page: 2 });
    expect(page.elements.filter(element => element.type === 'text').map(element => element.text))
      .toEqual(['Normal', 'Strong', 'Both']);
    expect(page.diagnostics).toEqual([
      expect.objectContaining({ code: 'TRANSFER_SIMPLIFIED_BOLD', path: '/pages/2', severity: 'warning',
        message: expect.stringContaining('(2 places)') }),
      expect.objectContaining({ code: 'TRANSFER_SIMPLIFIED_ITALIC', path: '/pages/2', severity: 'warning' }),
    ]);
    const normal = convertPlantumlSvg('<svg width="80" height="30"><text x="1" y="20">Normal</text></svg>');
    expect(normal.diagnostics).toEqual([]);
  });

  const simplified = {
    shadow: 'TRANSFER_SIMPLIFIED_SHADOW',
    gradient: 'TRANSFER_SIMPLIFIED_GRADIENT',
    link: 'TRANSFER_SIMPLIFIED_LINK',
  } as const;
  for (const [name, code] of Object.entries(simplified)) {
    it(`${name}: transfers with exactly one named warning`, () => {
      const page = convertPlantumlSvg(svgOf(`simplifications/${name}.svg`));
      expect(page.diagnostics).toEqual([expect.objectContaining({ code, severity: 'warning' })]);
      expect(page.stats).toMatchObject({ objects: 2, arrows: 1, boundArrows: 1, simplifications: 1 });
      expect(page.elements.some(element => 'link' in element || JSON.stringify(element).includes('url('))).toBe(false);
    });
  }

  it('turns a gradient into its first colour', () => {
    const page = convertPlantumlSvg(svgOf('simplifications/gradient.svg'));
    expect(page.elements.find(element => address(element).name === 'g' && element.type === 'rectangle')).toMatchObject({ backgroundColor: '#FF0000' });
  });

  it('refuses a raster page from PlantUML (Ditaa writes PNG bytes into .svg)', () => {
    const bytes = readFileSync(join(FIXTURES, 'simplifications/ditaa.svg'));
    expect(() => readPlantumlOutput(bytes, 1, 'ditaa.svg')).toThrow(expect.objectContaining({
      diagnostics: [expect.objectContaining({ code: 'PLANTUML_RASTER', message: expect.stringContaining('native PlantUML image') })],
    }));
  });

  it('refuses an error image written with exit code 0 but accepts ordinary diagrams', () => {
    const bytes = readFileSync(join(FIXTURES, 'errors/empty-diagram.svg'));
    expect(() => readPlantumlOutput(bytes, 1, 'empty-diagram.svg')).toThrow(expect.objectContaining({
      diagnostics: [expect.objectContaining({ code: 'PLANTUML_FAILED' })],
    }));
    for (const id of CASES) expect(readPlantumlOutput(readFileSync(join(FIXTURES, `cases/case-${id}.svg`)), 1, id)).toContain('<svg');
  });

  it('refuses the Graphviz crash pages PlantUML writes with exit code 0, also when they carry a diagram type', () => {
    // Rendered with --dot-path pointing to a dot that exits 3. The class page keeps data-diagram-type="CLASS".
    // graphviz-unparsable: a class diagram rendered with no dot at all (the title names UnparsableGraphvizException).
    for (const name of ['graphviz-crash-class', 'graphviz-crash-dot', 'graphviz-unparsable']) {
      const bytes = readFileSync(join(FIXTURES, `errors/${name}.svg`));
      expect(() => readPlantumlOutput(bytes, 2, `${name}.svg`), name).toThrow(expect.objectContaining({
        diagnostics: [expect.objectContaining({ code: 'PLANTUML_FAILED', path: '/pages/2' })],
      }));
    }
    expect(svgOf('errors/graphviz-crash-class.svg')).toContain('data-diagram-type="CLASS"');
  });

  it('accepts diagrams that only repeat the words of an error page, since they draw shapes', () => {
    // A sequence note "GraphViz has crashed" and a DOT label "This feature has been suppressed", rendered by PlantUML 1.2026.6.
    for (const name of ['note-crash-phrase', 'dot-suppressed-label']) {
      const svg = readPlantumlOutput(readFileSync(join(FIXTURES, `errors/${name}.svg`)), 1, `${name}.svg`);
      expect(svg, name).toMatch(/GraphViz has crashed|This feature has been suppressed/);
    }
    // The same words on a page that draws nothing are an error page.
    const textOnly = (text: string) => new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg"><g><text x="1" y="1">${text}</text></g></svg>`);
    expect(() => readPlantumlOutput(textOnly('This feature has been suppressed'), 1, 'x.svg')).toThrow(expect.objectContaining({
      diagnostics: [expect.objectContaining({ code: 'PLANTUML_FAILED' })],
    }));
    expect(readPlantumlOutput(textOnly('An ordinary title'), 1, 'x.svg')).toContain('ordinary');
  });

  it('accepts text-only SALT diagrams with the words of an error page, since error pages are recognised by their layout', () => {
    // PlantUML 1.2026.6: one text and data-diagram-type="SALT", like a short SALT diagram with any other words.
    for (const name of ['salt-ordinary', 'salt-crash-phrase', 'salt-error-phrase', 'salt-two-crash-lines']) {
      expect(readPlantumlOutput(readFileSync(join(FIXTURES, `errors/${name}.svg`)), 1, `${name}.svg`), name).toContain('data-diagram-type="SALT"');
    }
    // The crash report needs its whole layout (quote in italics, version, diagram size, Java runtime);
    // the DOT crash page its black background.
    expect(() => readPlantumlOutput(new TextEncoder().encode(readFileSync(join(FIXTURES, 'errors/graphviz-crash-class.svg'), 'utf8')
      .replace(/Java Runtime: [^<]*/, 'Runtime')), 1, 'x.svg')).not.toThrow();
    const crash = readFileSync(join(FIXTURES, 'errors/graphviz-crash-class.svg'), 'utf8');
    expect(() => readPlantumlOutput(new TextEncoder().encode(crash.replace(/PlantUML \([^)]*\) has crashed\./, 'all good')), 1, 'x.svg')).not.toThrow();
    const dotCrash = readFileSync(join(FIXTURES, 'errors/graphviz-crash-dot.svg'), 'utf8');
    expect(() => readPlantumlOutput(new TextEncoder().encode(dotCrash.replace('background:#000000', 'background:#FFFFFF')), 1, 'x.svg')).not.toThrow();
  });

  const wrap = (body: string, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100"><defs>${defs}</defs><g>${body}</g></svg>`;
  const refusal = (svg: string) => {
    try {
      convertPlantumlSvg(svg);
    } catch (error) {
      return (error as { diagnostics: Array<{ code: string; message: string }> }).diagnostics[0];
    }
    return undefined;
  };
  it('refuses an unknown primitive instead of skipping it', () => {
    expect(refusal(wrap('<rect x="1" y="1" width="9" height="9"/><foreignObject width="5" height="5"/>'))).toMatchObject({
      code: 'TRANSFER_UNSUPPORTED', message: expect.stringContaining('<foreignObject>') });
    expect(refusal(wrap('<use href="#x"/>'))).toMatchObject({ code: 'TRANSFER_UNSUPPORTED' });
    expect(refusal(wrap('<rect width="5" height="5" clip-path="url(#c)"/>'))).toMatchObject({ code: 'TRANSFER_UNSUPPORTED' });
    expect(refusal(wrap('<rect width="5" height="5"/>', '<clipPath id="c"/>'))).toMatchObject({ code: 'TRANSFER_UNSUPPORTED' });
    expect(refusal(wrap('<text x="1" y="9" transform="rotate(30)">a</text>'))).toMatchObject({
      code: 'TRANSFER_UNSUPPORTED', message: expect.stringContaining('Rotated') });
    expect(refusal(wrap('<image x="0" y="0" width="5" height="5" href="https://example.com/a.png"/>'))).toMatchObject({ code: 'TRANSFER_UNSUPPORTED' });
    expect(refusal(wrap('<rect width="5" height="5" filter="url(#glow)"/>', '<filter id="glow"><feFlood/></filter>'))).toMatchObject({
      code: 'TRANSFER_UNSUPPORTED' });
  });

  it('refuses malformed or entity-declaring XML', () => {
    expect(refusal('<svg><g></svg>')).toMatchObject({ code: 'TRANSFER_INVALID_SVG' });
    expect(refusal('<!DOCTYPE svg [<!ENTITY x "y">]><svg viewBox="0 0 1 1"/>')).toMatchObject({ code: 'TRANSFER_INVALID_SVG' });
    expect(refusal('<svg viewBox="0 0 9 9"><text x="1" y="1">&nbsp;</text></svg>')).toMatchObject({ code: 'TRANSFER_INVALID_SVG' });
    expect(parseSvgDocument('<?xml version="1.0"?><!-- c --><svg a="&lt;&#183;&#x41;"><![CDATA[x]]></svg>')).toMatchObject({
      name: 'svg', attributes: { a: '<·A' }, text: 'x' });
  });
});

describe('PlantUML transfer geometry', () => {
  it('composes SVG transforms and refuses unknown syntax', () => {
    expect(parseTransform('scale(1 1) rotate(0) translate(14.4 320.65)')!.map(value => value + 0)).toEqual([1, 0, 0, 1, 14.4, 320.65]);
    expect(parseTransform('translate(10) scale(2)')).toEqual([2, 0, 0, 2, 10, 0]);
    expect(parseTransform('perspective(3)')).toBeUndefined();
  });

  it('flattens lines, curves and arcs to their exact end points', () => {
    const [arc] = parsePathData('M0,0 A10,10 0 0 1 20,0')!;
    expect(arc!.points.at(-1)).toEqual([20, 0]);
    expect(Math.min(...arc!.points.map(point => point[1]))).toBeCloseTo(-10, 1);
    const [relative] = parsePathData('m1 1 h10 v10 h-10 z')!;
    expect(relative).toEqual({ points: [[1, 1], [11, 1], [11, 11], [1, 11], [1, 1]], closed: true });
    expect(parsePathData('M0 0 X5')).toBeUndefined();
  });

  it('recognises a rounded box but not a cylinder', () => {
    const box = parsePathData('M75.54,-236C75.54,-236 30.63,-236 30.63,-236 24.63,-236 18.63,-230 18.63,-224 18.63,-224 18.63,-212 18.63,-212 18.63,-206 24.63,-200 30.63,-200 30.63,-200 75.54,-200 75.54,-200 81.54,-200 87.54,-206 87.54,-212 87.54,-212 87.54,-224 87.54,-224 87.54,-230 81.54,-236 75.54,-236')![0]!;
    expect(boxOutlineRadius(box.points)).toBeGreaterThan(5);
    const cylinder = parsePathData('M711.16,128.9483 C711.16,118.9483 791.5907,118.9483 791.5907,118.9483 C791.5907,118.9483 872.0213,118.9483 872.0213,128.9483 L872.0213,218.0342 C872.0213,228.0342 791.5907,228.0342 791.5907,228.0342 C791.5907,228.0342 711.16,228.0342 711.16,218.0342 L711.16,128.9483')![0]!;
    expect(boxOutlineRadius(cylinder.points)).toBeUndefined();
    expect(isRhombus([[116, 149], [128, 161], [116, 173], [104, 161], [116, 149]])).toBe(true);
    expect(isRhombus([[311, 230], [430, 230], [442, 242], [430, 254], [311, 254], [299, 242], [311, 230]])).toBe(false);
  });
});

it('keeps labels readable when handwritten hatching exposes paper underneath a solid C4 card', () => {
  const svg = svgOf('cases/case-02.svg');
  const original = convertPlantumlSvg(svg);
  const styled = convertPlantumlSvg(svg, { style: 'handwritten' });
  expect(styled.elements.filter(e => e.type === 'arrow')).toEqual(original.elements.filter(e => e.type === 'arrow'));
  expect(styled.elements.find(e => e.id === 'canvas')).toEqual(original.elements.find(e => e.id === 'canvas'));
  const card = styled.elements.find(e => e.fillStyle === 'hachure' && (e.groupIds as string[]).length)!;
  const labels = styled.elements.filter(e => e.type === 'text' && (e.groupIds as string[]).includes((card.groupIds as string[])[0]!));
  expect(labels.length).toBeGreaterThan(0);
  expect(labels.every(e => e.fontFamily === 5 && e.strokeColor !== '#FFFFFF')).toBe(true);
});

it('adapts named and alpha CSS colors to handwritten paper', () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="80"><g class="node" id="n"><title>n</title><rect x="10" y="10" width="145" height="50" fill="navy" stroke="black"/><text x="25" y="40" fill="#ffffffdd">Service API</text></g></svg>';
  const page = convertPlantumlSvg(svg, {style: 'handwritten'});
  expect(page.elements.find(e => e.type === 'text')?.strokeColor).toBe('#000000');
  expect(page.elements.find(e => e.fillStyle === 'hachure')?.backgroundColor).not.toBe('navy');
});
