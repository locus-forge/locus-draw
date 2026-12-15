import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Open tickets by elapsed day", { size: 25, color: "#19324b", family: 2 });

function note(x, y, value) {
  scene.text(x, y, value, { size: 15, family: 2, color: "#36556d" });
}

const x = v => 60 + 600 * v / 12;
const y = v => 404 - 320 * v / 40;
const grid = { color: "#c5d3de", strokeWidth: 1, roughness: 0 };
for (let n = 0; n <= 40; n += 10) {
  note(22, y(n) - 8, String(n));
  scene.line([[x(0), y(n)], [x(12), y(n)]], grid);
}
for (let n = 0; n <= 12; n += 2) note(x(n) - 6, 420, String(n));
scene.line([[60, 84], [60, 404], [660, 404]], { color: "#506b84", roughness: 0, roundness: null });

function series(data, color) {
  const points = data.map(([day, count]) => [x(day), y(count)]);
  scene.line(points, { color, roughness: 0, roundness: null, strokeWidth: 3 });
  for (const [cx, cy] of points) scene.ellipse(cx - 5, cy - 5, 10, 10, { color, backgroundColor: color, roughness: 0 });
}
series([[0, 8], [2, 14]], "#316da1");
series([[8, 20], [12, 24]], "#316da1");
series([[0, 32], [2, 26], [5, 22], [8, 18], [12, 12]], "#a9532c");
note(60, 466, "Blue: Billing (day 5 missing)       Brown: Support");

scene.write(process.argv[2] ?? "draw-code.excalidraw");
