import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Model compartment", { size: 25, color: "#19324b", family: 2 });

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

scene.rect(12, 56, 944, 334, { color: "#7390aa", roughness: 0 });

const a = card(50, 262, "Pool A");
const step = card(464, 286, "", "#ffffff", 36, 36);
const b = card(710, 262, "Pool B");
const modulator = card(380, 82, "Factor M");

connect(a, step).endArrowhead = null;
connect(step, b).endArrowhead = "triangle";
connect(modulator, step, "bottom", "top").endArrowhead = "diamond_outline";
note(308, 270, "consumption");
note(564, 270, "production");
note(498, 215, "modulation");

scene.write(process.argv[2] ?? "draw-code.excalidraw");
