import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "History · merge and cherry-pick", { size: 25, color: "#19324b", family: 2 });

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

const a = card(0, 182, "A", "#e6f0fb", 88, 56);
const b = card(248, 64, "B", "#e6f0fb", 88, 56);
const feature = card(248, 182, "F", "#def2e9", 88, 56);
const merge = card(518, 64, "M", "#e6f0fb", 88, 56);
const patch = card(518, 326, "P", "#fae4dc", 88, 56);

connect(a, b);
connect(a, feature);
connect(b, merge);
connect(feature, merge);
connect(a, patch, "bottom", "left", { path: "outer", outerSide: "bottom", outerGap: 36 });
connect(feature, patch, "right", "top", { dashed: true });
note(432, 214, "cherry-pick");

scene.write(process.argv[2] ?? "draw-code.excalidraw");
