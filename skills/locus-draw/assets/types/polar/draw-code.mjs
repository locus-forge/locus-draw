import { Scene } from "@locus-forge/locus-draw";

const windows = [
  { label: "00–06", value: 0 },
  { label: "06–12", value: 45 },
  { label: "12–18", value: 100 },
  { label: "18–24", value: null },
];
const maximum = 100;
const ringCount = 5;
const radius = 138;
const center = [265, 256];
const [cx, cy] = center;
const point = (angle, distance) => [cx + distance * Math.cos(angle), cy + distance * Math.sin(angle)];
const ticks = Array.from({ length: ringCount + 1 }, (_, i) => i * maximum / ringCount);
const distance = (value) => radius * value / maximum;

const scene = new Scene({ now: 0 });
const textStyle = { color: "#243247", family: 2, size: 17 };
const grid = { color: "#aeb9c8", strokeWidth: 1 };
const ray = { color: "#245c96", strokeWidth: 3 };
const marker = ([x, y]) => {
  const dot = scene.ellipse(x - 4, y - 4, 8, 8, { color: ray.color, strokeWidth: 1 });
  dot.backgroundColor = ray.color;
};
scene.text(cx - 175, 8, "Demand by UTC window", { ...textStyle, size: 28, width: 350, align: "center" });
scene.text(cx - 140, 43, "% of daily peak", { ...textStyle, size: 15, width: 280, align: "center" });

for (const tick of ticks.slice(1)) {
  const r = distance(tick);
  scene.ellipse(cx - r, cy - r, 2 * r, 2 * r, grid).roughness = 0;
}
windows.forEach(({ label, value }, index) => {
  const angle = -Math.PI / 2 + 2 * Math.PI * index / windows.length;
  scene.line([center, point(angle, radius)], grid);
  if (value !== null && value > 0) {
    const end = point(angle, distance(value));
    scene.line([center, end], ray);
    marker(end);
  }

  const [x, y] = point(angle, radius + 24);
  const width = 104;
  const vertical = Math.abs(Math.cos(angle)) < 0.25;
  const align = vertical ? "center" : x > cx ? "left" : "right";
  const left = vertical ? x - width / 2 : x > cx ? x : x - width;
  scene.text(left, y - 14, label, { ...textStyle, align, width });
  const valueLabel = value === null ? "No data" : String(value);
  scene.text(left, y + 8, valueLabel, { ...textStyle, align, width, size: 15, color: "#46576d" });
});

const scaleX = cx + radius + 130;
scene.text(scaleX - 18, cy - radius - 33, "% of peak", { ...textStyle, size: 15 });
scene.line([[scaleX, cy], [scaleX, cy - radius]], grid);
for (const tick of ticks) {
  const y = cy - distance(tick);
  scene.line([[scaleX, y], [scaleX + 7, y]], grid);
  scene.text(scaleX + 13, y - 8, String(tick), { ...textStyle, size: 13 });
}

const legendX = cx - 76;
const legendY = cy + radius + 77;
scene.line([[legendX, legendY], [legendX + 27, legendY]], ray);
marker([legendX + 27, legendY]);
scene.text(legendX + 39, legendY - 10, "Measured value", textStyle);
scene.write(process.argv[2] ?? "draw-code.excalidraw");
