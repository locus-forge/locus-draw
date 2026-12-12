import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Revision evidence", { size: 25, color: "#19324b", family: 2 });

function card(x, y, label, fill = "#e6f0fb", width = 204, height = 84) {
  const frame = scene.rect(x, y, width, height, {
    color: "#617f99", backgroundColor: fill, roughness: 0, strokeWidth: 1.4,
  });
  const text = scene.text(x + 8, y + (height - label.split("\n").length * 20) / 2, label, {
    width: width - 16, size: 16, family: 2, align: "center", color: "#17324b",
  });
  return scene.group([frame, text]).withBindingTarget(frame);
}

function connect(a, b, from = "right", to = "left", options = {}) {
  return layout.connect(scene, a, b, {
    from, to, path: "straight", bindings: true, color: "#446780", ...options,
  });
}

function note(x, y, value) {
  scene.text(x, y, value, { size: 15, family: 2, color: "#36556d" });
}

const save = card(0, 70, "R1 · save revisions");
const store = card(390, 70, "D1 · revision store");
const test = card(780, 70, "T1 · restore revision", "#def2e9");
const history = card(0, 230, "R2 · retain history");
const gap = card(390, 230, "No test recorded", "#fae4dc");

connect(save, store);
connect(store, test);
connect(history, gap, "right", "left", { dashed: true });
note(243, 79, "implemented by");
note(650, 79, "verified by");
note(249, 240, "coverage gap");

scene.write(process.argv[2] ?? "draw-code.excalidraw");
