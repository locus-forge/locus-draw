import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Operations · reporting and escalation", { size: 25, color: "#19324b", family: 2 });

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

const director = card(213, 66, "Operations director");
const support = card(0, 258, "Customer support");
const platform = card(426, 258, "Platform on-call");

connect(director, support, "bottom", "top").endArrowhead = null;
connect(director, platform, "bottom", "top").endArrowhead = null;
connect(support, platform, "right", "left", { dashed: true });
note(260, 267, "escalate outage");

scene.write(process.argv[2] ?? "draw-code.excalidraw");
