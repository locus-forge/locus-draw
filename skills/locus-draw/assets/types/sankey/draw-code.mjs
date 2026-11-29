import { Scene } from "@locus-forge/locus-draw";

const total = 100;
const branches = [
  { id: "unit", name: "Unit tests", input: 70, output: 70 },
  { id: "e2e", name: "End-to-end tests", input: 30, output: 30 },
];
const sum = side => branches.reduce((amount, branch) => amount + branch[side], 0);

for (const amount of [total, ...branches.flatMap(({ input, output }) => [input, output])]) {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error("Sankey quantities must be positive whole minutes.");
  }
}
if (sum("input") !== total) {
  throw new Error(`Unbalanced split: ${total} min available, ${sum("input")} min allocated.`);
}
if (sum("output") !== total) {
  throw new Error(`Unbalanced merge: ${sum("output")} min received, ${total} min expected.`);
}
for (const { name, input, output } of branches) {
  if (input !== output) throw new Error(`Unbalanced branch ${name}: ${input} min in, ${output} min out.`);
}

const scene = new Scene({ seed: 37, now: 0 });
const ink = "#20384d";
const nodeWidth = 14;
const pixelsPerMinute = 220 / total;
const columnX = [140, 382, 624];
const gap = 86;
const top = 186;
const stackTop = top - gap * (branches.length - 1) / 2;
const stackShift = Math.max(0, 121 - stackTop);

function ribbon(id, left, sourceY, right, targetY, height, fill) {
  const middle = (left + right) / 2;
  const edge = Array.from({ length: 33 }, (_, index) => {
    const t = index / 32;
    const u = 1 - t;
    return [
      u ** 3 * left + 3 * u * t * middle + t ** 3 * right,
      sourceY + (targetY - sourceY) * t * t * (3 - 2 * t),
    ];
  });
  const lower = edge.map(([x, y]) => [x, y + height]).reverse();
  const band = scene.line([...edge, ...lower, edge[0]], { color: fill, strokeWidth: 0, roundness: null });
  Object.assign(band, { id, roughness: 0, backgroundColor: fill });
}

function caption(x, y, label, anchor = 0, size = 16) {
  const align = anchor === 0.5 ? "center" : anchor === 1 ? "right" : "left";
  const text = scene.text(x, y, label, { size, family: 2, color: ink, align });
  text.x -= text.width * anchor;
}

function node(id, column, y, height) {
  const bar = scene.rect(columnX[column], y, nodeWidth, height, { color: ink, strokeWidth: 0 });
  Object.assign(bar, { id, roughness: 0, roundness: null, backgroundColor: ink });
}

const outerY = top + stackShift;
let offset = 0;
const placed = branches.map(({ id, name, input, output }, index) => {
  const branchY = stackTop + stackShift + offset + index * gap;
  const height = input * pixelsPerMinute;
  if (height < 4) throw new Error(`Branch ${id} is too small to show at this scale.`);
  const fill = index === 0 ? "#adc8df" : "#e1e8ee";
  ribbon(`split-${id}`, columnX[0] + nodeWidth, outerY + offset, columnX[1], branchY, height, fill);
  ribbon(`merge-${id}`, columnX[1] + nodeWidth, branchY, columnX[2], outerY + offset, output * pixelsPerMinute, fill);
  offset += height;
  return { id, name, input, branchY, height };
});

caption(0, 0, "CI compute by test suite", 0, 30);
for (const [column, name] of ["Budget", "Test stages", "Outcome"].entries()) {
  caption(columnX[column] + nodeWidth / 2, 57, name, 0.5, 18);
}
node("budget", 0, outerY, total * pixelsPerMinute);
node("passed", 2, outerY, total * pixelsPerMinute);
caption(columnX[0] - 12, outerY + 90, `CI budget\n${total} min`, 1);
caption(columnX[2] + nodeWidth + 12, outerY + 90, `Passed\n${total} min`);
for (const { id, name, input, branchY, height } of placed) {
  node(id, 1, branchY, height);
  caption(columnX[1] + nodeWidth / 2, branchY - 49, `${name}\n${input} min`, 0.5);
}

scene.write(process.argv[2] ?? "draw-code.excalidraw");
