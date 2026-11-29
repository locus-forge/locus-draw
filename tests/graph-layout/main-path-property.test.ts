import { beforeAll, expect, it } from 'vitest';
import { toDrawing } from '../../src/source/index.js';
import { buildScene } from '../../src/scene/index.js';
import { createLayoutRuntime } from '../../src/graph-layout/engines-node.js';
import type { LayoutRuntime } from '../../src/graph-layout/index.js';
import { compileLayoutHints } from '../../src/presentation/layoutHints.js';

// Deterministic random small graphs with valid author hints and an optional area.
// Properties: (1) whenever the same graph builds with the path as a plain lane, it
// builds with a declared main path; (2) no branch ends past the result unless an
// author hint fixes it along the reading axis, or it shares a path-free area with
// such a card.
let runtime: LayoutRuntime;
beforeAll(async () => { runtime = await createLayoutRuntime(); });

it('a declared main path never breaks a buildable graph and keeps ordinary branches before the result', () => {
  let seed = 20261117;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const pick = <T,>(items: T[]) => items[Math.floor(random() * items.length)];
  const problems: string[] = [];
  for (let trial = 0; trial < 300; trial++) {
    const count = 4 + Math.floor(random() * 5), ids = Array.from({ length: count }, (_, index) => `n${index}`);
    const pathLength = 2 + Math.floor(random() * Math.min(3, count - 2)), path = ids.slice(0, pathLength), branches = ids.slice(pathLength);
    const direction = random() < 0.5 ? 'LR' : 'TB', lr = direction === 'LR';
    const relations: string[][] = path.slice(1).map((id, index) => [path[index], id]);
    for (const id of branches) relations.push(random() < 0.5 ? [pick(path), id] : [id, pick(ids.filter(other => other !== id))]);
    const hints: any[] = [];
    for (let index = Math.floor(random() * 4); index > 0; index--) {
      const node = pick(branches), other = pick(ids.filter(id => id !== node)), form = pick(['place', 'below', 'rightOf', 'below', 'rightOf']);
      hints.push(form === 'place' ? { node, place: pick(['top', 'bottom', 'left', 'right']) } : { node, [form]: other });
    }
    const area = random() < 0.3 ? [...new Set([pick(ids), ...branches.filter(() => random() < 0.5)])] : undefined;
    const valid = compileLayoutHints({ nodes: ids.map(id => ({ id })), presentationProfile: 'c4-reference-v1',
      layout: { family: 'semantic', direction, hints: [{ mainPath: path }, ...hints] } } as any).valid;
    if (!valid) continue;
    const source = (declared: boolean): any => ({ schemaVersion: 1, id: 'property', title: 'Property', question: 'Which way?', profile: 'c4-reference-v1',
      nodes: ids.map(id => ({ id, label: id })), relations: relations.map(([from, to], index) => ({ id: `r${index}`, from, to, label: 'goes' })),
      ...(declared ? { mainPath: path } : {}), ...(area ? { areas: [{ id: 'group', title: 'Group', nodes: area }] } : {}),
      layout: { mode: 'auto', direction, routing: 'orthogonal', hints: declared ? hints : [{ lane: path }, ...hints] }, page: { legend: false } });
    let baseline = true;
    try { buildScene(toDrawing(source(false)), { runtime }); } catch { baseline = false; }
    if (!baseline) continue;
    let boxes;
    try { boxes = buildScene(toDrawing(source(true)), { runtime }).layout.boxes; }
    catch (error: any) { problems.push(`${error.code ?? error.message}: ${JSON.stringify({ direction, path, relations, hints, area })}`); continue; }
    const fixed = new Set(hints.filter(hint => hint.place ? (lr ? ['left', 'right'] : ['top', 'bottom']).includes(hint.place) : lr ? hint.rightOf : hint.below)
      .flatMap(hint => [hint.node, hint.rightOf ?? hint.below].filter(Boolean)));
    if (area && !area.some(id => path.includes(id)) && area.some(id => fixed.has(id))) for (const id of area) fixed.add(id);
    const result = boxes.get(path.at(-1)!)!;
    const end = (box: any) => lr ? box.x + box.width : box.y + box.height, mid = (box: any) => lr ? box.x + box.width / 2 : box.y + box.height / 2;
    for (const id of branches) if (!fixed.has(id) && (end(boxes.get(id)) > end(result) + 1 || mid(boxes.get(id)) > mid(result) + 8))
      problems.push(`past result ${id}: ${JSON.stringify({ direction, path, relations, hints, area })}`);
  }
  expect(problems).toEqual([]);
}, 120_000);
