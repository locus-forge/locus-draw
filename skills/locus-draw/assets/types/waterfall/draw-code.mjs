import { Scene } from "@locus-forge/locus-draw";

const opening = 100;
const contributions = [
  { name: "New sales", value: 30 },
  { name: "Returns", value: -20 },
];

if (!Number.isSafeInteger(opening) || opening <= 0) {
  throw new Error("The opening balance must be a positive integer.");
}
const bars = [{ name: "Opening", value: opening, from: 0, to: opening, total: true }];
let balance = opening;
for (const { name, value } of contributions) {
  const next = balance + value;
  if (!Number.isSafeInteger(value) || !Number.isSafeInteger(next)) {
    throw new Error(`Expected an integer contribution and balance at ${name}.`);
  }
  if (value === 0) continue;
  bars.push({ name, value, from: balance, to: next, total: false });
  balance = next;
}
bars.push({ name: "Closing", value: balance, from: 0, to: balance, total: true });

const levels = bars.map(bar => bar.to);
const roughStep = (Math.max(...levels) - Math.min(0, ...levels)) / 5;
const magnitude = Math.max(1, 10 ** Math.floor(Math.log10(roughStep)));
const step = Math.ceil(roughStep / magnitude) * magnitude;
const min = Math.floor(Math.min(0, ...levels) / step) * step;
const max = Math.ceil(Math.max(...levels) / step) * step;
const scene = new Scene({ seed: 25, now: 0 });
const ink = "#20384d";
const plotLeft = 78;
const pitch = 142;
const barWidth = 82;
const plotRight = plotLeft + bars.length * pitch;
const y = value => 100 + 252 * ((max - value) / (max - min));
const barLeft = index => plotLeft + pitch * (index + 0.5) - barWidth / 2;

function label(center, top, text) {
  const item = scene.text(center, top, text, { size: 16, family: 2, color: ink });
  item.x -= item.width / 2;
}

function rule(x1, x2, top, color) {
  return scene.line([[x1, top], [x2, top]], { color, strokeWidth: 1, roundness: null });
}

scene.text(0, 0, "Revenue bridge", { size: 30, family: 2, color: ink });
scene.text(0, 46, "Revenue (thousands of dollars)", { size: 16, family: 2, color: ink });
for (let tick = min; tick <= max; tick += step) {
  rule(plotLeft, plotRight, y(tick), tick === 0 ? "#74879a" : "#d9e2ea").roughness = 0;
  const text = scene.text(plotLeft - 12, y(tick) - 9, String(tick), { size: 14, family: 2, color: ink });
  text.x -= text.width;
}

for (const [index, { name, value, from, to, total }] of bars.entries()) {
  const left = barLeft(index);
  const top = y(Math.max(from, to));
  const bottom = y(Math.min(from, to));
  const bar = top === bottom
    ? rule(left, left + barWidth, top, ink)
    : scene.rect(left, top, barWidth, bottom - top, { color: ink, strokeWidth: 1 });
  Object.assign(bar, {
    id: `bar-${index}`, roughness: 0, roundness: null,
    backgroundColor: total ? "#afc4d7" : value > 0 ? "#dce8f1" : "#ffffff",
  });
  if (index < bars.length - 1) {
    const carry = rule(left + barWidth, barLeft(index + 1), y(to), "#74879a");
    Object.assign(carry, { id: `carry-${index}`, roughness: 0 });
  }
  const valueLabel = total ? String(value) : value > 0 ? `+${value}` : `−${Math.abs(value)}`;
  label(left + barWidth / 2, total || value > 0 ? top - 25 : bottom + 5, valueLabel);
  label(left + barWidth / 2, 388, name);
}

scene.write(process.argv[2] ?? "draw-code.excalidraw");
