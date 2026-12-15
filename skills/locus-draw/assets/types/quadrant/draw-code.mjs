import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Impact vs effort", { size: 25, color: "#19324b", family: 2 });

function note(x, y, value) {
  scene.text(x, y, value, { size: 15, family: 2, color: "#36556d" });
}

const x = v => 60 + 600 * v / 10;
const y = v => 404 - 320 * v / 10;
const grid = { color: "#c5d3de", strokeWidth: 1, roughness: 0 };
for (let n = 0; n <= 10; n += 2) {
  note(22, y(n) - 8, String(n));
  scene.line([[x(0), y(n)], [x(10), y(n)]], grid);
}
for (let n = 0; n <= 10; n += 2) note(x(n) - 6, 420, String(n));
scene.line([[60, 84], [60, 404], [660, 404]], { color: "#506b84", roughness: 0, roundness: null });

scene.line([[x(5), y(0)], [x(5), y(10)]], { color: "#6a8298", roughness: 0 });
scene.line([[x(0), y(5)], [x(10), y(5)]], { color: "#6a8298", roughness: 0 });
note(118, 104, "Quick wins");
note(506, 104, "Projects");
note(118, 294, "Small tasks");
note(506, 294, "Reconsider");
scene.rect(x(2) - 6, y(7) - 6, 12, 12, { backgroundColor: "#37784b", roundness: null, roughness: 0 });
note(x(2) + 16, y(7) - 10, "Cache");
scene.line([[532, 220], [548, 220], [540, 204], [532, 220]], { backgroundColor: "#9c4c2e", roughness: 0 });
note(x(8) + 16, y(6) - 10, "Reindex");
scene.ellipse(x(5) - 7, y(2) - 7, 14, 14, { backgroundColor: "#486e9d", roughness: 0 });
note(x(5) + 16, y(2) - 10, "Docs");
note(60, 464, "Impact increases upward. Docs lies on the effort threshold of 5.");

scene.write(process.argv[2] ?? "draw-code.excalidraw");
