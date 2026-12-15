import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Elapsed seconds by batch size", { size: 25, color: "#19324b", family: 2 });

function note(x, y, value) {
  scene.text(x, y, value, { size: 15, family: 2, color: "#36556d" });
}

const x = v => 60 + 600 * v / 100;
const y = v => 404 - 320 * v / 50;
const grid = { color: "#c5d3de", strokeWidth: 1, roughness: 0 };
for (let n = 0; n <= 50; n += 10) {
  note(22, y(n) - 8, String(n));
  scene.line([[x(0), y(n)], [x(100), y(n)]], grid);
}
for (let n = 0; n <= 100; n += 20) note(x(n) - 6, 420, String(n));
scene.line([[60, 84], [60, 404], [660, 404]], { color: "#506b84", roughness: 0, roundness: null });

for (const [size, seconds] of [[10, 8], [20, 12], [60, 22], [90, 40]]) {
  scene.ellipse(x(size) - 6, y(seconds) - 6, 12, 12, { backgroundColor: "#426b92", roughness: 0 });
}
scene.rect(x(20) - 12, y(12) - 12, 24, 24, {
  color: "#a95135", backgroundColor: "transparent", roundness: null, roughness: 0,
});
note(60, 468, "Square: two runs at (20, 12). One unknown size omitted.");

scene.write(process.argv[2] ?? "draw-code.excalidraw");
