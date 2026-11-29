import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { measureRoute } from '@locus-forge/locus-draw/geometry';

// These fixtures use unrotated rectangular cards and bound arrows in legacy scenes.
function port(card, [x, y]) {
  const horizontal = (x - card.x) / card.width;
  const vertical = (y - card.y) / card.height;
  const sides = [
    ['left', horizontal, vertical], ['right', 1 - horizontal, vertical],
    ['top', vertical, horizontal], ['bottom', 1 - vertical, horizontal],
  ];
  for (const [side, distance, at] of sides) {
    if (Math.abs(distance) < 1e-6 && at >= 0 && at <= 1) return { side, at };
  }
  throw new Error(`Endpoint outside the card boundary: ${card.id} (${x}, ${y})`);
}

function measure(elements) {
  const cards = elements.filter(e => !e.isDeleted && /^lm:node:.+:shape$/.test(e.id));
  const byId = new Map(cards.map(card => [card.id, card]));
  const routes = new Map();
  const edges = [];
  for (const arrow of elements.filter(e => !e.isDeleted && e.type === 'arrow')) {
    const id = arrow.id.replace(/^lm:edge:|:arrow$/g, '');
    const source = byId.get(arrow.startBinding?.elementId);
    const target = byId.get(arrow.endBinding?.elementId);
    if (!source || !target) throw new Error(`Missing card binding: ${id}`);
    const route = measureRoute(arrow);
    edges.push({
      id, from: port(source, route.start), to: port(target, route.end),
      length: Number(route.length.toFixed(2)),
      cardsEntered: cards.filter(card => card !== source && card !== target && route.intersectsBox(card))
        .map(card => card.id),
    });
    routes.set(id, route);
  }
  const edgesTouching = [];
  for (const [id, route] of routes) {
    for (const [other, path] of routes) {
      if (id < other && route.intersectsPath(path)) edgesTouching.push([id, other]);
    }
  }
  const ends = edges.flatMap(edge => [edge.from, edge.to]);
  return { edges, edgesTouching, nearCornerEnds: ends.filter(p => Math.min(p.at, 1 - p.at) < 0.15).length };
}

const files = process.argv.slice(2);
if (!files.length) throw new Error('Usage: node measure.mjs SCENE.excalidraw [...]');
for (const file of files) {
  const { elements } = JSON.parse(await readFile(file, 'utf8'));
  console.log(JSON.stringify({ scene: basename(file), ...measure(elements) }));
}
