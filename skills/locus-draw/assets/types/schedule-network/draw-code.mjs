import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Paths to completion", { size: 25, color: "#19324b", family: 2 });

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

const start = card(0, 160, "Start");
const build = card(314, 66, "Build · 4 days", "#fae4dc");
const copy = card(314, 254, "Copy · 2 days\nSlack: 2 days");
const verify = card(628, 160, "Verify · 1 day", "#fae4dc");
const end = card(942, 160, "Finish");

const critical = { color: "#a04b30", strokeWidth: 3 };
connect(start, build, "right", "left", critical);
connect(build, verify, "right", "left", critical);
connect(verify, end, "right", "left", critical);
connect(start, copy);
connect(copy, verify);
note(0, 376, "Critical: Build + Verify = 5 days     Alternate: Copy + Verify = 3 days");

scene.write(process.argv[2] ?? "draw-code.excalidraw");
