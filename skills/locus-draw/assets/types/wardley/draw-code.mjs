import { Scene } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Search strategy", { size: 25, color: "#19324b", family: 2 });

function note(x, y, value) {
  scene.text(x, y, value, { size: 15, family: 2, color: "#36556d" });
}

const stages = ["Genesis", "Custom-built", "Product", "Commodity"];
stages.forEach((name, i) => {
  const x = 92 + i * 186;
  scene.line([[x, 70], [x, 404]], { color: "#b7c9d7", roughness: 0 });
  note(x + 48, 420, name);
});
note(6, 74, "Visible");
note(6, 378, "Invisible");
scene.line([[92, 70], [92, 404], [836, 404]], { color: "#506b84", roughness: 0, roundness: null });

const chain = [[182, 134], [382, 234], [587, 314], [759, 378]];
scene.line(chain, { roughness: 0, roundness: null, color: "#70889e" });
scene.arrow([[392, 234], [550, 234]], { color: "#9e4c3b", dashed: true, roughness: 0 });
["Find products", "Ranking", "Search index", "Hosting"].forEach((name, i) => {
  const [x, y] = chain[i];
  scene.ellipse(x - 8, y - 8, 16, 16, { backgroundColor: i === 1 ? "#fcc8af" : "#ffffff", roughness: 0 });
  note(x - 45, y - 40, name);
});
note(92, 470, "Dashed arrow · planned evolution of Ranking toward Product");

scene.write(process.argv[2] ?? "draw-code.excalidraw");
