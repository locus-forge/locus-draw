import assert from "node:assert/strict";
import { join } from "node:path";
import { Scene, layout } from "@locus-forge/locus-draw";

const output = process.argv[2] ?? ".";
const ink = "#172B44";
const connector = "#226D63";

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

function drawOffsetComparison() {
  const scene = new Scene({ seed: 64 });
  const verticalPitch = 104;
  text(scene, 10, 0, 718, "Offset connectors, same endpoints", 28);
  text(scene, 10, 40, 718, "Half-step offset   •   Right and left center ports", 17);

  function row(top, label) {
    text(scene, 27, top, 690, label, 19, "left");
    const from = card(scene, 118, top + 62, "Request");
    const to = card(scene, 612, top + 62 + verticalPitch * 0.5, "Worker", "", "#E5F5EF");
    return [from, to];
  }

  const [diagonalFrom, diagonalTo] = row(82, "Direct diagonal · no bends");
  assert.equal(connect(scene, diagonalFrom, diagonalTo, { path: "straight" }).points.length, 2);

  const [curveFrom, curveTo] = row(234, "Shallow curve · horizontal at both ports");
  connectShallow(scene, curveFrom, curveTo);

  const [elbowFrom, elbowTo] = row(386, "Rounded elbow · fixed orthogonal corridor");
  connect(scene, elbowFrom, elbowTo);
  scene.write(join(output, "offset-routing.excalidraw"));
}

drawOffsetComparison();
