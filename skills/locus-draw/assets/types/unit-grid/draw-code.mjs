import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Response target · 100 units", { size: 25, color: "#19324b", family: 2 });

function note(x, y, value) {
  scene.text(x, y, value, { size: 15, family: 2, color: "#36556d" });
}

const met = 37;
const total = 100;
const percent = Math.round(met * 100 / total);
note(0, 55, percent + " of 100 · blue met target, pale remaining");

for (let index = 0; index < 100; index++) {
  const x = (index % 10) * 40;
  const y = 98 + Math.floor(index / 10) * 40;
  const fill = index < percent ? "#5888b5" : "#e5eaf0";
  scene.rect(x, y, 34, 34, { color: fill, backgroundColor: fill, roughness: 0, roundness: null });
}

scene.write(process.argv[2] ?? "draw-code.excalidraw");
