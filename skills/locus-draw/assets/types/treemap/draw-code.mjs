import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Bundle size · 100 MB", { size: 25, color: "#19324b", family: 2 });

function note(x, y, value) {
  scene.text(x, y, value, { size: 15, family: 2, color: "#36556d" });
}

const parts = [
  ["Runtime", 45, "#bcd2e8"], ["UI", 25, "#d2e1ef"],
  ["Media", 20, "#dfeaf3"], ["Fonts", 10, "#f0f5fa"],
];
const total = parts.reduce((sum, [, size]) => sum + size, 0);
let top = 60;
const left = 740 * parts[0][1] / total;

parts.forEach(([name, size, fill], i) => {
  const x = i === 0 ? 0 : left;
  const width = i === 0 ? left : 740 - left;
  const height = 740 * 350 * size / total / width;
  const box = scene.rect(x, top, width, height, { backgroundColor: fill, color: "#60778b", roundness: null, roughness: 0 });
  note(x + 22, top + height / 2 - 8, name + " · " + size + " MB");
  scene.group([box, scene.elements.at(-1)]);
  if (i > 0) top += height;
});

scene.write(process.argv[2] ?? "draw-code.excalidraw");
