import { Scene, layout } from "@locus-forge/locus-draw";

const scene = new Scene({ seed: 73 });
scene.text(0, 0, "Index delivery · before and after", { size: 25, color: "#19324b", family: 2 });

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

const before = card(0, 76, "Before\nAPI [api]");
const legacy = card(412, 76, "− Old index [old]", "#fae4dc");
const after = card(0, 218, "After\nAPI [api]");
const search = card(412, 218, "+ Search [search]", "#d9f1e5");

connect(before, legacy);
note(283, 89, "batch");
connect(after, search);
note(281, 231, "stream");
note(0, 332, "Added Search · Removed Old index · Changed delivery from batch to stream");

scene.write(process.argv[2] ?? "draw-code.excalidraw");
