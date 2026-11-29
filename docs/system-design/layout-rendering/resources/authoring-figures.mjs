import assert from "node:assert/strict";
import { join } from "node:path";
import { Scene, layout } from "@locus-forge/locus-draw";

const output = process.argv[2] ?? ".";
const ink = "#172B44";
const connector = "#226D63";
const guides = "#A1B5C7";

function text(scene, x, y, width, content, size, align = "center") {
  return scene.text(x, y, content, { width, align, color: ink, size });
}

function card(scene, centerX, centerY, title, detail = "", fill = "#E8F2FB", width = 164) {
  const height = detail ? 64 : 44;
  const x = centerX - width / 2;
  const y = centerY - height / 2;
  const box = scene.rect(x, y, width, height, { color: "#5B7891", strokeWidth: 1.5 });
  box.backgroundColor = fill;
  const elements = [box, text(scene, x, y + 10, width, title, 18)];
  if (detail) elements.push(text(scene, x, y + 36, width, detail, 15));
  return new layout.PlacedBlock(elements, new layout.Bounds(x, y, width, height));
}

function connect(scene, from, to, options = {}) {
  return layout.connectRouted(scene, from, to, {
    from: "right", to: "left", path: "orthogonal", cornerRadius: 8,
    color: connector, strokeWidth: 2.25, ...options,
  });
}

function connectShallow(scene, from, to) {
  const x = from.bounds.right;
  const y = from.bounds.centerY;
  const dx = to.bounds.left - x;
  const dy = to.bounds.centerY - y;
  const lead = Math.min(26, dx / 6);
  const curve = Array.from({ length: 25 }, (_, index) => {
    const t = index / 24;
    const ease = t * t * (3 - 2 * t);
    return [x + lead + (dx - 2 * lead) * t, y + dy * ease];
  });
  const points = [[x, y], ...curve, [x + dx, y + dy]];
  assert.deepEqual(points.at(-1), [to.bounds.left, to.bounds.centerY]);
  scene.arrow(points, { color: connector, strokeWidth: 2.25, roundness: null });
}

function drawLevels() {
  const scene = new Scene({ seed: 62 });
  const origin = [128, 174];
  const pitch = [250, 108];
  const point = (x, y) => [origin[0] + pitch[0] * x, origin[1] + pitch[1] * y];
  text(scene, 10, 0, 718, "Full steps and optional half-steps", 28);
  text(scene, 10, 40, 718, "Default step: 1   •   Explicit offset: ±0.5", 17);
  text(scene, 48, 96, 44, "x →", 15);
  text(scene, 0, 124, 44, "y ↓", 15);

  for (const index of [0, 0.5, 1, 1.5, 2]) {
    const [x] = point(index, 0);
    scene.line([[x, 127], [x, 321]], { color: guides, strokeWidth: 1, dashed: true });
    text(scene, x - 30, 98, 60, String(index), 16);
  }
  for (const index of [0, 0.5, 1]) {
    const [, y] = point(0, index);
    scene.line([[35, y], [716, y]], { color: guides, strokeWidth: 1, dashed: true });
    text(scene, 0, y - 10, 37, String(index), 15);
  }

  const request = card(scene, ...point(0, 0), "Request", "(0, 0)", "#E8F2FB", 132);
  const worker = card(scene, ...point(1, 0.5), "Worker", "(1, 0.5)", "#E5F5EF", 194);
  const result = card(scene, ...point(2, 0.5), "Result", "(2, 0.5)");
  connectShallow(scene, request, worker);
  assert.equal(connect(scene, worker, result).points.length, 2);

  text(scene, 35, 338, 682, "Levels position cards. Ports and clearance guide connectors.", 17);
  scene.write(join(output, "authoring-levels.excalidraw"));
}

drawLevels();
