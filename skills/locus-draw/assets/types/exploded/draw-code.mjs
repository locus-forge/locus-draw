import { Scene } from "@locus-forge/locus-draw";

// List the parts in assembly order, starting at the bottom.
const parts = [
  { name: "Tray", width: 144, depth: 96, thickness: 20, fills: ["#f1f5f9", "#dbe4ed", "#bfcbd9"] },
  { name: "Sensor board", width: 120, depth: 72, thickness: 8, fills: ["#bbf7d0", "#86efac", "#4ade80"] },
  { name: "Lid", width: 144, depth: 96, thickness: 12, fills: ["#f1f5f9", "#dbe4ed", "#bfcbd9"] },
];

const scene = new Scene({ seed: 620, now: 0 });
const ink = "#253449";
const guide = "#64748b";
const project = (x, y, z) => [x - y, (x + y) / 2 - z];
const halfSpan = Math.max(...parts.map(({ width, depth }) => (width + depth) / 2));
const gap = halfSpan + 20;

let height = 0;
const layers = parts.map((part) => {
  const layer = { ...part, base: height, top: height + part.thickness };
  height = layer.top + gap;
  return layer;
});

const traceX = Math.min(...parts.map(({ width }) => width / 2));
const traceY = Math.min(...parts.map(({ depth }) => depth / 2));
for (const side of [-1, 1]) {
  const x = side * traceX;
  const y = -side * traceY;
  const trace = scene.line([project(x, y, layers[0].top), project(x, y, layers.at(-1).base)], {
    color: guide, strokeWidth: 1, dashed: true,
  });
  trace.roughness = 0;
}

function face(corners, fill) {
  const shape = scene.line([...corners, corners[0]], { color: ink, strokeWidth: 1 });
  shape.backgroundColor = fill;
  shape.roughness = 0;
  return shape;
}

for (const { name, width, depth, base, top, fills } of layers) {
  const x = width / 2;
  const y = depth / 2;
  const [back, right, front, left] = [[-x, -y], [x, -y], [x, y], [-x, y]]
    .map(([px, py]) => project(px, py, top));
  const rightBase = project(x, -y, base);
  const frontBase = project(x, y, base);
  const leftBase = project(-x, y, base);
  const faces = [
    face([left, front, frontBase, leftBase], fills[1]),
    face([front, right, rightBase, frontBase], fills[2]),
    face([back, right, front, left], fills[0]),
  ];

  const anchor = project(x, -y, (base + top) / 2);
  const column = halfSpan + 52;
  const leader = scene.line([anchor, [column - 8, anchor[1]]], { color: guide, strokeWidth: 1 });
  leader.roughness = 0;
  const label = scene.text(column, anchor[1] - 11, name, { color: ink, size: 18, family: 2 });
  scene.group([...faces, leader, label]);
}

scene.text(-halfSpan, -layers.at(-1).top - halfSpan / 2 - 46, "Sensor enclosure", {
  color: ink, size: 24, family: 2,
});
scene.write(process.argv[2] ?? "exploded.excalidraw");
