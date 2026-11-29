import { Scene } from "@locus-forge/locus-draw";

const dimensions = ["Reliability", "Latency", "Cost", "Security", "Support"];
const series = [
  { name: "Atlas", color: "#245c96", scores: { Reliability: 8, Latency: 6, Cost: 4, Security: 10, Support: 6 } },
  { name: "Birch", color: "#9a4d32", scores: { Reliability: 6, Latency: 8, Cost: 8, Security: 6, Support: 4 } },
];
const maximum = 10;
const ringCount = 5;
const radius = 150;
const center = [265, 226];
const [cx, cy] = center;
const angles = dimensions.map((_, i) => -Math.PI / 2 + 2 * Math.PI * i / dimensions.length);
const point = (angle, distance) => [cx + distance * Math.cos(angle), cy + distance * Math.sin(angle)];
const close = (points) => [...points, points[0]];
const ticks = Array.from({ length: ringCount + 1 }, (_, i) => i * maximum / ringCount);
const distance = (score) => radius * score / maximum;

const scene = new Scene({ now: 0 });
const ink = "#243247";
const grid = { color: "#aeb9c8", strokeWidth: 1 };
const textStyle = { color: ink, family: 2, size: 17 };
scene.text(cx - 150, 8, "Platform scores", { ...textStyle, size: 28, width: 300, align: "center" });

for (const tick of ticks.slice(1)) {
  scene.line(close(angles.map((angle) => point(angle, distance(tick)))), grid);
}
dimensions.forEach((dimension, i) => {
  const angle = angles[i];
  scene.line([center, point(angle, radius)], grid);
  const [x, y] = point(angle, radius + 21);
  const alignment = i === 0 ? "center" : x > cx ? "left" : "right";
  const width = 112;
  const left = i === 0 ? x - width / 2 : x > cx ? x : x - width;
  scene.text(left, y - 10, dimension, { ...textStyle, align: alignment, width });
});

series.forEach(({ name, color, scores }, index) => {
  const style = { color, strokeWidth: 3, dashed: index > 0 };
  const vertices = dimensions.map((dimension, i) => point(angles[i], distance(scores[dimension])));
  scene.line(close(vertices), style);
  const x = cx + (index - series.length / 2) * 108 + 8;
  const y = cy + radius + 31;
  scene.line([[x, y], [x + 28, y]], style);
  scene.text(x + 36, y - 10, name, { ...textStyle, color });
});

const scaleX = cx + radius + 132;
scene.text(scaleX - 15, cy - radius - 35, "Score", { ...textStyle, size: 15 });
scene.line([[scaleX, cy], [scaleX, cy - radius]], grid);
for (const tick of ticks) {
  const y = cy - distance(tick);
  scene.line([[scaleX, y], [scaleX + 7, y]], grid);
  scene.text(scaleX + 13, y - 8, String(tick), { ...textStyle, size: 13 });
}
scene.write(process.argv[2] ?? "draw-code.excalidraw");
