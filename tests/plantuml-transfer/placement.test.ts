import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { convertPlantumlSvg, placeOnGrid, readDrawRecords, type TransferElement, type TransferPage } from '../../src/plantuml-transfer/index.js';
import { cornerRadius, exitPoint, inside, pathCrosses, type Shape } from '../../src/plantuml-transfer/reroute.js';

// Draw records and the grid on transferred blind-scenario pages, without PlantUML or a browser.
const FIXTURES = join(import.meta.dirname, '../fixtures/plantuml-transfer/cases');
const pageOf = (id: string): TransferPage => convertPlantumlSvg(readFileSync(join(FIXTURES, `case-${id}.svg`), 'utf8'));
const lines = (text: string) => text.split('\n').map((_, index) => ({ sourcePath: '/src/plan.puml', line: index + 1 }));
const records = (text: string, pages = 1) => readDrawRecords(text, lines(text), pages);
const place = (id: string, body: string) => placeOnGrid(pageOf(id), records(`@startuml\n${body}\n@enduml`).get(1), { scene: 'plan.excalidraw' });
const codes = (work: () => unknown) => {
  try {
    work();
  } catch (error) {
    return (error as { diagnostics: Array<{ code: string; line?: number }> }).diagnostics.map(item => [item.code, item.line]);
  }
  return [];
};
type Point = [number, number];
const absolute = (element: TransferElement): Point[] =>
  (element.points as Point[]).map(([x, y]) => [x + (element.x as number), y + (element.y as number)]);
const byId = (page: TransferPage) => new Map(page.elements.map(element => [element.id, element]));
const shapeOf = (element: TransferElement): Shape => ({
  id: element.id, label: element.id, type: element.type, container: false,
  box: { x: element.x as number, y: element.y as number, width: element.width as number, height: element.height as number },
  radius: element.type === 'rectangle' ? cornerRadius(element.roundness as any, element.width as number, element.height as number) : 0,
});
const onOutlineOf = (shape: Shape, point: Point) => !inside(shape, point, 1e-6) && inside(shape, point, -1e-6);
const onOutline = (element: TransferElement, point: Point) => !inside(shapeOf(element), point, 1e-6) && inside(shapeOf(element), point, -1e-6);
/** Points every unit along a path. */
const sampled = (points: Point[]): Point[] => points.slice(1).flatMap((point, index) => {
  const from = points[index]!, steps = Math.max(1, Math.ceil(Math.hypot(point[0] - from[0], point[1] - from[1])));
  return Array.from({ length: steps + 1 }, (_, step) => [from[0] + ((point[0] - from[0]) * step) / steps, from[1] + ((point[1] - from[1]) * step) / steps] as Point);
});
/** A label text's box: its width from the SVG anchor the browser step re-applies. */
const textBox = (page: TransferPage, text: TransferElement) => {
  const anchor = page.textAnchors[text.id]!;
  const width = 2 * (anchor.x - (text.x as number));
  return { x: text.x as number, y: text.y as number, width, height: (text.fontSize as number) * 1.15 };
};
const overlaps = (box: { x: number; y: number; width: number; height: number }, element: TransferElement) =>
  Math.min(box.x + box.width, (element.x as number) + (element.width as number)) > Math.max(box.x, element.x as number)
  && Math.min(box.y + box.height, (element.y as number) + (element.height as number)) > Math.max(box.y, element.y as number);
const center = (element: TransferElement): Point => [(element.x as number) + (element.width as number) / 2, (element.y as number) + (element.height as number) / 2];

describe("'draw: records", () => {
  it('reads place and grid step lines by page, and only outside block comments', () => {
    const text = [
      '@startuml', "'draw: place publish at (3, 2.5)", "  'draw:   grid step (180, 120)", "/'", "'draw: place hidden at (1, 1)", "'/",
      "' draw: an ordinary comment", 'newpage', "'draw: place \"two words\" at (-1, 0)", '@enduml',
      '@startuml', "'draw: place api at (0.5, -0.5)", '@enduml',
    ].join('\n');
    const read = records(text, 3);
    expect([...read.keys()]).toEqual([1, 2, 3]);
    expect(read.get(1)).toMatchObject({ place: [{ name: 'publish', cell: [3, 2.5], origin: { line: 2 } }], step: { x: 180, y: 120, origin: { line: 3 } } });
    expect(read.get(2)!.place.map(record => [record.name, record.cell])).toEqual([['two words', [-1, 0]]]);
    expect(read.get(3)!.place.map(record => [record.name, record.cell])).toEqual([['api', [0.5, -0.5]]]);
    expect(records('@startuml\nA -> B\n@enduml').size).toBe(0);
  });

  it('refuses unknown commands, malformed records and cells that are not multiples of 0.5, with their lines', () => {
    const text = [
      '@startuml', "'draw: move publish to (1, 1)", "'draw: place publish at (3, 2.3)", "'draw: place publish (1, 1)",
      "'draw: grid step (0, 120)", "'draw: grid step (100, 100)", "'draw: grid step (90, 90)", "'draw:", '@enduml',
    ].join('\n');
    expect(codes(() => records(text))).toEqual([
      ['DRAW_COMMAND_UNKNOWN', 2], ['DRAW_CELL_INVALID', 3], ['DRAW_COMMAND_INVALID', 4], ['DRAW_COMMAND_INVALID', 5],
      ['DRAW_COMMAND_INVALID', 7], ['DRAW_COMMAND_UNKNOWN', 8],
    ]);
  });

  it('keeps a quoted name exactly, spaces included', () => {
    const name = 'double \u00a0space';
    expect(records(`@startuml\n'draw: place "${name}" at (1, 0)\n@enduml`).get(1)!.place[0]!.name).toBe(name);
  });

  it('gives a page only when its boundaries are certain', () => {
    // One page drawn: every record is on it, whatever the text holds.
    expect(records("@startuml\nnote over A\nnewpage\nend note\n'draw: grid step (1, 2)\n@enduml", 1).get(1)!.step).toMatchObject({ x: 1, y: 2 });
    // A newpage inside a note is text, not a page break.
    const noted = records("@startuml\nnote over A\nnewpage\nend note\nnewpage\n'draw: grid step (1, 2)\n@enduml", 2);
    expect([...noted.keys()]).toEqual([2]);
    // A procedure may put its newpage anywhere it is called; a record inside a block may run anywhere.
    const procedure = "@startuml\nA -> B\n!procedure $split()\n  newpage\n!endprocedure\n'draw: grid step (101, 202)\n$split()\nB -> A\n@enduml";
    expect(codes(() => records(procedure, 2))).toEqual([['DRAW_RECORD_PAGE', 6]]);
    expect(records(procedure, 1).get(1)!.step).toMatchObject({ x: 101, y: 202 });
    expect(codes(() => records("@startuml\n!if 1\n'draw: grid step (1, 2)\n!endif\nnewpage\n@enduml", 2))).toEqual([['DRAW_RECORD_PAGE', 3]]);
    // A macro can hide a break the count does not see, with the same number of pages: any directive that
    // can define one refuses records on a source drawn as several pages; includes and pragmas cannot.
    const macro = "@startuml\nA -> B\n!define newpage A -> B: still page one\nnewpage\n'draw: grid step (101, 202)\n!undef newpage\n!define SPLIT newpage\nSPLIT\nB -> A\n@enduml";
    expect(codes(() => records(macro, 2))).toEqual([['DRAW_RECORD_PAGE', 5]]);
    expect(records(macro, 1).get(1)!.step).toMatchObject({ x: 101, y: 202 });
    expect(codes(() => records("@startuml\n!function $f() !return 1\nnewpage\n'draw: grid step (1, 2)\n@enduml", 2))).toEqual([['DRAW_RECORD_PAGE', 4]]);
    expect([...records("@startuml\n!include <C4/C4_Container>\n!pragma layout smetana\nnewpage\n'draw: grid step (1, 2)\n@enduml", 2).keys()]).toEqual([2]);
  });

  it('refuses records when the counted pages differ from the pages PlantUML drew', () => {
    expect(codes(() => records("@startuml\n'draw: place a at (1, 1)\nnewpage\n@enduml", 2))).toEqual([]);
    expect(codes(() => records("@startuml\n'draw: place a at (1, 1)\nnewpage\nnewpage\n@enduml", 2))).toEqual([['DRAW_RECORD_PAGE', 2]]);
    // Without records the count does not matter.
    expect(records('@startuml\nnewpage\n@enduml', 1).size).toBe(0);
  });
});

describe('the grid from the PlantUML layout', () => {
  it('measures the median gap between neighbouring rows and columns of element centers', () => {
    const steps = Object.fromEntries(['01', '02', '03', '04', '06', '07', '10'].map(id => [id, placeOnGrid(pageOf(id), undefined).grid]));
    expect(Object.fromEntries(Object.entries(steps).map(([id, grid]) => [id, [grid.step.x, grid.step.y, grid.step.source.x, grid.step.source.y, grid.origin?.element]]))).toEqual({
      '01': [370.8, 44, 'layout', 'layout', 'identity'],
      // One row: the y step takes the x step.
      '02': [336.2, 336.2, 'layout', 'other-axis', 'library_loans.reader_web'],
      '03': [365.3, 365.3, 'layout', 'other-axis', 'worker.job_input'],
      '04': [151.51, 151.51, 'layout', 'other-axis', 'arrival'],
      '06': [322, 129.38, 'layout', 'layout', 'alert_service'],
      '07': [139, 94.25, 'layout', 'layout', 'release'],
      '10': [121.68, 92, 'layout', 'layout', 'receive'],
    });
  });

  it('reports the cell of every named element and returns a page without records unchanged', () => {
    const page = pageOf('07');
    const { page: same, grid } = placeOnGrid(page, undefined, { scene: 'plan.excalidraw' });
    expect(same).toBe(page);
    expect(grid.elements.map(entry => [entry.name, entry.cell, entry.nearest])).toEqual([
      ['release', [0, 0], [0, 0]], ['readiness', [-0.978, 1], [-1, 1]], ['rollout', [0.986, 1], [1, 1]],
      ['migration', [-2.122, 2], [-2, 2]], ['rollback', [-0.978, 2], [-1, 2]], ['publish', [0.986, 2], [1, 2]], ['notify', [2, 2], [2, 2]],
    ]);
    // Containers are reported but do not set the step or the origin.
    expect(placeOnGrid(pageOf('10'), undefined).grid.elements.filter(entry => entry.kind === 'cluster').map(entry => entry.name))
      .toEqual(['cluster_intake', 'cluster_repair', 'cluster_quality']);
    // Sequence participants have no shape to place.
    expect(placeOnGrid(pageOf('08'), undefined).grid).toMatchObject({ step: { x: null, y: null }, origin: null, elements: [],
      notOnGrid: [{ name: 'client' }, { name: 'reservation_api' }, { name: 'inventory' }] });
  });

  it('keeps the origin at the exact center of its element, also on a sub-pixel step', () => {
    const { grid } = place('07', "'draw: grid step (0.0001, 0.0001)\n'draw: place publish at (0.5, 0)");
    const release = byId(pageOf('07')).get('entity:release/shape')!;
    expect([grid.origin!.x, grid.origin!.y]).toEqual(center(release));
    expect(grid.elements.find(entry => entry.name === 'release')!.cell).toEqual([0, 0]);
    expect(grid.elements.find(entry => entry.name === 'publish')!.center.x).toBeCloseTo(grid.origin!.x + 0.00005, 9);
  });

  it('takes the grid step from the source when it sets one', () => {
    const { grid } = place('07', "'draw: grid step (100, 50)\n'draw: place publish at (1, 3.5)");
    expect(grid.step).toEqual({ x: 100, y: 50, source: { x: 'source', y: 'source' } });
    expect(grid.elements.find(entry => entry.name === 'publish')!.center).toEqual({ x: grid.origin!.x + 100, y: grid.origin!.y + 175 });
  });
});

describe('placing an element', () => {
  it('moves only the element with its group, reroutes its links between outlines and keeps them bound (case 07)', () => {
    const before = pageOf('07');
    const { page, grid, diagnostics } = place('07', "'draw: place publish at (1.5, 3)");
    expect(diagnostics).toEqual([]);
    const old = byId(before), now = byId(page);
    const shape = now.get('entity:publish/shape')!;
    expect(center(shape)[0]).toBeCloseTo(grid.origin!.x + 1.5 * 139, 9);
    expect(center(shape)[1]).toBeCloseTo(grid.origin!.y + 3 * 94.25, 9);
    const [dx, dy] = [(shape.x as number) - (old.get(shape.id)!.x as number), (shape.y as number) - (old.get(shape.id)!.y as number)];
    const group = (shape.groupIds as string[])[0]!;
    const links = ['link:rollout->publish/arrow', 'link:rollback->publish/arrow'];
    const linkGroups = new Set(links.flatMap(id => now.get(id)!.groupIds as string[]));
    for (const element of page.elements) {
      const was = old.get(element.id)!;
      if ((element.groupIds as string[]).includes(group)) {
        expect((element.x as number) - (was.x as number), element.id).toBeCloseTo(dx, 9);
        expect((element.y as number) - (was.y as number), element.id).toBeCloseTo(dy, 9);
      } else if (element.id === 'canvas') {
        // The canvas grows to hold the element moved below PlantUML's last row.
        expect([element.x, element.y, element.width], element.id).toEqual([was.x, was.y, was.width]);
        expect((element.y as number) + (element.height as number)).toBeCloseTo((shape.y as number) + (shape.height as number) + 10, 9);
      } else if (!(element.groupIds as string[]).some(id => linkGroups.has(id)) && !links.includes(element.id)) {
        expect(element, element.id).toEqual(was);
      }
    }
    for (const id of links) {
      const arrow = now.get(id)!, points = absolute(arrow);
      expect(arrow.end).toEqual({ id: 'entity:publish/shape' });
      expect(arrow.start).toEqual(old.get(id)!.start);
      // Each end sits on its shape's outline, and no part of the link runs through either shape.
      const ends = [now.get((arrow.start as { id: string }).id)!, shape];
      expect(onOutline(ends[0]!, points[0]!), id).toBe(true);
      expect(onOutline(ends[1]!, points.at(-1)!), id).toBe(true);
      for (const end of ends) expect(pathCrosses(points, shapeOf(end)), `${id} ${end.id}`).toBe(false);
    }
    // Rollout above Publish: a straight link. Rollback beside it: the straight line would cross
    // the legend, so the link runs along Rollback's row and turns down into Publish.
    expect(absolute(now.get(links[0]!)!)).toHaveLength(2);
    const elbow = absolute(now.get(links[1]!)!);
    expect(elbow).toHaveLength(3);
    expect(elbow[1]![1]).toBeCloseTo(elbow[0]![1]!, 9);
    expect(pathCrosses(elbow, shapeOf(now.get('legend:1/shape')!))).toBe(false);
    // The label stands beside its link, clear of the line, of other links and of every shape.
    const label = page.elements.find(element => (element.customData as any).plantuml.part === 'label'
      && (element.groupIds as string[]).includes((now.get(links[1]!)!.groupIds as string[])[0]!))!;
    const box = textBox(page, label);
    for (const path of page.elements.filter(element => element.type === 'arrow').map(absolute)) {
      expect(sampled(path).some(([x, y]) => x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height)).toBe(false);
    }
    const distance = Math.min(...sampled(elbow).map(([x, y]) => Math.hypot(Math.max(box.x - x, 0, x - box.x - box.width), Math.max(box.y - y, 0, y - box.y - box.height))));
    expect(distance).toBeGreaterThanOrEqual(5.9);
    expect(distance).toBeLessThan(7);
    for (const other of page.elements.filter(element => ['rectangle', 'ellipse', 'diamond'].includes(element.type) && element.id !== 'canvas')) {
      expect(overlaps(box, other), other.id).toBe(false);
    }
    expect(page.textAnchors[label.id]!.x - before.textAnchors[label.id]!.x).toBeCloseTo((label.x as number) - (old.get(label.id)!.x as number), 9);
    expect(grid.elements.find(entry => entry.name === 'publish')).toMatchObject({ cell: [1.5, 3], placed: { from: [0.986, 2], to: [1.5, 3] } });
  });

  it('moves a C4 database by its binding frame, accepts the short name and grows the canvas (case 02)', () => {
    const before = pageOf('02');
    const { page, grid } = place('02', "'draw: place loan_store at (1, 0.5)");
    const frame = byId(page).get('entity:library_loans.loan_store/bindingFrame')!;
    expect(center(frame)).toEqual([grid.origin!.x + 336.2, grid.origin!.y + 168.1]);
    const arrow = byId(page).get('link:library_loans.loan_api->library_loans.loan_store/arrow')!;
    expect(arrow.end).toEqual({ id: frame.id });
    expect(absolute(arrow).at(-1)![1]).toBeCloseTo(frame.y as number, 9);
    expect(page.canvas.height).toBeGreaterThan(before.canvas.height);
    expect(byId(page).get('canvas')).toMatchObject(page.canvas);
  });

  it('refuses unknown, ambiguous, unplaceable and repeated names, and a page without a grid', () => {
    expect(codes(() => place('07', "'draw: place missing at (1, 1)"))).toEqual([['DRAW_NAME_UNKNOWN', 2]]);
    expect(codes(() => place('08', "'draw: place client at (1, 0)"))).toEqual([['DRAW_PLACE_UNSUPPORTED', 2]]);
    expect(codes(() => place('02', "'draw: place library_loans at (1, 0)"))).toEqual([['DRAW_PLACE_UNSUPPORTED', 2]]);
    expect(codes(() => place('07', "'draw: place publish at (1, 1)\n'draw: place publish at (2, 3)"))).toEqual([['DRAW_COMMAND_INVALID', 3]]);
    const twice = pageOf('02');
    for (const element of twice.elements) {
      const address = (element.customData as any).plantuml;
      if (address.name === 'library_loans') address.name = 'other.loan_api';
    }
    const text = "@startuml\n'draw: place loan_api at (1, 1)\n@enduml";
    expect(codes(() => placeOnGrid(twice, records(text).get(1)))).toEqual([['DRAW_NAME_AMBIGUOUS', 2]]);
    const lone = pageOf('07');
    lone.elements = lone.elements.filter(element => element.id === 'canvas' || (element.customData as any).plantuml.name === 'release');
    const alone = "@startuml\n'draw: place release at (1, 1)\n@enduml";
    expect(codes(() => placeOnGrid(lone, records(alone).get(1)))).toEqual([['DRAW_GRID_UNDEFINED', 2]]);
    const stepped = records("@startuml\n'draw: grid step (50, 50)\n'draw: place release at (1, 1)\n@enduml").get(1);
    expect(placeOnGrid(lone, stepped).grid.elements[0]).toMatchObject({ name: 'release', cell: [1, 1], placed: { from: [0, 0], to: [1, 1] } });
  });

  it("ends a link on Excalidraw's rounded corner: a quadratic Bézier with the box corner as control point", () => {
    // Excalidraw 0.18.1 draws the outline as `M r 0 L w-r 0 Q w 0, w r L w h-r Q w h, w-r h L r h Q 0 h, 0 h-r L 0 r Q 0 0, r 0`.
    const drawn = ({ box: { x, y, width: w, height: h }, radius: r }: Shape): Point[] => {
      const path: Array<[Point, Point, Point]> = [
        [[w - r, 0], [w, 0], [w, r]], [[w, h - r], [w, h], [w - r, h]], [[r, h], [0, h], [0, h - r]], [[0, r], [0, 0], [r, 0]],
      ];
      return path.flatMap(([p0, c, p1]) => Array.from({ length: 2001 }, (_, index) => {
        const t = index / 2000;
        return [x + (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p1[0], y + (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p1[1]] as Point;
      }));
    };
    const gapTo = (curve: Point[], point: Point) => Math.min(...curve.map(([x, y]) => Math.hypot(x - point[0], y - point[1])));
    const shape: Shape = { id: 'a', label: 'a', type: 'rectangle', box: { x: 0, y: 0, width: 200, height: 160 }, radius: 40, container: false };
    expect(gapTo(drawn(shape), exitPoint(shape, [300, -140]))).toBeLessThan(0.05);
    // A diagonal link between two such cards: both ends on the drawn outline, its inside untouched.
    const other: Shape = { ...shape, id: 'b', box: { x: 400, y: 300, width: 200, height: 160 } };
    const from = exitPoint(shape, [500, 380]), to = exitPoint(other, [100, 80]);
    expect(gapTo(drawn(shape), from)).toBeLessThan(0.5);
    expect(gapTo(drawn(other), to)).toBeLessThan(0.5);
    expect(onOutlineOf(shape, from) && onOutlineOf(other, to)).toBe(true);
    expect(pathCrosses([from, to], shape) || pathCrosses([from, to], other)).toBe(false);
    expect(cornerRadius({ type: 3, value: 14 }, 118, 37)).toBe(9.25);
    expect(cornerRadius({ type: 3, value: 8 }, 192, 117)).toBe(8);
  });

  it('routes a link around a placed element that overlaps its other end, and warns', () => {
    const { page, diagnostics } = place('07', "'draw: grid step (137, 94.25)\n'draw: place rollout at (1, 2)");
    expect(diagnostics.map(item => item.code)).toContain('DRAW_PLACE_OVERLAP');
    expect(diagnostics.find(item => item.code === 'DRAW_PLACE_OVERLAP')!.message).toBe('rollout placed on page 1 overlaps publish.');
    const rollout = byId(page).get('entity:rollout/shape')!, arrow = byId(page).get('link:rollout->publish/arrow')!;
    expect([arrow.start, arrow.end]).toEqual([{ id: 'entity:rollout/shape' }, { id: 'entity:publish/shape' }]);
    expect(pathCrosses(absolute(arrow), shapeOf(rollout))).toBe(false);
  });

  it('reports a stationary end that the link has to cross, once', () => {
    const svg = readFileSync(join(import.meta.dirname, '../fixtures/plantuml-transfer/placement/stationary-end.svg'), 'utf8');
    const text = "@startuml\n'draw: grid step (100, 113)\n'draw: place a at (0, 1)\n@enduml";
    const { page, diagnostics } = placeOnGrid(convertPlantumlSvg(svg), records(text).get(1));
    expect(diagnostics).toEqual([
      { code: 'DRAW_PLACE_OVERLAP', path: '/pages/1', severity: 'warning', message: 'a placed on page 1 overlaps b.' },
      { code: 'DRAW_LINK_CROSSING', path: '/pages/1', severity: 'warning', message: 'Link a->b crosses b.' },
    ]);
    const arrow = page.elements.find(element => element.type === 'arrow')!;
    expect([arrow.start, arrow.end]).toEqual([{ id: 'entity:a/shape' }, { id: 'entity:b/shape' }]);
  });

  it('warns when a placed element overlaps an unnamed shape such as the legend', () => {
    expect(place('07', "'draw: grid step (15.79725, 248.22285)\n'draw: place publish at (-1, 1)").diagnostics
      .filter(item => item.code === 'DRAW_PLACE_OVERLAP').map(item => item.message)).toEqual(['publish placed on page 1 overlaps legend legend:1/shape.']);
  });

  it('puts a C4 label beside its new link and warns when the link leaves its boundary (case 02)', () => {
    const { page, diagnostics } = place('02', "'draw: place loan_store at (1, 0.5)");
    expect(diagnostics).toEqual([{ code: 'DRAW_LINK_CROSSING', path: '/pages/1', severity: 'warning',
      message: 'Link library_loans.loan_api->library_loans.loan_store crosses library_loans.' }]);
    const arrow = byId(page).get('link:library_loans.loan_api->library_loans.loan_store/arrow')!;
    const route = sampled(absolute(arrow));
    const boundary = byId(page).get('cluster:library_loans/shape')!;
    for (const label of page.elements.filter(element => (element.customData as any).plantuml.part === 'label'
      && (element.groupIds as string[]).includes((arrow.groupIds as string[])[0]!))) {
      const box = textBox(page, label);
      expect(route.some(([x, y]) => x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height), label.id).toBe(false);
      // Clear of the boundary's border: wholly outside it.
      expect(overlaps(box, boundary), label.id).toBe(false);
    }
  });

  it('warns with names when the placed element overlaps another', () => {
    expect(place('07', "'draw: place publish at (1, 1)").diagnostics).toEqual([
      { code: 'DRAW_PLACE_OVERLAP', path: '/pages/1', severity: 'warning', message: 'publish placed on page 1 overlaps rollout.' },
    ]);
    // Moving inside the cluster that holds it is not an overlap.
    expect(place('03', "'draw: place formatter at (1.5, 0)").diagnostics.filter(item => item.code === 'DRAW_PLACE_OVERLAP')).toEqual([]);
  });
});
