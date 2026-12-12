import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Learning from a release", { size: 25, color: "#19324b", family: 2 });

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

const propose = card(0, 72, "Propose");
const release = card(432, 72, "Release");
const observe = card(432, 300, "Observe");
const log = card(0, 300, "Evidence log", "#def2e9");

connect(propose, release);
connect(release, observe, "bottom", "top");
connect(observe, propose, "left", "right");
connect(observe, log, "left", "right", { dashed: true });
connect(log, propose, "top", "bottom", { dashed: true });
note(286, 85, "test idea");
note(547, 215, "measure");
note(333, 188, "refine");
note(255, 356, "append findings");
note(116, 215, "past results");

scene.write(process.argv[2] ?? "draw-code.excalidraw");
